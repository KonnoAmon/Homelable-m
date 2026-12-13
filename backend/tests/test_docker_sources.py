"""API and auth tests for /api/v1/docker/* (read-only Docker sources).

Upstream access is always mocked: these tests only exercise the in-memory ASGI
app, never a real Docker host.
"""

from __future__ import annotations

from unittest.mock import AsyncMock

import pytest
from httpx import AsyncClient

from app.api.routes import docker as docker_routes
from app.core.config import settings

MANIFEST = {
    "source": "lab",
    "containers": [
        {
            "id": "0123456789abcdef",
            "name": "web",
            "image": "nginx:alpine",
            "state": "running",
            "ports": ["8080:80/tcp"],
        }
    ],
}


@pytest.fixture(autouse=True)
def _clean_docker_sources():
    """Start with no configured sources, whatever the developer's .env holds."""
    saved = settings.docker_sources
    settings.docker_sources = {}
    yield
    settings.docker_sources = saved


@pytest.mark.asyncio
async def test_sources_and_manifest_require_auth(client: AsyncClient) -> None:
    assert (await client.get("/api/v1/docker/sources")).status_code == 401
    assert (
        await client.get("/api/v1/docker/sources/lab/manifest")
    ).status_code == 401


@pytest.mark.asyncio
async def test_empty_config_lists_no_sources(client: AsyncClient, headers: dict) -> None:
    res = await client.get("/api/v1/docker/sources", headers=headers)
    assert res.status_code == 200
    assert res.json() == {"sources": []}


@pytest.mark.asyncio
async def test_list_filters_invalid_sources_and_never_returns_urls(
    client: AsyncClient, headers: dict, monkeypatch: pytest.MonkeyPatch
) -> None:
    settings.docker_sources = {
        "lab": "http://docker-proxy:2375/v1.47",
        "Bad Key": "https://proxy.example/v1.47",
        "backup": "not-a-url",
    }

    def _valid(source: str, base_url: str) -> bool:
        return source == "lab" and base_url.startswith("http://")

    monkeypatch.setattr(docker_routes, "valid_docker_source", _valid)

    res = await client.get("/api/v1/docker/sources", headers=headers)
    assert res.status_code == 200
    assert res.json() == {"sources": ["lab"]}
    assert "docker-proxy" not in res.text


@pytest.mark.asyncio
async def test_unknown_source_is_404(client: AsyncClient, headers: dict) -> None:
    res = await client.get("/api/v1/docker/sources/nope/manifest", headers=headers)
    assert res.status_code == 404
    assert "nope" not in res.text


@pytest.mark.asyncio
async def test_invalid_configured_source_is_404_and_not_fetched(
    client: AsyncClient, headers: dict, monkeypatch: pytest.MonkeyPatch
) -> None:
    settings.docker_sources = {"lab": "file:///etc/passwd"}
    monkeypatch.setattr(docker_routes, "valid_docker_source", lambda source, url: False)
    fetch = AsyncMock(return_value=MANIFEST)
    monkeypatch.setattr(docker_routes, "fetch_docker_manifest", fetch)

    res = await client.get("/api/v1/docker/sources/lab/manifest", headers=headers)
    assert res.status_code == 404
    fetch.assert_not_awaited()


@pytest.mark.asyncio
async def test_manifest_uses_the_configured_url(
    client: AsyncClient, headers: dict, monkeypatch: pytest.MonkeyPatch
) -> None:
    settings.docker_sources = {"lab": "http://docker-proxy:2375/v1.47"}
    monkeypatch.setattr(docker_routes, "valid_docker_source", lambda source, url: True)
    fetch = AsyncMock(return_value=MANIFEST)
    monkeypatch.setattr(docker_routes, "fetch_docker_manifest", fetch)

    res = await client.get("/api/v1/docker/sources/lab/manifest", headers=headers)
    assert res.status_code == 200
    assert res.json() == MANIFEST
    fetch.assert_awaited_once_with("lab", "http://docker-proxy:2375/v1.47")


@pytest.mark.asyncio
async def test_upstream_failure_is_a_generic_502(
    client: AsyncClient, headers: dict, monkeypatch: pytest.MonkeyPatch
) -> None:
    class UpstreamError(Exception):
        pass

    settings.docker_sources = {"lab": "http://docker-proxy:2375/v1.47"}
    monkeypatch.setattr(docker_routes, "DockerSourceError", UpstreamError)
    monkeypatch.setattr(docker_routes, "valid_docker_source", lambda source, url: True)
    monkeypatch.setattr(
        docker_routes,
        "fetch_docker_manifest",
        AsyncMock(side_effect=UpstreamError("connect http://docker-proxy:2375 failed")),
    )

    res = await client.get("/api/v1/docker/sources/lab/manifest", headers=headers)
    assert res.status_code == 502
    assert res.json() == {"detail": "Docker source unavailable"}
    assert "docker-proxy" not in res.text
    assert "connect" not in res.text
