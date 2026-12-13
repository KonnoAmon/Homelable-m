"""Read-only self-hosted Docker data source.

Fetches the Docker Engine container list and reduces it to the redacted
manifest the canvas already understands (``ContainerManifest``): identity,
name, image, state, published ports and the two Compose labels. Environment
variables, mounts, networks and every other field are dropped.

The endpoint URL is administrator configuration (``DOCKER_SOURCES``); the
browser never supplies one. Requests are plain GETs, never follow redirects
and ignore proxy environment variables. Nothing here creates, starts or stops
a container, and errors are generic - never a credential or upstream body.
"""

from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlsplit

import httpx

_CONNECT_TIMEOUT = 5.0
_READ_TIMEOUT = 15.0

_SOURCE_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,63}")
_VERSION_PATH_RE = re.compile(r"/v1\.\d{1,3}")

_COMPOSE_PROJECT = "com.docker.compose.project"
_COMPOSE_SERVICE = "com.docker.compose.service"

_INVALID_RESPONSE = "Docker source returned an invalid response"
_UNAVAILABLE = "Docker source is unavailable"


class DockerSourceError(Exception):
    """The configured Docker source did not produce a usable manifest."""


def valid_docker_source(source: str, base_url: str) -> bool:
    """Whether ``source`` is a safe key and ``base_url`` a supported endpoint.

    Keys are ASCII letters/digits, then letters/digits/``_``/``-``/``.`` up to
    64 chars. Endpoints are ``http(s)`` with a host, no credentials, query or
    fragment, and at most a Docker API version suffix such as ``/v1.47``.
    """
    if not isinstance(source, str) or not isinstance(base_url, str):
        return False
    if _SOURCE_RE.fullmatch(source) is None:
        return False
    if not base_url or base_url != base_url.strip():
        return False
    if any(char.isspace() or ord(char) < 32 for char in base_url):
        return False
    if "?" in base_url or "#" in base_url:
        return False
    try:
        parts = urlsplit(base_url)
        port = parts.port
    except ValueError:
        return False
    if parts.scheme not in ("http", "https") or not parts.hostname:
        return False
    if parts.username is not None or parts.password is not None:
        return False
    if port == 0:
        return False
    return parts.path == "" or _VERSION_PATH_RE.fullmatch(parts.path) is not None


def _client(transport: httpx.AsyncBaseTransport | None = None) -> httpx.AsyncClient:
    return httpx.AsyncClient(
        timeout=httpx.Timeout(_READ_TIMEOUT, connect=_CONNECT_TIMEOUT),
        follow_redirects=False,
        trust_env=False,
        transport=transport,
    )


def _is_port_number(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and 0 < value <= 65535


def _port_mapping(raw: Any) -> str:
    if not isinstance(raw, dict):
        raise DockerSourceError(_INVALID_RESPONSE)
    private = raw.get("PrivatePort")
    protocol = raw.get("Type")
    if not _is_port_number(private):
        raise DockerSourceError(_INVALID_RESPONSE)
    if not isinstance(protocol, str) or not protocol.strip():
        raise DockerSourceError(_INVALID_RESPONSE)
    protocol = protocol.strip()
    public = raw.get("PublicPort")
    if public is None:
        return f"{private}/{protocol}"
    if not _is_port_number(public):
        raise DockerSourceError(_INVALID_RESPONSE)
    return f"{public}:{private}/{protocol}"


def _parse_ports(raw: Any) -> list[str]:
    """Port mappings such as ``8080:80/tcp`` or ``53/udp``, deduplicated.

    Docker lists one entry per bound IP, so the same mapping often appears for
    both ``0.0.0.0`` and ``::``; the IP is not part of the manifest.
    """
    if raw is None:
        return []
    if not isinstance(raw, list):
        raise DockerSourceError(_INVALID_RESPONSE)
    ports: list[str] = []
    seen: set[str] = set()
    for entry in raw:
        mapping = _port_mapping(entry)
        if mapping not in seen:
            seen.add(mapping)
            ports.append(mapping)
    return ports


def _parse_labels(raw: Any) -> dict[str, str]:
    if raw is None:
        return {}
    if not isinstance(raw, dict):
        raise DockerSourceError(_INVALID_RESPONSE)
    labels: dict[str, str] = {}
    for key, field in ((_COMPOSE_PROJECT, "composeProject"), (_COMPOSE_SERVICE, "composeService")):
        value = raw.get(key)
        if value is None:
            continue
        if not isinstance(value, str):
            raise DockerSourceError(_INVALID_RESPONSE)
        value = value.strip()
        if value:
            labels[field] = value
    return labels


def _required_string(raw: dict[str, Any], key: str) -> str:
    value = raw.get(key)
    if not isinstance(value, str) or not value.strip():
        raise DockerSourceError(_INVALID_RESPONSE)
    return value


def _parse_container(raw: Any) -> dict[str, Any]:
    """One whitelisted manifest entry. Any bad row aborts the whole batch."""
    if not isinstance(raw, dict):
        raise DockerSourceError(_INVALID_RESPONSE)

    identifier = _required_string(raw, "Id")
    image = _required_string(raw, "Image")
    state = _required_string(raw, "State")

    names = raw.get("Names")
    if not isinstance(names, list) or not names or not isinstance(names[0], str):
        raise DockerSourceError(_INVALID_RESPONSE)
    name = names[0].removeprefix("/")
    if not name.strip():
        raise DockerSourceError(_INVALID_RESPONSE)

    container: dict[str, Any] = {
        "id": identifier,
        "name": name,
        "image": image,
        "state": state,
        "ports": _parse_ports(raw.get("Ports")),
    }
    container.update(_parse_labels(raw.get("Labels")))
    return container


async def fetch_docker_manifest(source: str, base_url: str) -> dict[str, Any]:
    """GET ``<base_url>/containers/json?all=1`` and return a redacted manifest.

    Raises:
        DockerSourceError: invalid configuration, transport failure, a
            non-2xx response (redirects included), or a malformed payload.
    """
    if not valid_docker_source(source, base_url):
        raise DockerSourceError("Docker source is not configured correctly")

    try:
        async with _client() as client:
            response = await client.get(f"{base_url}/containers/json", params={"all": 1})
    except httpx.HTTPError as exc:
        raise DockerSourceError(_UNAVAILABLE) from exc

    if not response.is_success:
        raise DockerSourceError(_UNAVAILABLE)

    try:
        payload = response.json()
    except ValueError as exc:
        raise DockerSourceError(_INVALID_RESPONSE) from exc
    if not isinstance(payload, list):
        raise DockerSourceError(_INVALID_RESPONSE)

    return {"source": source, "containers": [_parse_container(item) for item in payload]}
