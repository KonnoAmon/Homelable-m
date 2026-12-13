"""Encrypted overrides for the connections edited from the settings page.

The environment (``.env``) stays the first-run default. A connection saved in
the UI is written here instead, encrypted with a key derived from
``SECRET_KEY``, in ``connections.enc`` beside the SQLite database. Only the
providers actually changed through this store are in the file; everything else
keeps reading the deployment defaults.

The file is authenticated-encrypted with Fernet: a damaged, truncated or
re-encrypted file raises the stable ``connection_storage_error`` code rather
than being silently replaced. The route layer owns the sync toggles; this
module only applies and restores the connection fields returned by
``connection_fields``.
"""

from __future__ import annotations

import base64
import contextlib
import copy
import json
import os
import tempfile
from pathlib import Path
from typing import Any

from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from app.core.config import ProxmoxEndpoint, Settings, settings
from app.services.connection_fields import (
    connection_state,
    empty_connection,
    prepare_connection,
)

# Must match the API's ``kind`` values.
KINDS: tuple[str, ...] = (
    "git",
    "zigbee",
    "zwave",
    "proxmox",
    "unraid",
    "unifi",
    "omada",
    "tailscale",
)

FILE_NAME = "connections.enc"
_FORMAT_VERSION = 1
_KDF_INFO = b"homelable-m/connections/v1"


def _storage_error() -> ValueError:
    """A safe error: no path, token, value or decoder message."""
    return ValueError("connection_storage_error")


def _fernet(secret_key: str) -> Fernet:
    """A Fernet key bound to this purpose, not to the raw SECRET_KEY."""
    derived = HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=None,
        info=_KDF_INFO,
    ).derive(secret_key.encode("utf-8"))
    return Fernet(base64.urlsafe_b64encode(derived))


