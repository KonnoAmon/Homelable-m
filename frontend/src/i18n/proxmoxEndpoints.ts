// Extra Proxmox endpoints in Settings. Host names, token IDs and token secrets
// are user data and are never translated; only this UI copy is.
const en = {
  sectionTitle: 'Additional Proxmox endpoints',
  sectionHint:
    'These endpoints sync alongside the main Proxmox host. Leave a token secret blank to keep the saved one.',
  empty: 'No additional endpoints yet.',
  add: 'Add endpoint',
  remove: 'Remove',
  removeAria: (row: number) => `Remove Proxmox endpoint ${row}`,
  rowTitle: (row: number) => `Endpoint ${row}`,
  nameLabel: 'Name (optional)',
  namePlaceholder: 'pve2',
  hostLabel: 'Host',
  hostPlaceholder: '192.168.1.x or pve.local',
  portLabel: 'Port',
  tokenIdLabel: 'Token ID',
  tokenIdPlaceholder: 'user@pam!tokenname',
  tokenSecretLabel: 'Token secret',
  secretPlaceholder: 'Leave blank to keep the saved secret',
  secretSet: 'A token secret is saved. Leave this blank to keep it.',
  secretCleared: 'The saved token secret will be cleared when you save.',
  clearSecret: 'Clear saved secret',
  verifyTls: 'Verify TLS certificate',
  fieldAria: (row: number, label: string) => `Proxmox endpoint ${row}: ${label}`,
}

const zhCN: typeof en = {
  sectionTitle: '额外的 Proxmox 端点',
  sectionHint: '这些端点会与主 Proxmox 主机一起同步。令牌密钥留空则保留已保存的值。',
  empty: '暂无额外端点。',
  add: '添加端点',
  remove: '移除',
  removeAria: (row) => `移除 Proxmox 端点 ${row}`,
  rowTitle: (row) => `端点 ${row}`,
  nameLabel: '名称（可选）',
  namePlaceholder: 'pve2',
  hostLabel: '主机',
  hostPlaceholder: '192.168.1.x 或 pve.local',
  portLabel: '端口',
  tokenIdLabel: '令牌 ID',
  tokenIdPlaceholder: 'user@pam!tokenname',
  tokenSecretLabel: '令牌密钥',
  secretPlaceholder: '留空则保留已保存的密钥',
  secretSet: '已保存令牌密钥。留空则保留。',
  secretCleared: '保存后将清除已保存的令牌密钥。',
  clearSecret: '清除已保存密钥',
  verifyTls: '验证 TLS 证书',
  fieldAria: (row, label) => `Proxmox 端点 ${row}：${label}`,
}

export const proxmoxEndpointsMessages = { en, 'zh-CN': zhCN }
