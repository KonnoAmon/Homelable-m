import type { FaceplateTemplate } from '@/types'
import type { Locale } from '@/lib/locale'

const en = {
  faceplate: 'Faceplate',
  browseFaceplates: 'Browse faceplates…',
  heightU: 'Height (U)',
  width: 'Width',
  fullWidth: 'Full width',
  halfWidth: 'Half width',
  thirdWidth: 'Third width',
  quarterWidth: 'Quarter width',
  sixthWidth: 'Sixth width',
  portCount: (count: number) => `${count} port${count !== 1 ? 's' : ''}`,
  colours: 'Colours',
  plateSummary: (plate: string, height: number, ports: number) =>
    `${plate} · ${height}U · ${ports} port${ports !== 1 ? 's' : ''}`,

  panel: 'Panel',
  labelField: 'Label',
  portBay: 'Port bay',
  colourOverride: 'Colour override',
  labelColour: 'Label colour',
  resetLabelColour: 'Reset label colour',
  portBayColour: 'Port bay colour',
  resetPortBayColour: 'Reset port bay colour',
  automatic: 'Auto',
  backToAutomatic: 'Back to automatic',
  reset: 'Reset',

  portsCount: (count: number) => `Ports (${count})`,
  positionPorts: 'Position ports',
  position: 'Position',
  addPort: 'Add port',
  add: 'Add',
  portNamePlaceholder: 'Name',
  portNameAria: (port: string) => `Port ${port} label`,
  portTypeAria: (port: string) => `Port ${port} type`,
  removePort: (port: string) => `Remove port ${port}`,
  noPorts: 'No port on this plate.',

  zoomOut: 'Zoom out',
  zoomIn: 'Zoom in',
  movePort: (port: string) => `Move port ${port}`,
  placementHint:
    'Drag a port to place it, or nudge the selected one with the arrow keys. Ports snap to the row or column of their neighbours.',

  portTooltip: (port: string, type: string) => `${port} · ${type}`,

  chooseFaceplate: 'Choose a faceplate',
  searchFaceplates: 'Search faceplates',
  searchPlaceholder: 'Search by name or category…',
  noFaceplateMatches: (query: string) => `No faceplate matches “${query}”.`,
  groupLabel: (group: string) => group,
}

const zhCN: typeof en = {
  faceplate: '面板',
  browseFaceplates: '浏览面板…',
  heightU: '高度 (U)',
  width: '宽度',
  fullWidth: '全宽',
  halfWidth: '半宽',
  thirdWidth: '三分之一宽',
  quarterWidth: '四分之一宽',
  sixthWidth: '六分之一宽',
  portCount: (count) => `${count} 个端口`,
  colours: '颜色',
  plateSummary: (plate, height, ports) => `${plate} · ${height}U · ${ports} 个端口`,

  panel: '面板',
  labelField: '名称',
  portBay: '端口区',
  colourOverride: '自定义颜色',
  labelColour: '名称颜色',
  resetLabelColour: '重置名称颜色',
  portBayColour: '端口区颜色',
  resetPortBayColour: '重置端口区颜色',
  automatic: '自动',
  backToAutomatic: '恢复自动',
  reset: '重置',

  portsCount: (count) => `端口 (${count})`,
  positionPorts: '放置端口',
  position: '放置',
  addPort: '添加端口',
  add: '添加',
  portNamePlaceholder: '名称',
  portNameAria: (port) => `端口 ${port} 名称`,
  portTypeAria: (port) => `端口 ${port} 类型`,
  removePort: (port) => `删除端口 ${port}`,
  noPorts: '此面板暂无端口。',

  zoomOut: '缩小',
  zoomIn: '放大',
  movePort: (port) => `移动端口 ${port}`,
  placementHint: '拖动端口以放置，或用方向键微调选中的端口。端口会对齐到相邻端口的行或列。',

  portTooltip: (port, type) => `${port} · ${type}`,

  chooseFaceplate: '选择面板',
  searchFaceplates: '搜索面板',
  searchPlaceholder: '按名称或类别搜索…',
  noFaceplateMatches: (query) => `没有与“${query}”匹配的面板。`,
  groupLabel: (group) => {
    const labels: Record<string, string> = {
      Servers: '服务器',
      Network: '网络',
      Storage: '存储',
      Power: '供电',
      Accessories: '配件',
    }
    return labels[group] ?? group
  },
}

/**
 * Display names for the built-in templates, keyed by faceplate id.
 *
 * These are presentation only: a plate's own `label` stays the catalog's
 * English name, and user-named devices keep whatever label they were given.
 */
const faceplateLabelsZhCN: Record<string, string> = {
  'server-1u': '服务器 1U',
  'server-1u-bays': '服务器 1U — 4 盘位',
  'server-2u-bays': '服务器 2U — 8 盘位',
  'server-4u-storage': '存储 4U — 12 盘位',
  'sff-half': 'SFF / 迷你主机（半宽）',
  'mini-third': '迷你节点（三分之一宽）',
  'industrial-pc': '无风扇工控机',
  'switch-8': '交换机 8 端口',
  'switch-24': '交换机 24 端口 + 2 SFP',
  'switch-48': '交换机 48 端口 + 4 SFP+',
  'router-1u': '路由器 / 防火墙 1U',
  'patch-24': '配线架 24',
  'patch-fiber-12': '光纤面板 12 (LC)',
  'nas-2u': 'NAS 2U — 8 盘位',
  'nas-desktop-2': '桌面 NAS — 2 盘位',
  'nas-desktop-4': '桌面 NAS — 4 盘位',
  'nas-desktop-5': '桌面 NAS — 5 盘位',
  'ups-2u': 'UPS 2U',
  'ups-desktop': '桌面式 UPS',
  'apc-bk650m2-ch': 'APC Back-UPS BK650M2-CH（4 插孔）',
  'pdu-1u': 'PDU 1U — 8 插座',
  'power-strip': '横式 PDU 插排（6 位）',
  'power-strip-vertical': '竖向 PDU 插排（6 位）',
  'blank-1u': '盲板 1U',
  'shelf-1u': '搁板 1U',
  'cable-manager-1u': '理线架 1U',
}

/**
 * Translated name of a built-in template for display, accessibility and search.
 *
 * English (and any unknown template or locale) falls back to the catalog label,
 * so model numbers and port counts always read exactly as the template defines.
 */
export function faceplateLabel(plate: FaceplateTemplate, locale: Locale): string {
  if (locale !== 'zh-CN') return plate.label
  return faceplateLabelsZhCN[plate.id] ?? plate.label
}

export const rackPortsMessages = { en, 'zh-CN': zhCN }
