"""Read a single IPv4 neighbor entry from the local Linux kernel cache."""

import asyncio
import json
import re
import sys
from contextlib import suppress
from ipaddress import IPv4Address

from app.services.mac_utils import normalize_mac

_TIMEOUT_SECONDS = 0.5
_MAC = re.compile(r"(?:[0-9a-f]{2}:){5}[0-9a-f]{2}")


async def arp_reachable(address: str, mac: str | None) -> bool:
    """Check whether the cache has a reachable entry for the device's IP and MAC."""
    if sys.platform != "linux" or not isinstance(address, str) or not isinstance(mac, str):
        return False
    try:
        ip = IPv4Address(address)
    except ValueError:
        return False
    if ip.packed[0] == 0 or ip.is_loopback or ip.is_multicast or ip.is_reserved:
        return False

    expected_mac = normalize_mac(mac)
    if not expected_mac or not _MAC.fullmatch(expected_mac) or expected_mac == "00:00:00:00:00:00":
        return False
    if int(expected_mac[:2], 16) & 1:
        return False

    destination = str(ip)
    command = ("ip", "-j", "-4", "neigh", "show", "to", f"{destination}/32")
    try:
        proc = await asyncio.create_subprocess_exec(
            *command,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
        )
    except (OSError, NotImplementedError):
        return False

    try:
        stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=_TIMEOUT_SECONDS)
    except asyncio.TimeoutError:
        return False
    finally:
        if proc.returncode is None:
            with suppress(ProcessLookupError):
                proc.kill()
            # Drain stdout as well as waiting for the child to exit.
            await proc.communicate()

    if proc.returncode != 0:
        return False
    try:
        entries = json.loads(stdout)
    except ValueError:
        return False
    if not isinstance(entries, list):
        return False

    for entry in entries:
        if not isinstance(entry, dict) or entry.get("dst") != destination:
            continue
        lladdr = entry.get("lladdr")
        if (
            entry.get("state") in ("REACHABLE", ["REACHABLE"])
            and isinstance(lladdr, str)
            and normalize_mac(lladdr) == expected_mac
        ):
            return True
    return False
