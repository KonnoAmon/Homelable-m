// Scan history, scan configuration and deep-scan copy. Scan kinds, source
// names, ranges, errors and device counts are data and stay as returned.
const en = {
  scanHistory: 'Scan History',
  count: (shown: number, total: number) =>
    `(${shown}${shown !== total ? ` of ${total}` : ''})`,
  refresh: 'Refresh',
  close: 'Close',
  type: 'Type',
  status: 'Status',
  all: 'All',
  statusFilter: {
    all: 'All',
    running: 'Running',
    done: 'Done',
    error: 'Error',
    cancelled: 'Cancelled',
  },
  statusLabel: (status: string) => status,
  noScansYet: 'No scans yet',
  noScansMatch: 'No scans match the filters',
  found: (count: number) => `${count} found`,
  stopScan: 'Stop scan',
  started: 'Started',
  finished: 'Finished',
  durationLabel: 'Duration',
  duration: (ms: number) => {
    if (ms < 0) ms = 0
    const s = Math.floor(ms / 1000)
    if (s < 60) return `${s}s`
    const m = Math.floor(s / 60)
    const rem = s % 60
    if (m < 60) return rem ? `${m}m ${rem}s` : `${m}m`
    const h = Math.floor(m / 60)
    return `${h}h ${m % 60}m`
  },
  devices: 'Devices',
  ranges: 'Ranges: ',
  scanFailed: (error: string) => `Scan failed: ${error}`,
  unknownError: 'unknown error',
  importWarning: (label: string, error: string) => `${label} import: ${error}`,
  importDone: (label: string, count: number) =>
    `${label} import done — ${count} device${count !== 1 ? 's' : ''}`,
  loadFailed: 'Failed to load scan history',
  stopRequested: 'Scan stop requested',
  stopFailed: 'Failed to stop scan',

  scanConfiguration: 'Scan Configuration',
  ipRanges: 'IP Ranges (CIDR)',
  removeRange: 'Remove range',
  addRange: 'Add range',
  deepScan: 'Deep Scan',
  deepScanDescription:
    'Scan extra ports and probe HTTP services to identify apps on custom ports. Overrides the saved defaults for this scan only.',
  extraPortRanges: 'Extra port ranges',
  enableHttpProbe: 'Enable HTTP probe',
  verifyTls: 'Verify TLS certificates',
  statusCheckHint: 'Status check interval can be configured in the sidebar Settings.',
  cancel: 'Cancel',
  scanNow: 'Scan Now',
  addRangeFirst: 'Add at least one IP range',
  scanStartFailed: 'Failed to start scan',

  deepScanTitle: (target?: string | null) => `Deep scan${target ? ` — ${target}` : ''}`,
  portRange: 'Port range',
  portHintPrefix: 'A port, a range, or a comma list — ',
  ports: (count: number) => `${count.toLocaleString('en-US')} ports`,
  invalidRange: 'Invalid range',
  presetLabel: (label: string) => label,
  deepScanNote:
    'Scanning runs in the background — the whole range takes several minutes. Found services are merged into the device; nothing already recorded is removed.',
  startScan: 'Start scan',
}

const zhCNStatusLabels: Record<string, string> = {
  running: '运行中',
  done: '已完成',
  error: '失败',
  cancelled: '已取消',
}

const zhCNPresetLabels: Record<string, string> = {
  'All ports': '全部端口',
  'Well-known': '知名端口',
  Common: '常用端口',
}

const zhCN: typeof en = {
  scanHistory: '扫描历史',
  count: (shown, total) => `(${shown}${shown !== total ? ` / ${total}` : ''})`,
  refresh: '刷新',
  close: '关闭',
  type: '类型',
  status: '状态',
  all: '全部',
  statusFilter: {
    all: '全部',
    running: '运行中',
    done: '已完成',
    error: '失败',
    cancelled: '已取消',
  },
  statusLabel: (status) => zhCNStatusLabels[status] ?? status,
  noScansYet: '暂无扫描记录',
  noScansMatch: '没有符合筛选条件的扫描',
  found: (count) => `发现 ${count} 个`,
  stopScan: '停止扫描',
  started: '开始时间',
  finished: '结束时间',
  durationLabel: '耗时',
  duration: (ms) => {
    if (ms < 0) ms = 0
    const s = Math.floor(ms / 1000)
    if (s < 60) return `${s} 秒`
    const m = Math.floor(s / 60)
    const rem = s % 60
    if (m < 60) return rem ? `${m} 分 ${rem} 秒` : `${m} 分`
    const h = Math.floor(m / 60)
    return `${h} 小时 ${m % 60} 分`
  },
  devices: '设备',
  ranges: '范围：',
  scanFailed: (error) => `扫描失败：${error}`,
  unknownError: '未知错误',
  importWarning: (label, error) => `${label} 导入：${error}`,
  importDone: (label, count) => `${label} 导入完成 — 发现 ${count} 个设备`,
  loadFailed: '加载扫描历史失败',
  stopRequested: '已请求停止扫描',
  stopFailed: '停止扫描失败',

  scanConfiguration: '扫描配置',
  ipRanges: 'IP 范围 (CIDR)',
  removeRange: '删除范围',
  addRange: '添加范围',
  deepScan: '深度扫描',
  deepScanDescription:
    '扫描额外端口并探测 HTTP 服务，以识别运行在自定义端口的应用。仅对本次扫描覆盖已保存的默认值。',
  extraPortRanges: '额外端口范围',
  enableHttpProbe: '启用 HTTP 探测',
  verifyTls: '验证 TLS 证书',
  statusCheckHint: '状态检查间隔可在侧栏设置中配置。',
  cancel: '取消',
  scanNow: '立即扫描',
  addRangeFirst: '请至少添加一个 IP 范围',
  scanStartFailed: '启动扫描失败',

  deepScanTitle: (target) => `深度扫描${target ? ` — ${target}` : ''}`,
  portRange: '端口范围',
  portHintPrefix: '可填写单个端口、端口范围或逗号分隔列表 — ',
  ports: (count) => `${count.toLocaleString('en-US')} 个端口`,
  invalidRange: '范围无效',
  presetLabel: (label) => zhCNPresetLabels[label] ?? label,
  deepScanNote:
    '扫描在后台运行 —— 扫描全部端口需要几分钟。发现的服务会合并到设备中，已记录的内容不会被删除。',
  startScan: '开始扫描',
}

export const historyLabelsMessages = { en, 'zh-CN': zhCN }
