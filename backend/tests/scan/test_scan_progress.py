"""Scan run lifecycle: mocked discovery, progress snapshots and timeout isolation.

No real network, nmap or mDNS call happens: the three scanner entry points are
patched, and a synchronous ``threading.Event`` holds one simulated host so the
run can be observed through the API while it is still scanning.
"""
import asyncio
import threading
import uuid
from datetime import datetime
from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import InventoryDevice, ScanRun
from app.services.scan_progress import live_scans
from app.services.scanner import DeepScanOptions, run_scan

HOST_TIMEOUT = 300


def _host(ip: str, hostname: str | None = None, ports: list[dict] | None = None) -> dict:
    """The dict shape produced by ``_ping_sweep``; nmap fills ``open_ports``."""
    return {
        "ip": ip,
        "mac": None,
        "hostname": hostname or f"host-{ip.replace('.', '-')}",
        "os": None,
        "open_ports": ports or [],
    }


@pytest.mark.asyncio
async def test_multi_range_done_progress_includes_timeouts_and_keeps_manual_data(
    db_session: AsyncSession,
):
    """A timed-out host does not abort the run or the next range.

    The final progress counts every discovered host, the timed-out addresses are
    listed across ranges, and an inventory row that existed before the scan keeps
    its hand-entered facts and services.
    """
    range_a, range_b = "10.10.0.0/30", "10.10.1.0/30"
    timeout_a, timeout_b = "10.10.0.2", "10.10.1.2"
    hosts_by_range = {
        range_a: {
            "10.10.0.1": _host("10.10.0.1", "normal-a"),
            timeout_a: _host(timeout_a, "timeout-a"),
        },
        range_b: {
            "10.10.1.1": _host("10.10.1.1", "normal-b"),
            timeout_b: _host(timeout_b, "timeout-b"),
        },
    }

    manual_services = [{"port": 8080, "name": "http", "source": "manual"}]
    manual = InventoryDevice(
        id=str(uuid.uuid4()),
        ip=timeout_a,
        mac="00:11:22:33:44:55",
        hostname="hand-made",
        os="Linux",
        services=manual_services,
        suggested_type="generic",
        status="approved",
        discovery_source="manual",
        discovery_sources=["manual"],
        label="Hand added",
        notes="keep me",
    )
    run_id = str(uuid.uuid4())
    db_session.add_all([
        manual,
        ScanRun(id=run_id, status="running", ranges=[range_a, range_b]),
    ])
    await db_session.commit()

    async def fake_ping(target: str, *args, **kwargs):
        return hosts_by_range[target]

    def fake_nmap(host: dict, *args, **kwargs):
        assert kwargs["deadline"] > 0
        if host["ip"] in {timeout_a, timeout_b}:
            raise TimeoutError(f"{host['ip']} did not answer in time")
        return host

    with (
        patch("app.services.scanner._ping_sweep", side_effect=fake_ping),
        patch("app.services.scanner._mdns_discover", return_value=[]),
        patch("app.services.scanner._nmap_scan_single", side_effect=fake_nmap),
    ):
        await run_scan(
            [range_a, range_b],
            db_session,
            run_id,
            deep_scan=DeepScanOptions(host_timeout_seconds=HOST_TIMEOUT),
        )

    run = await db_session.get(ScanRun, run_id)
    assert run is not None
    assert run.status == "done"
    progress = run.progress or {}
    assert progress["stage"] == "done"
    # Both timed-out hosts are counted as processed, not as unfinished work.
    assert progress["completed"] == progress["total"] == 4
    assert set(progress["timed_out"]) == {timeout_a, timeout_b}
    assert progress["active"] == []
    assert progress["detail_count"] == 4
    results = {row["ip"]: row for row in progress["details"]}
    assert results[timeout_a]["status"] == results[timeout_b]["status"] == "timeout"
    assert results[timeout_a]["label"] == "Hand added"
    assert results[timeout_b]["range"] == range_b
    assert results["10.10.0.1"]["status"] == "done"
    assert all(row["duration_ms"] >= 0 for row in results.values())

    # The timeout in range A did not stop range B from producing a device.
    normal_rows = (
        await db_session.execute(
            select(InventoryDevice).where(
                InventoryDevice.ip.in_(["10.10.0.1", "10.10.1.1"])
            )
        )
    ).scalars().all()
    assert {row.ip for row in normal_rows} == {"10.10.0.1", "10.10.1.1"}

    await db_session.refresh(manual)
    assert manual.status == "approved"
    assert manual.hostname == "hand-made"
    assert manual.label == "Hand added"
    assert manual.notes == "keep me"
    assert manual.services == manual_services


