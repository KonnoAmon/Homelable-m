"""Whitelist, validate, clear and redact the connections of each importer.

This module owns the field contract only: the API route serializes it and the
store persists what :func:`prepare_connection` returns. Secrets are never part
of :func:`connection_state`; a credential that a request omits (or sends as an
empty string) is kept, while ``None`` clears it. A kept credential is never
moved silently to a different target: changing the host, port or transport
security requires re-entering it or clearing it explicitly.
"""

from __future__ import annotations

import re
from ipaddress import IPv6Address
from typing import Any, NoReturn
from urllib.parse import unquote, urlsplit, urlunsplit

from app.core.config import ProxmoxEndpoint, Settings, normalize_host

# Public configuration per provider, in the order the UI shows it.
_PUBLIC_FIELDS: dict[str, tuple[str, ...]] = {
    "git": (
        "git_sync_repo_url",
        "git_sync_branch",
        "git_sync_path",
        "git_sync_username",
        "git_sync_author_name",
        "git_sync_author_email",
        "git_sync_mask_passwords",
    ),
    "zigbee": (
        "zigbee_mqtt_host",
        "zigbee_mqtt_port",
        "zigbee_mqtt_username",
        "zigbee_base_topic",
        "zigbee_mqtt_tls",
        "zigbee_mqtt_tls_insecure",
    ),
    "zwave": (
        "zwave_mqtt_host",
        "zwave_mqtt_port",
        "zwave_mqtt_username",
        "zwave_prefix",
        "zwave_gateway_name",
        "zwave_mqtt_tls",
        "zwave_mqtt_tls_insecure",
    ),
    "proxmox": (
        "proxmox_host",
        "proxmox_port",
        "proxmox_token_id",
        "proxmox_verify_tls",
        "proxmox_endpoints",
    ),
    "unraid": (
        "unraid_host",
        "unraid_use_https",
        "unraid_port",
        "unraid_verify_tls",
    ),
    "unifi": (
        "unifi_host",
        "unifi_port",
        "unifi_site",
        "unifi_username",
        "unifi_verify_tls",
    ),
    "omada": (
        "omada_url",
        "omada_id",
        "omada_client_id",
        "omada_site",
        "omada_verify_tls",
    ),
    "tailscale": (
        "tailscale_tailnet",
        "tailscale_oauth_client_id",
    ),
}

# Sensitive fields: value never echoed, empty/omitted keeps, null clears.
_SECRET_FIELDS: dict[str, tuple[str, ...]] = {
    "git": ("git_sync_token", "git_sync_ssh_key"),
    "zigbee": ("zigbee_mqtt_password",),
    "zwave": ("zwave_mqtt_password",),
    "proxmox": ("proxmox_token_secret",),
    "unraid": ("unraid_api_key",),
    "unifi": ("unifi_password", "unifi_api_key"),
    "omada": ("omada_client_secret",),
    "tailscale": ("tailscale_api_key", "tailscale_oauth_client_secret"),
}

# Password-type credentials may contain spaces; tokens and keys may not.
_PASSWORD_SECRETS = frozenset({"zigbee_mqtt_password", "zwave_mqtt_password", "unifi_password"})

# Control characters, including CR/LF: never valid in a single-line setting.
_SINGLE_LINE_CONTROL = re.compile(r"[\x00-\x1f\x7f]")
_HOST_LABEL = re.compile(r"^[A-Za-z0-9_](?:[A-Za-z0-9_-]{0,61}[A-Za-z0-9_])?$")
_SSH_USER = re.compile(r"^[A-Za-z0-9._-]+$")
_SCP_TARGET = re.compile(
    r"^(?P<user>[A-Za-z0-9._-]+)@(?P<host>\[[^\]]+\]|[^:\s/]+):(?P<path>.+)$"
)


def _fail(code: str) -> NoReturn:
    raise ValueError(code)


def _text(value: Any, *, strip: bool = True) -> str:
    if not isinstance(value, str):
        _fail("invalid_connection")
    if _SINGLE_LINE_CONTROL.search(value):
        _fail("invalid_connection")
    text = str(value)
    return text.strip() if strip else text


def _bool(value: Any) -> bool:
    if type(value) is not bool:
        _fail("invalid_connection")
    return bool(value)


def _port(value: Any, *, allow_none: bool = False) -> int | None:
    if value is None and allow_none:
        return None
    if type(value) is not int or not 1 <= value <= 65535:
        _fail("invalid_connection")
    return int(value)


