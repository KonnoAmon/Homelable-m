"""The status-checker master switch is a runtime setting: the env value is only
the first default, the UI may persist it, and toggling it adds/removes both the
status and service check jobs without touching the importer syncs."""
import json
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.core.scheduler import (
    SYNC_IMPORTERS,
    _run_service_checks,
    _run_status_checks,
    reschedule_status_checks,
    set_service_checks_enabled,
    set_status_checks_enabled,
    start_scheduler,
)


def _configure(mock_settings, *, checker: bool, services: bool = False) -> None:
    mock_settings.status_checker_enabled = checker
    mock_settings.status_checker_interval = 60
    mock_settings.service_check_enabled = services
    mock_settings.service_check_interval = 300
    for kind in SYNC_IMPORTERS:
        setattr(mock_settings, f"{kind}_sync_enabled", False)


def _job_ids(mock_sched: MagicMock) -> list[str]:
    return [kw.get("id") for _, kw in mock_sched.add_job.call_args_list]


def _removed_ids(mock_sched: MagicMock) -> list[str]:
    return [call.args[0] for call in mock_sched.remove_job.call_args_list]


# --- defaults, env and persistence -------------------------------------------


def test_switch_defaults_to_enabled():
    from app.core.config import Settings

    assert Settings.model_fields["status_checker_enabled"].default is True


def test_env_var_turns_the_switch_off(monkeypatch):
    from app.core.config import Settings

    monkeypatch.setenv("STATUS_CHECKER_ENABLED", "false")
    assert Settings().status_checker_enabled is False


def test_switch_round_trips_through_scan_config(tmp_path):
    """The UI writes scan_config.json; the switch (and nothing secret) is saved."""
    from app.core.config import Settings

    path = tmp_path / "homelab.db"
    s = Settings(secret_key="x", sqlite_path=str(path))
    s.status_checker_enabled = False
    s.status_checker_interval = 90
    s.zigbee_mqtt_password = "not-for-disk"
    s.save_overrides()

    raw = (tmp_path / "scan_config.json").read_text()
    assert "not-for-disk" not in raw
    written = json.loads(raw)
    assert written["status_checker_enabled"] is False
    assert written["status_checker_interval"] == 90
    assert "zigbee_mqtt_password" not in written

    fresh = Settings(secret_key="x", sqlite_path=str(path))
    fresh.load_overrides()
    assert fresh.status_checker_enabled is False
    assert fresh.status_checker_interval == 90


def test_saved_switch_wins_over_the_env_default(tmp_path, monkeypatch):
    """ENV is the first default only: a later UI save is what a restart loads."""
    from app.core.config import Settings

    monkeypatch.setenv("STATUS_CHECKER_ENABLED", "true")
    s = Settings(secret_key="x", sqlite_path=str(tmp_path / "homelab.db"))
    assert s.status_checker_enabled is True
    s.status_checker_enabled = False
    s.save_overrides()
    fresh = Settings(secret_key="x", sqlite_path=str(tmp_path / "homelab.db"))
    fresh.load_overrides()
    assert fresh.status_checker_enabled is False


def test_legacy_scan_config_without_the_switch_keeps_the_env_value(tmp_path, monkeypatch):
    from app.core.config import Settings

    monkeypatch.setenv("STATUS_CHECKER_ENABLED", "false")
    (tmp_path / "scan_config.json").write_text('{"status_checker_interval": 120}')
    s = Settings(secret_key="x", sqlite_path=str(tmp_path / "homelab.db"))
    s.load_overrides()
    assert s.status_checker_enabled is False
    assert s.status_checker_interval == 120


# --- startup -----------------------------------------------------------------


def test_start_scheduler_registers_no_check_job_when_disabled():
    mock_sched = MagicMock()
    with patch("app.core.scheduler.settings") as s, \
         patch("app.core.scheduler.AsyncIOScheduler", return_value=mock_sched):
        _configure(s, checker=False, services=True)
        start_scheduler()
    assert "status_checks" not in _job_ids(mock_sched)
    assert "service_checks" not in _job_ids(mock_sched)
    mock_sched.start.assert_called_once()


def test_start_scheduler_logs_that_checks_are_disabled(caplog):
    mock_sched = MagicMock()
    with patch("app.core.scheduler.settings") as s, \
         patch("app.core.scheduler.AsyncIOScheduler", return_value=mock_sched), \
         caplog.at_level("INFO", logger="app.core.scheduler"):
        _configure(s, checker=False)
        start_scheduler()
    assert "status checks disabled" in caplog.text


def test_start_scheduler_unchanged_when_enabled():
    mock_sched = MagicMock()
    with patch("app.core.scheduler.settings") as s, \
         patch("app.core.scheduler.AsyncIOScheduler", return_value=mock_sched):
        _configure(s, checker=True, services=True)
        start_scheduler()
    assert "status_checks" in _job_ids(mock_sched)
    assert "service_checks" in _job_ids(mock_sched)


# --- the runners stay inert ------------------------------------------------


