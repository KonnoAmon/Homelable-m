"""Regression tests for the settings-page connection editor.

One connection per source, stored as an encrypted override of the deployment
defaults. These tests pin the contract the frontend relies on:

* each provider writes its public fields and never returns a secret value;
* a saved connection survives a restart, while a deleted one stays disconnected;
* an omitted/blank credential keeps the stored value, ``None`` clears it;
* a new host needs a new credential before the old one may be reused;
* unknown providers/fields are rejected with stable codes; and
* Proxmox extra endpoints are redacted and can keep their secrets.

Every test builds its own ``Settings``/``ConnectionStore`` under ``tmp_path``;
the route tests also replace the module-level store and settings so no real
``connections.enc`` or deployment configuration is touched.
"""

from __future__ import annotations

import copy
import json
from dataclasses import dataclass
from typing import Any

import pytest
from httpx import AsyncClient

from app.api.routes import connections as connections_routes
from app.core.config import Settings, proxmox_sync_endpoints
from app.core.config import settings as app_settings
from app.services.connection_fields import empty_connection
from app.services.connection_store import KINDS, ConnectionStore

_SECRET_KEY = "test-connections-secret-key-at-least-32-bytes"

# Every field a connection may own, so a developer's real .env cannot leak into
# a "deployment default" assertion.
_CONNECTION_FIELDS = tuple(
    dict.fromkeys(name for kind in KINDS for name in empty_connection(kind))
)


def _settings(tmp_path, **overrides: Any) -> Settings:
    """An isolated Settings that never reads a developer's backend/.env."""
    configured = Settings(
        _env_file=None,
        secret_key=_SECRET_KEY,
        sqlite_path=str(tmp_path / "homelab.db"),
    )
    for name in _CONNECTION_FIELDS:
        default = Settings.model_fields[name].get_default(call_default_factory=True)
        setattr(configured, name, copy.deepcopy(default))
    for name, value in overrides.items():
        setattr(configured, name, copy.deepcopy(value))
    return configured


@dataclass(frozen=True)
class ConnectionCase:
    kind: str
    values: dict[str, Any]
    secrets: dict[str, str]
    target: str
    target_value: str
    redirect: dict[str, Any]
    cleared: dict[str, Any]

    @property
    def public(self) -> dict[str, Any]:
        return {name: value for name, value in self.values.items() if name not in self.secrets}

    @property
    def secret_name(self) -> str:
        return next(iter(self.secrets))

    @property
    def secret_value(self) -> str:
        return self.secrets[self.secret_name]