def _host(value: Any, *, required: bool = False) -> str:
    """A bare host (name, IPv4, or IPv6 with or without brackets). No URL parts."""
    host = _text(value)
    if not host:
        if required:
            _fail("invalid_connection")
        return ""
    if any(char in host for char in "/\\@?#"):
        _fail("invalid_connection")
    if host.startswith("["):
        if not host.endswith("]"):
            _fail("invalid_connection")
        try:
            IPv6Address(host[1:-1])
        except ValueError:
            _fail("invalid_connection")
        return host
    if ":" in host:
        try:
            IPv6Address(host)
        except ValueError:
            _fail("invalid_connection")
        return host
    host = host.rstrip(".")
    labels = host.split(".")
    if not host or any(not label or not _HOST_LABEL.fullmatch(label) for label in labels):
        _fail("invalid_connection")
    return host


def _public_host(value: Any) -> str:
    """A host for display, with any accidental URL userinfo removed."""
    raw = value.strip() if isinstance(value, str) else ""
    if not raw:
        return ""
    if "://" in raw:
        try:
            host = urlsplit(raw).hostname or ""
        except ValueError:
            return ""
        return host
    return raw.rsplit("@", 1)[-1]


def _public_url(value: Any) -> str:
    """An URL for display, with any password and HTTP userinfo removed."""
    raw = value.strip() if isinstance(value, str) else ""
    if not raw:
        return ""
    if "://" in raw:
        try:
            parts = urlsplit(raw)
        except ValueError:
            return ""
        netloc = parts.netloc
        if "@" in netloc:
            userinfo, host = netloc.rsplit("@", 1)
            if parts.scheme.lower() in ("http", "https"):
                netloc = host
            else:
                user = userinfo.split(":", 1)[0]
                netloc = f"{user}@{host}" if user else host
        return urlunsplit((parts.scheme, netloc, parts.path, parts.query, parts.fragment))
    # scp-like `user:password@host:path`
    if "@" in raw:
        userinfo, rest = raw.split("@", 1)
        return rest if ":" in userinfo else raw
    return raw


def _secret(s: Settings, values: dict[str, Any], field: str) -> str:
    current = getattr(s, field, "")
    if not isinstance(current, str):
        current = ""
    if field not in values:
        return current
    raw = values[field]
    if raw is None:
        return ""
    if not isinstance(raw, str):
        _fail("invalid_connection")
    if raw == "":
        return current
    return _check_secret(field, raw)


def _check_secret(field: str, raw: str) -> str:
    if field == "git_sync_ssh_key":
        return _check_private_key(raw)
    if _SINGLE_LINE_CONTROL.search(raw):
        _fail("invalid_connection")
    if field in _PASSWORD_SECRETS:
        return raw
    if any(char.isspace() for char in raw):
        _fail("invalid_connection")
    return raw


def _check_private_key(raw: str) -> str:
    """Only the text of a private key, never a path the browser picked."""
    key = raw.strip()
    lines = key.splitlines()
    head = lines[0].strip() if lines else ""
    if not head.startswith("-----BEGIN ") or not head.endswith("PRIVATE KEY-----"):
        _fail("invalid_connection")
    if not any(
        line.strip().startswith("-----END ") and line.strip().endswith("PRIVATE KEY-----")
        for line in lines[1:]
    ):
        _fail("invalid_connection")
    if len(key) > 100_000:
        _fail("invalid_connection")
    return key


def _kept_without_reentry(s: Settings, values: dict[str, Any], field: str) -> bool:
    """True when a non-empty credential is retained without being sent again."""
    if not (getattr(s, field, "") or ""):
        return False
    return field not in values or values[field] == ""


def _target_changed(old: Any, new: Any, old_security: Any = None, new_security: Any = None) -> bool:
    if not new:
        return False
    if old != new:
        return True
    return bool(old) and old_security != new_security


def _reject_kept_secrets(s: Settings, values: dict[str, Any], fields: tuple[str, ...]) -> None:
    if any(_kept_without_reentry(s, values, field) for field in fields):
        _fail("connection_changed")


# -- Git -------------------------------------------------------------------


def _git_target(raw: str) -> tuple[str, str]:
    """``(kind, normalized url)`` for https and SSH only; ValueError otherwise."""
    value = raw.strip().rstrip("/")
    if not value or value.startswith("-") or "\\" in value:
        _fail("invalid_git_target")
    if _SINGLE_LINE_CONTROL.search(value) or any(char.isspace() for char in value):
        _fail("invalid_git_target")

    if "://" in value:
        try:
            parts = urlsplit(value)
            port = parts.port
        except ValueError:
            _fail("invalid_git_target")
        scheme = parts.scheme.lower()
        if scheme not in ("https", "ssh") or not parts.hostname:
            _fail("invalid_git_target")
        if parts.query or parts.fragment:
            _fail("invalid_git_target")
        host = _host(parts.hostname)
        netloc = f"[{host}]" if ":" in host else host
        if port is not None:
            _port(port)
            netloc += f":{port}"
        path = _repo_path(parts.path, allow_leading_slash=True)
        if scheme == "https" and (parts.username is not None or parts.password is not None):
            _fail("invalid_git_target")
        if scheme == "ssh":
            if parts.password is not None:
                _fail("invalid_git_target")
            user = unquote(parts.username or "")
            if user:
                if not _SSH_USER.fullmatch(user):
                    _fail("invalid_git_target")
                netloc = f"{user}@{netloc}"
        return scheme, f"{scheme}://{netloc}/{path}"

    match = _SCP_TARGET.fullmatch(value)
    if match is None:
        _fail("invalid_git_target")
    user = match.group("user")
    host = _host(match.group("host"))
    path = _repo_path(match.group("path"))
    return "ssh", f"{user}@{host}:{path}"


