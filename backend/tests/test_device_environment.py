from httpx import AsyncClient
from sqlalchemy import select

from app.db.models import InventoryDevice, Node

PURPOSE = "hm.environment.purpose"
RUNTIME = "hm.environment.runtime"


def _properties() -> list[dict]:
    """The device facts shown by the environment panel.

    The two reserved properties stay hidden: the panel edits and renders them
    through its own controls, so the generic property list must not draw them
    twice. An ordinary user property rides along to prove it survives a save
    made from another canvas.
    """
    return [
        {"key": "Owner", "value": "platform", "icon": None, "visible": True},
        {"key": PURPOSE, "value": "Nightly backups", "icon": None, "visible": False},
        {"key": RUNTIME, "value": "Docker 27.1", "icon": None, "visible": False},
    ]


def _device_node(
    node_id: str,
    *,
    device_id: str | None,
    x: float,
    border: str,
    environment_fields: list[str],
) -> dict:
    return {
        "id": node_id,
        "type": "server",
        "label": "edge-01",
        "hostname": "edge-01.home.arpa",
        "ip": "192.0.2.10",
        "os": "Debian 12",
        "status": "online",
        "cpu_count": 6,
        "cpu_model": "AMD Ryzen 5 5600",
        "ram_gb": 32.0,
        "disk_gb": 512.0,
        "device_id": device_id,
        "pos_x": x,
        "pos_y": 180.0,
        "custom_colors": {"border": border, "environment_fields": environment_fields},
        "properties": _properties(),
    }


def _nodes_by_id(canvas: dict) -> dict[str, dict]:
    return {node["id"]: node for node in canvas["nodes"]}


def _prop(node: dict, key: str) -> dict:
    return next(prop for prop in node["properties"] if prop["key"] == key)


async def _design(client: AsyncClient, headers: dict, name: str) -> str:
    res = await client.post("/api/v1/designs", json={"name": name}, headers=headers)
    assert res.status_code == 201, res.text
    return res.json()["id"]


async def _save(client: AsyncClient, headers: dict, design_id: str, nodes: list[dict]) -> None:
    res = await client.post(
        "/api/v1/canvas/save",
        json={"nodes": nodes, "edges": [], "viewport": {}, "design_id": design_id},
        headers=headers,
    )
    assert res.status_code == 200, res.text


async def _load(client: AsyncClient, headers: dict, design_id: str) -> dict:
    res = await client.get("/api/v1/canvas", params={"design_id": design_id}, headers=headers)
    assert res.status_code == 200, res.text
    return res.json()


