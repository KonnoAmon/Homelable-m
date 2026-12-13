// Inventory list, merge, approval and import-entry copy. Device names, labels,
// IPs, MACs and other facts remain user data and are never translated.
const en = {
  // Inventory table
  columns: {
    name: 'Name',
    type: 'Type',
    source: 'Source',
    ip: 'IP',
    mac: 'MAC',
    vendor: 'Vendor',
    services: 'Services',
    canvas: 'Canvases',
    seen: 'Last seen',
  },
  selected: 'Selected',
  selectDevice: (label: string) => `Select ${label}`,
  canvasCountTitle: (count: number) =>
    `On ${count} canvas${count !== 1 ? 'es' : ''}`,

  // Merge devices
  mergeTitle: (count: number) => `Merge ${count} devices into one`,
  mergeIntro:
    'Keep which row? The others fold into it — their facts fill its gaps, and every canvas node, rack mount and document they own moves across.',
  noAddress: 'no address',
  factCount: (count: number) => `${count} fact${count !== 1 ? 's' : ''}`,
  serviceCount: (count: number) => `${count} service${count !== 1 ? 's' : ''}`,
  mergeWarning: (count: number, name: string) =>
    `Merging cannot be undone. ${count} row${count !== 1 ? 's' : ''} will be deleted once their facts and links are on ${name}.`,
  pickRow: 'Pick the row to keep.',
  cancel: 'Cancel',
  merging: 'Merging…',
  mergeInto: (name: string | null) => `Merge into ${name ?? 'this row'}`,

  // Proxmox / Unraid approval
  device: 'device',
  addHostToCanvas: (label: string) => `Add ${label} to canvas`,
  alsoAddGuests: (count: number) => `Also add its ${count} guest${count !== 1 ? 's' : ''}`,
  guestDetail: {
    proxmox:
      'VMs and LXC containers this host runs, as recorded by the Proxmox import.',
    unraid:
      'Docker containers and VMs this server runs, as recorded by the Unraid import.',
  },
  drawGuestsAs: 'Draw the guests as',
  nestedInsideHost: 'Nested inside the host',
  nestedInsideHostHint:
    'Container mode — the host becomes a box holding its guests.',
  separateNodes: 'Separate nodes linked to the host',
  separateNodesHint: 'Guests sit beside the host, joined by virtual edges.',
  addToCanvas: (count: number) => `Add ${count} to canvas`,

  // Import source picker
  importFromTitle: 'Import from…',
  importFromDescription:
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
  },
}

const zhCN: typeof en = {
  // Inventory table
  columns: {
    name: '名称',
    type: '类型',
    source: '来源',
    ip: 'IP',
    mac: 'MAC',
    vendor: '厂商',
    services: '服务',
    canvas: '画布',
    seen: '最近发现',
  },
  selected: '已选择',
  selectDevice: (label: string) => `选择 ${label}`,
  canvasCountTitle: (count: number) => `位于 ${count} 个画布`,

  // Merge devices
  mergeTitle: (count: number) => `将 ${count} 台设备合并为一项`,
  mergeIntro:
    '保留哪一条记录？其余记录将并入其中：用它们的信息补齐空缺，并迁移其所有画布节点、机架挂载和文档。',
  noAddress: '无地址',
  factCount: (count: number) => `${count} 条信息`,
  serviceCount: (count: number) => `${count} 项服务`,
  mergeWarning: (count: number, name: string) =>
    `合并后无法撤销。事实和关联迁移到 ${name} 后，将删除其余 ${count} 条记录。`,
  pickRow: '选择要保留的记录。',
  cancel: '取消',
  merging: '合并中…',
  mergeInto: (name: string | null) => `合并到 ${name ?? '此记录'}`,

  // Proxmox / Unraid approval
  device: '设备',
  addHostToCanvas: (label: string) => `将 ${label} 添加到画布`,
  alsoAddGuests: (count: number) => `将其 ${count} 个虚拟机/容器一并加入`,
  guestDetail: {
    proxmox: 'Proxmox 导入记录的此宿主机上运行的虚拟机和 LXC 容器。',
    unraid: 'Unraid 导入记录的此服务器上运行的 Docker 容器和虚拟机。',
  },
  drawGuestsAs: '客户机绘制方式',
  nestedInsideHost: '嵌套在宿主机内',
  nestedInsideHostHint: '容器模式：宿主机变为容纳客户机的框。',
  separateNodes: '作为独立节点连接到宿主机',
  separateNodesHint: '客户机位于宿主机旁，通过虚拟连线连接。',
  addToCanvas: (count: number) => `添加 ${count} 项到画布`,

  // Import source picker
  importFromTitle: '选择导入来源',
  importFromDescription:
    '选择要从中拉取设备的来源。所有内容先进入设备清单，经你确认后才会添加到画布。',
  importFrom: (label: string) => `从 ${label} 导入`,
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
  },
}

export const inventoryListsMessages = { en, 'zh-CN': zhCN }