def _repo_path(raw: str, *, allow_leading_slash: bool = False) -> str:
    """A repository path with no escape, option or empty segment."""
    path = unquote(raw).replace("\\", "/")
    segments = [part for part in path.split("/") if part not in ("", ".")]
    if not segments or any(part == ".." for part in segments):
        _fail("invalid_git_target")
    if (path.startswith("/") and not allow_leading_slash) or any(
        _SINGLE_LINE_CONTROL.search(part)
        or any(char.isspace() for char in part)
        or "?" in part
        or "#" in part
        for part in segments
    ):
        _fail("invalid_git_target")
    return "/".join(segments)


def _git_branch(value: Any, *, required: bool) -> str:
    branch = _text(value)
    if not branch:
        if required:
            _fail("invalid_git_target")
        return ""
    if (
        branch.startswith(("-", "/"))
        or branch.endswith(("/", "."))
        or branch.endswith(".lock")
        or ".." in branch
        or "@{" in branch
        or "//" in branch
        or any(char in branch for char in " ~^:?*[\\")
    ):
        _fail("invalid_git_target")
    if any(
        not part or part.startswith(".") or part.endswith(".") or part.endswith(".lock")
        for part in branch.split("/")
    ):
        _fail("invalid_git_target")
    return branch


def _git_path(value: Any) -> str:
    path = _text(value).replace("\\", "/")
    if not path:
        return ""
    if path.startswith("/") or ":" in path:
        _fail("invalid_git_target")
    segments = [part for part in path.split("/") if part not in ("", ".")]
    if not segments or any(part == ".." for part in segments) or segments[0] == ".git":
        _fail("invalid_git_target")
    return "/".join(segments)


def _prepare_git(s: Settings, values: dict[str, Any]) -> dict[str, Any]:
    if "git_sync_repo_url" in values:
        repo = _text(values["git_sync_repo_url"])
        target_kind, repo = _git_target(repo) if repo else ("", "")
        compare_target = repo
    else:
        repo = s.git_sync_repo_url
        compare_target = _git_compare(repo)
        target_kind = _git_kind(repo)

    branch = (
        _git_branch(values["git_sync_branch"], required=bool(repo))
        if "git_sync_branch" in values
        else s.git_sync_branch
    )
    path = _git_path(values["git_sync_path"]) if "git_sync_path" in values else s.git_sync_path
    username = (
        _text(values["git_sync_username"]) if "git_sync_username" in values else s.git_sync_username
    )
    if ":" in username or any(char.isspace() for char in username):
        _fail("invalid_connection")
    author_name = (
        _text(values["git_sync_author_name"])
        if "git_sync_author_name" in values
        else s.git_sync_author_name
    )
    author_email = (
        _text(values["git_sync_author_email"])
        if "git_sync_author_email" in values
        else s.git_sync_author_email
    )
    if repo and (not author_name or not author_email):
        _fail("invalid_connection")
    mask_passwords = (
        _bool(values["git_sync_mask_passwords"])
        if "git_sync_mask_passwords" in values
        else s.git_sync_mask_passwords
    )
    token = _secret(s, values, "git_sync_token")
    ssh_key = _secret(s, values, "git_sync_ssh_key")

    if target_kind == "ssh" and token:
        # A token is an HTTP credential and is never sent over SSH.
        if "git_sync_token" in values and values["git_sync_token"] not in (None, ""):
            _fail("invalid_git_target")
        _fail("connection_changed")
    if target_kind == "https" and "git_sync_ssh_key" in values:
        supplied = values["git_sync_ssh_key"]
        if isinstance(supplied, str) and supplied.strip():
            _fail("invalid_git_target")
    if target_kind == "ssh" and not ssh_key:
        _fail("credentials_required")

    old_target = _git_compare(s.git_sync_repo_url)
    if _target_changed(old_target, compare_target):
        if target_kind == "ssh":
            _reject_kept_secrets(s, values, ("git_sync_ssh_key",))
        else:
            _reject_kept_secrets(s, values, ("git_sync_token",))

    return {
        "git_sync_repo_url": repo,
        "git_sync_branch": branch,
        "git_sync_path": path,
        "git_sync_username": username,
        "git_sync_author_name": author_name,
        "git_sync_author_email": author_email,
        "git_sync_mask_passwords": mask_passwords,
        "git_sync_token": token,
        "git_sync_ssh_key": ssh_key,
    }