CASES: tuple[ConnectionCase, ...] = (
    ConnectionCase(
        kind="git",
        values={
            "git_sync_repo_url": "https://example.invalid/homelab.git",
            "git_sync_branch": "main",
            "git_sync_path": "docs",
            "git_sync_username": "homelab",
            "git_sync_author_name": "Homelab Test",
            "git_sync_author_email": "homelab@example.invalid",
            "git_sync_mask_passwords": True,
            "git_sync_token": "git-token-test-only",
        },
        secrets={"git_sync_token": "git-token-test-only"},
        target="git_sync_repo_url",
        target_value="https://example.invalid/homelab.git",
        redirect={"git_sync_repo_url": "https://git2.example.invalid/homelab.git"},
        cleared={"git_sync_repo_url": ""},
    ),
    ConnectionCase(
        kind="zigbee",
        values={
            "zigbee_mqtt_host": "mqtt.lab",
            "zigbee_mqtt_port": 1883,
            "zigbee_mqtt_username": "zigbee-reader",
            "zigbee_base_topic": "zigbee2mqtt",
            "zigbee_mqtt_tls": False,
            "zigbee_mqtt_tls_insecure": False,
            "zigbee_mqtt_password": "zigbee-password-test-only",
        },
        secrets={"zigbee_mqtt_password": "zigbee-password-test-only"},
        target="zigbee_mqtt_host",
        target_value="mqtt.lab",
        redirect={"zigbee_mqtt_host": "mqtt2.lab"},
        cleared={"zigbee_mqtt_host": ""},
    ),
    ConnectionCase(
        kind="zwave",
        values={
            "zwave_mqtt_host": "mqtt.lab",
            "zwave_mqtt_port": 1883,
            "zwave_mqtt_username": "zwave-reader",
            "zwave_prefix": "zwave",
            "zwave_gateway_name": "zwavejs2mqtt",
            "zwave_mqtt_tls": False,
            "zwave_mqtt_tls_insecure": False,
            "zwave_mqtt_password": "zwave-password-test-only",
        },
        secrets={"zwave_mqtt_password": "zwave-password-test-only"},
        target="zwave_mqtt_host",
        target_value="mqtt.lab",
        redirect={"zwave_mqtt_host": "mqtt2.lab"},
        cleared={"zwave_mqtt_host": ""},
    ),
    ConnectionCase(
        kind="proxmox",
        values={
            "proxmox_host": "pve.lab",
            "proxmox_port": 8006,
            "proxmox_token_id": "homelab@pam!read",
            "proxmox_verify_tls": True,
            "proxmox_endpoints": [],
            "proxmox_token_secret": "proxmox-secret-test-only",
        },
        secrets={"proxmox_token_secret": "proxmox-secret-test-only"},
        target="proxmox_host",
        target_value="pve.lab",
        redirect={"proxmox_host": "pve2.lab"},
        cleared={"proxmox_host": "", "proxmox_endpoints": []},
    ),
    ConnectionCase(
        kind="unraid",
        values={
            "unraid_host": "tower.lab",
            "unraid_use_https": True,
            "unraid_port": None,
            "unraid_verify_tls": False,
            "unraid_api_key": "unraid-api-key-test-only",
        },
        secrets={"unraid_api_key": "unraid-api-key-test-only"},
        target="unraid_host",
        target_value="tower.lab",
        redirect={"unraid_host": "tower2.lab"},
        cleared={"unraid_host": ""},
    ),
    ConnectionCase(
        kind="unifi",
        values={
            "unifi_host": "unifi.lab",
            "unifi_port": 443,
            "unifi_site": "default",
            "unifi_username": "network-reader",
            "unifi_verify_tls": False,
            "unifi_password": "unifi-password-test-only",
        },
        secrets={"unifi_password": "unifi-password-test-only"},
        target="unifi_host",
        target_value="unifi.lab",
        redirect={"unifi_host": "unifi2.lab"},
        cleared={"unifi_host": ""},
    ),
    ConnectionCase(
        kind="omada",
        values={
            "omada_url": "https://omada.lab:8043",
            "omada_id": "workspace-1",
            "omada_client_id": "homelab-client",
            "omada_site": "Home",
            "omada_verify_tls": False,
            "omada_client_secret": "omada-secret-test-only",
        },
        secrets={"omada_client_secret": "omada-secret-test-only"},
        target="omada_url",
        target_value="https://omada.lab:8043",
        redirect={"omada_url": "https://omada2.lab:8043"},
        cleared={"omada_url": ""},
    ),
    ConnectionCase(
        kind="tailscale",
        values={
            "tailscale_tailnet": "example.invalid",
            "tailscale_oauth_client_id": "oauth-client-reader",
            "tailscale_oauth_client_secret": "tskey-client-test-only",
            "tailscale_api_key": "tskey-api-test-only",
        },
        secrets={
            "tailscale_api_key": "tskey-api-test-only",
            "tailscale_oauth_client_secret": "tskey-client-test-only",
        },
        target="tailscale_tailnet",
        target_value="example.invalid",
        redirect={"tailscale_tailnet": "other.invalid"},
        cleared={
            "tailscale_api_key": "",
            "tailscale_oauth_client_id": "",
            "tailscale_oauth_client_secret": "",
        },
    ),
)

