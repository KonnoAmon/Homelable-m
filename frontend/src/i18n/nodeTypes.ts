import { getLocale, type Locale } from '@/lib/locale'
import { NODE_TYPE_LABELS, type NodeType } from '@/types'

const zhCNNodeTypes: Record<string, string> = {
  isp: 'ISP / 调制解调器',
  router: '路由器',
  firewall: '防火墙',
  switch: '交换机',
  server: '服务器',
  proxmox: 'Proxmox VE',
  vm: '虚拟机',
  lxc: 'LXC 容器',
  nas: 'NAS',
  kvm: 'KVM 切换器',
  ai_server: 'AI / LLM 服务器',
  iot: '物联网设备',
  ap: '无线接入点',
  camera: '摄像头',
  printer: '打印机',
  computer: '计算机',
  laptop: '笔记本电脑',
  mobile: '手机',
  cpl: 'CPL / 电力线',
  docker_host: 'Docker 宿主机',
  docker_container: 'Docker 容器',
  generic: '通用设备',
  groupRect: '区域矩形',
  group: '节点组',
  text: '文本',
  zigbee_coordinator: 'Zigbee 协调器',
  zigbee_router: 'Zigbee 路由器',
  zigbee_enddevice: 'Zigbee 终端设备',
  zwave_coordinator: 'Z-Wave 控制器',
  zwave_router: 'Z-Wave 路由器',
  zwave_enddevice: 'Z-Wave 终端设备',
  grid: '电网接入',
  ups: 'UPS',
  battery: '电池',
  generator: '发电机',
  solar_panel: '太阳能板',
  inverter: '逆变器',
  circuit_breaker: '断路器',
  contactor: '接触器',
  electrical_switch: '开关',
  socket: '插座',
  light: '灯具',
  meter: '电能表',
  transformer: '变压器',
  load: '用电负载',
}

const zhCNNodeGroups: Record<string, string> = {
  Hardware: '硬件',
  Virtualization: '虚拟化',
  IoT: '物联网',
  Zigbee: 'Zigbee',
  'Z-Wave': 'Z-Wave',
  Personal: '个人设备',
  Electrical: '电气',
  Generic: '通用',
}

const zhCNNodeStatuses: Record<string, string> = {
  online: '在线',
  offline: '离线',
  pending: '待定',
  unknown: '未知',
}

/** Display label for a node type; unknown types fall back to the given string. */
export function nodeTypeLabel(type: string, locale: Locale = getLocale()): string {
  const english = NODE_TYPE_LABELS[type as NodeType] ?? type
  if (locale === 'zh-CN') return zhCNNodeTypes[type] ?? english
  return english
}

/** Display label for a picker group; unknown groups fall back to the given string. */
export function nodeGroupLabel(group: string, locale: Locale = getLocale()): string {
  if (locale === 'zh-CN') return zhCNNodeGroups[group] ?? group
  return group
}

/** Display label for a node status; unknown statuses fall back to the given string. */
export function nodeStatusLabel(status: string, locale: Locale = getLocale()): string {
  if (locale === 'zh-CN') return zhCNNodeStatuses[status] ?? status
  return status
}
