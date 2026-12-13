// Sidebar-owned copy only. User data (canvas names, device names) is never
// translated here; templates take it as an argument.

const en = {
  // Sidebar shell
  collapseSidebar: 'Collapse sidebar',
  expandSidebar: 'Expand sidebar',

  // Canvas switcher
  selectCanvas: 'Select Canvas',
  newCanvas: 'New Canvas',
  moveUp: 'Move up',
  moveDown: 'Move down',
  editCanvasAction: 'Edit canvas',
  deleteCanvasAction: 'Delete canvas',
  moveCanvasUp: (name: string) => `Move ${name} up`,
  moveCanvasDown: (name: string) => `Move ${name} down`,
  editCanvasNamed: (name: string) => `Edit ${name}`,
  deleteCanvasNamed: (name: string) => `Delete ${name}`,

  // Views
  rackView: 'Rack view',
  canvas: 'Canvas',
  documentation: 'Documentation',
  deviceInventory: 'Device Inventory',
  scanHistory: 'Scan History',

  // Stats footers
  total: 'Total',
  online: 'Online',
  offline: 'Offline',
  racks: 'Racks',
  mounted: 'Mounted',
  cables: 'Cables',
  free: 'Free',

  // Actions
  addDevice: 'Add Device',
  addNode: 'Add Node',
  addZone: 'Add Zone',
  addText: 'Add Text',
  containerManifest: 'Container manifest',
  scanNetwork: 'Scan Network',
  importFrom: 'Import from…',
  saveRack: 'Save Rack',
  saveCanvas: 'Save Canvas',
  settings: 'Settings',
  logout: 'Logout',
  switchLanguage: '简体中文',

  // Canvas modal
  editCanvasTitle: 'Edit Canvas',
  save: 'Save',
  create: 'Create',

  // Version badge
  changelog: 'Changelog',
  baselineVersion: 'Baseline version',
  updateAvailable: (version: string) => `↑ v${version} available`,

  // Toasts and prompts
  endSessionFailed: 'Could not end the current session',
  createCanvasFailed: 'Failed to create canvas',
  updateCanvasFailed: 'Failed to update canvas',
  deleteOnlyCanvas: 'Cannot delete the only canvas',
  confirmDeleteCanvas: (name: string) => `Delete canvas "${name}"? Its nodes and links will be removed.`,
  canvasDeleted: 'Canvas deleted',
  deleteCanvasFailed: 'Failed to delete canvas',
  reorderCanvasesFailed: 'Failed to reorder canvases',
  imageUploadFailed: 'Image upload failed',
}

const zhCN: typeof en = {
  // Sidebar shell
  collapseSidebar: '收起侧栏',
  expandSidebar: '展开侧栏',

  // Canvas switcher
  selectCanvas: '选择画布',
  newCanvas: '新建画布',
  moveUp: '上移',
  moveDown: '下移',
  editCanvasAction: '编辑画布',
  deleteCanvasAction: '删除画布',
  moveCanvasUp: (name: string) => `上移 ${name}`,
  moveCanvasDown: (name: string) => `下移 ${name}`,
  editCanvasNamed: (name: string) => `编辑 ${name}`,
  deleteCanvasNamed: (name: string) => `删除 ${name}`,

  // Views
  rackView: '机架视图',
  canvas: '画布',
  documentation: '文档',
  deviceInventory: '设备清单',
  scanHistory: '扫描历史',

  // Stats footers
  total: '总计',
  online: '在线',
  offline: '离线',
  racks: '机架',
  mounted: '已安装',
  cables: '线缆',
  free: '空余',

  // Actions
  addDevice: '添加设备',
  addNode: '添加节点',
  addZone: '添加区域',
  addText: '添加文本',
  containerManifest: '容器清单',
  scanNetwork: '扫描网络',
  importFrom: '从…导入',
  saveRack: '保存机架',
  saveCanvas: '保存画布',
  settings: '设置',
  logout: '退出登录',
  switchLanguage: 'English',

  // Canvas modal
  editCanvasTitle: '编辑画布',
  save: '保存',
  create: '创建',

  // Version badge
  changelog: '更新日志',
  baselineVersion: '基线版本',
  updateAvailable: (version: string) => `↑ v${version} 可用`,

  // Toasts and prompts
  endSessionFailed: '无法结束当前会话',
  createCanvasFailed: '创建画布失败',
  updateCanvasFailed: '更新画布失败',
  deleteOnlyCanvas: '无法删除唯一的画布',
  confirmDeleteCanvas: (name: string) => `删除画布“${name}”？其节点和连线将被移除。`,
  canvasDeleted: '画布已删除',
  deleteCanvasFailed: '删除画布失败',
  reorderCanvasesFailed: '调整画布顺序失败',
  imageUploadFailed: '图片上传失败',
}

export const sidebarMessages = { en, 'zh-CN': zhCN }