CASE_BY_KIND = {case.kind: case for case in CASES}

# Providers whose credential is bound to the host/target. A new target must not
# inherit the old secret. Tailscale has no host, and a public git repository does
# not require a token, so neither is part of this loop.
_REDIRECT_CASES = ("zigbee", "zwave", "proxmox", "unraid", "unifi", "omada")
# Used by the deployment-default restore test.
_RESTORE_CASES = ("zigbee", "unifi")
_BASELINES: dict[str, dict[str, Any]] = {
    "zigbee": {
        "zigbee_mqtt_host": "env-broker.lab",
        "zigbee_mqtt_port": 1883,
        "zigbee_mqtt_username": "env-user",
        "zigbee_mqtt_password": "env-password-test-only",
        "zigbee_base_topic": "zigbee2mqtt",
    },
    "unifi": {
        "unifi_host": "env-unifi.lab",
        "unifi_port": 443,
        "unifi_site": "default",
        "unifi_username": "env-user",
        "unifi_password": "env-unifi-password-test-only",
        "unifi_verify_tls": True,
    },
}


def _route_store(
    monkeypatch: pytest.MonkeyPatch, tmp_path, **settings_overrides: Any
) -> tuple[Settings, ConnectionStore, list[tuple[str, bool]]]:
    """Point the route module at an isolated store/settings pair."""
    configured = _settings(tmp_path, **settings_overrides)
    store = ConnectionStore(configured)
    sync_calls: list[tuple[str, bool]] = []
    monkeypatch.setattr(connections_routes, "connection_store", store)
    monkeypatch.setattr(connections_routes, "settings", configured)
    monkeypatch.setattr(
        connections_routes, "set_sync_enabled", lambda kind, enabled: sync_calls.append((kind, enabled))
    )
    return configured, store, sync_calls


def _idle_sync_names(state: dict[str, Any]) -> list[str]:
    return [
        name
        for name in state.get("values", {})
        if name.endswith("_sync_enabled") or name.endswith("_sync_interval")
    ]


# --- fields/store -----------------------------------------------------------


def test_the_cases_cover_every_connection_kind():
    assert set(CASE_BY_KIND) == set(KINDS)


@pytest.mark.parametrize("case", CASES, ids=lambda case: case.kind)
def test_saving_a_connection_writes_public_values_and_redacts_secrets(tmp_path, case):
    configured = _settings(tmp_path)
    store = ConnectionStore(configured)

    state = store.save(case.kind, case.values)

    assert state["kind"] == case.kind
    assert state["configured"] is True
    assert state["overridden"] is True
    for name, expected in case.public.items():
        assert state["values"][name] == expected
    for name, secret in case.secrets.items():
        assert name in state["secrets"]
        assert name not in state["values"]
        assert getattr(configured, name) == secret
        assert secret not in json.dumps(state, ensure_ascii=False)
    # The sync switch and interval still belong to the existing importer API.
    assert _idle_sync_names(state) == []


def test_git_accepts_an_inline_ssh_key_and_never_returns_it(tmp_path):
    configured = _settings(tmp_path)
    store = ConnectionStore(configured)
    key = (
        "-----BEGIN OPENSSH PRIVATE KEY-----\n"
        "ZmFrZS10ZXN0LW9ubHk=\n"
        "-----END OPENSSH PRIVATE KEY-----"
    )

    state = store.save(
        "git",
        {
            "git_sync_repo_url": "git@example.invalid:homelab/lab.git",
            "git_sync_branch": "main",
            "git_sync_ssh_key": key,
        },
    )

    assert state["configured"] is True
    assert "git_sync_ssh_key" in state["secrets"]
    assert key not in json.dumps(state, ensure_ascii=False)
    assert configured.git_sync_ssh_key == key


