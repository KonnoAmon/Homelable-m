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
    return `${h}h ${m % 60}m ${rem}s`
  },
  devices: 'Devices',
  ranges: 'Ranges: ',
  newDevices: (count: number) => `${count} new`,
  unprocessedBatches: (count: number) => `${count} batches not processed`,
  progressAria: 'Scan progress',
  stageDiscovery: 'Discovering hosts',
  stageScanning: 'Scanning hosts',
  stageDeviceScanning: 'Deep scanning device',
  stageSaving: 'Saving results',
  stageFinishing: 'Finishing up',
  stageDone: 'Scan complete',
  stageCancelled: 'Scan cancelled',
  stageError: 'Scan failed',
  rangeProgress: (index: number, count: number) => `Range ${index} of ${count}`,
  processed: (completed: number, total: number) =>
    `${completed} / ${total} processed (incl. timed out)`,
  batchProcessed: (completed: number, total: number) => `Batch ${completed} / ${total}`,
  totalUnknown: 'Total unknown',
  percent: (value: number) => `${value}%`,
  timedOutCount: (count: number) => `${count} timed out`,
  activeTitle: (count: number) => `Scanning ${count} host${count === 1 ? '' : 's'}`,
  hostTimeout: (seconds: number) => `Host timeout ${seconds}s`,
  hostTimeoutHint: (seconds: number) =>
    `Remaining checks are skipped after ${seconds}s per host.`,
  timedOutTitle: (count: number) => `Timed out (${count})`,
  timedOutSkippedTitle: (count: number) => `Timed out / skipped (${count})`,
  timedOutHint: (seconds: number) =>
    `These hosts reached the ${seconds}s limit. Completed results were kept.`,
  skippedCount: (count: number) => `Skipped: ${count} host${count === 1 ? '' : 's'}`,
  notProcessedCount: (count: number) =>
    `Not processed: ${count} host${count === 1 ? '' : 's'}`,
  detailsExpand: (count: number) => `Show device details (${count})`,
  detailsCollapse: (count: number) => `Hide device details (${count})`,
  detailsFromLogs:
    "Restored from this run's logs. Names come from the inventory and durations are estimates.",
  detailsUnnamed: 'Unnamed',
  detailsStatus: {
    done: 'Done',
    timeout: 'Timed out',
    failed: 'Failed',
    cancelled: 'Cancelled',
  },
  detailsRangeCount: (count: number) => `${count} record${count === 1 ? '' : 's'}`,
  detailsAria: 'Device details',
  detailsEmpty: 'No device details for this run',
  detailsLoadFailed: 'Failed to load device details',
  detailsRetry: 'Retry',
  underSecond: '<1s',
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
  hostTimeoutSeconds: 'Per-host timeout (seconds)',
  hostTimeoutHelp: 'Applies to this scan only. Whole seconds, 10 to 3600. Default 300.',
  hostTimeoutInvalid: 'Enter a whole number between 10 and 3600',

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
    return `${h} 小时 ${m % 60} 分 ${rem} 秒`
  },
  devices: '设备',
  ranges: '范围：',
  newDevices: (count) => `新增 ${count} 台`,
  unprocessedBatches: (count) => `未处理 ${count} 批`,
  progressAria: '扫描进度',
  stageDiscovery: '正在发现设备',
  stageScanning: '正在扫描设备',
  stageDeviceScanning: '正在深度扫描设备',
  stageSaving: '正在保存结果',
  stageFinishing: '正在收尾',
  stageDone: '扫描完成',
  stageCancelled: '扫描已取消',
  stageError: '扫描失败',
  rangeProgress: (index, count) => `第 ${index} / ${count} 个网段`,
  processed: (completed, total) => `已处理 ${completed} / ${total}（含超时）`,
  batchProcessed: (completed, total) => `已处理 ${completed} / ${total} 批`,
  totalUnknown: '总数未知',
  percent: (value) => `${value}%`,
  timedOutCount: (count) => `${count} 台超时`,
  activeTitle: (count) => `正在处理 ${count} 台设备`,
  hostTimeout: (seconds) => `单设备超时 ${seconds} 秒`,
  hostTimeoutHint: (seconds) => `每台设备最多检查 ${seconds} 秒，超时后跳过剩余检查。`,
  timedOutTitle: (count) => `已超时（${count}）`,
  timedOutSkippedTitle: (count) => `超时跳过（${count}）`,
  timedOutHint: (seconds) => `这些设备已达到 ${seconds} 秒上限，已保留完成的检查结果。`,
  skippedCount: (count) => `已跳过 ${count} 台设备`,
  notProcessedCount: (count) => `未处理 ${count} 台设备`,
  detailsExpand: (count) => `展开设备明细（${count}）`,
  detailsCollapse: (count) => `收起设备明细（${count}）`,
  detailsFromLogs: '根据本次运行日志还原，设备名取自清单，耗时为估算。',
  detailsUnnamed: '未命名',
  detailsStatus: {
    done: '已完成',
    timeout: '超时',
    failed: '失败',
    cancelled: '已取消',
  },
  detailsRangeCount: (count) => `${count} 条记录`,
  detailsAria: '设备明细',
  detailsEmpty: '本次运行没有设备明细',
  detailsLoadFailed: '加载设备明细失败',
  detailsRetry: '重试',
  underSecond: '<1 秒',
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
  hostTimeoutSeconds: '单设备超时（秒）',
  hostTimeoutHelp: '仅对本次扫描生效。可填 10 至 3600 的整数，默认 300。',
  hostTimeoutInvalid: '请输入 10 至 3600 之间的整数',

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