def _git_kind(raw: str) -> str:
    try:
        return _git_target(raw)[0]
    except ValueError:
        return ""


def _git_compare(raw: str) -> str:
    """A normalized target for change detection, even for a legacy URL."""
    try:
        return _git_target(raw)[1]
    except ValueError:
        return _public_url(raw).rstrip("/")


# -- MQTT importers --------------------------------------------------------


def _prepare_mqtt(s: Settings, kind: str, values: dict[str, Any]) -> dict[str, Any]:
    host = _host(values[f"{kind}_mqtt_host"]) if f"{kind}_mqtt_host" in values else getattr(s, f"{kind}_mqtt_host")
    port = (
        _port(values[f"{kind}_mqtt_port"])
        if f"{kind}_mqtt_port" in values
        else getattr(s, f"{kind}_mqtt_port")
    )
    username = (
        _text(values[f"{kind}_mqtt_username"])
        if f"{kind}_mqtt_username" in values
        else getattr(s, f"{kind}_mqtt_username")
    )
    tls = (
        _bool(values[f"{kind}_mqtt_tls"])
        if f"{kind}_mqtt_tls" in values
        else getattr(s, f"{kind}_mqtt_tls")
    )
    tls_insecure = (
        _bool(values[f"{kind}_mqtt_tls_insecure"])
        if f"{kind}_mqtt_tls_insecure" in values
        else getattr(s, f"{kind}_mqtt_tls_insecure")
    )
    topic = (
        _text(values["zigbee_base_topic"], strip=False)
        if kind == "zigbee" and "zigbee_base_topic" in values
        else s.zigbee_base_topic if kind == "zigbee" else None
    )
    prefix = (
        _text(values["zwave_prefix"])
        if kind == "zwave" and "zwave_prefix" in values
        else s.zwave_prefix if kind == "zwave" else None
    )
    gateway = (
        _text(values["zwave_gateway_name"])
        if kind == "zwave" and "zwave_gateway_name" in values
        else s.zwave_gateway_name if kind == "zwave" else None
    )
    if kind == "zigbee" and host and (not topic or not topic.strip("/")):
        _fail("invalid_connection")
    if kind == "zwave" and host and (not prefix or not gateway):
        _fail("invalid_connection")

    password = _secret(s, values, f"{kind}_mqtt_password")

    old_host = _public_host(getattr(s, f"{kind}_mqtt_host"))
    old_target = (
        (normalize_host(old_host), getattr(s, f"{kind}_mqtt_port")) if old_host else ()
    )
    new_target = (normalize_host(host), port) if host else ()
    old_security = (
        getattr(s, f"{kind}_mqtt_tls"),
        getattr(s, f"{kind}_mqtt_tls_insecure"),
    )
    if _target_changed(old_target, new_target, old_security, (tls, tls_insecure)):
        _reject_kept_secrets(s, values, (f"{kind}_mqtt_password",))

    result: dict[str, Any] = {
        f"{kind}_mqtt_host": host,
        f"{kind}_mqtt_port": port,
        f"{kind}_mqtt_username": username,
        f"{kind}_mqtt_tls": tls,
        f"{kind}_mqtt_tls_insecure": tls_insecure,
        f"{kind}_mqtt_password": password,
    }
    if kind == "zigbee":
        result["zigbee_base_topic"] = topic
    else:
        result["zwave_prefix"] = prefix
        result["zwave_gateway_name"] = gateway
    return result


# -- Proxmox ---------------------------------------------------------------


def _prepare_proxmox(s: Settings, values: dict[str, Any]) -> dict[str, Any]:
    host = _host(values["proxmox_host"]) if "proxmox_host" in values else s.proxmox_host
    port = _port(values["proxmox_port"]) if "proxmox_port" in values else s.proxmox_port
    token_id = (
        _text(values["proxmox_token_id"])
        if "proxmox_token_id" in values
        else s.proxmox_token_id
    )
    verify_tls = (
        _bool(values["proxmox_verify_tls"])
        if "proxmox_verify_tls" in values
        else s.proxmox_verify_tls
    )
    if token_id and any(char.isspace() for char in token_id):
        _fail("invalid_connection")
    token_secret = _secret(s, values, "proxmox_token_secret")

    endpoints = (
        _proxmox_endpoints(s, values["proxmox_endpoints"])
        if "proxmox_endpoints" in values
        else list(s.proxmox_endpoints)
    )

    if host:
        if not token_id or not token_secret:
            _fail("credentials_required")
        old_host = _public_host(s.proxmox_host)
        old_target = (
            (normalize_host(old_host), s.proxmox_port) if old_host else ()
        )
        new_target = (normalize_host(host), port)
        if _target_changed(old_target, new_target, s.proxmox_verify_tls, verify_tls):
            _reject_kept_secrets(s, values, ("proxmox_token_secret",))

    return {
        "proxmox_host": host,
        "proxmox_port": port,
        "proxmox_token_id": token_id,
        "proxmox_verify_tls": verify_tls,
        "proxmox_token_secret": token_secret,
        "proxmox_endpoints": endpoints,
    }