@pytest.mark.parametrize("case", CASES, ids=lambda case: case.kind)
def test_a_saved_connection_survives_a_restart(tmp_path, case):
    first = _settings(tmp_path)
    ConnectionStore(first).save(case.kind, case.values)

    restarted_settings = _settings(tmp_path)
    restarted = ConnectionStore(restarted_settings)
    restarted.load()
    state = restarted.get(case.kind)

    assert state["configured"] is True
    assert state["overridden"] is True
    for name, expected in case.public.items():
        assert state["values"][name] == expected
    for name, secret in case.secrets.items():
        assert name in state["secrets"]
        assert getattr(restarted_settings, name) == secret
        assert secret not in json.dumps(state, ensure_ascii=False)
        # Nothing on disk, including connections.enc and scan_config.json, may
        # hold the secret in clear text.
        for path in tmp_path.rglob("*"):
            if path.is_file():
                assert secret.encode() not in path.read_bytes(), path


@pytest.mark.parametrize("case", CASES, ids=lambda case: case.kind)
def test_omitted_or_blank_secret_keeps_the_value_and_null_clears_it(tmp_path, case):
    configured = _settings(tmp_path)
    store = ConnectionStore(configured)
    store.save(case.kind, case.values)

    # Omitted: a different field is saved, the secret stays.
    state = store.save(case.kind, {case.target: case.target_value})
    assert case.secret_name in state["secrets"]
    assert getattr(configured, case.secret_name) == case.secret_value

    # Blank string: same as omitted, keeps the stored credential.
    state = store.save(case.kind, {case.secret_name: ""})
    assert case.secret_name in state["secrets"]
    assert getattr(configured, case.secret_name) == case.secret_value
    assert case.secret_value not in json.dumps(state, ensure_ascii=False)

    # Null: an explicit clear, not a keep. Providers that refuse a host without
    # a credential are disconnected in the same save, which is what clearing a
    # credential on those forms means.
    clear_values = {**case.cleared, case.secret_name: None}
    if case.kind == "tailscale":
        # The OAuth pair must be cleared together; a lone client id is invalid.
        clear_values["tailscale_oauth_client_secret"] = None
    state = store.save(case.kind, clear_values)
    assert case.secret_name not in state["secrets"]
    assert getattr(configured, case.secret_name) == ""
    assert case.secret_value not in json.dumps(state, ensure_ascii=False)


def test_saving_unifi_expands_the_legacy_url_and_clears_it(tmp_path):
    configured = _settings(tmp_path)
    store = ConnectionStore(configured)

    state = store.save(
        "unifi",
        {
            "unifi_url": "https://unifi.lab:8443",
            "unifi_username": "network-reader",
            "unifi_password": "unifi-password-test-only",
        },
    )

    assert state["values"]["unifi_host"] == "unifi.lab"
    assert state["values"]["unifi_port"] == 8443
    assert configured.unifi_url == ""
    assert "unifi_url" not in state["values"]


def test_null_clears_a_credential_without_disconnecting_the_source(tmp_path):
    """Where the source works without a credential, null clears just that one."""
    configured = _settings(tmp_path)
    store = ConnectionStore(configured)
    store.save("zigbee", CASE_BY_KIND["zigbee"].values)

    state = store.save("zigbee", {"zigbee_mqtt_password": None})

    assert configured.zigbee_mqtt_host == "mqtt.lab"
    assert configured.zigbee_mqtt_password == ""
    assert state["configured"] is True
    assert "zigbee_mqtt_password" not in state["secrets"]


