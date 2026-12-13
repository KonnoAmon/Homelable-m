import asyncio
import json
from unittest.mock import AsyncMock, Mock

import pytest

from app.services import arp_status

_ADDRESS = "192.0.2.10"
_MAC = "02:ab:34:56:78:9a"
_ENTRY = {"dst": _ADDRESS, "lladdr": _MAC, "state": ["REACHABLE"]}


@pytest.fixture(autouse=True)
def subprocess_mock(monkeypatch):
    proc = Mock(returncode=0, communicate=AsyncMock(return_value=(json.dumps([_ENTRY]).encode(), None)))
    spawn = AsyncMock(return_value=proc)
    monkeypatch.setattr(arp_status.sys, "platform", "linux")
    monkeypatch.setattr(arp_status.asyncio, "create_subprocess_exec", spawn)
    return spawn, proc


async def test_matches_normalized_mac_and_queries_only_the_requested_address(subprocess_mock):
    spawn, _ = subprocess_mock

    assert await arp_status.arp_reachable(_ADDRESS, "2-AB-34-56-78-9A") is True

    spawn.assert_awaited_once_with(
        "ip",
        "-j",
        "-4",
        "neigh",
        "show",
        "to",
        f"{_ADDRESS}/32",
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
    )


@pytest.mark.parametrize(
    "address, mac",
    [
        ("192.0.2.0/24", _MAC),
        ("device.local", _MAC),
        ("::1", _MAC),
        ("0.0.0.0", _MAC),
        ("127.0.0.1", _MAC),
        ("224.0.0.1", _MAC),
        ("255.255.255.255", _MAC),
        (_ADDRESS, None),
        (_ADDRESS, "invalid"),
        (_ADDRESS, "00:00:00:00:00:00"),
        (_ADDRESS, "01:00:5e:00:00:01"),
    ],
)
async def test_invalid_input_skips_subprocess(subprocess_mock, address, mac):
    spawn, _ = subprocess_mock

    assert await arp_status.arp_reachable(address, mac) is False

    spawn.assert_not_awaited()


async def test_unsupported_platform_skips_subprocess(monkeypatch, subprocess_mock):
    spawn, _ = subprocess_mock
    monkeypatch.setattr(arp_status.sys, "platform", "darwin")

    assert await arp_status.arp_reachable(_ADDRESS, _MAC) is False

    spawn.assert_not_awaited()


@pytest.mark.parametrize(
    "entries",
    [
        [],
        [{**_ENTRY, "dst": "192.0.2.11"}],
        [{**_ENTRY, "lladdr": "02:ab:34:56:78:ff"}],
        [{**_ENTRY, "lladdr": "01:00:5e:00:00:01"}],
        [{"dst": _ADDRESS, "state": ["REACHABLE"]}],
        [{"dst": _ADDRESS, "lladdr": _MAC}],
        *[[{**_ENTRY, "state": [state]}] for state in ("STALE", "PERMANENT", "FAILED", "INCOMPLETE")],
    ],
)
async def test_ignores_nonmatching_entries(subprocess_mock, entries):
    _, proc = subprocess_mock
    proc.communicate.return_value = (json.dumps(entries).encode(), None)

    assert await arp_status.arp_reachable(_ADDRESS, _MAC) is False


async def test_missing_ip_tool(subprocess_mock):
    spawn, _ = subprocess_mock
    spawn.side_effect = FileNotFoundError

    assert await arp_status.arp_reachable(_ADDRESS, _MAC) is False


@pytest.mark.parametrize("returncode, output", [(1, json.dumps([_ENTRY]).encode()), (0, b"invalid JSON")])
async def test_failed_command_or_invalid_output(subprocess_mock, returncode, output):
    _, proc = subprocess_mock
    proc.returncode = returncode
    proc.communicate.return_value = (output, None)

    assert await arp_status.arp_reachable(_ADDRESS, _MAC) is False


async def test_timeout_kills_and_reaps_process(monkeypatch, subprocess_mock):
    _, proc = subprocess_mock
    proc.returncode = None
    monkeypatch.setattr(arp_status, "_TIMEOUT_SECONDS", 0)

    async def reap():
        proc.kill.assert_called_once_with()
        proc.returncode = -9
        return b"", None

    proc.communicate.side_effect = reap

    assert await arp_status.arp_reachable(_ADDRESS, _MAC) is False

    proc.communicate.assert_awaited_once()
    assert proc.returncode == -9
