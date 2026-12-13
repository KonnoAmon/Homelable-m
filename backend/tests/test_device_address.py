from unittest.mock import AsyncMock, patch

import pytest

from app.core.config import settings
from app.db.models import InventoryDevice, Node
from app.services.arp_status import known_addresses
from app.services.device_address import sync_known_leases
from app.services.inventory_sync import ip_tokens
from app.services.scanner import DeepScanOptions, process_host

MAC = "02:00:00:00:00:08"
OLD = "192.0.2.8"
NEW = "192.0.2.35"


@pytest.fixture(autouse=True)
def managed_network(monkeypatch):
    monkeypatch.setattr(settings, "scanner_ranges", ["192.0.2.0/24", "198.51.100.0/24"])


async def test_passive_lookup_rejects_shared_and_ambiguous_bindings():
    second = "02:00:00:00:00:09"
    unrelated = "02:00:00:00:00:10"
    entries = [(MAC, OLD), (MAC, NEW), (second, "192.0.2.4"), (unrelated, "192.0.2.4")]
    with patch("app.services.arp_status._reachable_entries", return_value=entries):
        assert await known_addresses({MAC, second}) == {}
    with patch("app.services.arp_status._reachable_entries", return_value=[(MAC, NEW), (second, OLD)]):
        assert await known_addresses({MAC}) == {MAC: NEW}


async def test_new_lease_is_saved_and_applied_to_linked_canvas(db_session, client, headers):
    d = InventoryDevice(
        id="d",
        ip=OLD,
        mac="2:0:0:0:0:8",
        status="approved",
        label="Storage",
        check_method="tcp",
        check_target=f"{OLD}:5001",
    )
    db_session.add(d)
    db_session.add(Node(id="box", label="Storage", type="nas", pos_x=70, pos_y=90, device_id=d.id))
    await db_session.commit()
    with (
        patch("app.services.device_address.known_addresses", return_value={MAC: NEW}),
        patch("app.services.device_address.broadcast_device_address", new_callable=AsyncMock) as broadcast,
    ):
        await sync_known_leases(db_session, [d])
        await sync_known_leases(db_session, [d])
    broadcast.assert_awaited_once_with(d.id, NEW, f"{NEW}:5001")
    view = (await client.get("/api/v1/nodes", headers=headers)).json()
    assert len(view) == 1
    assert (view[0]["device_id"], view[0]["ip"], view[0]["check_target"]) == ("d", NEW, f"{NEW}:5001")
    assert (view[0]["pos_x"], view[0]["pos_y"], view[0]["label"]) == (70, 90, "Storage")


@pytest.mark.parametrize("conflict", ["occupied", "duplicate", "other LAN", "multi", "hidden"])
async def test_ambiguous_or_unmanaged_change_stays_put(db_session, conflict):
    ip = OLD + "，192.0.2.5" if conflict == "multi" else OLD
    d = InventoryDevice(id="d", ip=ip, mac=MAC, status="hidden" if conflict == "hidden" else "approved")
    db_session.add(d)
    if conflict == "occupied":
        db_session.add(InventoryDevice(id="d2", ip=NEW, mac="02:00:00:00:00:09", status="hidden"))
    if conflict == "duplicate":
        db_session.add(InventoryDevice(id="d2", ip="192.0.2.3", mac=MAC, status="pending"))
    await db_session.commit()
    address = "198.51.100.8" if conflict == "other LAN" else NEW
    with (
        patch("app.services.device_address.known_addresses", return_value={MAC: address}),
        patch("app.services.device_address.broadcast_device_address", new_callable=AsyncMock) as broadcast,
    ):
        await sync_known_leases(db_session, [d])
    assert d.ip == ip
    broadcast.assert_not_awaited()


async def test_discovery_updates_target_only_on_positive_unique_match(db_session):
    d = InventoryDevice(
        id="d", ip=OLD, mac="2:0:0:0:0:8", status="approved", check_method="http", check_target=f"http://{OLD}:8080/health"
    )
    db_session.add(d)
    await db_session.commit()
    host = {"ip": NEW, "mac": MAC, "open_ports": []}
    with patch("app.services.scanner.broadcast_device_address", new_callable=AsyncMock) as broadcast:
        for flag in ("_cache_only", "_timed_out", "_ambiguous_mac"):
            await process_host(db_session, {**host, flag: True}, hidden_ips=set(), deep_scan=DeepScanOptions())
            assert d.ip == OLD
        await process_host(db_session, host, hidden_ips=set(), deep_scan=DeepScanOptions())
    assert d.ip == NEW
    broadcast.assert_awaited_once_with("d", NEW, f"http://{NEW}:8080/health")


async def test_inventory_ip_patch_follows_literal_but_respects_new_custom_target(db_session, client, headers):
    d = InventoryDevice(id="d", ip=OLD, mac=MAC, status="approved", check_method="tcp", check_target=f"{OLD}:443")
    db_session.add(d)
    await db_session.commit()
    path = "/api/v1/scan/pending/d"
    res = await client.patch(path, json={"ip": NEW}, headers=headers)
    assert res.json()["check_target"] == f"{NEW}:443"
    res = await client.patch(path, json={"ip": OLD, "check_target": "storage.local:443"}, headers=headers)
    assert res.json()["check_target"] == "storage.local:443"
    assert ip_tokens(f"{OLD}，{NEW}") == [OLD, NEW]