@pytest.mark.parametrize("kind", _REDIRECT_CASES)
def test_a_redirect_to_another_host_requires_a_new_credential(tmp_path, kind):
    case = CASE_BY_KIND[kind]
    configured = _settings(tmp_path)
    store = ConnectionStore(configured)
    store.save(kind, case.values)

    # A retained credential is not silently moved to the new target. The
    # stable code tells the form to ask for it again.
    with pytest.raises(ValueError, match="^connection_changed$"):
        store.save(kind, case.redirect)

    # A refused save leaves both the live settings and the stored state alone.
    assert getattr(configured, case.secret_name) == case.secret_value
    state = store.get(kind)
    assert state["values"][case.target] == case.target_value
    assert case.secret_name in state["secrets"]

    new_secret = f"new-{case.secret_name}-test-only"
    state = store.save(kind, {**case.redirect, case.secret_name: new_secret})
    assert getattr(configured, case.secret_name) == new_secret
    assert state["values"][case.target] == case.redirect[case.target]
    assert new_secret not in json.dumps(state, ensure_ascii=False)


@pytest.mark.parametrize("case", CASES, ids=lambda case: case.kind)
def test_unknown_fields_are_rejected_as_invalid_connection(tmp_path, case):
    store = ConnectionStore(_settings(tmp_path))

    with pytest.raises(ValueError, match="^invalid_connection$"):
        store.save(case.kind, {"not_a_real_connection_field": True})


@pytest.mark.parametrize(
    ("kind", "values"),
    [
        ("zigbee", {"zigbee_mqtt_host": ["not", "a", "host"]}),
        ("proxmox", {"proxmox_port": 70000}),
    ],
)
def test_wrong_value_types_are_rejected_as_invalid_connection(tmp_path, kind, values):
    store = ConnectionStore(_settings(tmp_path))

    with pytest.raises(ValueError, match="^invalid_connection$"):
        store.save(kind, values)


def test_git_rejects_a_target_outside_https_or_ssh(tmp_path):
    store = ConnectionStore(_settings(tmp_path))

    with pytest.raises(ValueError, match="^invalid_git_target$"):
        store.save("git", {"git_sync_repo_url": "file:///etc/passwd"})


@pytest.mark.parametrize(
    ("kind", "values"),
    [
        ("proxmox", {"proxmox_host": "pve.lab"}),
        ("unraid", {"unraid_host": "tower.lab"}),
        ("unifi", {"unifi_host": "unifi.lab"}),
        ("omada", {"omada_url": "https://omada.lab"}),
    ],
)
def test_a_connection_still_needs_its_credential(tmp_path, kind, values):
    store = ConnectionStore(_settings(tmp_path))

    with pytest.raises(ValueError, match="^credentials_required$"):
        store.save(kind, values)


@pytest.mark.parametrize("method", ["get", "save", "clear", "empty"])
def test_an_unknown_provider_is_rejected(tmp_path, method):
    store = ConnectionStore(_settings(tmp_path))

    with pytest.raises(ValueError, match="^unknown_provider$"):
        if method == "get":
            store.get("docker")
        elif method == "save":
            store.save("docker", {})
        elif method == "clear":
            store.clear("docker")
        else:
            empty_connection("docker")


@pytest.mark.parametrize("case", CASES, ids=lambda case: case.kind)
def test_deleting_a_connection_clears_the_fields_and_stays_deleted(tmp_path, case):
    configured = _settings(tmp_path)
    store = ConnectionStore(configured)
    store.save(case.kind, case.values)

    state = store.clear(case.kind)

    assert state["kind"] == case.kind
    assert state["configured"] is False
    # The empty override is remembered: a restart must not resurrect env values.
    assert state["overridden"] is True
    assert state["secrets"] == []
    for name, expected in case.cleared.items():
        assert getattr(configured, name) == expected

    restarted_settings = _settings(tmp_path)
    restarted = ConnectionStore(restarted_settings)
    restarted.load()
    restarted_state = restarted.get(case.kind)
    assert restarted_state["configured"] is False
    assert restarted_state["overridden"] is True
    for name, expected in case.cleared.items():
        assert getattr(restarted_settings, name) == expected