def _proxmox_endpoints(s: Settings, raw: Any) -> list[ProxmoxEndpoint]:
    if not isinstance(raw, list):
        _fail("invalid_connection")
    old_by_key = {
        (normalize_host(endpoint.host), endpoint.port, endpoint.token_id): endpoint
        for endpoint in s.proxmox_endpoints
    }
    old_by_name = {
        endpoint.name: endpoint for endpoint in s.proxmox_endpoints if endpoint.name
    }
    allowed = {
        "name",
        "host",
        "port",
        "token_id",
        "verify_tls",
        "token_secret",
        "token_secret_set",
    }
    endpoints: list[ProxmoxEndpoint] = []

    for index, item in enumerate(raw):
        if not isinstance(item, dict) or set(item) - allowed:
            _fail("invalid_connection")
        name = _text(item.get("name", ""))
        endpoint_host = _host(item.get("host"), required=True)
        endpoint_port = _port(item.get("port", 8006))
        endpoint_token_id = _text(item.get("token_id"))
        if not endpoint_token_id:
            _fail("credentials_required")
        endpoint_verify = _bool(item.get("verify_tls", True))
        has_secret = "token_secret" in item
        supplied = item.get("token_secret")
        if supplied is not None and not isinstance(supplied, str):
            _fail("invalid_connection")

        old = old_by_key.get(
            (normalize_host(endpoint_host), endpoint_port, endpoint_token_id)
        )
        clearing = has_secret and supplied is None
        keeping = not has_secret or supplied == ""
        if (keeping or clearing) and old is not None and old.verify_tls and not endpoint_verify:
            # Withdrawing TLS verification requires re-entering the secret.
            _fail("connection_changed")
        if clearing:
            secret = ""
        elif keeping:
            secret = old.token_secret if old else ""
        else:
            secret = _check_secret("proxmox_token_secret", supplied)
        if not secret and old is None:
            same_entry = old_by_name.get(name) if name else None
            if same_entry is None and index < len(s.proxmox_endpoints):
                same_entry = s.proxmox_endpoints[index]
            if same_entry is not None and same_entry.token_secret:
                _fail("connection_changed")
            # A brand-new endpoint still has to arrive with its own credential.
            _fail("credentials_required")

        try:
            endpoints.append(
                ProxmoxEndpoint(
                    name=name,
                    host=endpoint_host,
                    port=endpoint_port,
                    token_id=endpoint_token_id,
                    token_secret=secret,
                    verify_tls=endpoint_verify,
                )
            )
        except ValueError:
            _fail("invalid_connection")
    return endpoints


# -- Unraid ----------------------------------------------------------------


def _prepare_unraid(s: Settings, values: dict[str, Any]) -> dict[str, Any]:
    host = _host(values["unraid_host"]) if "unraid_host" in values else s.unraid_host
    use_https = (
        _bool(values["unraid_use_https"])
        if "unraid_use_https" in values
        else s.unraid_use_https
    )
    port = (
        _port(values["unraid_port"], allow_none=True)
        if "unraid_port" in values
        else s.unraid_port
    )
    verify_tls = (
        _bool(values["unraid_verify_tls"])
        if "unraid_verify_tls" in values
        else s.unraid_verify_tls
    )
    api_key = _secret(s, values, "unraid_api_key")
    if host and not api_key:
        _fail("credentials_required")

    old_host = _public_host(s.unraid_host)
    old_port = s.unraid_effective_port if old_host else None
    new_port = port or (443 if use_https else 80)
    old_target = (normalize_host(old_host), old_port) if old_host else ()
    new_target = (normalize_host(host), new_port) if host else ()
    if _target_changed(
        old_target,
        new_target,
        (s.unraid_use_https, s.unraid_verify_tls),
        (use_https, verify_tls),
    ):
        _reject_kept_secrets(s, values, ("unraid_api_key",))

    return {
        "unraid_host": host,
        "unraid_use_https": use_https,
        "unraid_port": port,
        "unraid_verify_tls": verify_tls,
        "unraid_api_key": api_key,
    }


