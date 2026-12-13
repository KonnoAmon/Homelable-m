import type { Locale } from '@/lib/locale'

const enIconCategories: Record<string, string> = {
  Infrastructure: 'Infrastructure',
  Media: 'Media',
  Monitoring: 'Monitoring',
  Storage: 'Storage',
  Security: 'Security',
  Automation: 'Automation',
  'Smart Home / Sensors': 'Smart Home / Sensors',
  'Dev & Containers': 'Dev & Containers',
  Communications: 'Communications',
}

const zhCNIconCategories: Record<string, string> = {
  Infrastructure: '基础设施',
  Media: '媒体',
  Monitoring: '监控',
  Storage: '存储',
  Security: '安全',
  Automation: '自动化',
  'Smart Home / Sensors': '智能家居 / 传感器',
  'Dev & Containers': '开发与容器',
  Communications: '通信',
}

const en = {
  add: 'Add',
  save: 'Save',
  cancel: 'Cancel',
  properties: 'Properties',
  addSuggestion: (key: string) => `Add a ${key} property`,
  showOnNode: 'Show on node',
  labelPlaceholder: 'Label (e.g. CPU Model)',
  valuePlaceholder: 'Value — optional (e.g. i7-12700K)',
  emptyHint: 'No properties — click Add to define one.',
  noIcon: 'No icon',
  dragToReorder: 'Drag to reorder',
  editProperty: 'Edit property',
  removeProperty: 'Remove property',
  showOn: (where: string) => `Show on ${where}`,
  hideOn: (where: string) => `Hide on ${where}`,

  addService: 'Add Service',
  serviceNameLabel: 'Name *',
  serviceNamePlaceholder: 'Service name',
  serviceNameRequired: 'Name is required',
  port: 'Port',
  protocol: 'Protocol',
  protocolSelector: 'Protocol',
  host: 'Host',
  hostPlaceholder: 'Node host (app.example.com)',
  hostHint:
    'Overrides the node host for this service only. The port above is dropped — add one here (host:port) if the URL needs it.',
  path: 'Path',
  pathPlaceholder: 'Path (/admin)',
  icon: 'Icon',
  reset: 'Reset',
  iconPickerTrigger: 'Icon picker trigger',
  none: 'None',

  iconSource: 'Icon source',
  generic: 'Generic',
  brand: 'Brand',
  custom: 'Custom',
  searchIcons: 'Search icons…',
  selectIcon: (label: string) => `Select icon ${label}`,

  brandSearch: (count: number) => `Search ${count} brand icons...`,
  brandSearchLabel: 'Brand icon search',
  brandMatches: (count: number) => `${count} match${count === 1 ? '' : 'es'} · icons served via jsDelivr CDN`,
  loadMore: (remaining: number) => `Load more (${remaining} remaining)`,
  noIconsMatch: 'No icons match.',

  customUrlLabel: 'Custom icon URL',
  customFileLabel: 'Custom icon file',
  useLink: 'Use',
  urlRequired: 'Enter an http(s) link to an image.',
  uploadFailed: 'Icon upload failed',
  uploading: 'Uploading…',
  uploadImage: 'Upload image',
  customPreview: 'Custom icon preview',
  formats: 'PNG, JPEG, WebP or SVG.',
  uploadBackendHint: 'Uploads need the backend; paste a link instead.',

  iconCategories: enIconCategories,
}

const zhCN: typeof en = {
  add: '添加',
  save: '保存',
  cancel: '取消',
  properties: '属性',
  addSuggestion: (key: string) => `添加 ${key} 属性`,
  showOnNode: '在节点上显示',
  labelPlaceholder: '名称（例如 CPU 型号）',
  valuePlaceholder: '值（可选，例如 i7-12700K）',
  emptyHint: '暂无属性，点击“添加”新建。',
  noIcon: '无图标',
  dragToReorder: '拖动调整顺序',
  editProperty: '编辑属性',
  removeProperty: '删除属性',
  showOn: (where: string) => `在${where}上显示`,
  hideOn: (where: string) => `在${where}上隐藏`,

  addService: '添加服务',
  serviceNameLabel: '名称 *',
  serviceNamePlaceholder: '服务名称',
  serviceNameRequired: '请填写名称',
  port: '端口',
  protocol: '协议',
  protocolSelector: '协议',
  host: '宿主机',
  hostPlaceholder: '节点宿主机 (app.example.com)',
  hostHint: '仅覆盖此服务的节点宿主机。上方填写的端口会被忽略；若 URL 需要端口，请在此填写（host:port）。',
  path: '路径',
  pathPlaceholder: '路径 (/admin)',
  icon: '图标',
  reset: '重置',
  iconPickerTrigger: '图标选择器',
  none: '无',

  iconSource: '图标来源',
  generic: '通用',
  brand: '品牌',
  custom: '自定义',
  searchIcons: '搜索图标…',
  selectIcon: (label: string) => `选择图标 ${label}`,

  brandSearch: (count: number) => `搜索 ${count} 个品牌图标…`,
  brandSearchLabel: '品牌图标搜索',
  brandMatches: (count: number) => `${count} 个匹配 · 图标通过 jsDelivr CDN 加载`,
  loadMore: (remaining: number) => `加载更多（剩余 ${remaining} 个）`,
  noIconsMatch: '没有匹配的图标。',

  customUrlLabel: '自定义图标网址',
  customFileLabel: '自定义图标文件',
  useLink: '使用',
  urlRequired: '请输入图片的 http(s) 链接。',
  uploadFailed: '图标上传失败',
  uploading: '上传中…',
  uploadImage: '上传图片',
  customPreview: '自定义图标预览',
  formats: '支持 PNG、JPEG、WebP 或 SVG。',
  uploadBackendHint: '上传需要后端支持，请改用链接。',

  iconCategories: zhCNIconCategories,
}

export const propertiesMessages = { en, 'zh-CN': zhCN }

/** Translate a stable icon category from the registry; unknown values pass through. */
export function iconCategoryLabel(category: string, locale: Locale): string {
  return propertiesMessages[locale].iconCategories[category] ?? category
}
