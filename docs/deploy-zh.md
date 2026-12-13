# Homelable-m 源码构建部署（简体中文）

本文说明如何从 [KonnoAmon/Homelable-m](https://github.com/KonnoAmon/Homelable-m) 的 `homelable-m/main` 分支构建并运行 **前端 + 后端**。Compose 复用根目录的 `Dockerfile.frontend` 和 `Dockerfile.backend`，只包含这两个服务，不包含 MCP，不发布后端端口，不挂载 Docker socket，也不添加额外权限。默认只在本机提供访问。

## 前置条件

- Docker Engine 与 Docker Compose 2.30 或更新版本，需支持 `env_file` 长语法的 `format: raw`，以便保留 bcrypt 哈希中的 `$`。规范见 [Compose services 的 format](https://github.com/compose-spec/compose-spec/blob/main/05-services.md#format)。
- Python 3 用于运行初始化脚本。若本机没有 `bcrypt` 模块，脚本会改用 backend 镜像离线计算。
- 无需事先准备 `.env`。首次启动前先生成根目录 `.env.homelable-m`。

## 1. 获取源码

```bash
git clone --branch homelable-m/main https://github.com/KonnoAmon/Homelable-m.git
cd Homelable-m
```

## 2. 初始化本地配置

```bash
python3 scripts/setup-homelable-m.py
```

脚本会：

- 要求输入管理员用户名（默认 `admin`）和密码，并再次确认；密码输入时不回显。
- 自动生成随机 `SECRET_KEY`，计算 bcrypt 哈希。
- 优先使用本机已安装的 `bcrypt`；没有时使用 backend 镜像，在 `--network none` 的临时容器中通过 stdin 读取密码并计算，密码不出现在命令行参数或日志中。
- 不覆盖已有 `.env.homelable-m`，并以 `0600` 权限创建文件。

若本机没有 `bcrypt` 且还没有 backend 镜像，脚本会提示并执行 `docker build -f Dockerfile.backend -t homelable-m-backend:local .`。也可以先手动构建：

```bash
docker build -f Dockerfile.backend -t homelable-m-backend:local .
```

需要改密码或用户名时，先备份文件中的其他配置（例如 `DOCKER_SOURCES`），再移走旧文件并重新运行脚本；脚本不会自动覆盖。

### 配置最小要求

`.env.homelable-m` 中的值不要给整个值加外层引号，等号两侧不要加空格（`DOCKER_SOURCES` 的 JSON 内部引号需要保留）：

```env
SECRET_KEY=请使用脚本生成的至少32字节随机值
AUTH_USERNAME=admin
AUTH_PASSWORD_HASH=$2b$12$................
# 可选：只读 Docker 数据源，单行 JSON
# DOCKER_SOURCES={"lab":"https://docker-readonly-proxy.example/v1.47"}
```

- `SECRET_KEY`：必填，用于签名登录令牌。建议使用脚本生成的随机值。修改后所有已登录会话失效。
- `AUTH_USERNAME`、`AUTH_PASSWORD_HASH`：必填，本地登录使用。哈希必须是 bcrypt（以 `$2` 开头），由脚本生成。
- `DOCKER_SOURCES`：可选，值为“来源键 → Docker Engine API 基地址”的单行 JSON。留空或注释掉即关闭只读来源。来源键只以键名出现在浏览器中，上游 URL 不会返回给前端。
- 该文件通过 Compose 的 `env_file` 以 `format: raw` 只传给 backend，因此哈希中的 `$` 保持字面量。
- 上游支持的其他兼容环境变量也可按同样格式写入该文件，Compose 会原样传给 backend。
- `STATUS_CHECKER_ENABLED` 不写在该文件里。Compose 默认传入 `false`；若要临时开启，见下文。

`.env.homelable-m` 已被 `.gitignore` 和 `.dockerignore` 的 `.env.*` 规则忽略，不会进入 Git 或镜像构建上下文。

## 3. 构建并启动

```bash
docker compose -f compose.homelable-m.yaml up -d --build
```

Compose 项目名固定为 `homelable-m`，backend 数据保存在命名卷 `homelable-m_backend_data`。

默认访问地址：<http://127.0.0.1:3018>。端口只绑定到 `127.0.0.1`，局域网其他机器无法直接访问。

### 修改端口

`HM_PORT` 只改宿主机端口，不改变容器内端口：

```bash
HM_PORT=8080 docker compose -f compose.homelable-m.yaml up -d
```

如果希望每次命令都使用同一端口，可在根目录 `.env` 中写入（Compose 只用它做变量插值，不会整体注入容器）：

```env
HM_PORT=8080
```

之后访问 `http://127.0.0.1:8080`。需要远程访问时，建议使用 SSH 隧道或在本机反向代理，不建议直接把端口改为对外监听。

### 状态探测默认关闭

`STATUS_CHECKER_ENABLED` 默认为 `false`。确需开启时，在启动或重建命令前设置同名变量：

```bash
STATUS_CHECKER_ENABLED=true docker compose -f compose.homelable-m.yaml up -d
```

也可把 `STATUS_CHECKER_ENABLED=true` 写入根目录 `.env` 以固定该选择。该变量由 Compose 的 `environment` 传入并覆盖 `env_file`，所以写在 `.env.homelable-m` 中不会生效。

## 4. 登录与健康检查

打开 <http://127.0.0.1:3018>，使用初始化时设置的用户名和密码登录。明文密码只用于生成哈希，不会写入配置文件。

查看容器状态：

```bash
docker compose -f compose.homelable-m.yaml ps
```

两个服务应显示为 `healthy`。也可通过前端反向代理检查后端：

```bash
curl -fsS http://127.0.0.1:3018/api/v1/health
```

预期返回 `{"status":"ok"}`。若修改过 `HM_PORT`，请替换端口。

## 5. 更新

保留数据卷的前提下更新源码和镜像：

```bash
git pull --ff-only
docker compose -f compose.homelable-m.yaml build
docker compose -f compose.homelable-m.yaml up -d
# 如 backend 重建后前端返回 502，刷新 nginx 的上游解析
docker compose -f compose.homelable-m.yaml restart frontend
```

更新不会删除命名卷。若 `.env.homelable-m` 已有内容，初始化脚本不会覆盖；需要调整时请手动编辑，并用 `docker compose -f compose.homelable-m.yaml up -d backend` 重建 backend 以读取新配置。backend 重建后若前端返回 502，再执行 `docker compose -f compose.homelable-m.yaml restart frontend`。

## 6. 停止与删除

```bash
# 停止服务，保留容器和卷
docker compose -f compose.homelable-m.yaml stop

# 删除容器和网络，保留数据卷
docker compose -f compose.homelable-m.yaml down
```

不要使用 `docker compose ... down -v`，它会删除 `homelable-m_backend_data` 数据卷，数据库和上传文件将丢失。

## 7. 数据备份与恢复

数据库和上传文件都位于命名卷 `homelable-m_backend_data` 的 `/app/data`。备份前先停止 backend，避免复制 SQLite 写入中的状态。下面的命令只挂载数据卷，不挂载项目根目录，备份文件由宿主机 shell 重定向生成。

```bash
docker compose -f compose.homelable-m.yaml stop backend

docker run --rm --network none \
  -v homelable-m_backend_data:/data:ro \
  --entrypoint tar homelable-m-backend:local \
  czf - -C /data . > homelable-m-data-$(date +%Y%m%d-%H%M%S).tar.gz

docker compose -f compose.homelable-m.yaml start backend
```

备份文件包含数据库内容，请妥善保管。

恢复前先检查 tar 能否读取，再解压到一个全新的命名卷，原卷保持完整。

```bash
# 检查备份可读性，不写入任何卷
docker run --rm -i --network none \
  --entrypoint tar homelable-m-backend:local \
  tzf - < homelable-m-data-YYYYMMDD-HHMMSS.tar.gz > /dev/null

# 恢复卷必须使用新名字，Docker 会在首次挂载时创建
docker run --rm -i --network none \
  -v homelable-m_backend_data_restore:/data \
  --entrypoint tar homelable-m-backend:local \
  xzf - -C /data < homelable-m-data-YYYYMMDD-HHMMSS.tar.gz
```

在项目根目录新建 `compose.restore.homelable-m.yaml`（只用于本次恢复，不要提交），临时把 backend 的数据卷指向恢复卷：

```yaml
# 原卷 homelable-m_backend_data 保持不变，只切换到恢复卷。
volumes:
  backend_data:
    name: homelable-m_backend_data_restore
    external: true
```

停止 backend，再用额外文件启动，确认登录和数据正常：

```bash
docker compose -f compose.homelable-m.yaml -f compose.restore.homelable-m.yaml stop backend
docker compose -f compose.homelable-m.yaml -f compose.restore.homelable-m.yaml up -d backend
```

如需回退，停止恢复实例并回到原卷：

```bash
docker compose -f compose.homelable-m.yaml -f compose.restore.homelable-m.yaml stop backend
docker compose -f compose.homelable-m.yaml up -d backend
```

原卷全程不被写入或删除。恢复卷使用期间产生的新数据只留在恢复卷中，回退后不会出现在原卷。确认不再需要后再手动处理旧卷或恢复卷。若要再次恢复，请换一个新的卷名并同步修改额外 yaml。

## 8. 只读 Docker 数据源（可选）

在 `.env.homelable-m` 中加入 `DOCKER_SOURCES` 后重建 backend，让容器读取新配置：

```env
DOCKER_SOURCES={"lab":"https://docker-readonly-proxy.example/v1.47"}
```

```bash
docker compose -f compose.homelable-m.yaml up -d backend
```

只执行 `restart` 不会重新读取 `env_file`。backend 重建后若前端返回 502，执行 `docker compose -f compose.homelable-m.yaml restart frontend`，让 nginx 重新解析后端地址。

来源键以字母或数字开头，可包含字母、数字、`_`、`-`、`.`，最长 64 个字符。推荐在受限网络中运行只读代理，只放行容器列表的 `GET` 请求。本部署不挂载 `docker.sock`，不包含 MCP，也不接管容器生命周期。完整字段和限制见[只读 Docker 数据源](container-manifest.md#只读-docker-数据源可选)与[容器清单](container-manifest.md)。

## 9. 与离线演示的区别

`npm run dev:demo` 或 standalone 前端演示把画布保存在当前浏览器的 localStorage，不需要后端，也不会写入本 Compose 的数据库。本部署包含登录和 backend SQLite，适合自托管使用。两套存储互不相通。离线演示内置 `demo` 和 `demo-edge` 两个来源，都只读取本地虚构样例，不会连接真实 Docker。

## 10. 设置页在线连接

- 登录后可在线修改状态检查总开关与周期。Git、Zigbee、Z-Wave、Proxmox、Unraid、UniFi、Omada、Tailscale 八个来源的连接分别弹窗保存，互不影响；保存立即生效，重启后仍保留。
- 连接字段与自动同步分开：各来源的同步开关、周期和导入范围仍用原有控件；保存连接不会发起同步、推送或扫描。删除连接会停用该来源的自动同步；“恢复默认”会改回部署时的值。
- 在线修改的连接加密保存在数据目录的 `connections.enc`，密钥由 `SECRET_KEY` 派生。备份时请将 `connections.enc` 与原始 `SECRET_KEY` 配套、分开保管；缺少或更换 `SECRET_KEY` 将无法解密。
- 该功能按单进程服务设计，不要并行启动多个 backend 共享同一数据目录。GitHub Pages 在线演示没有后端，无法使用这些设置。
- 裸机部署若要使用扫描功能，除 Python 包外还需安装 Debian 的 `nmap` 可执行程序及其数据包，并确保应用服务的 `PATH` 可调用；只安装 Python 包不够。

### 扫描进度与超时

在「扫描网络」里设置本次单设备超时，默认 300 秒，可填 10 至 3600 的整数。排队等待其他设备的时间不计入上限。单独从设备详情启动的深度扫描沿用服务端的单设备时限。

启动网络扫描会自动打开「扫描历史」。界面每 2 秒刷新任务，每秒更新耗时。发现阶段先显示当前网段，设备总数确定后再显示进度。运行中按当前网段计数，结束后汇总全部网段。单设备深度扫描按批次计数。

点击「展开设备明细」可查看各网段的设备名、IP、处理结果和耗时。按地址记录结果，同一设备可能对应多个 IP。新任务保存扫描时的名称，后续改名不会改变历史记录。没有明细的旧任务仅显示原有汇总。

「已处理」包括超时设备，「新增」只统计新建的设备记录。达到上限时跳过该设备剩余的检查，保留已完成的结果。任务结束后仍可在历史里查看超时 IP。升级前的记录没有进度明细。

## 11. 安全边界

- 仅启动 `frontend` 与 `backend` 两个服务；不发布 backend 的 `8000`，不启动 MCP。
- 未设置 `privileged`、`cap_add`，未挂载 Docker socket。
- 只有 frontend 发布端口，且默认仅监听 `127.0.0.1:3018`。
- 数据库和上传文件保存在命名卷 `homelable-m_backend_data`。
- 不要把 `.env.homelable-m`、密码、哈希或真实来源地址提交到仓库或发到日志中。

## 12. 来源与许可

Homelable-m 由 KonnoAmon 独立维护，基于 [Pouzor/homelable](https://github.com/Pouzor/homelable) v3.8.0。上游采用 MIT License，原版权为 `Copyright (c) 2026 Remy Jardinet`。本项目保留上游历史、`VERSION` 和根目录 `LICENSE` 中的原版权及 MIT 许可全文；分发时请一并保留。
