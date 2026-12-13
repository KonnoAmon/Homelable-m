# Homelable-m

在浏览器里把路由器、交换机、服务器、虚拟机和 Docker 容器画在同一张图上。用 YAML 清单生成拓扑，拖动宿主机时，内部容器一起移动。再次导入时，新设备排在已有图的右侧，已摆好的设备保留原位。

[中文部署指南](docs/deploy-zh.md) · [使用示例与开发计划](docs/homelable-m.md) · [容器清单](docs/container-manifest.md) · [示例清单](frontend/src/data/homelable-m.yaml) · [容器清单示例](frontend/src/data/containers.example.json) · [MIT 许可证](LICENSE)

## 运行离线演示

在安装了 Node.js 22.12+ 和 npm 的 macOS 或 Linux 上执行以下命令。

```bash
git clone --branch homelable-m/main https://github.com/KonnoAmon/Homelable-m.git
cd Homelable-m/frontend
npm ci
npm run dev:demo
```

打开 [本地画布](http://127.0.0.1:5178/)。首次进入时可看到 5 台示例设备和 3 个容器。拖动“应用服务器”，点击 **保存（Save）**，刷新后检查布局。新建空白画布后可点击 **导入（Import）** 导入自己的清单。

- 中文浏览器首次打开时使用简体中文。点击侧栏的 **English** 或 **简体中文** 即可切换，刷新后保留选择。[已翻译范围](docs/homelable-m.md#简体中文支持) 覆盖画布与设备操作、节点/区域/文本/连线的新建编辑与详情、YAML 校验、设置、登录、设备清单、集成导入、文档、实时视图（Live View）、引导/快捷键和机架等主要界面。切换语言不翻译用户与设备数据、已有文档正文、品牌型号、示例数据与清单及第三方或后端原始错误，也不改变数据结构。扩展页面和极端错误提示尚未逐项复核。
- 演示数据只保存在当前浏览器。**导出（Export）** 导出拓扑和设备字段，手动坐标通过 **保存（Save）** 保存。
- YAML 导入按同一画布内的名称去重，同名条目会跳过，适合初次建图和追加。容器清单按宿主机、来源和容器 ID 增量匹配，可先预览再确认。
- 自托管实例可由管理员配置只读 Docker 数据源，默认关闭，前端不接触上游 URL。在“容器清单”中选择来源并获取预览，无冲突时可勾选同步并确认。同步仅在当前网络画布打开期间生效，每 60 秒拉取一次，只合并新增和变更，不删除未出现的容器，也不强制保存。本地演示只使用虚构样例，不连接 Docker。详见 [容器清单](docs/container-manifest.md)。
- 单击设备，在 **设备环境** 中填写用途和运行时，勾选当前画布要显示的字段。画布右上角可以按用途筛选。[设备环境与用途筛选](docs/homelable-m.md#设备环境与用途筛选)
- 导入[分层示例](frontend/src/data/deployment.example.yaml)，打开 **部署关系** 搜索“订单 API”，可以从虚拟化平台一路定位到虚拟机里的容器。切换层级不会改写布局。
- 在 **容器清单** 里分别为“应用服务器”和“Docker 主机”选择 `demo` 和 `demo-edge`，获取预览后勾选 **记住此宿主机的数据源**，确认导入并保存。两台主机可以独立同步和停止。重新打开画布只恢复绑定，需手动开启同步。

## 在线演示（GitHub Pages）

[打开 Homelable-m 在线画布](https://konnoamon.github.io/Homelable-m/)。页面使用虚构样例，支持导入、拖动和保存。画布只保存在当前浏览器里，换设备或更换浏览器不会同步。公开演示没有后台登录和真实 Docker 数据源，请勿填入凭据或敏感信息。

在 macOS 或 Linux 上，从仓库根目录执行以下命令即可重新构建静态页面。

```bash
cd frontend
npm ci
npm run build:pages
```

脚本按 `/Homelable-m/` 路径构建独立版，关闭版本查询，并生成 `frontend/dist/.nojekyll`。更新网站时，将 `frontend/dist` 下的全部内容（含 `.nojekyll` 和 `LICENSE.txt`）发布到 `gh-pages` 分支根目录。只更新 `homelable-m/main` 不会触发网站重建。

## 在本机用 Docker Compose 部署

从本分支仓库根目录运行以下命令，先按提示设置管理员账号和密码。详细要求、更新及备份步骤见[中文部署指南](docs/deploy-zh.md)。

```bash
python3 scripts/setup-homelable-m.py
docker compose -f compose.homelable-m.yaml up -d --build
```

打开 [本机登录页](http://127.0.0.1:3018/)。默认只监听本机地址，使用独立数据卷保存设计和设备，不挂载 Docker socket。离线演示和自托管实例分别保存数据。上游预构建镜像不含本分支修改。

## 来源与许可

[KonnoAmon/Homelable-m](https://github.com/KonnoAmon/Homelable-m) 是基于 [Pouzor/homelable v3.8.0](https://github.com/Pouzor/homelable/tree/v3.8.0) 独立维护的 Fork。此分支新增离线清单演示、Docker 容器嵌套排版、增量导入布局保护、操作系统字段的 YAML 往返支持、可选的自托管只读 Docker 容器源，以及可在浏览器中切换的简体中文界面。

原项目版权归属 **Copyright (c) 2026 Remy Jardinet**。本项目及本分支修改沿用 [MIT License](LICENSE)。分发软件副本或其实质部分时，请一并保留原版权声明与完整许可文本。第三方依赖和素材遵循各自的许可。

<details>
<summary>展开上游 Homelable v3.8.0 原始说明（徽章、安装脚本和镜像均属于上游）</summary>

<h1 align="center"><img src="docs/logo/icon-inline.svg" alt="Homelable" width="58" align="middle" />&nbsp;Homelable</h1>

<p align="center">
  <strong>Self-hosted homelab infrastructure visualization, documentation, scanning &amp; live monitoring</strong>
</p>

<p align="center">
  <a href="https://github.com/Pouzor/homelable/releases/latest"><img src="https://img.shields.io/github/v/release/Pouzor/homelable" alt="Latest release" /></a>
  <a href="https://github.com/Pouzor/homelable/actions/workflows/docker-ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Pouzor/homelable/docker-ci.yml?branch=main&amp;label=build" alt="Build status" /></a>
  <a href="https://github.com/Pouzor/homelable/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License" /></a>
  <a href="https://github.com/Pouzor/homelable/issues"><img src="https://img.shields.io/github/issues/Pouzor/homelable" alt="Issues" /></a>
  <a href="https://github.com/Pouzor/homelable/stargazers"><img src="https://img.shields.io/github/stars/Pouzor/homelable?style=social" alt="Stars" /></a>
  <a href="https://github.com/Pouzor/homelable/network/members"><img src="https://img.shields.io/github/forks/Pouzor/homelable?style=social" alt="Forks" /></a>
</p>

<p align="center">
  <a href="https://trendshift.io/repositories/24461?utm_source=trendshift-badge&amp;utm_medium=badge&amp;utm_campaign=badge-trendshift-24461" target="_blank" rel="noopener noreferrer"><img src="https://trendshift.io/api/badge/trendshift/repositories/24461/daily?language=TypeScript" alt="Pouzor%2Fhomelable | Trendshift" width="130" /></a>
</p>

<p align="center">
  <a href="#screenshots">Screenshots</a> ·
  <a href="#features">Features</a> ·
  <a href="#installation">Installation</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="#rack-canvas">Rack Canvas</a> ·
  <a href="#network-scanner">Network Scanner</a> ·
  <a href="#zigbee2mqtt-import">Zigbee / Z-Wave</a> ·
  <a href="#proxmox-ve-import">Proxmox</a> ·
  <a href="#live-view-read-only-public-canvas">Live View</a> ·
  <a href="#rest-api">REST API</a> ·
  <a href="#mcp-server-ai-integration-optional">MCP Server</a>
</p>

## About

Homelable is a self-hosted infrastructure visualization solution. It provides a network/zigbee/zwave scanning feature to accelerate the identification of machines, devices and services deployed on your local infrastructure.

Homelable also offers a healthcheck system through multiple methods (ping/TCP, /health API, etc.) to get a global overview of online/offline services.

Every device also gets a **document** — written for you from what the scan found, and yours to maintain from there — next to a Library of pages you write yourself: runbooks, incidents, a network overview. Your homelab stops being documented in a wiki somewhere else.

You can also select some pre-built design styles, or personalize each device in your diagram.

If you just like the design, you can only run the frontend and export your design as PNG.

If you are running  <img width="22" height="22" align="top" alt="New_Home_Assistant_logo" src="https://github.com/user-attachments/assets/3bb17686-c706-40ce-a2d3-57e02378f37c" />  Homeassistant, check the [Homelable HA version](https://github.com/Pouzor/homelable-hacs) (via HACS)

---

## Screenshots

<p align="center">
  <img src="docs/homelable1.png" alt="Homelable canvas overview" width="100%" />
  <img  alt="Homelable Device inventory" src="https://github.com/user-attachments/assets/f3903ac8-354d-4873-81ba-1914971890ed" />
  <img alt="Rack display in homelable" src="https://github.com/user-attachments/assets/43273605-4f46-4163-8aea-8bf8a76a3f76" />
 <img alt="Documentation in Homelable" src="https://github.com/user-attachments/assets/4310bd8a-769b-4640-af84-085dc6d8b9ac" />

</p>

---

## Features

From one-click **network scans** and **Proxmox / Zigbee / Z-Wave** imports to **live status monitoring**, floor plans, **rack canvases** with port-to-port patching, a **markdown documentation space** for the whole lab, multi-canvas layouts and an **MCP server** for AI assistants — Homelable maps, documents and watches your whole homelab.

Every feature, with how to turn it on and use it, is described in **[FEATURES.md](./FEATURES.md)**.

---

## Installation

Docker (from the **[pre-built GHCR images](./INSTALLATION.md#pre-built-docker-images)**), Proxmox LXC, **[bare metal without Docker](./INSTALLATION.md#bare-metal--no-docker)** (`sudo bash scripts/install-baremetal.sh` — systemd unit plus nginx on a Debian/Ubuntu host), build from source, configuration, and development setup are all covered in **[INSTALLATION.md](./INSTALLATION.md)**.

### ☁️ One-Click Cloud Deploy

[![Deploy on RepoCloud](https://d16t0pc4846x52.cloudfront.net/deploylobe.svg)](https://repocloud.io/details/Homelable/)

---

## Rack Canvas

Next to the network diagram, Homelable draws the **physical** side of your lab: racks, the gear mounted in them, and the patch cables between their ports. It is a canvas kind of its own — create it from the canvas switcher, **New Canvas → Kind → Rack**.

### Usage

1. **Add Rack** in the header drops a rack; double-click its frame to set U height, 19"/10" width, numbering direction and colours
2. **+ Device** in the sidebar mounts something — an entry from your Device Inventory, a new device (which joins the inventory), or an accessory (blank, shelf, cable manager)
3. Pick a **faceplate** from the visual catalog: servers, switches, routers, patch panels, UPS and PDUs, desktop NAS towers, shelves and blanks
4. Click **Patch**, then drag from one port to another to cable them — across racks if you need to. Click a cable and press Delete to unplug it
5. **Save Rack** when you're happy; nothing is written behind your back

Gear sits in a U range and part of a 12-column width grid, so half- and third-width machines share a U; a drop snaps to the nearest free slot. A mount can follow the status check of its matching diagram node, and **Import links** derives patches from the links already drawn on your diagrams.

> **Full documentation:** [docs/rack-canvas.md](./docs/rack-canvas.md)

---

## Documentation

Homelable keeps its own markdown documentation space, so the lab is described where it is drawn. Sidebar → **Documentation**.

Every device has a document, generated once from what the scan actually found — identity, hardware, one section per service, network, operations, troubleshooting — and never rewritten behind you. Beside it, a **Library** of pages you write: runbooks, incidents, decisions, a network overview, from a template or blank.

### Usage

1. **Pick a device** in the tree — one with no document yet gets one written from its facts. Re-pivot the tree by zone, subnet, type, rack, vendor, tag… at no cost; it is grouped from data the app already holds
2. **Write markdown**, save explicitly — nothing is ever saved behind your back. `/` inserts a freshly generated block (services, hardware, network, rack) from the device's current data
3. **Link things**: `[[VLAN plan]]`, `[[device:nas-01]]`. Each document lists **Linked from** at the bottom, so you can see what points at it
4. **History**: up to 50 versions per document. Read one, diff it against the current body, restore it — what it replaces is kept too
5. **Search** the whole space, tag documents, and set `review_every: 6m` on the ones that rot; a document past its interval is badged as due

A device that changes after its document was written raises a **device data changed** banner, and **Regenerate** rebuilds the document from scratch when you want that. Old per-device **Notes** migrate into documents from a banner, non-destructively.

Full mode only — documents need the backend to store, index and search them.

> **Full documentation:** [docs/documentation.md](./docs/documentation.md)

---

## Documentation View (read-only public documentation)

Documentation View shares your documentation space — the tree, the pages and their
version history — with anyone on your network, no login required. It is disabled by
default, and uses its own key: enabling Live View does not enable this.

### Activation

Add `DOCS_VIEW_KEY` to your `.env`:

`DOCS_VIEW_KEY=your-secret-key`

Generate one with `python3 -c "import secrets; print(secrets.token_urlsafe(32))"`, then
restart the backend:

`docker compose restart backend`

### Usage

Use this URL to read your documentation:

`http://<your-homelab-ip>/documentation?key=your-secret-key`

The page shows the document tree, the filter box and any page you pick, plus its earlier
versions. Nothing can be written: no editing, no restoring, no deleting. Your device
inventory and your canvases are not reachable through it.

> **Anyone holding that URL reads every document**, and every image a document embeds —
> uploaded media is served without authentication. There is no per-document opt-in: the
> key is all or nothing. Keep documentation you would not share out of Homelable, or
> leave this off.

---

## Network Scanner

The scanner runs `nmap -sV --open` on your configured CIDR ranges and populates a **Pending Devices** queue. From the sidebar you can then approve (adds a node to the canvas), hide, or ignore each discovered device.

### Triggering a scan

To save you time when mapping your infrastructure, Homlable can scan your network and report all the services it detects. It can also identify them, saving you even more time.
Click **Scan Network** in the sidebar. The Scan History tab opens automatically and refreshes every 3 seconds until the scan completes.

### Deep scan (custom ports)

By default the scanner only probes nmap's standard port set. To fingerprint services on non-standard ports, enable the deep scan via `.env` (all options are overridable per-scan from the scan dialog):

```env
# JSON array of port specs — each entry is a single port "N" or an inclusive
# range "N-M" (1–65535, N <= M). These are ports, not CIDRs or bare integers.
SCANNER_HTTP_RANGES=["8080","9000-9100"]
SCANNER_HTTP_PROBE_ENABLED=true   # send an HTTP probe to those ports for service ID
SCANNER_HTTP_VERIFY_TLS=false     # verify TLS certs on the HTTP probe
```

The listed ports are appended to nmap's `-p` spec. Invalid entries (out-of-range, malformed, or reversed ranges) are silently skipped.

### MAC addresses (Docker)

The scan reports no MAC address when the backend runs on a Docker bridge
network — ARP is layer 2, and from a bridge every LAN host sits behind the
Docker gateway. It also means a DHCP device that changes IP comes back as a new
inventory entry, since matching prefers the MAC. Fix and caveats:
[INSTALLATION.md](./INSTALLATION.md#scanning-from-docker--mac-addresses).

### macOS / root privileges

Some nmap scan types (SYN scan, OS detection) require root. If the scan fails with a permissions error, run it manually with sudo using the included script:

```bash
cd backend
sudo python ../scripts/run_scan.py 192.168.1.0/24

# Multiple ranges:
sudo python ../scripts/run_scan.py 192.168.1.0/24 10.0.0.0/24
```

Results are written directly to the database and appear as Pending Devices in the UI without restarting the backend.

> On Linux the backend process itself can be given the `NET_RAW` capability instead of running as root:
> ```bash
> sudo setcap cap_net_raw+ep $(which nmap)
> ```

---

## Node Check Methods

Homelable continuously monitors your nodes and displays their live status (online / offline / unknown) directly on the canvas. Each node can be configured with an independent check method suited to the service it runs.

| Method | Description |
|--------|-------------|
| `ping` | ICMP ping |
| `http` | GET request, success if status < 500 |
| `https` | GET with TLS verify |
| `tcp` | TCP connect (target: `host:port`) |
| `ssh` | TCP connect to port 22 |
| `prometheus` | GET `/metrics` |
| `health` | GET `/health` |

---

## Zigbee2MQTT Import

Homelable can connect directly to your MQTT broker and import your Zigbee network topology from **Zigbee2MQTT**, placing each device on the canvas as a typed node.

### Prerequisites

- A running **MQTT broker** (e.g. Mosquitto) accessible from the Homelable host
- **Zigbee2MQTT** connected to the broker with at least one device paired

### Usage

1. Click **Zigbee Import** in the left sidebar (below "Scan Network")
2. Enter your broker host, port (default `1883`), optional credentials, and base topic (default `zigbee2mqtt`)
3. Click **Test Connection** to verify reachability, then **Fetch Devices**
4. Select the devices you want from the grouped list (Coordinator / Router / End Device)
5. Click **Add N to Canvas** — devices are placed in a grid with IoT edges

### Node Types

| Type | Z2M Device | Icon |
|------|-----------|------|
| `zigbee_coordinator` | Coordinator | Network hub |
| `zigbee_router` | Router (mains-powered) | Radio |
| `zigbee_enddevice` | End Device (battery) | Antenna |

Hierarchy is set automatically: coordinator → routers → end devices (`parent_id`).
LQI (Link Quality Indicator) is stored as a node property.

> **Full documentation:** [docs/zigbee-import.md](./docs/zigbee-import.md)

---

## Z-Wave Import

Homelable can also import your **Z-Wave** network from **Z-Wave JS UI** (formerly `zwavejs2mqtt`) over the same MQTT broker, dropping each node on the canvas as a typed node.

### Prerequisites

- A running **MQTT broker** (e.g. Mosquitto) accessible from the Homelable host
- **Z-Wave JS UI** connected to the broker with its MQTT gateway enabled and at least one node included

### Usage

1. Click **Z-Wave Import** in the left sidebar (below "Zigbee Import")
2. Enter your broker host, port (default `1883`), optional credentials, MQTT prefix (default `zwave`), and gateway name (default `zwavejs2mqtt`)
3. Click **Test Connection** to verify reachability
4. Choose a target — **Pending section** or **Canvas directly** — then **Import to Pending** / **Fetch Devices**
5. Select the devices you want from the grouped list (Controller / Router / End Device) and click **Add N to Canvas**

### Node Types

| Type | Z-Wave Role | Icon |
|------|-------------|------|
| `zwave_coordinator` | Controller | Network hub |
| `zwave_router` | Routing (mains-powered) node | Radio |
| `zwave_enddevice` | End Device (battery) | Antenna |

Hierarchy is set automatically: controller → routers → end devices (`parent_id`), derived from each node's neighbor list. Z-Wave has no LQI, so that property is omitted.

> **Full documentation:** [docs/zwave-import.md](./docs/zwave-import.md)

---

## Proxmox VE Import

Homelable can import your **Proxmox VE** inventory over the Proxmox REST API — hosts, VMs and LXC containers arrive as typed, named nodes with run state and hardware specs, and can auto-sync on a schedule. Guest IPs that were already found by a network scan are merged in place (no duplicates).

### Prerequisites

- A reachable **Proxmox VE** host (default API port `8006`)
- A **Proxmox API token** with the read-only **`PVEAuditor`** role (Datacenter → Permissions → API Tokens)

### Usage

1. Click **Proxmox Import** in the left sidebar (below "Z-Wave Import")
2. Enter the host, port (default `8006`), and API token (`user@realm!tokenid` + secret) — or leave the token blank to use the server-configured one
3. Click **Test Connection** to verify reachability + token
4. Choose a target — **Pending section** or **Canvas directly** — then **Import to Pending** / **Fetch Inventory**
5. Select the devices from the grouped list (Hosts / Virtual Machines / LXC Containers) and click **Add N to Canvas**

### Node Types

| Type | Proxmox object | Icon |
|------|----------------|------|
| `proxmox` | Host / cluster member | Layers |
| `vm` | QEMU virtual machine | Box |
| `lxc` | LXC container | Container |

Each host is linked to its guests with a `virtual` edge. vCPU / RAM / disk are imported as node properties (hidden by default). Enable **auto-sync** from Settings once a server token is configured (`PROXMOX_TOKEN_ID` / `PROXMOX_TOKEN_SECRET`).

> **Full documentation:** [docs/proxmox-import.md](./docs/proxmox-import.md)

---

## Session duration

With local auth, a login lasts 24 hours. Change it in your `.env` (value in minutes), then restart the backend:

```env
ACCESS_TOKEN_EXPIRE_MINUTES=10080   # 1 week
```

The session is kept per tab: closing the tab or the browser always asks for a new login. To keep the canvas on a screen permanently, use [Live View](#live-view-read-only-public-canvas) instead — it needs no login at all. OIDC sessions use `OIDC_SESSION_EXPIRE_MINUTES` (max 1440).

---

## Live View (read-only public canvas)

Live View lets you share a read-only snapshot of your canvas with anyone on your network — no login required. It is disabled by default.

### Activation

Add LIVEVIEW_KEY to your .env:

`LIVEVIEW_KEY=your-secret-key`


Then restart the backend:

`docker compose restart backend`

### Usage

Use this URL to view your canvas:

http://<your-homelab-ip>/view?key=your-secret-key

The page shows your canvas in pan/zoom-only mode — no editing, no credentials needed. Clicking a node that has an IP opens it in a new tab.

---

## Gethomepage Widget (read-only stats)

Homelable can expose a small JSON stats endpoint that [gethomepage](https://gethomepage.dev) consumes through its built-in `customapi` widget. Disabled by default.

### Activation

Add `HOMEPAGE_API_KEY` to your `.env`:

`HOMEPAGE_API_KEY=your-secret-key`

Restart the backend (`docker compose restart backend`).

### Endpoint

`GET /api/v1/stats/summary` — requires header `X-API-Key: your-secret-key`. Returns:

```json
{
  "nodes": 12,
  "online": 9,
  "offline": 2,
  "unknown": 1,
  "pending_devices": 3,
  "zigbee_devices": 5,
  "last_scan_at": "2026-05-14T10:00:00+00:00"
}
```

Counts are per device: a device drawn on several canvases is counted once. Canvas furniture with no device behind it (groups, text) counts as `unknown`.

### gethomepage `services.yaml` snippet

```yaml
- Homelab:
    - Homelable:
        icon: mdi-lan
        href: http://homelable.local:3000
        widget:
          type: customapi
          url: http://homelable.local:8000/api/v1/stats/summary
          method: GET
          headers:
            X-API-Key: your-secret-key
          mappings:
            - field: nodes           ; label: Nodes
            - field: online          ; label: Online
            - field: offline         ; label: Offline
            - field: pending_devices ; label: Pending
            - field: zigbee_devices  ; label: Zigbee
            - field: last_scan_at    ; label: Last scan
```

The backend port (`8000`) must be reachable from your gethomepage container.

---

## REST API

Everything the UI does goes through a documented JSON API under `/api/v1` —
nodes, links, designs, racks, documents, the scanner. Script it to create nodes
for new machines, attach properties, and wire links between them.

Interactive documentation ships with the app, generated from the code so it
never drifts:

| URL | What |
|---|---|
| `http://<your-homelab-ip>:3000/docs` | Swagger UI — browse and call every endpoint |
| `http://<your-homelab-ip>:3000/redoc` | ReDoc — the same schema, reference layout |
| `http://<your-homelab-ip>:3000/openapi.json` | OpenAPI schema, for client generators |

Authenticate with a bearer token from `POST /api/v1/auth/login`, then send it as
`Authorization: Bearer <token>`:

```bash
TOKEN=$(curl -s http://<your-homelab-ip>:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"your-password"}' | jq -r .access_token)

curl -s http://<your-homelab-ip>:3000/api/v1/nodes -H "Authorization: Bearer $TOKEN"
```

> **Full documentation:** [docs/api.md](./docs/api.md)

> [!WARNING]
> The docs endpoints are not behind authentication — anyone who can reach the
> app can read the API shape (not your data). Keep Homelable on your LAN.

---

## MCP Server (AI Integration) (optional)

Homelable can exposes a [Model Context Protocol](https://modelcontextprotocol.io) server so any MCP-compatible AI client (Claude Code, Claude Desktop, Open WebUI…) can read your homelab topology and act on it.

### What the AI can do

| | Action |
|---|---|
| **Read** | List all nodes, edges, full canvas, zones, designs, the device inventory and scan history — and the rack canvases: racks, mounted gear, patched cables |
| **Write** | Add / update / delete nodes, edges and zones, trigger a network scan, approve / hide / restore discovered devices, create and edit inventory entries, build racks and mount, move and patch the gear in them |

### Setup

**1. Add the keys to your `.env`:**

```env
# Authenticates AI clients (Claude Code, etc.) → MCP server
MCP_API_KEY=mcp_sk_changeme

# Authenticates MCP server → backend (internal Docker network only, never exposed)
MCP_SERVICE_KEY=svc_changeme

# Generate both with:
# python3 -c "import secrets; print(secrets.token_hex(32))"
```

No plain-text passwords involved — `AUTH_PASSWORD_HASH` is only used for the web UI login.

**2. Start the MCP service:**

```bash
docker compose up -d mcp
# MCP server is now listening on http://<your-homelab-ip>:8001
```

> **Proxmox LXC / bare-metal (no Docker):** create the LXC via
> [community-scripts/ProxmoxVE](https://github.com/community-scripts/ProxmoxVE) (or any
> Debian/Ubuntu LXC), then inside it run `sudo bash scripts/lxc-mcp-install.sh`.
> Installs a `homelable-mcp` systemd service, prompts for `MCP_API_KEY` / `MCP_SERVICE_KEY`
> (auto-generated if you press Enter), and skips prompts if `mcp/.env` already exists.

**3. Configure your AI client:**

**Claude Code** — run this command in your terminal:
```bash
claude mcp add --transport http homelable http://<your-homelab-ip>:8001/mcp/ \
  --header "X-API-Key: mcp_sk_yourkey"
```

Or add it manually to `~/.claude.json`:
```json
{
  "mcpServers": {
    "homelable": {
      "type": "http",
      "url": "http://<your-homelab-ip>:8001/mcp/",
      "headers": {
        "X-API-Key": "mcp_sk_yourkey"
      }
    }
  }
}
```

**Claude Desktop** — edit `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):
```json
{
  "mcpServers": {
    "homelable": {
      "type": "http",
      "url": "http://<your-homelab-ip>:8001/mcp/",
      "headers": {
        "X-API-Key": "mcp_sk_yourkey"
      }
    }
  }
}
```

### Example prompts

- *"What nodes are currently offline?"*
- *"Add a new LXC container named `pihole` at 192.168.1.5, connected to my switch."*
- *"Trigger a network scan on 192.168.1.0/24 and show me the pending devices."*
- *"Show me the full canvas topology."*
- *"How much free U is left in the garage rack?"*
- *"Mount the NAS in rack 1 and patch its first port to port 12 of the patch panel."*
- *"Search the documentation for what we wrote about the backup schedule."*
- *"Write a runbook page for restoring a Proxmox backup, then link it from the NAS document."*
- *"Show me what changed in the firewall document, and restore the version before the last edit."*

### Security

- The MCP server is **not** intended to be exposed to the internet — keep port 8001 firewalled to your LAN.
- Rotate the key any time by updating `MCP_API_KEY` in `.env` and restarting: `docker compose restart mcp`.
- The MCP server communicates with the backend over the internal Docker network — the backend API is never directly exposed to MCP clients.

---

</details>
