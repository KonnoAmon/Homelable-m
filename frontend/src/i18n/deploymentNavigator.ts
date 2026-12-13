// Deployment layer switcher and deployment tree copy. Device names, hostnames,
// IPs and node type identifiers stay as data and are never translated.
const en = {
  layerLabel: 'Deployment layers',
  layerAll: 'All layers',
  layerDevice: 'Devices & hosts',
  layerVm: 'Virtual machines',
  layerContainer: 'Containers',
  layerOption: (label: string, count: number) => `${label} (${count})`,

  treeButton: 'Deployment tree',
  treeTitle: 'Deployment tree',
  closeTree: 'Close deployment tree',
  clearSearch: 'Clear search',
  searchPlaceholder: 'Search name, type or IP…',
  noDevices: 'No devices on this canvas',
  noMatches: 'No matching devices',
  deviceCount: (count: number) => `${count} device${count === 1 ? '' : 's'}`,
  pathSeparator: ' / ',
}

const zhCN: typeof en = {
  layerLabel: '部署层级',
  layerAll: '全部层级',
  layerDevice: '设备与宿主机',
  layerVm: '虚拟机',
  layerContainer: '容器',
  layerOption: (label, count) => `${label}（${count}）`,

  treeButton: '部署关系',
  treeTitle: '部署关系树',
  closeTree: '关闭部署关系树',
  clearSearch: '清除搜索',
  searchPlaceholder: '搜索名称、类型或 IP…',
  noDevices: '此画布没有设备',
  noMatches: '没有匹配的设备',
  deviceCount: (count) => `${count} 台设备`,
  pathSeparator: ' / ',
}

export const deploymentNavigatorMessages = { en, 'zh-CN': zhCN }
