import { getLocale } from '@/lib/locale'

const en = {
  importTitle: (product: string) => `${product} Import`,
  testing: 'Testing…',
  testConnection: 'Test Connection',
  cancel: 'Cancel',
  connectionFailed: 'Connection failed',
  brokerHost: 'Broker Host',
  brokerHostPlaceholder: '192.168.1.x or mqtt.local',
  port: 'Port',
  usernameOptional: 'Username (optional)',
  passwordOptional: 'Password (optional)',
  useTls: 'Use TLS (port 8883)',
  skipCertVerify: 'Skip cert verify (self-signed only)',
  selectAll: 'Select all',
  devicesSelected: (selected: number, total: number) => `Devices (${selected}/${total} selected)`,
  addToCanvas: (count: number) => `Add ${count} to Canvas`,
  sendDevicesTo: 'Send devices to',
  inventoryOnly: 'Device inventory only',
  inventoryAndCanvas: 'Inventory + canvas',
}

const zhCN: typeof en = {
  importTitle: (product) => `${product} 导入`,
  testing: '正在测试…',
  testConnection: '测试连接',
  cancel: '取消',
  connectionFailed: '连接失败',
  brokerHost: 'Broker 地址',
  brokerHostPlaceholder: '192.168.1.x 或 mqtt.local',
  port: '端口',
  usernameOptional: '用户名（可选）',
  passwordOptional: '密码（可选）',
  useTls: '启用 TLS（端口 8883）',
  skipCertVerify: '跳过证书验证（仅限自签名证书）',
  selectAll: '全选',
  devicesSelected: (selected, total) => `设备（已选 ${selected}/${total}）`,
  addToCanvas: (count) => `添加 ${count} 台设备到画布`,
  sendDevicesTo: '导入位置',
  inventoryOnly: '仅设备清单',
  inventoryAndCanvas: '设备清单和画布',
}

export const importCommonMessages = { en, 'zh-CN': zhCN }

// Read at notification time, including in callbacks started before a language change.
export function getImportCommonMessages() {
  return importCommonMessages[getLocale()]
}