# --- per-run isolation -------------------------------------------------------


@pytest.mark.asyncio
async def test_progress_does_not_leak_between_runs(db_session: AsyncSession):
    """Timed-out IPs belong to one run; a later clean run starts from zero."""
    range_a, range_b = "192.0.2.0/30", "10.21.0.0/30"
    timeout_ip = "192.0.2.2"
    hosts_by_range = {
        range_a: {
            "192.0.2.1": _host("192.0.2.1", "first"),
            timeout_ip: _host(timeout_ip, "first-timeout"),
        },
        range_b: {"10.21.0.1": _host("10.21.0.1", "second")},
    }

    first_id, second_id = str(uuid.uuid4()), str(uuid.uuid4())
    db_session.add_all([
        ScanRun(id=first_id, status="running", ranges=[range_a]),
        ScanRun(id=second_id, status="running", ranges=[range_b]),
    ])
    await db_session.commit()

    async def fake_ping(target: str, *args, **kwargs):
        return hosts_by_range[target]

    def fake_nmap(host: dict, *args, **kwargs):
        if host["ip"] == timeout_ip:
            raise TimeoutError("simulated timeout")
        return host

    with (
        patch("app.services.scanner._ping_sweep", side_effect=fake_ping),
        patch("app.services.scanner._mdns_discover", return_value=[]),
        patch("app.services.scanner._nmap_scan_single", side_effect=fake_nmap),
    ):
        await run_scan(
            [range_a], db_session, first_id,
            deep_scan=DeepScanOptions(host_timeout_seconds=HOST_TIMEOUT),
        )
        await run_scan(
            [range_b], db_session, second_id,
            deep_scan=DeepScanOptions(host_timeout_seconds=HOST_TIMEOUT),
        )

    first = await db_session.get(ScanRun, first_id)
    second = await db_session.get(ScanRun, second_id)
    assert first is not None and second is not None
    assert first.status == second.status == "done"

    first_progress = first.progress or {}
    second_progress = second.progress or {}
    assert first_progress["completed"] == first_progress["total"] == 2
    assert first_progress["timed_out"] == [timeout_ip]
    assert second_progress["completed"] == second_progress["total"] == 1
    assert second_progress["timed_out"] == []
    assert second_progress["active"] == []
    assert second_progress["range"] == range_b


# --- live progress through the API ------------------------------------------