def test_deleting_still_hides_the_connection_when_the_env_was_configured(tmp_path):
    configured = _settings(
        tmp_path,
        zigbee_mqtt_host="env-broker.lab",
        zigbee_mqtt_password="env-password-test-only",
    )
    store = ConnectionStore(configured)
    store.save("zigbee", CASE_BY_KIND["zigbee"].values)

    store.clear("zigbee")

    assert configured.zigbee_mqtt_host == ""
    assert configured.zigbee_mqtt_password == ""

    restarted_settings = _settings(
        tmp_path,
        zigbee_mqtt_host="env-broker.lab",
        zigbee_mqtt_password="env-password-test-only",
    )
    ConnectionStore(restarted_settings).load()
    assert restarted_settings.zigbee_mqtt_host == ""
    assert restarted_settings.zigbee_mqtt_password == ""


@pytest.mark.parametrize("kind", _RESTORE_CASES)
def test_restore_brings_back_the_deployment_defaults(tmp_path, kind):
    case = CASE_BY_KIND[kind]
    configured = _settings(tmp_path, **_BASELINES[kind])
    store = ConnectionStore(configured)
    store.save(kind, case.values)

    state = store.clear(kind, restore=True)

    baseline = _BASELINES[kind]
    assert state["configured"] is True
    assert state["overridden"] is False
    for name, expected in baseline.items():
        if name.endswith(("password", "api_key", "client_secret")):
            assert name in state["secrets"]
            continue
        assert state["values"][name] == expected
        assert getattr(configured, name) == expected

    # A restart with the same deployment defaults shows the same state.
    restarted_settings = _settings(tmp_path, **_BASELINES[kind])
    restarted = ConnectionStore(restarted_settings)
    restarted.load()
    restarted_state = restarted.get(kind)
    assert restarted_state["overridden"] is False
    assert restarted_state["values"] == state["values"]
    assert restarted_state["secrets"] == state["secrets"]


def test_a_deleted_connection_reports_the_empty_connection_fields(tmp_path):
    store = ConnectionStore(_settings(tmp_path))

    state = store.clear("zigbee")

    assert state["configured"] is False
    assert state["overridden"] is True
    empty = empty_connection("zigbee")
    assert state["values"] == {
        name: value for name, value in empty.items() if name != "zigbee_mqtt_password"
    }
    assert state["secrets"] == []


# --- Proxmox extra endpoints ------------------------------------------------


def _endpoint(name: str, host: str, port: int, token_id: str, secret: str, tls: bool) -> dict[str, Any]:
    return {
        "name": name,
        "host": host,
        "port": port,
        "token_id": token_id,
        "verify_tls": tls,
        "token_secret": secret,
    }


