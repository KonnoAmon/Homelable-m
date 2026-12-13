from httpx import AsyncClient

from app.db.models import InventoryDevice


def _host(node_id: str, label: str, x: float) -> dict:
    return {
        "id": node_id,
        "type": "docker_host",
        "label": label,
        "container_mode": True,
        "pos_x": x,
        "pos_y": 100.0,
    }


def _container(node_id: str, parent_id: str, device_id: str | None, properties: list[dict]) -> dict:
    return {
        "id": node_id,
        "type": "docker_container",
        "label": "web",
        "parent_id": parent_id,
        "device_id": device_id,
        "pos_x": 20.0,
        "pos_y": 80.0,
        "properties": properties,
    }


def _docker_properties(source: str, container_id: str, image: str, ports: str, owner: str) -> list[dict]:
    return [
        {"key": "hm.docker.source", "value": source, "icon": None, "visible": False},
        {"key": "hm.docker.id", "value": container_id, "icon": None, "visible": False},
        {"key": "hm.docker.image", "value": image, "icon": None, "visible": True},
        {"key": "hm.docker.ports", "value": ports, "icon": None, "visible": True},
        {"key": "Owner", "value": owner, "icon": None, "visible": True},
    ]


def _prop(node: dict, key: str) -> dict:
    return next(prop for prop in node["properties"] if prop["key"] == key)


async def test_canvas_round_trips_container_identity_per_host(client: AsyncClient, headers: dict, db_session):
    """Two hosts with same-named containers keep separate inventory rows.

    A first import starts with no inventory: the canvas save mints one row per
    container. A later image/port edit on one container must not leak into the
    other, and both keep their manual layout and user properties across save +
    reload.
    """
    # First import: the hosts hold containers, but no inventory rows exist yet.
    nodes = [
        _host("host-a", "host-a", 100.0),
        _host("host-b", "host-b", 400.0),
        _container("ctr-a", "host-a", None, _docker_properties("docker", "a1", "nginx:alpine", "8080:80/tcp", "alice")),
        _container("ctr-b", "host-b", None, _docker_properties("docker", "b2", "redis:7", "6379:6379/tcp", "bob")),
    ]
    res = await client.post(
        "/api/v1/canvas/save",
        json={"nodes": nodes, "edges": [], "viewport": {"x": 0, "y": 0, "zoom": 1}},
        headers=headers,
    )
    assert res.status_code == 200

    loaded = {n["id"]: n for n in (await client.get("/api/v1/canvas", headers=headers)).json()["nodes"]}
    ctr_a, ctr_b = loaded["ctr-a"], loaded["ctr-b"]

    # The first save created both rows, and each container owns a different one.
    inv_a, inv_b = ctr_a["device_id"], ctr_b["device_id"]
    assert inv_a and inv_b
    assert inv_a != inv_b

    # Separate inventory rows and container identities, despite the shared name.
    assert _prop(ctr_a, "hm.docker.id")["value"] == "a1"
    assert _prop(ctr_b, "hm.docker.id")["value"] == "b2"

    # Relative parent/child positions and hidden/custom properties round-trip.
    assert (ctr_a["parent_id"], ctr_a["pos_x"], ctr_a["pos_y"]) == ("host-a", 20.0, 80.0)
    assert (ctr_b["parent_id"], ctr_b["pos_x"], ctr_b["pos_y"]) == ("host-b", 20.0, 80.0)
    assert _prop(ctr_a, "hm.docker.source")["visible"] is False
    assert _prop(ctr_a, "hm.docker.id")["visible"] is False
    assert _prop(ctr_a, "Owner")["value"] == "alice"
    assert _prop(ctr_b, "Owner")["value"] == "bob"

    # Edit only container A: new image and port mapping, same node identity.
    edited_a = {
        **ctr_a,
        "properties": [
            {**prop, "value": "nginx:1.27-alpine"} if prop["key"] == "hm.docker.image"
            else {**prop, "value": "8080:80/tcp, 8443:443/tcp"} if prop["key"] == "hm.docker.ports"
            else prop
            for prop in ctr_a["properties"]
        ],
    }
    res = await client.post(
        "/api/v1/canvas/save",
        json={
            "nodes": [loaded[n["id"]] if n["id"] != "ctr-a" else edited_a for n in nodes],
            "edges": [],
            "viewport": {"x": 0, "y": 0, "zoom": 1},
        },
        headers=headers,
    )
    assert res.status_code == 200

    reloaded = {n["id"]: n for n in (await client.get("/api/v1/canvas", headers=headers)).json()["nodes"]}
    new_a, new_b = reloaded["ctr-a"], reloaded["ctr-b"]
    assert _prop(new_a, "hm.docker.image")["value"] == "nginx:1.27-alpine"
    assert _prop(new_a, "hm.docker.ports")["value"] == "8080:80/tcp, 8443:443/tcp"
    assert _prop(new_a, "hm.docker.source")["visible"] is False
    assert _prop(new_a, "Owner")["value"] == "alice"

    # The other host's container is untouched, inventory included.
    assert _prop(new_b, "hm.docker.image")["value"] == "redis:7"
    assert _prop(new_b, "hm.docker.ports")["value"] == "6379:6379/tcp"
    assert new_b["properties"] == ctr_b["properties"]
    assert new_a["device_id"] == inv_a
    assert new_b["device_id"] == inv_b

    # Layout survives on both hosts and both containers.
    assert (new_a["pos_x"], new_a["pos_y"]) == (20.0, 80.0)
    assert (new_b["pos_x"], new_b["pos_y"]) == (20.0, 80.0)
    assert (reloaded["host-a"]["pos_x"], reloaded["host-b"]["pos_x"]) == (100.0, 400.0)

    # The edit reached container A's own row, while B's row still holds its facts.
    db_session.expire_all()
    stored_a = await db_session.get(InventoryDevice, inv_a)
    stored_b = await db_session.get(InventoryDevice, inv_b)
    assert stored_a is not None
    assert stored_b is not None
    assert _prop({"properties": stored_a.properties}, "hm.docker.image")["value"] == "nginx:1.27-alpine"
    assert _prop({"properties": stored_b.properties}, "hm.docker.image")["value"] == "redis:7"