class ConnectionStore:
    """Per-provider connection overrides, applied in memory at save time."""

    def __init__(self, s: Settings) -> None:
        self._settings = s
        self._path = Path(s.sqlite_path).parent / FILE_NAME
        self._fernet = _fernet(s.secret_key)
        # Captured once, on the first load(), before any stored override is
        # applied. Restore copies a provider's own fields back from here.
        self._baseline: dict[str, dict[str, Any]] | None = None
        self._overrides: dict[str, dict[str, Any]] = {}
        self._loaded = False

    def load(self) -> None:
        """Apply the persisted overrides on top of the startup defaults."""
        overrides = self._read()
        # Decode everything before touching Settings: a bad Proxmox entry is
        # a storage error, and must not leave the settings half restored.
        decoded = {
            kind: {name: self._decode(name, value) for name, value in values.items()}
            for kind, values in overrides.items()
        }
        baseline = self._baseline
        if baseline is None:
            baseline = self._snapshot()
            self._baseline = baseline
        # A kind only ever holds its own fields, even after a version change.
        for kind, values in decoded.items():
            if set(values) - set(baseline[kind]):
                raise _storage_error()
        for kind in KINDS:
            self._apply(kind, baseline[kind])
        for kind, values in decoded.items():
            self._apply(kind, values)
        self._overrides = overrides
        self._loaded = True

    def get(self, kind: str) -> dict[str, Any]:
        """The public state of one provider; secrets never leave as values."""
        if kind not in KINDS:
            raise ValueError("unknown_provider")
        self._ensure_loaded()
        return connection_state(self._settings, kind, kind in self._overrides)

    def save(self, kind: str, values: dict[str, Any]) -> dict[str, Any]:
        """Persist the provider's prepared fields, then apply them live.

        The file is written before the in-memory values change, so a failed
        write leaves both the old settings and the old state untouched.
        """
        if kind not in KINDS:
            raise ValueError("unknown_provider")
        self._ensure_loaded()
        prepared = prepare_connection(self._settings, kind, values)
        assert self._baseline is not None  # _ensure_loaded() captured it
        if set(prepared) - set(self._baseline[kind]):
            raise ValueError("invalid_connection")
        encoded = self._encode(prepared)
        next_overrides = dict(self._overrides)
        next_overrides[kind] = encoded
        self._write(next_overrides)
        self._overrides = next_overrides
        self._apply(kind, prepared)
        return self.get(kind)

    def clear(self, kind: str, restore: bool = False) -> dict[str, Any]:
        """Disconnect one provider, or restore its deployment defaults."""
        if kind not in KINDS:
            raise ValueError("unknown_provider")
        self._ensure_loaded()

        next_overrides = dict(self._overrides)
        if restore:
            next_overrides.pop(kind, None)
            self._write(next_overrides)
            self._overrides = next_overrides
            assert self._baseline is not None  # _ensure_loaded() captured it
            self._apply(kind, self._baseline[kind])
            return connection_state(self._settings, kind, False)

        # Persist an empty override: letting the env connection reappear after
        # a restart would undo the disconnect. The route layer turns the sync
        # toggle off separately.
        empty = empty_connection(kind)
        next_overrides[kind] = self._encode(empty)
        self._write(next_overrides)
        self._overrides = next_overrides
        self._apply(kind, empty)
        return connection_state(self._settings, kind, True)

    def _ensure_loaded(self) -> None:
        if not self._loaded:
            self.load()

    def _snapshot(self) -> dict[str, dict[str, Any]]:
        """Startup values of the fields each provider owns."""
        snapshot: dict[str, dict[str, Any]] = {}
        for kind in KINDS:
            # The empty connection names every writable field; the state also
            # names the secret fields, in case one is not in that dict.
            names = set(empty_connection(kind))
            state = connection_state(self._settings, kind, False)
            names.update(state.get("values", {}))
            names.update(state.get("secrets", []))
            snapshot[kind] = {
                name: copy.deepcopy(getattr(self._settings, name))
                for name in names
                if name in Settings.model_fields
            }
        return snapshot

    def _read(self) -> dict[str, dict[str, Any]]:
        """Authenticated decode; every failure is the same safe error."""
        try:
            token = self._path.read_bytes()
        except FileNotFoundError:
            return {}
        except OSError:
            raise _storage_error() from None

        try:
            envelope = json.loads(self._fernet.decrypt(token))
        except (InvalidToken, ValueError, TypeError):
            raise _storage_error() from None

        return _connections_of(envelope)

    def _write(self, connections: dict[str, dict[str, Any]]) -> None:
        """Encrypt to a 0600 temp file in the same directory, then replace."""
        try:
            payload = json.dumps(
                {"version": _FORMAT_VERSION, "connections": connections},
                ensure_ascii=False,
                separators=(",", ":"),
                sort_keys=True,
            ).encode("utf-8")
            token = self._fernet.encrypt(payload)
            self._path.parent.mkdir(parents=True, exist_ok=True)
            fd, tmp_name = tempfile.mkstemp(
                prefix=".connections-", suffix=".tmp", dir=self._path.parent
            )
            try:
                os.chmod(tmp_name, 0o600)
                with os.fdopen(fd, "wb") as handle:
                    handle.write(token)
                    handle.flush()
                    os.fsync(handle.fileno())
                # mkstemp keeps the 0600 mode across replace().
                os.replace(tmp_name, self._path)
            except BaseException:
                with contextlib.suppress(OSError):
                    os.unlink(tmp_name)
                raise
        except (OSError, TypeError, ValueError):
            raise _storage_error() from None

    @staticmethod
    def _encode(values: dict[str, Any]) -> dict[str, Any]:
        """JSON-ready fields; Proxmox endpoints become plain dictionaries."""
        encoded: dict[str, Any] = {}
        for name, value in values.items():
            if name not in Settings.model_fields:
                raise ValueError("invalid_connection")
            if name == "proxmox_endpoints":
                if not isinstance(value, list):
                    raise ValueError("invalid_connection")
                endpoints: list[dict[str, Any]] = []
                for endpoint in value:
                    if isinstance(endpoint, ProxmoxEndpoint):
                        endpoints.append(endpoint.model_dump())
                    elif isinstance(endpoint, dict):
                        endpoints.append(ProxmoxEndpoint.model_validate(endpoint).model_dump())
                    else:
                        raise ValueError("invalid_connection")
                encoded[name] = endpoints
            else:
                encoded[name] = copy.deepcopy(value)
        return encoded

    def _apply(self, kind: str, values: dict[str, Any]) -> None:
        """Set only this provider's fields, restoring real endpoint objects."""
        for name, value in values.items():
            if name not in Settings.model_fields:
                raise ValueError("invalid_connection")
            if name == "proxmox_endpoints":
                if not isinstance(value, list):
                    raise ValueError("invalid_connection")
                endpoints = [
                    endpoint.model_copy(deep=True)
                    if isinstance(endpoint, ProxmoxEndpoint)
                    else ProxmoxEndpoint.model_validate(endpoint)
                    for endpoint in value
                ]
                setattr(self._settings, name, endpoints)
            else:
                setattr(self._settings, name, copy.deepcopy(value))

    @staticmethod
    def _decode(name: str, value: Any) -> Any:
        if name != "proxmox_endpoints":
            return value
        if not isinstance(value, list):
            raise _storage_error()
        try:
            return [ProxmoxEndpoint.model_validate(endpoint) for endpoint in value]
        except (TypeError, ValueError):
            raise _storage_error() from None


def _connections_of(envelope: Any) -> dict[str, dict[str, Any]]:
    """Validate the outer format before touching any Settings field."""
    if not isinstance(envelope, dict) or envelope.get("version") != _FORMAT_VERSION:
        raise _storage_error()
    connections = envelope.get("connections")
    if not isinstance(connections, dict):
        raise _storage_error()

    validated: dict[str, dict[str, Any]] = {}
    for kind, values in connections.items():
        if kind not in KINDS or not isinstance(values, dict):
            raise _storage_error()
        # A provider may only carry its own fields, never the rest of Settings
        # (SECRET_KEY, SQLite path, another importer's credentials, ...).
        allowed = set(empty_connection(kind))
        if set(values) - allowed:
            raise _storage_error()
        validated[kind] = dict(values)
    return validated


connection_store = ConnectionStore(settings)