@pytest.mark.asyncio
async def test_runs_api_exposes_live_progress_while_a_host_is_scanning(
    client: AsyncClient, headers: dict, db_session: AsyncSession,
):
    """GET /scan/runs and /scan/runs/{id} show the in-flight host, then survive it."""
    cidr, blocked_ip = "10.30.0.0/30", "10.30.0.1"
    entered, release = threading.Event(), threading.Event()

    async def fake_ping(target: str, *args, **kwargs):
        return {blocked_ip: _host(blocked_ip, "blocked-device")}

    def fake_nmap(host: dict, *args, **kwargs):
        if host["ip"] == blocked_ip:
            entered.set()
            # Runs in a worker thread, so the event loop can serve the API.
            release.wait(10)
        return host

    run_id = str(uuid.uuid4())
    db_session.add(ScanRun(id=run_id, status="running", ranges=[cidr]))
    await db_session.commit()
    url = f"/api/v1/scan/runs/{run_id}"
    with (
        patch("app.services.scanner._ping_sweep", side_effect=fake_ping),
        patch("app.services.scanner._mdns_discover", return_value=[]),
        patch("app.services.scanner._nmap_scan_single", side_effect=fake_nmap),
    ):
        task = asyncio.create_task(run_scan([cidr], db_session, run_id))
        try:
            assert await asyncio.to_thread(entered.wait, 5)
            detail = await client.get(url, headers=headers)
            progress = detail.json()["progress"]
            assert progress["stage"] == "scanning"
            assert progress["range_index"] == 1 and progress["range"] == cidr
            assert progress["completed"] == 0 and progress["total"] == 1
            entry, = progress["active"]
            assert entry["ip"] == blocked_ip and entry["label"] == "blocked-device"
            datetime.fromisoformat(entry["started_at"].replace("Z", "+00:00"))
            listed = await client.get("/api/v1/scan/runs", headers=headers)
            assert progress.pop("details") == []
            assert listed.json()[0]["progress"] == progress
        finally:
            release.set()
            await asyncio.wait_for(task, 10)

    assert run_id not in live_scans
    db_session.expire_all()
    finished = (await client.get(url, headers=headers)).json()
    assert finished["status"] == finished["progress"]["stage"] == "done"
    assert finished["progress"]["active"] == []
    assert finished["progress"]["completed"] == 1
    saved, = finished["progress"]["details"]
    assert saved["ip"] == blocked_ip and saved["status"] == "done"
    assert saved["label"] == "blocked-device"
    listed = (await client.get("/api/v1/scan/runs", headers=headers)).json()[0]
    assert listed["progress"]["detail_count"] == 1
    assert "details" not in listed["progress"]


# --- trigger validation ------------------------------------------------------


def _deep_scan_arg(mock: AsyncMock) -> DeepScanOptions:
    args, kwargs = mock.await_args
    return kwargs.get("deep_scan") or args[2]


@pytest.mark.asyncio
async def test_trigger_accepts_optional_host_timeout_10_to_3600(
    client: AsyncClient, headers: dict,
):
    """The API validates the timeout and passes it through without starting nmap."""
    with patch(
        "app.api.routes.scan._background_scan", new_callable=AsyncMock
    ) as background:
        default = await client.post("/api/v1/scan/trigger", headers=headers)
        assert default.status_code == 200
        assert _deep_scan_arg(background).host_timeout_seconds == HOST_TIMEOUT

        for value in (10, 3600):
            background.reset_mock()
            res = await client.post(
                "/api/v1/scan/trigger",
                headers=headers,
                json={"host_timeout_seconds": value},
            )
            assert res.status_code == 200
            assert _deep_scan_arg(background).host_timeout_seconds == value

        for value in (9, 3601):
            background.reset_mock()
            res = await client.post(
                "/api/v1/scan/trigger",
                headers=headers,
                json={"host_timeout_seconds": value},
            )
            assert res.status_code == 422
            background.assert_not_awaited()


def test_discovery_timeout_reaches_process_and_propagates():
    """Bound the child process itself even if its caller stops waiting."""
    import time

    from app.services import scanner

    with patch.object(scanner.nmap, "PortScanner") as factory:
        scan = factory.return_value.scan
        scan.side_effect = scanner.nmap.PortScannerTimeout("simulated timeout")
        with pytest.raises(TimeoutError):
            scanner._nmap_scan_single(_host("192.0.2.1"), deadline=time.monotonic() + 10)
        assert 0 < scan.call_args.kwargs["timeout"] <= 10


def test_details_preserve_each_range_and_cancelled_snapshot():
    from app.services.scan_progress import ScanProgress

    state = ScanProgress(2, HOST_TIMEOUT)
    ip = "192.0.2.1"
    state.begin_range("192.0.2.0/24")
    state.start(ip, "first")
    state.finish(ip, "failed")
    state.begin_range("192.0.2.0/28")
    state.start(ip, "second")
    cancelled = state.snapshot("cancelled")
    assert [(d["range"], d["status"], d["label"]) for d in cancelled["details"]] == [
        ("192.0.2.0/24", "failed", "first"),
        ("192.0.2.0/28", "cancelled", "second"),
    ]
    assert cancelled["detail_count"] == 2
    assert cancelled["active"] == []
    assert state.snapshot()["detail_count"] == 1
