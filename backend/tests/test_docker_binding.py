from httpx import AsyncClient
from sqlalchemy import select

from app.db.models import InventoryDevice, Node


def _host(
    node_id: str,
    label: str,
    x: float,
    source: str,
    environment_fields: list[str],
) -> dict:
    return {
        "id": node_id,
        "type": "docker_host",
        "label": label,
        "container_mode": True,
        "pos_x": x,
        "pos_y": 120.0,
        "custom_colors": {
            "docker_source": source,
            "environment_fields": environment_fields,
        },
    }


def _container(node_id: str, label: str, parent_id: str, x: float, y: float) -> dict:
    return {
        "id": node_id,
        "type": "docker_container",
        "label": label,
        "parent_id": parent_id,
        "pos_x": x,
        "pos_y": y,
    }


def _by_id(canvas: dict) -> dict[str, dict]:
    return {node["id"]: node for node in canvas["nodes"]}


async def _save(client: AsyncClient, headers: dict, nodes: list[dict]) -> None:
    res = await client.post(
        "/api/v1/canvas/save",
        json={"nodes": nodes, "edges": [], "viewport": {"x": 0, "y": 0, "zoom": 1}},
        headers=headers,
    )
    assert res.status_code == 200, res.text


async def _load(client: AsyncClient, headers: dict) -> dict:
    res = await client.get("/api/v1/canvas", headers=headers)
    assert res.status_code == 200, res.text
    return res.json()


async def test_docker_sources_are_per_host_and_can_be_unbound_independently(
    client: AsyncClient, headers: dict, db_session,
):
    """A source binding is canvas presentation, not an inventory property.

    Two Docker hosts keep their own source and environment summary across a
    save/reload. Removing one host's binding leaves the other host, both
    containers and every manual position untouched.
    """
    host_a = _host("host-a", "host-a", 100.0, "lab-a", ["os", "purpose"])
    host_b = _host("host-b", "host-b", 460.0, "lab-b", ["runtime"])
    ctr_a = _container("ctr-a", "web-a", "host-a", 20.0, 80.0)
    ctr_b = _container("ctr-b", "web-b", "host-b", 24.0, 96.0)

    await _save(client, headers, [host_a, host_b, ctr_a, ctr_b])
    first = _by_id(await _load(client, headers))

    assert first["host-a"]["custom_colors"] == host_a["custom_colors"]
    assert first["host-b"]["custom_colors"] == host_b["custom_colors"]
    assert first["host-a"]["properties"] == []
    assert first["host-b"]["properties"] == []
    assert (first["ctr-a"]["parent_id"], first["ctr-a"]["pos_x"], first["ctr-a"]["pos_y"]) == (
        "host-a", 20.0, 80.0,
    )
    assert (first["ctr-b"]["parent_id"], first["ctr-b"]["pos_x"], first["ctr-b"]["pos_y"]) == (
        "host-b", 24.0, 96.0,
    )

    # The source stays on the canvas node, never on the inventory row.
    db_session.expire_all()
    rows = (await db_session.execute(select(InventoryDevice))).scalars().all()
    assert len(rows) == 4
    assert all(
        prop.get("key") not in {"docker_source", "hm.docker.source"}
        for row in rows
        for prop in row.properties
    )

    unbound_a = {
        **first["host-a"],
        "custom_colors": {
            "environment_fields": first["host-a"]["custom_colors"]["environment_fields"],
        },
    }
    await _save(
        client,
        headers,
        [unbound_a if node["id"] == "host-a" else node for node in first.values()],
    )
    after = _by_id(await _load(client, headers))

    assert "docker_source" not in after["host-a"]["custom_colors"]
    assert after["host-a"]["custom_colors"]["environment_fields"] == ["os", "purpose"]
    assert after["host-b"]["custom_colors"] == host_b["custom_colors"]
    assert after["host-a"]["device_id"] == first["host-a"]["device_id"]
    assert after["host-b"]["device_id"] == first["host-b"]["device_id"]
    assert after["ctr-a"]["device_id"] == first["ctr-a"]["device_id"]
    assert after["ctr-b"]["device_id"] == first["ctr-b"]["device_id"]

    layout = {
        "host-a": (100.0, 120.0),
        "host-b": (460.0, 120.0),
        "ctr-a": (20.0, 80.0),
        "ctr-b": (24.0, 96.0),
    }
    for node_id, (x, y) in layout.items():
        assert (after[node_id]["pos_x"], after[node_id]["pos_y"]) == (x, y)
    assert (after["ctr-a"]["parent_id"], after["ctr-b"]["parent_id"]) == ("host-a", "host-b")

    db_session.expire_all()
    stored_a = await db_session.get(Node, "host-a")
    stored_b = await db_session.get(Node, "host-b")
    assert stored_a is not None and stored_b is not None
    assert stored_a.custom_colors == {"environment_fields": ["os", "purpose"]}
    assert stored_b.custom_colors == host_b["custom_colors"]
    assert all(
        prop.get("key") not in {"docker_source", "hm.docker.source"}
        for row in (await db_session.execute(select(InventoryDevice))).scalars().all()
        for prop in row.properties
    )
