const en = {
  searchPlaceholder: 'Search by name, IP, hostname or service…',
  resultCount: (count: number) => `${count} result${count !== 1 ? 's' : ''}`,
  closeSearch: 'Close search',
  pending: 'pending',
  deviceFallback: 'device',
  noResultsFor: (query: string) => `No results for “${query}”`,
  floorPlanAlt: 'Floor plan',
  dragToMove: 'Drag to move · Double-click to remove',
  addWaypoint: 'Click to add waypoint',
  dragToReconnect: 'Drag to reconnect',
  searchModalPlaceholder: 'Search nodes, devices and documents…',
  noResultsMatch: (query: string) => `No results match "${query}"`,
  searchHint: (withDocuments: boolean) =>
    `Type to search nodes, pending devices${withDocuments ? ' and documents' : ''}…`,
  docDevice: 'doc·dev',
  doc: 'doc',
  renameGroup: 'Rename group',
  saveRename: 'Save name',
  cancelRename: 'Cancel rename',
  showHiddenItems: (count: number) => `Show ${count} hidden items`,
  hideItems: (count: number) => `Hide ${count} items`,
  cpuCount: (count: number, compact: boolean) =>
    compact ? `· ${count}c` : `${count} cores`,
}

const zhCN: typeof en = {
  searchPlaceholder: '按名称、IP、主机名或服务搜索…',
  resultCount: (count) => `${count} 个结果`,
  closeSearch: '关闭搜索',
  pending: '待接入',
  deviceFallback: '设备',
  noResultsFor: (query) => `没有找到与“${query}”匹配的结果`,
  floorPlanAlt: '楼层平面图',
  dragToMove: '拖动移动 · 双击删除',
  addWaypoint: '点击添加转折点',
  dragToReconnect: '拖动以重新连接',
  searchModalPlaceholder: '搜索节点、设备和文档…',
  noResultsMatch: (query) => `没有与“${query}”匹配的结果`,
  searchHint: (withDocuments) =>
    `输入以搜索节点、待接入设备${withDocuments ? '和文档' : ''}…`,
  docDevice: '文档·设备',
  doc: '文档',
  renameGroup: '重命名分组',
  saveRename: '保存名称',
  cancelRename: '取消重命名',
  showHiddenItems: (count) => `显示 ${count} 个隐藏项`,
  hideItems: (count) => `隐藏 ${count} 项`,
  cpuCount: (count, compact) => compact ? `· ${count} 核` : `${count} 核`,
}

export const canvasExtrasMessages = { en, 'zh-CN': zhCN }
