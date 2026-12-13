// Strings for the Settings shell that drives live connections: the status
// checker master switch, its interval validation and the "not connected yet"
// notes shown where an env-only hint used to be. Connection editor and field
// strings live in connectionEditor.ts / connectionFields.ts.
const en = {
  statusChecks: 'Status checks',
  toggleStatusChecks: 'Toggle status checks',
  statusCheckerOff:
    'Status checks are off: nodes and services are not probed until you turn this on.',
  statusCheckerUnknown:
    'The current setting could not be loaded. Turning this on or off saves your choice.',
  intervalOutOfRange: (min: number, max: number) => `Enter ${min} to ${max} seconds.`,

  notConnected: (source: string) =>
    `${source} is not connected yet. Open its connection settings to enable auto-sync.`,
  gitNotConnected:
    'Git is not connected yet. Open the connection to push documentation and diagrams.',
  reSyncHint: 'Runs one import immediately with the saved connection.',
  proxmoxNoServer: 'Add a server in the connection to run a manual re-sync.',
  unifiNoHost: 'Set the controller host in the connection to run a manual re-sync.',
}

const zhCN: typeof en = {
  statusChecks: '状态检查',
  toggleStatusChecks: '切换状态检查',
  statusCheckerOff: '状态检查已关闭：开启后才会探测节点和服务。',
  statusCheckerUnknown: '无法读取当前设置。开启或关闭后会保存你的选择。',
  intervalOutOfRange: (min, max) => `请输入 ${min} 到 ${max} 秒。`,

  notConnected: (source) => `${source} 尚未连接。打开连接设置后即可启用自动同步。`,
  gitNotConnected: 'Git 尚未连接。打开连接后即可推送文档和图表。',
  reSyncHint: '使用已保存的连接立即执行一次导入。',
  proxmoxNoServer: '请先在连接中添加服务器，再手动重新同步。',
  unifiNoHost: '请先在连接中填写控制器主机，再手动重新同步。',
}

export const liveSettingsMessages = { en, 'zh-CN': zhCN }
