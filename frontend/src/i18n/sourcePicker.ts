// Import source picker copy. Product names, brand slugs and importer keys stay
// as they are defined in utils/importers.ts.
import type { ImporterKey } from '@/utils/importers'

interface SourceCopy {
  description: string
  duration: string
  durationNote: string | null
  imports: string[]
}

interface SourcePickerCopy {
  title: string
  description: string
  importFrom: (label: string) => string
  sources: Record<ImporterKey, SourceCopy>
}

const en: SourcePickerCopy = {
  title: 'Import from…',
  description:
    'Pick a source to pull devices from. Everything lands in the Device Inventory first — nothing touches the canvas until you approve it.',
  importFrom: (label: string) => `Import from ${label}`,
  sources: {
    zigbee: {
      description:
        'Reads the coordinator over MQTT and brings the whole mesh in, routers and end devices alike.',
      duration: '30 s – a few min',
      durationNote: 'with the mesh size',
      imports: ['Devices', 'Mesh links'],
    },
    zwave: {
      description:
        'Pulls the Z-Wave JS UI node list with each node’s neighbours, so the mesh keeps its shape.',
      duration: '30 s – a few min',
      durationNote: 'with the mesh size',
      imports: ['Nodes', 'Neighbours'],
    },
    proxmox: {
      description:
        'Queries the API for every node of the cluster and the guests running on them.',
      duration: '~10 s',
      durationNote: null,
      imports: ['Hosts', 'VMs', 'LXC'],
    },
    unraid: {
      description:
        'Reads the Unraid API for the server and every Docker container and VM it runs.',
      duration: '~5 s',
      durationNote: null,
      imports: ['Server', 'Containers', 'VMs'],
    },
    unifi: {
      description:
        'Talks to the controller for adopted gear, and optionally for the clients it sees.',
      duration: '~20 s',
      durationNote: null,
      imports: ['Gateways', 'Switches', 'APs', 'Clients'],
    },
    omada: {
      description:
        'Reads the Omada controller’s Open API, local or cloud, for adopted gear and online clients.',
      duration: '~10 s',
      durationNote: null,
      imports: ['Gateways', 'Switches', 'APs', 'Clients'],
    },
    tailscale: {
      description:
        'Reads the Tailscale API for every device on the tailnet, with its tailnet address and routes.',
      duration: '~2 s',
      durationNote: null,
      imports: ['Devices', 'Tailnet IPs', 'Routes'],
    },
  },
}

const zhCN: typeof en = {
  title: '选择导入来源',
  description:
    '选择要从中拉取设备的来源。所有内容先进入设备清单，经你确认后才会添加到画布。',
  importFrom: (label) => `从 ${label} 导入`,
  sources: {
    zigbee: {
      description: '通过 MQTT 读取协调器，导入整个 Mesh 网络，包括路由器和终端设备。',
      duration: '30 秒 – 数分钟',
      durationNote: '视 Mesh 规模而定',
      imports: ['设备', 'Mesh 连线'],
    },
    zwave: {
      description: '读取 Z-Wave JS UI 的节点列表及各节点的邻居，保留 Mesh 拓扑结构。',
      duration: '30 秒 – 数分钟',
      durationNote: '视 Mesh 规模而定',
      imports: ['节点', '邻居节点'],
    },
    proxmox: {
      description: '通过 API 查询集群中的所有节点及其上运行的客户机。',
      duration: '约 10 秒',
      durationNote: null,
      imports: ['宿主机', '虚拟机', 'LXC'],
    },
    unraid: {
      description: '通过 Unraid API 读取服务器及其运行的每个 Docker 容器和虚拟机。',
      duration: '约 5 秒',
      durationNote: null,
      imports: ['服务器', '容器', '虚拟机'],
    },
    unifi: {
      description: '连接控制器，获取已接入的设备和可选的客户端列表。',
      duration: '约 20 秒',
      durationNote: null,
      imports: ['网关', '交换机', 'AP', '客户端'],
    },
    omada: {
      description: '通过 Omada 控制器的 Open API（本地或云端）读取已纳管的设备和在线客户端。',
      duration: '约 10 秒',
      durationNote: null,
      imports: ['网关', '交换机', 'AP', '客户端'],
    },
    tailscale: {
      description: '通过 Tailscale API 读取 tailnet 中的每台设备，包括其 tailnet 地址和路由。',
      duration: '约 2 秒',
      durationNote: null,
      imports: ['设备', 'Tailnet IP', '路由'],
    },
  },
}

export const sourcePickerMessages = { en, 'zh-CN': zhCN }
