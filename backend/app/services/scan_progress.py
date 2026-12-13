"""Live scan snapshots for the API. Only the event loop mutates these objects.

Like scan cancellation, live state belongs to the worker running the task.
Write a final snapshot to scan_runs, without a SQLite commit per host.
"""
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

DEFAULT_HOST_TIMEOUT = 300


@dataclass
class ScanProgress:
    range_count: int
    host_timeout_seconds: int
    labels: dict[str, str] = field(default_factory=dict)
    stage: str = "discovery"
    range_index: int = 0
    current_range: str = ""
    total: int = 0
    completed: int = 0
    _previous: int = 0
    active: dict[str, dict[str, Any]] = field(default_factory=dict)
    timed_out: list[str] = field(default_factory=list)
    devices_found: int = 0

    def begin_range(self, cidr: str) -> None:
        self.stage = "discovery"
        self.range_index += 1
        self.current_range = cidr
        self._previous += self.completed
        self.completed = self.total = 0

    def start(self, ip: str, hostname: str | None = None) -> None:
        self.active[ip] = {
            "ip": ip,
            "label": self.labels.get(ip) or hostname,
            "started_at": datetime.now(timezone.utc).isoformat(),
        }

    def timeout(self, ip: str) -> None:
        if ip not in self.timed_out:
            self.timed_out.append(ip)

    def snapshot(self, status: str = "running") -> dict[str, Any]:
        terminal = status != "running"
        previous = self._previous if terminal or self.stage == "finishing" else 0
        return {
            "stage": status if terminal else self.stage,
            "range_index": self.range_index,
            "range_count": self.range_count,
            "range": self.current_range,
            "completed": previous + self.completed,
            "total": previous + self.total,
            "active": [] if terminal else list(self.active.values()),
            "timed_out": list(self.timed_out),
            "host_timeout_seconds": self.host_timeout_seconds,
        }


live_scans: dict[str, ScanProgress] = {}
