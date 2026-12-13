"""Read reachable IPv4 neighbors from the local Linux cache without sending packets."""

import asyncio
import json
import re
import sys
from contextlib import suppress
from ipaddress import IPv4Address

from app.services.mac_utils import normalize_mac

_TIMEOUT_SECONDS = 0.5
_MAC = re.compile(r"(?:[0-9a-f]{2}:){5}[0-9a-f]{2}")


def device_mac(mac: str | None) -> str | None:
    """Canonical unicast MAC suitable for matching an inventory row."""
    value = normalize_mac(mac) if isinstance(mac, str) else None
    if not value or not _MAC.fullmatch(value) or value == "00:00:00:00:00:00":
        return None
    return None if int(value[:2], 16) & 1 else value


def device_ip(address: str | None) -> IPv4Address | None:
    if not isinstance(address, str):
        return None
    try:
        ip = IPv4Address(address.strip())
    except ValueError:
        return None
    if ip.packed[0] == 0 or ip.is_loopback or ip.is_multicast or ip.is_reserved:
        return None
    return ip


async def _reachable_entries(*filters: str) -> list[tuple[str, str]]:
    if sys.platform != "linux":
        return []
    try:
        proc = await asyncio.create_subprocess_exec(
            "ip", "-j", "-4", "neigh", "show", *filters,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
        )
    except (OSError, NotImplementedError):
        return []

    try:
        stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=_TIMEOUT_SECONDS)
    except asyncio.TimeoutError:
        return []
    finally:
        if proc.returncode is None:
            with suppress(ProcessLookupError):
                proc.kill()
            await proc.communicate()

    if proc.returncode != 0:
        return []
    try:
        entries = json.loads(stdout)
    except ValueError:
        return []
    if not isinstance(entries, list):
        return []

    result = []
    for entry in entries:
        if not isinstance(entry, dict) or entry.get("state") not in ("REACHABLE", ["REACHABLE"]):
            continue
        mac = device_mac(entry.get("lladdr"))
        ip = device_ip(entry.get("dst"))
        if mac and ip:
            result.append((mac, str(ip)))
    return result


async def arp_reachable(address: str, mac: str | None) -> bool:
    """Only credit the requested IP and its registered MAC after a missed Ping."""
    ip = device_ip(address)
    expected = device_mac(mac)
    if not ip or not expected:
        return False
    return (expected, str(ip)) in await _reachable_entries("to", f"{ip}/32")


async def known_addresses(macs: set[str]) -> dict[str, str]:
    """Return only unambiguous, reachable bindings for already managed devices."""
    if not macs:
        return {}
    addresses: dict[str, set[str]] = {}
    owners: dict[str, set[str]] = {}
    for mac, ip in await _reachable_entries("nud", "reachable"):
        owners.setdefault(ip, set()).add(mac)
        if mac in macs:
            addresses.setdefault(mac, set()).add(ip)
    matches = {}
    for mac, ips in addresses.items():
        if len(ips) == 1:
            (address,) = ips
            if len(owners[address]) == 1:
                matches[mac] = address
    return matches
