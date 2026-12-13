import { getLocale } from '@/lib/locale'

const en = {
  loadingAuth: 'Loading authentication…',
  loadError: 'Backend not responding — the canvas could not be loaded.',
  retry: 'Retry',
  loadingDocs: 'Loading documentation…',
  rackSaved: 'Rack canvas saved',
  saved: 'Canvas saved',
  saveFailed: 'Save failed',
  loadFailed: 'Could not load canvas — backend not responding',
  unreachable: 'Could not reach backend — check the server and retry',
  switchCancelled: 'Switch cancelled — unsaved changes kept',
  openDocFailed: 'Could not open the documentation for that device',
  arranged: 'Canvas auto-arranged',
  noIPv4: 'No free device with an IPv4 address to group',
  noDevices: 'No free device to group',
  empty: 'No nodes to export',
  exported: 'Canvas exported as YAML',
  noNewNodes: 'No new nodes to import',
  viewDisabled: 'Live view is disabled — set LIVEVIEW_KEY in the backend .env',
  viewFailed: 'Failed to open live view',
  notReady: 'Canvas not ready',
  scanStarted: 'Network scan started — check Scan History for results',
  added: (name: string) => `Added "${name}"`,
  noUnparented: (cidr: string) => `No unparented device in ${cidr}`,
  moved: (count: number, cidr: string) => `Moved ${count} device${count > 1 ? 's' : ''} from ${cidr} into the zone`,
  grouped: (count: number, zones: number) =>
    `Grouped ${count} device${count > 1 ? 's' : ''}`
    + (zones > 0 ? ` into ${zones} new zone${zones > 1 ? 's' : ''}` : ' into existing zones'),
  imported: (count: number) => `Imported ${count} node${count !== 1 ? 's' : ''}`,
  importFailed: (detail: string) => `Import failed: ${detail}`,
  importStarted: (source: string) => `${source} import started — check Scan History for results`,
}

const zhCN: typeof en = {
  loadingAuth: '正在加载登录信息…',
  loadError: '后端未响应，无法加载画布。',
  retry: '重试',
  loadingDocs: '正在加载文档…',
  rackSaved: '机架画布已保存',
  saved: '画布已保存',
  saveFailed: '保存失败',
  loadFailed: '后端未响应，无法加载画布',
  unreachable: '无法连接后端，请检查服务器后重试',
  switchCancelled: '已取消切换，未保存的更改已保留',
  openDocFailed: '无法打开该设备的文档',
  arranged: '画布已自动排版',
  noIPv4: '没有可分组且带 IPv4 地址的设备',
  noDevices: '没有可分组的设备',
  empty: '没有可导出的节点',
  exported: '画布已导出为 YAML',
  noNewNodes: '没有可导入的新节点',
  viewDisabled: '实时视图未启用，请在后端 .env 中设置 LIVEVIEW_KEY',
  viewFailed: '无法打开实时视图',
  notReady: '画布尚未就绪',
  scanStarted: '网络扫描已开始，可在扫描历史中查看结果',
  added: (name) => `已添加“${name}”`,
  noUnparented: (cidr) => `${cidr} 中没有可移入的独立设备`,
  moved: (count, cidr) => `已将 ${cidr} 中的 ${count} 台设备移入区域`,
  grouped: (count, zones) => zones > 0
    ? `已新建 ${zones} 个区域，为 ${count} 台设备分组`
    : `已将 ${count} 台设备移入现有区域`,
  imported: (count) => `已导入 ${count} 个节点`,
  importFailed: (detail) => `导入失败，${detail}`,
  importStarted: (source) => `已开始从 ${source} 导入，可在扫描历史中查看结果`,
}

export const canvasMessages = { en, 'zh-CN': zhCN }

// Read at notification time, including in callbacks started before a language change.
export function getCanvasMessages() {
  return canvasMessages[getLocale()]
}
