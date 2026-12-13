"""Read-only, self-hosted Docker data sources.

The admin configures sources in ``DOCKER_SOURCES`` as a JSON object mapping a
source key to a Docker Engine API base URL. Requests select a configured key;
upstream URLs, credentials and error bodies never reach the client, and this
router never writes to the database.
"""

from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import get_current_user
from app.core.config import settings
from app.services.docker_service import (
    DockerSourceError,
    fetch_docker_manifest,
    valid_docker_source,
)

router = APIRouter()


def _available_sources() -> dict[str, str]:
    """Configured sources whose key and URL pass validation."""
    return {
        key: url
        for key, url in settings.docker_sources.items()
        if valid_docker_source(key, url)
    }


@router.get("/sources")
async def list_sources(_: str = Depends(get_current_user)) -> dict[str, list[str]]:
    """The configured source keys, never their URLs."""
    return {"sources": sorted(_available_sources())}


@router.get("/sources/{source}/manifest")
async def get_manifest(source: str, _: str = Depends(get_current_user)) -> dict[str, Any]:
    """Fetch a redacted container manifest for one configured source."""
    base_url = settings.docker_sources.get(source)
    if base_url is None or not valid_docker_source(source, base_url):
        # Same answer for unknown and misconfigured sources, so the endpoint
        # never reveals which keys an operator tried to configure.
        raise HTTPException(status_code=404, detail="Docker source not found")

    try:
        return await fetch_docker_manifest(source, base_url)
    except DockerSourceError as exc:
        # Fixed message: no upstream body, URL or exception text reaches the
        # client. The next poll may succeed.
        raise HTTPException(status_code=502, detail="Docker source unavailable") from exc