# -- UniFi -----------------------------------------------------------------


def _legacy_unifi_target(raw: Any) -> tuple[str, int | None] | None:
    if raw is None:
        return None
    if not isinstance(raw, str):
        _fail("invalid_connection")
    value = raw.strip()
    if not value:
        return None
    if "://" not in value:
        value = f"https://{value}"
    try:
        parts = urlsplit(value)
        port = parts.port
    except ValueError:
        _fail("invalid_connection")
    if parts.scheme.lower() not in ("http", "https") or not parts.hostname:
        _fail("invalid_connection")
    if parts.username is not None or parts.password is not None:
        _fail("invalid_connection")
    if parts.query or parts.fragment:
        _fail("invalid_connection")
    if port is not None:
        _port(port)
    return _host(parts.hostname), port


def _prepare_unifi(s: Settings, values: dict[str, Any]) -> dict[str, Any]:
    legacy = _legacy_unifi_target(values["unifi_url"]) if "unifi_url" in values else None

    if "unifi_host" in values:
        host = _host(values["unifi_host"])
        if legacy and host and normalize_host(host) != normalize_host(legacy[0]):
            _fail("invalid_connection")
    elif legacy:
        host = legacy[0]
    else:
        host = _public_host(s.unifi_effective_host)

    if "unifi_port" in values:
        port = _port(values["unifi_port"])
        if legacy and legacy[1] is not None and port != legacy[1]:
            _fail("invalid_connection")
    elif legacy:
        port = legacy[1] or s.unifi_port
    else:
        port = s.unifi_effective_port

    site = _text(values["unifi_site"]) if "unifi_site" in values else s.unifi_site
    username = (
        _text(values["unifi_username"])
        if "unifi_username" in values
        else s.unifi_username
    )
    verify_tls = (
        _bool(values["unifi_verify_tls"])
        if "unifi_verify_tls" in values
        else s.unifi_verify_tls
    )
    password = _secret(s, values, "unifi_password")
    api_key = _secret(s, values, "unifi_api_key")

    if host:
        if not site:
            _fail("invalid_connection")
        if not api_key and not (username and password):
            _fail("credentials_required")

    old_host = _public_host(s.unifi_effective_host)
    old_target = (normalize_host(old_host), s.unifi_effective_port) if old_host else ()
    new_target = (normalize_host(host), port) if host else ()
    if _target_changed(old_target, new_target, s.unifi_verify_tls, verify_tls):
        _reject_kept_secrets(s, values, _SECRET_FIELDS["unifi"])

    return {
        "unifi_host": host,
        "unifi_port": port,
        "unifi_site": site,
        "unifi_username": username,
        "unifi_verify_tls": verify_tls,
        "unifi_password": password,
        "unifi_api_key": api_key,
        # A save through the UI only keeps the split host/port.
        "unifi_url": "",
    }


# -- Omada -----------------------------------------------------------------


def _omada_url(raw: Any) -> str:
    value = _text(raw)
    if not value:
        return ""
    if "://" not in value:
        value = f"https://{value}"
    try:
        parts = urlsplit(value)
        port = parts.port
    except ValueError:
        _fail("invalid_connection")
    if parts.scheme.lower() not in ("http", "https") or not parts.hostname:
        _fail("invalid_connection")
    if parts.username is not None or parts.password is not None:
        _fail("invalid_connection")
    if parts.query or parts.fragment:
        _fail("invalid_connection")
    host = _host(parts.hostname)
    netloc = f"[{host}]" if ":" in host else host
    if port is not None:
        _port(port)
        netloc += f":{port}"
    path = parts.path.rstrip("/")
    return f"{parts.scheme.lower()}://{netloc}{path}"


def _omada_compare(raw: str) -> str:
    try:
        return _omada_url(raw)
    except ValueError:
        return _public_url(raw).rstrip("/")


def _prepare_omada(s: Settings, values: dict[str, Any]) -> dict[str, Any]:
    if "omada_url" in values:
        url = _omada_url(values["omada_url"])
        compare_target = url
    else:
        url = s.omada_url
        compare_target = _omada_compare(url)
    omada_id = _text(values["omada_id"]) if "omada_id" in values else s.omada_id
    client_id = (
        _text(values["omada_client_id"])
        if "omada_client_id" in values
        else s.omada_client_id
    )
    site = _text(values["omada_site"]) if "omada_site" in values else s.omada_site
    verify_tls = (
        _bool(values["omada_verify_tls"])
        if "omada_verify_tls" in values
        else s.omada_verify_tls
    )
    client_secret = _secret(s, values, "omada_client_secret")

    if url and (not client_id or not client_secret):
        _fail("credentials_required")

    old_target = _omada_compare(s.omada_url)
    if _target_changed(old_target, compare_target, s.omada_verify_tls, verify_tls):
        _reject_kept_secrets(s, values, ("omada_client_secret",))

    return {
        "omada_url": url,
        "omada_id": omada_id,
        "omada_client_id": client_id,
        "omada_site": site,
        "omada_verify_tls": verify_tls,
        "omada_client_secret": client_secret,
    }


