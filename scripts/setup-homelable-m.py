#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Homelable-m 本地初始化：创建根目录 .env.homelable-m。

只使用 Python 3 标准库。优先调用本机已安装的 bcrypt；没有时使用已构建的
backend 镜像，在无网络的临时容器里通过 stdin 读取密码并计算 bcrypt。
密码不会出现在命令行参数、环境变量或日志中。

生成的配置不覆盖已有文件，权限为 0600。
"""

from __future__ import annotations

import argparse
import getpass
import os
import secrets
import shutil
import subprocess
import sys
from pathlib import Path
from typing import NoReturn

ROOT = Path(__file__).resolve().parent.parent
ENV_PATH = ROOT / ".env.homelable-m"
DEFAULT_IMAGE = "homelable-m-backend:local"
PASSWORD_MIN_LENGTH = 8
BCRYPT_MAX_BYTES = 72


def fail(message: str) -> NoReturn:
    print(f"错误：{message}", file=sys.stderr)
    raise SystemExit(1)


def ask_username() -> str:
    value = input("管理员用户名 [admin]: ").strip() or "admin"
    if any(char in value for char in "\r\n=#\x00"):
        fail("用户名不能包含换行、等号、井号或空字符。")
    return value


def ask_password() -> str:
    while True:
        password = getpass.getpass("管理员密码（输入时不显示）: ")
        if len(password) < PASSWORD_MIN_LENGTH:
            print(f"密码至少需要 {PASSWORD_MIN_LENGTH} 个字符。", file=sys.stderr)
            continue
        if "\x00" in password:
            print("密码不能包含空字符。", file=sys.stderr)
            continue
        if len(password.encode("utf-8")) > BCRYPT_MAX_BYTES:
            print(
                f"密码的 UTF-8 长度不能超过 {BCRYPT_MAX_BYTES} 字节，"
                "请缩短后重试。",
                file=sys.stderr,
            )
            continue
        confirmation = getpass.getpass("再次输入管理员密码: ")
        if password != confirmation:
            print("两次输入不一致，请重试。", file=sys.stderr)
            continue
        return password


def hash_with_local_bcrypt(password: str) -> str:
    import bcrypt  # 延迟导入，未安装时回退到容器

    return bcrypt.hashpw(
        password.encode("utf-8"), bcrypt.gensalt()
    ).decode("ascii")


def docker_binary() -> str:
    docker = shutil.which("docker")
    if not docker:
        fail(
            "未安装本机 bcrypt，也找不到 docker。请先安装 bcrypt"
            "（例如在 backend 虚拟环境中运行本脚本），或安装 Docker 后重试。"
        )
    return docker


def ensure_backend_image(docker: str, image: str) -> None:
    inspect = subprocess.run(
        [docker, "image", "inspect", image],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    if inspect.returncode == 0:
        return
    print(
        f"未找到镜像 {image}，正在从源码构建 backend（首次可能较慢）...",
        file=sys.stderr,
    )
    build = subprocess.run(
        [
            docker,
            "build",
            "--file",
            "Dockerfile.backend",
            "--tag",
            image,
            ".",
        ],
        cwd=str(ROOT),
        check=False,
    )
    if build.returncode != 0:
        fail("backend 镜像构建失败，请检查 Docker 输出后重试。")


def hash_with_docker(password: str, image: str) -> str:
    docker = docker_binary()
    ensure_backend_image(docker, image)
    code = (
        "import sys,bcrypt;"
        "p=sys.stdin.buffer.read().decode('utf-8');"
        "sys.stdout.write("
        "bcrypt.hashpw(p.encode('utf-8'),bcrypt.gensalt()).decode('ascii')"
        ")"
    )
    result = subprocess.run(
        [
            docker,
            "run",
            "--rm",
            "-i",
            "--network",
            "none",
            "--entrypoint",
            "python",
            image,
            "-c",
            code,
        ],
        input=password.encode("utf-8"),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=False,
    )
    if result.returncode != 0:
        detail = result.stderr.decode("utf-8", errors="replace").strip()
        fail("容器内 bcrypt 计算失败。" + (f"\n{detail}" if detail else ""))
    value = result.stdout.decode("ascii", errors="replace").strip()
    if not value.startswith("$2"):
        fail("容器没有返回有效的 bcrypt 哈希。")
    return value


def make_password_hash(password: str, image: str) -> str:
    try:
        value = hash_with_local_bcrypt(password)
    except ImportError:
        print("未找到本机 bcrypt，改用 backend 镜像离线计算。", file=sys.stderr)
        value = hash_with_docker(password, image)
    except Exception:  # bcrypt 存在但不可用时仍尝试镜像
        print("本机 bcrypt 计算失败，改用 backend 镜像。", file=sys.stderr)
        value = hash_with_docker(password, image)
    if not value.startswith("$2"):
        fail("生成的 bcrypt 哈希格式不正确。")
    return value


def write_env(path: Path, secret_key: str, username: str, password_hash: str) -> None:
    content = (
        "# Homelable-m 本地配置，由 scripts/setup-homelable-m.py 生成。\n"
        "# 请勿提交。整个值不要加外层引号；Compose 以 format: raw 读取并保留 $ 字面量。\n"
        f"SECRET_KEY={secret_key}\n"
        f"AUTH_USERNAME={username}\n"
        f"AUTH_PASSWORD_HASH={password_hash}\n"
        "\n"
        "# 可选：只读 Docker 数据源。取消注释并按实际只读代理地址修改。\n"
        '# DOCKER_SOURCES={"lab":"https://docker-readonly-proxy.example/v1.47"}\n'
    )

    try:
        fd = os.open(str(path), os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        fail(f"{path} 已存在，本工具不会覆盖。请先备份并移走该文件。")
    except OSError as exc:
        fail(f"无法创建 {path}：{exc.strerror or exc}")

    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        os.chmod(str(path), 0o600)
    except BaseException:
        try:
            path.unlink()
        except OSError:
            pass
        raise


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="创建 Homelable-m 的根目录 .env.homelable-m（0600，不覆盖）。"
    )
    parser.add_argument(
        "--image",
        default=os.environ.get("HM_BACKEND_IMAGE") or DEFAULT_IMAGE,
        help=f"用于离线计算 bcrypt 的 backend 镜像（默认 {DEFAULT_IMAGE}）",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    if ENV_PATH.exists():
        fail(f"{ENV_PATH} 已存在，本工具不会覆盖。请先备份并移走该文件。")

    print(f"将在 {ENV_PATH} 创建本地配置（权限 0600）。")
    username = ask_username()
    password = ask_password()
    secret_key = secrets.token_hex(32)
    password_hash = make_password_hash(password, args.image)
    write_env(ENV_PATH, secret_key, username, password_hash)

    print(f"已创建 {ENV_PATH}（权限 0600），未覆盖任何已有配置。")
    port = os.environ.get("HM_PORT") or "3018"
    print("下一步：")
    print("  docker compose -f compose.homelable-m.yaml up -d --build")
    print(f"  浏览器打开 http://127.0.0.1:{port}")
    print("如需更改端口，请在启动命令前设置 HM_PORT，例如 HM_PORT=8080。")


if __name__ == "__main__":
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        print("\n已取消。", file=sys.stderr)
        raise SystemExit(130)
