import pytest

from app.services.check_target import retarget_check

OLD_IP = "192.0.2.10"
NEW_IP = "192.0.2.20"


@pytest.mark.parametrize(
    ("target", "expected"),
    [
        (OLD_IP, NEW_IP),
        (f"{OLD_IP}:0080", f"{NEW_IP}:0080"),
        (f"http://{OLD_IP}?#", f"http://{NEW_IP}?#"),
        (
            f"HTTPS://{OLD_IP}:00443/a/{OLD_IP}/%2f?host={OLD_IP}&name=a+b#@{OLD_IP}",
            f"HTTPS://{NEW_IP}:00443/a/{OLD_IP}/%2f?host={OLD_IP}&name=a+b#@{OLD_IP}",
        ),
    ],
)
def test_retargets_only_the_host(target, expected):
    assert retarget_check(target, OLD_IP, NEW_IP) == expected


@pytest.mark.parametrize(
    "target",
    [
        None,
        "",
        "nas.local",
        "192.0.2.100:80",
        f"http://nas.local/{OLD_IP}?host={OLD_IP}#{OLD_IP}",
        f"http://{OLD_IP}.example.org",
        f"http://user:pass@{OLD_IP}",
        f"http://{OLD_IP}@nas.local",
        f"http://[{OLD_IP}]/",
        "http://[2001:db8::1]/",
        f"ftp://{OLD_IP}",
        f"{OLD_IP}/health",
        f" {OLD_IP}",
        f"http://{OLD_IP}/bad path",
        f"http://{OLD_IP}/%zz",
        f"http://{OLD_IP}:/",
        f"http://{OLD_IP}:abc/",
        f"http://{OLD_IP}:65536/",
    ],
)
def test_preserves_nonmatching_or_invalid_target(target):
    assert retarget_check(target, OLD_IP, NEW_IP) == target


@pytest.mark.parametrize("ip", ["192.0.2.256", "192.0.2.010", "192.0.2.10/24", "192.0.2.10,192.0.2.11", "::1"])
def test_rejects_invalid_old_or_new_ipv4(ip):
    assert retarget_check(OLD_IP, OLD_IP, ip) == OLD_IP
    assert retarget_check(ip, ip, NEW_IP) == ip
