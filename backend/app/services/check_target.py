"""Update the IPv4 host in a status-check target."""

import re
from ipaddress import IPv4Address

_TARGET = re.compile(
    r"(?P<scheme>https?://)?(?P<host>[0-9.]+)(?::(?P<port>[0-9]+))?"
    r"(?P<suffix>(?:[/?][^#]*)?(?:#[^#]*)?)",
    re.IGNORECASE,
)
_INVALID_URL_CHAR = re.compile(r'[\s\x00-\x1f\x7f<>"\\^`{|}]|%(?![0-9a-fA-F]{2})')


def retarget_check(target: str | None, old_ip: str, new_ip: str) -> str | None:
    """Replace an exact IPv4 host match while preserving the surrounding text."""
    if not target:
        return target

    match = _TARGET.fullmatch(target)
    if not match or match["host"] != old_ip:
        return target

    try:
        if str(IPv4Address(old_ip)) != old_ip or str(IPv4Address(new_ip)) != new_ip:
            return target
    except ValueError:
        return target

    if match["suffix"] and (not match["scheme"] or _INVALID_URL_CHAR.search(match["suffix"])):
        return target
    if match["port"]:
        port = match["port"].lstrip("0")
        if not port or len(port) > 5 or int(port) > 65535:
            return target

    start, end = match.span("host")
    return target[:start] + new_ip + target[end:]
