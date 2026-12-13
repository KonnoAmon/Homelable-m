// Inventory list, merge and approval copy. Device names, labels, IPs, MACs and
// other facts remain user data and are never translated.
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
}

export const inventoryListsMessages = { en, 'zh-CN': zhCN }
