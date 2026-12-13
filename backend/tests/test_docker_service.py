"""Unit tests for the read-only Docker source service.

Every HTTP call is answered by an in-process ``httpx.MockTransport``; no test
opens a socket, and any test that could would fail on the assertion that the
handler was never called.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

import httpx
import pytest

from app.services import docker_service as svc

BASE = "http://docker-proxy:2375"
CONTAINER_ID = "a" * 64


def _raw(**overrides: Any) -> dict[str, Any]:
    raw: dict[str, Any] = {
        "Id": CONTAINER_ID,
        "Names": ["/web"],
        "Image": "nginx:alpine",
        "State": "running",
        "Ports": [
            {"IP": "0.0.0.0", "PrivatePort": 80, "PublicPort": 8080, "Type": "tcp"},
            {"IP": "::", "PrivatePort": 80, "PublicPort": 8080, "Type": "tcp"},
            {"PrivatePort": 53, "Type": "udp"},
        ],
        "Labels": {
            "com.docker.compose.project": "media",
            "com.docker.compose.service": "web",
        },
        "Command": "nginx -g 'daemon off;'",
        "Mounts": [{"Source": "/srv/secret", "Destination": "/data"}],
        "Env": ["PASSWORD=hunter2"],
        "NetworkSettings": {"Networks": {"bridge": {"IPAddress": "172.17.0.2"}}},
    }
    raw.update(overrides)
    return raw


def _without(key: str) -> dict[str, Any]:
    raw = _raw()
    del raw[key]
    return raw


def _mock(
    monkeypatch: pytest.MonkeyPatch,
    handler: Callable[[httpx.Request], httpx.Response],
) -> list[httpx.Request]:
    seen: list[httpx.Request] = []

    def wrapped(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return handler(request)

    def fake_client(transport: httpx.AsyncBaseTransport | None = None) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            timeout=httpx.Timeout(5.0),
            follow_redirects=False,
            trust_env=False,
            transport=httpx.MockTransport(wrapped),
        )

    monkeypatch.setattr(svc, "_client", fake_client)
    return seen


def _respond(payload: Any, status: int = 200) -> Callable[[httpx.Request], httpx.Response]:
    return lambda request: httpx.Response(status, json=payload)


@pytest.mark.parametrize(
    ("source", "base_url"),
    [
        ("lab", "http://docker-proxy:2375"),
        ("Lab_1-x.y", "https://docker.example:2376/v1.47"),
        ("a" * 64, "http://[::1]:2375/v1.1"),
    ],
)
def test_valid_docker_source_accepts_safe_configuration(source: str, base_url: str) -> None:
    assert svc.valid_docker_source(source, base_url) is True


@pytest.mark.parametrize(
    ("source", "base_url"),
    [
        ("", BASE),
        ("-lab", BASE),
        ("_lab", BASE),
        (".lab", BASE),
        ("lab key", BASE),
        ("lab/key", BASE),
        ("lab\r\nX", BASE),
        ("a" * 65, BASE),
        ("lab", "ftp://docker-proxy:2375"),
        ("lab", "docker-proxy:2375"),
        ("lab", "http://:2375"),
        ("lab", "http://docker-proxy:0"),
        ("lab", "http://docker-proxy:notaport"),
        ("lab", "http://user:pass@docker-proxy:2375"),
        ("lab", "http://docker-proxy:2375?all=1"),
        ("lab", "http://docker-proxy:2375#fragment"),
        ("lab", "http://docker-proxy:2375/api"),
        ("lab", "http://docker-proxy:2375/v1"),
        ("lab", "http://docker-proxy:2375/v1.47/"),
        ("lab", "http://docker-proxy:2375/"),
        ("lab", " http://docker-proxy:2375"),
        ("lab", "http://docker-proxy:2375/v1.47\n"),
    ],
)
def test_valid_docker_source_rejects_unsafe_configuration(source: str, base_url: str) -> None:
    assert svc.valid_docker_source(source, base_url) is False


async def test_client_never_follows_redirects_or_uses_proxy_environment() -> None:
    async with svc._client() as client:
        assert client.follow_redirects is False
        assert client.trust_env is False
        assert client.timeout.connect == svc._CONNECT_TIMEOUT
        assert client.timeout.read == svc._READ_TIMEOUT


async def test_fetch_returns_only_the_redacted_manifest(monkeypatch: pytest.MonkeyPatch) -> None:
    seen = _mock(monkeypatch, _respond([_raw()]))

    manifest = await svc.fetch_docker_manifest("lab", f"{BASE}/v1.47")

    assert manifest == {
        "source": "lab",
        "containers": [
            {
                "id": CONTAINER_ID,
                "name": "web",
                "image": "nginx:alpine",
                "state": "running",
                "ports": ["8080:80/tcp", "53/udp"],
                "composeProject": "media",
                "composeService": "web",
            }
        ],
    }
    assert "/srv/secret" not in str(manifest)
    assert "hunter2" not in str(manifest)
    assert "172.17.0.2" not in str(manifest)

    request = seen[0]
    assert request.method == "GET"
    assert str(request.url) == f"{BASE}/v1.47/containers/json?all=1"
    assert request.url.params["all"] == "1"
    assert "authorization" not in request.headers
    assert "cookie" not in request.headers


async def test_fetch_without_a_version_suffix(monkeypatch: pytest.MonkeyPatch) -> None:
    seen = _mock(monkeypatch, _respond([]))
    await svc.fetch_docker_manifest("lab", BASE)
    assert str(seen[0].url) == f"{BASE}/containers/json?all=1"


async def test_empty_list_is_a_valid_empty_manifest(monkeypatch: pytest.MonkeyPatch) -> None:
    _mock(monkeypatch, _respond([]))
    assert await svc.fetch_docker_manifest("lab", BASE) == {"source": "lab", "containers": []}


async def test_ports_and_labels_are_optional(monkeypatch: pytest.MonkeyPatch) -> None:
    no_ports = _without("Ports")
    del no_ports["Labels"]
    _mock(monkeypatch, _respond([no_ports, _raw(Ports=None, Labels=None)]))

    manifest = await svc.fetch_docker_manifest("lab", BASE)

    for container in manifest["containers"]:
        assert container["ports"] == []
        assert "composeProject" not in container
        assert "composeService" not in container


async def test_unpublished_ports_and_compose_extras(monkeypatch: pytest.MonkeyPatch) -> None:
    raw = _raw(
        Ports=[{"PrivatePort": 5432, "Type": "tcp"}],
        Labels={
            "com.docker.compose.project": " media ",
            "com.docker.compose.service": "db",
            "com.docker.compose.project.working_dir": "/srv/secret",
            "other": "value",
        },
    )
    _mock(monkeypatch, _respond([raw]))

    container = (await svc.fetch_docker_manifest("lab", BASE))["containers"][0]

    assert container["ports"] == ["5432/tcp"]
    assert container["composeProject"] == "media"
    assert container["composeService"] == "db"
    assert set(container) == {"id", "name", "image", "state", "ports", "composeProject", "composeService"}


BAD_ROWS: list[Any] = [
    "not an object",
    {},
    _without("Id"),
    _raw(Id=""),
    _without("Names"),
    _raw(Names=[]),
    _raw(Names=[1]),
    _raw(Names=["/"]),
    _without("Image"),
    _raw(Image=""),
    _without("State"),
    _raw(State=0),
    _raw(Ports="8080:80/tcp"),
    _raw(Ports=[{"PrivatePort": 80, "Type": "tcp", "PublicPort": "8080"}]),
    _raw(Ports=[{"PrivatePort": 80, "Type": "tcp", "PublicPort": 0}]),
    _raw(Ports=[{"PrivatePort": 80, "Type": "tcp", "PublicPort": 65536}]),
    _raw(Ports=[{"PrivatePort": True, "Type": "tcp"}]),
    _raw(Ports=[{"PrivatePort": 80}]),
    _raw(Ports=[{"Type": "tcp"}]),
    _raw(Ports=["80/tcp"]),
    _raw(Labels="media"),
    _raw(Labels={"com.docker.compose.project": 7}),
]


@pytest.mark.parametrize("bad_row", BAD_ROWS)
async def test_any_bad_row_rejects_the_whole_batch(
    monkeypatch: pytest.MonkeyPatch, bad_row: Any
) -> None:
    _mock(monkeypatch, _respond([_raw(), bad_row]))

    with pytest.raises(svc.DockerSourceError):
        await svc.fetch_docker_manifest("lab", BASE)


@pytest.mark.parametrize("status", [302, 401, 404, 500])
async def test_http_errors_are_generic_and_redirects_are_not_followed(
    monkeypatch: pytest.MonkeyPatch, status: int
) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            status,
            json={"message": "upstream body secret"},
            headers={"location": "http://elsewhere.invalid/containers/json"},
        )

    seen = _mock(monkeypatch, handler)

    with pytest.raises(svc.DockerSourceError) as info:
        await svc.fetch_docker_manifest("lab", BASE)

    message = str(info.value)
    assert "secret" not in message
    assert "elsewhere" not in message
    assert BASE not in message
    # A redirect response is rejected on the spot, never followed.
    assert len(seen) == 1


@pytest.mark.parametrize(
    "error",
    [
        httpx.ConnectError("connection refused by secret-host"),
        httpx.ReadTimeout("timed out at secret-host"),
    ],
)
async def test_network_errors_are_generic(
    monkeypatch: pytest.MonkeyPatch, error: httpx.HTTPError
) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise error

    _mock(monkeypatch, handler)

    with pytest.raises(svc.DockerSourceError) as info:
        await svc.fetch_docker_manifest("lab", BASE)

    assert "secret" not in str(info.value)
    assert BASE not in str(info.value)


@pytest.mark.parametrize(
    "body",
    [
        "<html>upstream secret</html>",
        '{"containers": []}',
        '"a string"',
    ],
)
async def test_malformed_payloads_are_rejected_without_echoing_them(
    monkeypatch: pytest.MonkeyPatch, body: str
) -> None:
    _mock(monkeypatch, lambda request: httpx.Response(200, text=body))

    with pytest.raises(svc.DockerSourceError) as info:
        await svc.fetch_docker_manifest("lab", BASE)

    assert "secret" not in str(info.value)


async def test_invalid_configuration_never_opens_a_connection(monkeypatch: pytest.MonkeyPatch) -> None:
    seen = _mock(monkeypatch, _respond([]))

    with pytest.raises(svc.DockerSourceError):
        await svc.fetch_docker_manifest("lab", f"{BASE}/api")

    assert seen == []
