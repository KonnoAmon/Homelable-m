"""Read and edit the connection settings of every importer.

One connection per source (``kind``). Reads are always redacted by
``connection_fields``: public values only, credentials reported as names. A PUT
merges only the changed fields, applies them to the live ``Settings`` object and
returns at once — the existing auto-sync timers read the latest values on their
next run, so saving a connection never starts a network request by itself.

The routers are mounted under ``/api/v1/settings/connections``. Only a person
signed in through the interactive local/OIDC flows may change a connection; the
MCP service identity is rejected.
"""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request

from app.api.deps import AuthContext, get_auth_context
from app.core.config import SYNC_KINDS, settings
from app.core.scheduler import set_sync_enabled
from app.services.connection_store import connection_store

logger = logging.getLogger(__name__)
router = APIRouter()

# Stable error codes are the response detail; the status is chosen here so a
# client can rely on the code alone.
_STATUS_BY_CODE: dict[str, int] = {
    "invalid_connection": 400,
    "credentials_required": 400,
    "connection_changed": 409,
    "invalid_git_target": 400,
    "connection_storage_error": 500,
    "unknown_provider": 404,
    "connection_busy": 409,
}


def _human(context: AuthContext = Depends(get_auth_context)) -> AuthContext:
    """Interactive users only — a service key must never edit connections."""
    if context.auth_method not in ("local", "oidc"):
        raise HTTPException(status_code=403, detail="forbidden")
    return context


def _error(exc: ValueError) -> HTTPException:
    """Translate a store/fields code without echoing the exception text."""
    code = str(exc)
    if code not in _STATUS_BY_CODE:
        code = "invalid_connection"
    return HTTPException(status_code=_STATUS_BY_CODE[code], detail=code)


def _storage_error(kind: str, action: str) -> HTTPException:
    # The exception itself is never logged or returned: it could carry a value
    # from the submitted connection.
    logger.error("connections: could not %s the %s connection", action, kind)
    return HTTPException(status_code=500, detail="connection_storage_error")


def _git_syncing() -> bool:
    """True while a git sync holds the working copy; git settings must not move."""
    from app.api.routes import git_sync

    return git_sync._lock.locked()


async def _read_values(request: Request) -> dict[str, Any]:
    """Read ``{"values": {...}}`` by hand so FastAPI never echoes secrets in a 422."""
    try:
        payload = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="invalid_connection") from None
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="invalid_connection")
    values = payload.get("values")
    if not isinstance(values, dict):
        raise HTTPException(status_code=400, detail="invalid_connection")
    return values


def _stop_sync(kind: str) -> None:
    """Switch an importer's auto-sync off and remove its job in the same step."""
    setattr(settings, f"{kind}_sync_enabled", False)
    try:
        settings.save_overrides()
    except Exception:
        # The connection is already disconnected and this process no longer runs
        # the job; load_connections() disables the same switch on the next start
        # while the source stays unconfigured.
        logger.warning("connections: could not persist disabled auto-sync for %s", kind)
    try:
        set_sync_enabled(kind, False)
    except Exception:
        logger.warning("connections: could not remove the %s auto-sync job", kind)


def _pause_all_sync() -> None:
    """Stop every importer while the saved connections cannot be trusted.

    The deployment defaults may still point at real hosts, so an automatic
    request must not start. Nothing is written: the unreadable encrypted file
    and the previous scan_config.json switches stay untouched.
    """
    for kind in SYNC_KINDS:
        setattr(settings, f"{kind}_sync_enabled", False)


def load_connections() -> None:
    """Apply saved connections before the scheduler starts.

    A source that is not configured must not run its auto-sync, even if
    scan_config.json still says the switch was on. Disabling it here also
    prevents the stale switch from coming back on a later restart. If the
    encrypted overrides cannot be decoded, no source may fall back to its
    deployment defaults and auto-sync against them.
    """
    try:
        connection_store.load()
    except Exception:
        # Never log the exception: an unreadable file is reported as a code.
        logger.error(
            "connections: could not load the saved connections; auto-sync is paused"
        )
        _pause_all_sync()
        return

    disabled: list[str] = []
    for kind in SYNC_KINDS:
        try:
            configured = bool(connection_store.get(kind).get("configured"))
        except Exception:
            continue
        if not configured and getattr(settings, f"{kind}_sync_enabled"):
            setattr(settings, f"{kind}_sync_enabled", False)
            disabled.append(kind)

    if disabled:
        try:
            settings.save_overrides()
        except Exception:
            logger.warning(
                "connections: could not persist disabled auto-sync for %s",
                ", ".join(disabled),
            )


@router.get("/{kind}")
async def get_connection(kind: str, _: AuthContext = Depends(_human)) -> dict[str, Any]:
    try:
        return connection_store.get(kind=kind)
    except ValueError as exc:
        raise _error(exc) from None
    except Exception:
        raise _storage_error(kind, "read") from None


@router.put("/{kind}")
async def save_connection(
    kind: str,
    request: Request,
    _: AuthContext = Depends(_human),
) -> dict[str, Any]:
    values = await _read_values(request)

    # The working copy may only change while no sync is using it. There is no
    # await between this check and the store call: the save writes the file and
    # applies every field to Settings as one synchronous step, so another
    # request can never observe a half-applied connection.
    if kind == "git" and _git_syncing():
        raise HTTPException(status_code=409, detail="connection_busy")

    was_enabled = kind in SYNC_KINDS and bool(
        getattr(settings, f"{kind}_sync_enabled", False)
    )
    try:
        state = connection_store.save(kind=kind, values=values)
    except ValueError as exc:
        raise _error(exc) from None
    except Exception:
        raise _storage_error(kind, "save") from None

    # A save can disconnect the source (for example, clearing its host). The
    # timer that was on before this save is stopped at once, exactly as DELETE
    # does, instead of waiting for a run against an unconfigured source.
    if was_enabled and not state.get("configured"):
        _stop_sync(kind)
    return state


@router.delete("/{kind}")
async def clear_connection(
    kind: str,
    restore: bool = False,
    _: AuthContext = Depends(_human),
) -> dict[str, Any]:
    # As in save_connection: check and clear without an await in between.
    if kind == "git" and _git_syncing():
        raise HTTPException(status_code=409, detail="connection_busy")

    try:
        state = connection_store.clear(kind=kind, restore=restore)
    except ValueError as exc:
        raise _error(exc) from None
    except Exception:
        raise _storage_error(kind, "clear") from None

    if kind in SYNC_KINDS and not state.get("configured"):
        _stop_sync(kind)
    return state
