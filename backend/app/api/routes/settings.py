"""App-level settings (status checker switch, interval, etc.)."""
import logging

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.scheduler import (
    reschedule_service_checks,
    reschedule_status_checks,
    set_service_checks_enabled,
    set_status_checks_enabled,
)

router = APIRouter()
logger = logging.getLogger(__name__)

_FIELDS = (
    "status_checker_enabled",
    "status_checker_interval",
    "service_check_enabled",
    "service_check_interval",
)


class AppSettings(BaseModel):
    # Mirrors the floor enforced by reschedule_status_checks(): rejecting here
    # returns 422 instead of persisting the value and then failing with a 500.
    interval_seconds: int = Field(ge=10)
    service_check_enabled: bool = False
    service_check_interval: int = Field(default=300, ge=30)
    # Omitted (None) keeps the current value, so older clients that never send
    # the switch cannot turn checks off — or back on — by accident.
    status_checker_enabled: bool | None = None


class AppSettingsOut(BaseModel):
    interval_seconds: int
    service_check_enabled: bool
    service_check_interval: int
    # Always the real running state, never the submitted value.
    status_checker_enabled: bool


def _out(payload: AppSettings) -> AppSettingsOut:
    return AppSettingsOut(
        interval_seconds=payload.interval_seconds,
        service_check_enabled=payload.service_check_enabled,
        service_check_interval=payload.service_check_interval,
        status_checker_enabled=bool(settings.status_checker_enabled),
    )


@router.get("", response_model=AppSettingsOut)
async def get_settings(_: str = Depends(get_current_user)) -> AppSettingsOut:
    return _out(AppSettings(
        interval_seconds=settings.status_checker_interval,
        service_check_enabled=settings.service_check_enabled,
        service_check_interval=settings.service_check_interval,
    ))


@router.post("", response_model=AppSettingsOut)
async def update_settings(
    payload: AppSettings, _: str = Depends(get_current_user)
) -> AppSettingsOut:
    previous = {name: getattr(settings, name) for name in _FIELDS}
    enabled = (
        previous["status_checker_enabled"]
        if payload.status_checker_enabled is None
        else payload.status_checker_enabled
    )
    saved = False
    try:
        settings.status_checker_interval = payload.interval_seconds
        settings.service_check_enabled = payload.service_check_enabled
        settings.service_check_interval = payload.service_check_interval
        settings.status_checker_enabled = enabled
        settings.save_overrides()
        saved = True
        # Apply the schedule live. Without this the new values are persisted and
        # shown in the UI, but the running jobs keep the old ones until a
        # restart. Turning the master off removes both check jobs at once.
        set_status_checks_enabled(enabled)
        reschedule_status_checks(payload.interval_seconds)
        set_service_checks_enabled(payload.service_check_enabled)
        if payload.service_check_enabled:
            reschedule_service_checks(payload.service_check_interval)
        return _out(payload)
    except Exception as exc:
        if not saved:
            # A failed write must not leave the new values live until a restart:
            # restore what the API was serving before this request.
            for name, value in previous.items():
                setattr(settings, name, value)
        logger.exception("Could not apply the settings")
        raise HTTPException(status_code=500, detail="Could not apply the settings") from exc
