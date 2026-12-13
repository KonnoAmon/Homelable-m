// Device/group detail panel copy. Device facts, labels, service names and
// property values are user data and are never translated here.
const en = {
  // Shared actions
  add: 'Add',
  save: 'Save',
  cancel: 'Cancel',
  edit: 'Edit',
  closePanel: 'Close panel',

  // Node facts
  type: 'Type',
  hostname: 'Hostname',
  ipAddress: 'IP Address',
  ipAddresses: 'IP Addresses',
  mac: 'MAC',
  os: 'OS',
  check: 'Check',
  arpConfirmed: 'Confirmed by ARP',
  lastSeen: 'Last Seen',
  lastScan: 'Last Scan',
  created: 'Created',
  lastModified: 'Last Modified',
  openInInventory: 'Open in inventory',
  openInDocumentation: 'Open in documentation',

  // Layout
  layout: 'Layout',
  parentNode: 'parent',
  relativeTo: (parent: string) => `relative to ${parent}`,
  positionRelativeTo: (parent: string) => `Position relative to ${parent}`,
  positionX: 'Position X',
  positionY: 'Position Y',
  width: 'Width',
  height: 'Height',

  // Properties
  properties: 'Properties',
  propertyKeyPlaceholder: 'Label (e.g. CPU Model)',
  propertyValuePlaceholder: 'Value — optional (e.g. i7-12700K)',
  noProperties: 'No properties — click Add to define one.',

  // Services
  services: 'Services',
  noServices: 'No services — click Add to register one.',
  addServiceTitle: 'Add Service',
  editServiceTitle: 'Edit Service',
  dragToReorder: 'Drag to reorder',
  hideOnNode: 'Hide on node',
  showOnNode: 'Show on node',
  editService: 'Edit service',
  removeService: 'Remove service',

  // Notes / actions
  notes: 'Notes',
  deleteNode: 'Delete node',
  confirmDelete: (label: string) => `Delete "${label}"?`,

  // Multi-selection
  nodesSelected: (count: number) => `${count} node${count !== 1 ? 's' : ''} selected`,
  groupNamePlaceholder: 'Group name…',
  createGroup: 'Create Group',
  defaultGroupName: 'Group',

  // Group details
  nodeCount: (count: number) => `${count} node${count !== 1 ? 's' : ''}`,
  onlineCount: (count: number) => `● ${count} online`,
  offlineCount: (count: number) => `● ${count} offline`,
  description: 'Description',
  descriptionPlaceholder: 'Add a description for this group…',
  members: 'Members',
  noGroupNodes: 'No nodes in this group.',
  removeFromGroupNamed: (label: string) => `Remove ${label} from group`,
  removeFromGroup: 'Remove from group',
  hideBorderTitle: 'Hide border & title',
  showBorderTitle: 'Show border & title',
  ungroup: 'Ungroup',
  confirmUngroup: (label: string) => `Ungroup "${label}"? Nodes will be released to the canvas.`,
}

const zhCN: typeof en = {
  // Shared actions
  add: '添加',
  save: '保存',
  cancel: '取消',
  edit: '编辑',
  closePanel: '关闭面板',

  // Node facts
  type: '类型',
  hostname: '主机名',
  ipAddress: 'IP 地址',
  ipAddresses: 'IP 地址',
  mac: 'MAC',
  os: 'OS',
  check: '检查方式',
  arpConfirmed: 'ARP 确认可达',
  lastSeen: '最近在线',
  lastScan: '最近扫描',
  created: '创建时间',
  lastModified: '最后修改',
  openInInventory: '在设备清单中打开',
  openInDocumentation: '在文档中打开',

  // Layout
  layout: '布局',
  parentNode: '父节点',
  relativeTo: (parent) => `相对于 ${parent}`,
  positionRelativeTo: (parent) => `位置相对于 ${parent}`,
  positionX: 'X 坐标',
  positionY: 'Y 坐标',
  width: '宽度',
  height: '高度',

  // Properties
  properties: '属性',
  propertyKeyPlaceholder: '名称（例如 CPU 型号）',
  propertyValuePlaceholder: '值（可选，例如 i7-12700K）',
  noProperties: '暂无属性，点击“添加”新建。',

  // Services
  services: '服务',
  noServices: '暂无服务，点击“添加”登记。',
  addServiceTitle: '添加服务',
  editServiceTitle: '编辑服务',
  dragToReorder: '拖动以排序',
  hideOnNode: '在节点上隐藏',
  showOnNode: '在节点上显示',
  editService: '编辑服务',
  removeService: '移除服务',

  // Notes / actions
  notes: '备注',
  deleteNode: '删除节点',
  confirmDelete: (label) => `删除“${label}”？`,

  // Multi-selection
  nodesSelected: (count) => `已选择 ${count} 个节点`,
  groupNamePlaceholder: '分组名称…',
  createGroup: '创建分组',
  defaultGroupName: '分组',

  // Group details
  nodeCount: (count) => `${count} 个节点`,
  onlineCount: (count) => `● 在线 ${count}`,
  offlineCount: (count) => `● 离线 ${count}`,
  description: '描述',
  descriptionPlaceholder: '为此分组添加描述…',
  members: '成员',
  noGroupNodes: '此分组中没有节点。',
  removeFromGroupNamed: (label) => `将 ${label} 移出分组`,
  removeFromGroup: '移出分组',
  hideBorderTitle: '隐藏边框和标题',
  showBorderTitle: '显示边框和标题',
  ungroup: '解散分组',
  confirmUngroup: (label) => `解散“${label}”？其中的节点将释放到画布上。`,
}

export const detailsMessages = { en, 'zh-CN': zhCN }
