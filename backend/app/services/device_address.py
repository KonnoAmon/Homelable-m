"""Reconcile observed IPv4 leases with registered device identities."""

from ipaddress import IPv4Address, ip_network

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.models import InventoryDevice
from app.services.arp_status import device_ip, device_mac, known_addresses
from app.services.check_target import retarget_check
from app.services.inventory_sync import ip_tokens
from app.services.status_broadcast import broadcast_device_address


def _same_lan(old: IPv4Address, new: IPv4Address) -> bool:
    # A gateway can advertise the same MAC on several managed subnets.
    for cidr in settings.scanner_ranges:
        try:
            net = ip_network(cidr, strict=False)
        except ValueError:
            continue
        if old in net and new in net and new not in (net.network_address, net.broadcast_address):
            return True
    return False


async def update_lease(db: AsyncSession, device: InventoryDevice, mac: str, address: str) -> bool:
    """Stage a move only for a single, unambiguous IPv4 lease. Caller commits."""
    old, new = device_ip(device.ip), device_ip(address)
    if not old or not new or old == new or device.status == "hidden":
        return False
    if not mac or device_mac(device.mac) != mac or not _same_lan(old, new):
        return False
    # Include pending, unmonitored and hidden rows. Never take their addresses.
    others = await db.execute(
        select(InventoryDevice.ip, InventoryDevice.mac).where(InventoryDevice.id != device.id)
    )
    if any(device_mac(other_mac) == mac or str(new) in ip_tokens(ips) for ips, other_mac in others):
        return False

    device.ip = str(new)
    device.check_target = retarget_check(device.check_target, str(old), str(new))
    return True


async def sync_known_leases(db: AsyncSession, devices: list[InventoryDevice]) -> None:
    """One passive lookup per cycle, before checks choose their targets."""
    managed = [(d, mac) for d in devices if device_ip(d.ip) and (mac := device_mac(d.mac))]
    observed = await known_addresses({mac for _, mac in managed})
    changes = []
    for device, mac in managed:
        address = observed.get(mac)
        if address and address != device.ip and await update_lease(db, device, mac, address):
            changes.append((device.id, address, device.check_target))
    if changes:
        await db.commit()
        for device_id, ip, target in changes:
            await broadcast_device_address(device_id, ip, target)