# -- Tailscale -------------------------------------------------------------


def _prepare_tailscale(s: Settings, values: dict[str, Any]) -> dict[str, Any]:
    tailnet = (
        _text(values["tailscale_tailnet"], strip=False)
        if "tailscale_tailnet" in values
        else s.tailscale_tailnet
    )
    oauth_client_id = (
        _text(values["tailscale_oauth_client_id"])
        if "tailscale_oauth_client_id" in values
        else s.tailscale_oauth_client_id
    )
    api_key = _secret(s, values, "tailscale_api_key")
    oauth_secret = _secret(s, values, "tailscale_oauth_client_secret")

    if not api_key and (oauth_client_id or oauth_secret) and not (
        oauth_client_id and oauth_secret
    ):
        _fail("credentials_required")

    return {
        "tailscale_tailnet": tailnet,
        "tailscale_oauth_client_id": oauth_client_id,
        "tailscale_api_key": api_key,
        "tailscale_oauth_client_secret": oauth_secret,
    }


# -- Public API ------------------------------------------------------------


def _configured(s: Settings, kind: str) -> bool:
    if kind == "git":
        return bool(s.git_sync_repo_url)
    if kind in ("zigbee", "zwave"):
        return bool(getattr(s, f"{kind}_mqtt_host"))
    if kind == "proxmox":
        primary = bool(s.proxmox_host and s.proxmox_token_id and s.proxmox_token_secret)
        extra = any(e.host and e.token_id and e.token_secret for e in s.proxmox_endpoints)
        return primary or extra
    if kind == "unraid":
        return bool(s.unraid_host and s.unraid_api_key)
    if kind == "unifi":
        return bool(s.unifi_effective_host and s.unifi_credentials_configured)
    if kind == "omada":
        return bool(s.omada_url and s.omada_client_id and s.omada_client_secret)
    if kind == "tailscale":
        return s.tailscale_credentials_configured
    return False


def _state_values(s: Settings, kind: str) -> dict[str, Any]:
    if kind == "git":
        return {
            "git_sync_repo_url": _public_url(s.git_sync_repo_url),
            "git_sync_branch": s.git_sync_branch,
            "git_sync_path": s.git_sync_path,
            "git_sync_username": s.git_sync_username,
            "git_sync_author_name": s.git_sync_author_name,
            "git_sync_author_email": s.git_sync_author_email,
            "git_sync_mask_passwords": s.git_sync_mask_passwords,
        }
    if kind in ("zigbee", "zwave"):
        values = {
            f"{kind}_mqtt_host": _public_host(getattr(s, f"{kind}_mqtt_host")),
            f"{kind}_mqtt_port": getattr(s, f"{kind}_mqtt_port"),
            f"{kind}_mqtt_username": getattr(s, f"{kind}_mqtt_username"),
            f"{kind}_mqtt_tls": getattr(s, f"{kind}_mqtt_tls"),
            f"{kind}_mqtt_tls_insecure": getattr(s, f"{kind}_mqtt_tls_insecure"),
        }
        if kind == "zigbee":
            values["zigbee_base_topic"] = s.zigbee_base_topic
        else:
            values["zwave_prefix"] = s.zwave_prefix
            values["zwave_gateway_name"] = s.zwave_gateway_name
        return values
    if kind == "proxmox":
        return {
            "proxmox_host": _public_host(s.proxmox_host),
            "proxmox_port": s.proxmox_port,
            "proxmox_token_id": s.proxmox_token_id,
            "proxmox_verify_tls": s.proxmox_verify_tls,
            "proxmox_endpoints": [
                {
                    "name": endpoint.name,
                    "host": _public_host(endpoint.host),
                    "port": endpoint.port,
                    "token_id": endpoint.token_id,
                    "verify_tls": endpoint.verify_tls,
                    "token_secret_set": bool(endpoint.token_secret),
                }
                for endpoint in s.proxmox_endpoints
            ],
        }
    if kind == "unraid":
        return {
            "unraid_host": _public_host(s.unraid_host),
            "unraid_use_https": s.unraid_use_https,
            "unraid_port": s.unraid_port,
            "unraid_verify_tls": s.unraid_verify_tls,
        }
    if kind == "unifi":
        return {
            "unifi_host": _public_host(s.unifi_effective_host),
            "unifi_port": s.unifi_effective_port,
            "unifi_site": s.unifi_site,
            "unifi_username": s.unifi_username,
            "unifi_verify_tls": s.unifi_verify_tls,
        }
    if kind == "omada":
        return {
            "omada_url": _public_url(s.omada_url),
            "omada_id": s.omada_id,
            "omada_client_id": s.omada_client_id,
            "omada_site": s.omada_site,
            "omada_verify_tls": s.omada_verify_tls,
        }
    if kind == "tailscale":
        return {
            "tailscale_tailnet": s.tailscale_tailnet,
            "tailscale_oauth_client_id": s.tailscale_oauth_client_id,
        }
    _fail("unknown_provider")
    return {}