def test_proxmox_extra_endpoints_are_redacted_and_keep_their_secrets(tmp_path):
    configured = _settings(tmp_path)
    store = ConnectionStore(configured)
    endpoints = [
        _endpoint("lab1", "10.0.0.11", 8006, "lab1@pam!read", "endpoint-secret-1", True),
        _endpoint("lab2", "10.0.0.12", 8007, "lab2@pam!read", "endpoint-secret-2", False),
    ]
    values = {
        **CASE_BY_KIND["proxmox"].values,
        "proxmox_endpoints": endpoints,
    }

    state = store.save("proxmox", values)

    shown = state["values"]["proxmox_endpoints"]
    assert [
        (row["name"], row["host"], row["port"], row["token_id"], row["verify_tls"], row["token_secret_set"])
        for row in shown
    ] == [
        ("lab1", "10.0.0.11", 8006, "lab1@pam!read", True, True),
        ("lab2", "10.0.0.12", 8007, "lab2@pam!read", False, True),
    ]
    assert all("token_secret" not in row for row in shown)
    for secret in ("proxmox-secret-test-only", "endpoint-secret-1", "endpoint-secret-2"):
        assert secret not in json.dumps(state, ensure_ascii=False)
    assert [endpoint.token_secret for endpoint in configured.proxmox_endpoints] == [
        "endpoint-secret-1",
        "endpoint-secret-2",
    ]

    # Saving the list back (the UI echoes token_secret_set) keeps the secrets
    # while host, port and token_id are unchanged.
    echoed = [dict(row, token_secret_set=True) for row in shown]
    state = store.save("proxmox", {"proxmox_endpoints": echoed})
    assert [endpoint.token_secret for endpoint in configured.proxmox_endpoints] == [
        "endpoint-secret-1",
        "endpoint-secret-2",
    ]
    assert [row["token_secret_set"] for row in state["values"]["proxmox_endpoints"]] == [True, True]

    # Moving one endpoint to a new host needs its own new secret.
    moved = [dict(echoed[0], host="10.0.0.99"), echoed[1]]
    with pytest.raises(ValueError, match="^connection_changed$"):
        store.save("proxmox", {"proxmox_endpoints": moved})
    assert configured.proxmox_endpoints[0].host == "10.0.0.11"
    assert configured.proxmox_endpoints[0].token_secret == "endpoint-secret-1"

    moved[0]["token_secret"] = "endpoint-secret-new"
    state = store.save("proxmox", {"proxmox_endpoints": moved})
    assert configured.proxmox_endpoints[0].host == "10.0.0.99"
    assert configured.proxmox_endpoints[0].token_secret == "endpoint-secret-new"
    assert "endpoint-secret-new" not in json.dumps(state, ensure_ascii=False)

    # The clear action sends null for this endpoint only.
    current = state["values"]["proxmox_endpoints"]
    cleared = [dict(current[0], token_secret=None), current[1]]
    state = store.save("proxmox", {"proxmox_endpoints": cleared})
    assert configured.proxmox_endpoints[0].token_secret == ""
    assert configured.proxmox_endpoints[1].token_secret == "endpoint-secret-2"
    assert state["values"]["proxmox_endpoints"][0]["token_secret_set"] is False
    assert state["values"]["proxmox_endpoints"][1]["token_secret_set"] is True

    # The blank row can be saved again unchanged, and sync skips it while the
    # fully configured extra endpoint and the primary server remain in use.
    state = store.save(
        "proxmox", {"proxmox_endpoints": state["values"]["proxmox_endpoints"]}
    )
    assert state["values"]["proxmox_endpoints"][0]["token_secret_set"] is False
    assert configured.proxmox_endpoints[0].token_secret == ""
    assert [endpoint.host for endpoint in proxmox_sync_endpoints(configured)] == [
        "pve.lab",
        "10.0.0.12",
    ]


# --- routes -----------------------------------------------------------------


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("method", "body"),
    [("get", None), ("put", {"values": {}}), ("delete", None)],
)
async def test_connection_routes_require_authentication(client: AsyncClient, method, body):
    kwargs = {"json": body} if body is not None else {}
    res = await getattr(client, method)("/api/v1/settings/connections/zigbee", **kwargs)
    assert res.status_code == 401


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("method", "body"),
    [("get", None), ("put", {"values": {"zigbee_mqtt_host": "mqtt.lab"}}), ("delete", None)],
)
async def test_mcp_identity_cannot_change_a_connection(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch, method, body
):
    monkeypatch.setattr(app_settings, "mcp_service_key", "mcp-test-key")
    kwargs = {"json": body} if body is not None else {}
    res = await getattr(client, method)(
        "/api/v1/settings/connections/zigbee",
        headers={"X-MCP-Service-Key": "mcp-test-key"},
        **kwargs,
    )
    assert res.status_code == 403
    assert res.json()["detail"] == "forbidden"