async def test_environment_display_is_per_canvas_while_device_facts_stay_shared(
    client: AsyncClient, headers: dict, db_session,
):
    """The same device on two canvases keeps one set of facts but two views.

    A node's ``custom_colors.environment_fields`` is a presentation choice for
    *that node*. The OS, hardware and the hidden ``hm.environment.*`` properties
    belong to the inventory row. Hiding the runtime on the second canvas must
    therefore leave the first canvas' summary and both canvases' shared facts
    untouched, and a later switch back must still show them.
    """
    production = await _design(client, headers, "Production")
    lab = await _design(client, headers, "Lab")

    node_a = _device_node(
        "env-node-a",
        device_id=None,
        x=120.0,
        border="#112233",
        environment_fields=["os", "cpu", "ram", "purpose"],
    )
    await _save(client, headers, production, [node_a])

    first_load = _nodes_by_id(await _load(client, headers, production))
    assert set(first_load) == {"env-node-a"}
    device_id = first_load["env-node-a"]["device_id"]
    assert device_id, "the first save should mint an inventory row for the device"

    node_b = _device_node(
        "env-node-b",
        device_id=device_id,
        x=480.0,
        border="#445566",
        environment_fields=["disk", "runtime"],
    )
    await _save(client, headers, lab, [node_b])

    production_view = _nodes_by_id(await _load(client, headers, production))["env-node-a"]
    lab_view = _nodes_by_id(await _load(client, headers, lab))["env-node-b"]

    # Same device row, different per-canvas summaries.
    assert production_view["device_id"] == lab_view["device_id"] == device_id
    assert production_view["custom_colors"] == {
        "border": "#112233",
        "environment_fields": ["os", "cpu", "ram", "purpose"],
    }
    assert lab_view["custom_colors"] == {
        "border": "#445566",
        "environment_fields": ["disk", "runtime"],
    }

    # Both canvases read the shared device facts, including the hidden reserved
    # properties the environment panel edits.
    for node in (production_view, lab_view):
        assert (node["os"], node["cpu_count"], node["cpu_model"]) == (
            "Debian 12",
            6,
            "AMD Ryzen 5 5600",
        )
        assert (node["ram_gb"], node["disk_gb"]) == (32.0, 512.0)
        assert _prop(node, PURPOSE)["value"] == "Nightly backups"
        assert _prop(node, RUNTIME)["value"] == "Docker 27.1"
        assert _prop(node, PURPOSE)["visible"] is False
        assert _prop(node, RUNTIME)["visible"] is False
        assert _prop(node, "Owner")["value"] == "platform"

    # On the Lab canvas, hide the runtime by changing only that node's display
    # preference. Nothing about the device itself is edited here.
    hidden_lab_node = {
        **lab_view,
        "custom_colors": {
            **lab_view["custom_colors"],
            "environment_fields": ["disk"],
        },
    }
    await _save(client, headers, lab, [hidden_lab_node])

    # Load in the opposite order, as switching canvases would.
    lab_after = _nodes_by_id(await _load(client, headers, lab))["env-node-b"]
    production_after = _nodes_by_id(await _load(client, headers, production))["env-node-a"]

    assert lab_after["custom_colors"] == {
        "border": "#445566",
        "environment_fields": ["disk"],
    }
    assert production_after["custom_colors"] == {
        "border": "#112233",
        "environment_fields": ["os", "cpu", "ram", "purpose"],
    }
    assert (lab_after["pos_x"], lab_after["pos_y"]) == (480.0, 180.0)
    assert (production_after["pos_x"], production_after["pos_y"]) == (120.0, 180.0)

    # Hiding a display field on the Lab canvas did not touch the shared facts or
    # the other canvas' choice to show the purpose.
    for node in (production_after, lab_after):
        assert node["device_id"] == device_id
        assert (node["os"], node["cpu_count"], node["cpu_model"]) == (
            "Debian 12",
            6,
            "AMD Ryzen 5 5600",
        )
        assert (node["ram_gb"], node["disk_gb"]) == (32.0, 512.0)
        assert _prop(node, PURPOSE)["value"] == "Nightly backups"
        assert _prop(node, RUNTIME)["value"] == "Docker 27.1"
        assert _prop(node, PURPOSE)["visible"] is False
        assert _prop(node, RUNTIME)["visible"] is False
        assert _prop(node, "Owner")["value"] == "platform"

    # The inventory row is still the single shared row behind both nodes.
    db_session.expire_all()
    stored_a = await db_session.get(Node, "env-node-a")
    stored_b = await db_session.get(Node, "env-node-b")
    assert stored_a is not None and stored_b is not None
    assert stored_a.device_id == stored_b.device_id == device_id
    assert stored_a.custom_colors == {
        "border": "#112233",
        "environment_fields": ["os", "cpu", "ram", "purpose"],
    }
    assert stored_b.custom_colors == {
        "border": "#445566",
        "environment_fields": ["disk"],
    }

    rows = (await db_session.execute(select(InventoryDevice))).scalars().all()
    assert [row.id for row in rows] == [device_id]
    device = rows[0]
    assert (device.os, device.cpu_count, device.cpu_model) == (
        "Debian 12",
        6,
        "AMD Ryzen 5 5600",
    )
    assert (device.ram_gb, device.disk_gb) == (32.0, 512.0)
    stored_props = {prop["key"]: prop for prop in device.properties}
    assert [prop["key"] for prop in device.properties] == ["Owner", PURPOSE, RUNTIME]
    assert stored_props[PURPOSE] == {
        "key": PURPOSE,
        "value": "Nightly backups",
        "icon": None,
        "visible": False,
    }
    assert stored_props[RUNTIME] == {
        "key": RUNTIME,
        "value": "Docker 27.1",
        "icon": None,
        "visible": False,
    }
    assert stored_props["Owner"]["value"] == "platform"