def connection_state(s: Settings, kind: str, overridden: bool) -> dict[str, Any]:
    """The public state of one provider; secrets are named, never returned."""
    if kind not in _PUBLIC_FIELDS:
        _fail("unknown_provider")
    return {
        "kind": kind,
        "configured": _configured(s, kind),
        "overridden": bool(overridden),
        "values": _state_values(s, kind),
        "secrets": [
            field for field in _SECRET_FIELDS[kind] if getattr(s, field, "")
        ],
    }


def prepare_connection(s: Settings, kind: str, values: dict[str, Any]) -> dict[str, Any]:
    """Validate ``values`` and return the complete Settings override for ``kind``."""
    if kind not in _PUBLIC_FIELDS:
        _fail("unknown_provider")
    if not isinstance(values, dict):
        _fail("invalid_connection")
    allowed = set(_PUBLIC_FIELDS[kind]) | set(_SECRET_FIELDS[kind])
    if kind == "unifi":
        allowed.add("unifi_url")
    if set(values) - allowed:
        _fail("invalid_connection")

    if kind == "git":
        return _prepare_git(s, values)
    if kind in ("zigbee", "zwave"):
        return _prepare_mqtt(s, kind, values)
    if kind == "proxmox":
        return _prepare_proxmox(s, values)
    if kind == "unraid":
        return _prepare_unraid(s, values)
    if kind == "unifi":
        return _prepare_unifi(s, values)
    if kind == "omada":
        return _prepare_omada(s, values)
    return _prepare_tailscale(s, values)


def empty_connection(kind: str) -> dict[str, Any]:
    """A disconnected provider: no target, no credential, default transports."""
    if kind == "git":
        return {
            "git_sync_repo_url": "",
            "git_sync_branch": "main",
            "git_sync_path": "",
            "git_sync_username": "git",
            "git_sync_author_name": "Homelable",
            "git_sync_author_email": "homelable@localhost",
            "git_sync_mask_passwords": False,
            "git_sync_token": "",
            "git_sync_ssh_key": "",
        }
    if kind == "zigbee":
        return {
            "zigbee_mqtt_host": "",
            "zigbee_mqtt_port": 1883,
            "zigbee_mqtt_username": "",
            "zigbee_mqtt_password": "",
            "zigbee_base_topic": "zigbee2mqtt",
            "zigbee_mqtt_tls": False,
            "zigbee_mqtt_tls_insecure": False,
        }
    if kind == "zwave":
        return {
            "zwave_mqtt_host": "",
            "zwave_mqtt_port": 1883,
            "zwave_mqtt_username": "",
            "zwave_mqtt_password": "",
            "zwave_prefix": "zwave",
            "zwave_gateway_name": "zwavejs2mqtt",
            "zwave_mqtt_tls": False,
            "zwave_mqtt_tls_insecure": False,
        }
    if kind == "proxmox":
        return {
            "proxmox_host": "",
            "proxmox_port": 8006,
            "proxmox_token_id": "",
            "proxmox_token_secret": "",
            "proxmox_verify_tls": True,
            "proxmox_endpoints": [],
        }
    if kind == "unraid":
        return {
            "unraid_host": "",
            "unraid_api_key": "",
            "unraid_use_https": False,
            "unraid_port": None,
            "unraid_verify_tls": False,
        }
    if kind == "unifi":
        return {
            "unifi_host": "",
            "unifi_port": 443,
            "unifi_site": "default",
            "unifi_username": "",
            "unifi_password": "",
            "unifi_api_key": "",
            "unifi_verify_tls": False,
            "unifi_url": "",
        }
    if kind == "omada":
        return {
            "omada_url": "",
            "omada_id": "",
            "omada_client_id": "",
            "omada_client_secret": "",
            "omada_site": "",
            "omada_verify_tls": False,
        }
    if kind == "tailscale":
        return {
            "tailscale_tailnet": "-",
            "tailscale_api_key": "",
            "tailscale_oauth_client_id": "",
            "tailscale_oauth_client_secret": "",
        }
    _fail("unknown_provider")
    return {}