@pytest.mark.asyncio
async def test_put_saves_the_connection_and_returns_a_redacted_state(
    client: AsyncClient, headers: dict, monkeypatch: pytest.MonkeyPatch, tmp_path
):
    configured, _store, sync_calls = _route_store(monkeypatch, tmp_path)
    case = CASE_BY_KIND["zigbee"]

    res = await client.put(
        "/api/v1/settings/connections/zigbee", json={"values": case.values}, headers=headers
    )

    assert res.status_code == 200, res.text
    body = res.json()
    assert body["kind"] == "zigbee"
    assert body["configured"] is True
    assert body["overridden"] is True
    assert body["values"]["zigbee_mqtt_host"] == "mqtt.lab"
    assert "zigbee_mqtt_password" in body["secrets"]
    assert case.secret_value not in res.text
    assert configured.zigbee_mqtt_password == case.secret_value
    # Saving a connection must not start or re-enable a sync job.
    assert sync_calls == []

    res = await client.get("/api/v1/settings/connections/zigbee", headers=headers)
    assert res.status_code == 200
    assert res.json() == body


@pytest.mark.asyncio
async def test_put_returns_stable_error_codes(
    client: AsyncClient, headers: dict, monkeypatch: pytest.MonkeyPatch, tmp_path
):
    _route_store(monkeypatch, tmp_path)
    url = "/api/v1/settings/connections"

    res = await client.put(f"{url}/not-a-source", json={"values": {}}, headers=headers)
    assert (res.status_code, res.json()["detail"]) == (404, "unknown_provider")

    res = await client.put(
        f"{url}/zigbee", json={"values": {"bogus": "never-echo-this"}}, headers=headers
    )
    assert (res.status_code, res.json()["detail"]) == (400, "invalid_connection")
    assert "never-echo-this" not in res.text

    res = await client.put(
        f"{url}/zigbee", json={"values": CASE_BY_KIND["zigbee"].values}, headers=headers
    )
    assert res.status_code == 200
    res = await client.put(
        f"{url}/zigbee",
        json={"values": {"zigbee_mqtt_host": "mqtt2.lab"}},
        headers=headers,
    )
    assert (res.status_code, res.json()["detail"]) == (409, "connection_changed")
    assert "mqtt2.lab" not in res.text


@pytest.mark.asyncio
async def test_delete_disconnects_the_source_and_stops_its_auto_sync(
    client: AsyncClient, headers: dict, monkeypatch: pytest.MonkeyPatch, tmp_path
):
    configured, store, sync_calls = _route_store(monkeypatch, tmp_path)
    store.save("zigbee", CASE_BY_KIND["zigbee"].values)
    configured.zigbee_sync_enabled = True

    res = await client.delete("/api/v1/settings/connections/zigbee", headers=headers)

    assert res.status_code == 200, res.text
    body = res.json()
    assert body["configured"] is False
    assert body["overridden"] is True
    assert configured.zigbee_mqtt_host == ""
    assert configured.zigbee_sync_enabled is False
    assert sync_calls == [("zigbee", False)]


@pytest.mark.asyncio
async def test_delete_with_restore_returns_the_deployment_defaults_and_keeps_sync(
    client: AsyncClient, headers: dict, monkeypatch: pytest.MonkeyPatch, tmp_path
):
    baseline = _BASELINES["zigbee"]
    configured, store, sync_calls = _route_store(monkeypatch, tmp_path, **baseline)
    store.save("zigbee", CASE_BY_KIND["zigbee"].values)
    configured.zigbee_sync_enabled = True

    res = await client.delete(
        "/api/v1/settings/connections/zigbee?restore=true", headers=headers
    )

    assert res.status_code == 200, res.text
    body = res.json()
    assert body["configured"] is True
    assert body["overridden"] is False
    assert body["values"]["zigbee_mqtt_host"] == baseline["zigbee_mqtt_host"]
    assert configured.zigbee_mqtt_host == baseline["zigbee_mqtt_host"]
    assert configured.zigbee_mqtt_password == baseline["zigbee_mqtt_password"]
    # The restored env connection is usable, so the route leaves the switch on.
    assert configured.zigbee_sync_enabled is True
    assert sync_calls == []