@pytest.mark.asyncio
async def test_run_status_checks_is_inert_when_disabled():
    with patch("app.core.scheduler.settings") as s, \
         patch("app.core.scheduler.AsyncSessionLocal") as sessions, \
         patch("app.core.scheduler.check_node", new_callable=AsyncMock) as check:
        _configure(s, checker=False)
        await _run_status_checks()
    sessions.assert_not_called()
    check.assert_not_called()


@pytest.mark.asyncio
async def test_run_service_checks_is_inert_when_disabled_even_if_services_on():
    with patch("app.core.scheduler.settings") as s, \
         patch("app.core.scheduler.AsyncSessionLocal") as sessions, \
         patch("app.core.scheduler.check_services", new_callable=AsyncMock) as check:
        _configure(s, checker=False, services=True)
        await _run_service_checks()
    sessions.assert_not_called()
    check.assert_not_called()


def test_reschedule_without_a_job_does_not_raise():
    """POST /settings calls this; with no job it used to 500 (JobLookupError)."""
    mock_sched = MagicMock()
    mock_sched.running = True
    mock_sched.get_job.return_value = None
    with patch("app.core.scheduler.scheduler", mock_sched):
        reschedule_status_checks(60)
    mock_sched.reschedule_job.assert_not_called()


# --- live toggling -----------------------------------------------------------


def test_enabling_service_checks_is_refused_when_disabled():
    mock_sched = MagicMock()
    mock_sched.running = True
    mock_sched.get_job.return_value = None
    with patch("app.core.scheduler.scheduler", mock_sched), \
         patch("app.core.scheduler.settings") as s:
        _configure(s, checker=False)
        set_service_checks_enabled(True)
    mock_sched.add_job.assert_not_called()


def test_turning_the_switch_on_adds_status_and_service_jobs():
    mock_sched = MagicMock()
    mock_sched.running = True
    mock_sched.get_job.return_value = None
    with patch("app.core.scheduler.scheduler", mock_sched), \
         patch("app.core.scheduler.settings") as s:
        _configure(s, checker=False, services=True)
        set_status_checks_enabled(True)
    assert _job_ids(mock_sched) == ["status_checks", "service_checks"]
    mock_sched.remove_job.assert_not_called()


def test_turning_the_switch_on_honours_the_service_sub_switch():
    mock_sched = MagicMock()
    mock_sched.running = True
    mock_sched.get_job.return_value = None
    with patch("app.core.scheduler.scheduler", mock_sched), \
         patch("app.core.scheduler.settings") as s:
        _configure(s, checker=False, services=False)
        set_status_checks_enabled(True)
    assert _job_ids(mock_sched) == ["status_checks"]


def test_turning_the_switch_off_removes_both_check_jobs():
    mock_sched = MagicMock()
    mock_sched.running = True
    mock_sched.get_job.return_value = MagicMock()
    with patch("app.core.scheduler.scheduler", mock_sched), \
         patch("app.core.scheduler.settings") as s:
        _configure(s, checker=True, services=True)
        set_status_checks_enabled(False)
    assert _removed_ids(mock_sched) == ["status_checks", "service_checks"]
    mock_sched.add_job.assert_not_called()


def test_turning_the_switch_on_twice_does_not_duplicate_jobs():
    mock_sched = MagicMock()
    mock_sched.running = True
    mock_sched.get_job.return_value = MagicMock()
    with patch("app.core.scheduler.scheduler", mock_sched), \
         patch("app.core.scheduler.settings") as s:
        _configure(s, checker=True, services=True)
        set_status_checks_enabled(True)
    mock_sched.add_job.assert_not_called()
    mock_sched.remove_job.assert_not_called()


def test_turning_the_switch_off_twice_removes_nothing_more():
    mock_sched = MagicMock()
    mock_sched.running = True
    mock_sched.get_job.return_value = None
    with patch("app.core.scheduler.scheduler", mock_sched), \
         patch("app.core.scheduler.settings") as s:
        _configure(s, checker=False)
        set_status_checks_enabled(False)
    mock_sched.remove_job.assert_not_called()


def test_toggling_the_switch_leaves_sync_jobs_alone():
    mock_sched = MagicMock()
    mock_sched.running = True
    mock_sched.get_job.return_value = MagicMock()
    with patch("app.core.scheduler.scheduler", mock_sched), \
         patch("app.core.scheduler.settings") as s:
        _configure(s, checker=True)
        set_status_checks_enabled(False)
    touched = _job_ids(mock_sched) + _removed_ids(mock_sched)
    assert not any(job.endswith("_sync") for job in touched)


def test_toggling_the_switch_does_nothing_when_the_scheduler_is_stopped():
    mock_sched = MagicMock()
    mock_sched.running = False
    with patch("app.core.scheduler.scheduler", mock_sched), \
         patch("app.core.scheduler.settings") as s:
        _configure(s, checker=False)
        set_status_checks_enabled(True)
        set_status_checks_enabled(False)
    mock_sched.add_job.assert_not_called()
    mock_sched.remove_job.assert_not_called()
