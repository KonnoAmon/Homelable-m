// Rack canvas chrome: the rack toolbar, rack settings, the canvas empty and
// error states, and the accessory tray. Rack names, locations, device labels and
// faceplate labels are user data and stay as-is.
const en = {
  // RackToolbarActions
  addRack: 'Rack',
  patch: 'Patch',
  exitPatching: 'Exit patching',
  patchHint:
    'Drag from one port to another to patch, or click both in turn. Click a cable to select it, then Delete to unplug.',
  cancelCable: 'Cancel cable',
  unplug: 'Unplug',
  unplugTitle: 'Unplug the selected cable (Delete)',
  cableVisibility: 'Cable visibility',
  cablesOnHover: 'Cables on hover',
  cablesAlways: 'Cables always',
  cablesHidden: 'Cables hidden',
  labels: 'Labels',
  hideLabelsTitle: 'Hide the cable labels — the selected cable keeps its own',
  showLabelsTitle: 'Show the cable labels on the canvas',
  importLinks: 'Import links',
  importLinksTitle:
    'One-shot: derive patches from the links already drawn on the logical canvases',
  cablesImported: (count: number) =>
    `${count} cable${count > 1 ? 's' : ''} imported from the network canvas`,
  noMatchingLink: 'No matching link found — rack the devices first',

  // RackSettingsModal
  rackSettings: 'Rack settings',
  name: 'Name',
  rackName: 'Rack name',
  location: 'Location',
  heightUsed: (used: number, total: number) => `Height — ${used}U used of ${total}U`,
  widthStandard: 'Width standard',
  width19: '19 inch',
  width10: '10 inch (mini)',
  uNumbering: 'U numbering',
  numberingBottomUp: '1 at the bottom',
  numberingTopDown: '1 at the top',
  frame: 'Frame',
  rail: 'Rail',
  interior: 'Interior',
  showUNumbers: 'Show U numbers',
  enclosedCabinet: 'Enclosed cabinet',
  deleteRack: 'Delete rack',
  deleteRackWithDevices: (name: string, count: number) =>
    `Delete "${name}" and unmount ${count} device${count > 1 ? 's' : ''}? Their cabling is removed too. The Device Inventory is untouched.`,
  deleteRackOnly: (name: string) => `Delete "${name}"?`,
  notEnoughRoom: 'Not enough room to shrink the rack — unmount something first',
  done: 'Done',
  rackHeight: 'Rack height',

  // RackCanvas
  loadError: 'Rack canvas could not be loaded.',
  empty: 'This rack canvas is empty.',
  addARack: 'Add a rack',
  loadSampleRack: 'Load a sample rack',

  // RackFlowNode
  portAlreadyPatched: 'That port is already patched — unplug a cable first',

  // AccessoryTray
  accessories: 'Accessories',
  accessoriesHint: 'Drag onto a rack. Devices come from the Device Inventory — use + Device.',
}

const zhCN: typeof en = {
  // RackToolbarActions
  addRack: '机架',
  patch: '跳线',
  exitPatching: '退出跳线',
  patchHint: '从一个端口拖到另一个端口即可跳线，也可以依次点击两个端口。点击线缆可选中，再按 Delete 拔除。',
  cancelCable: '取消线缆',
  unplug: '拔除',
  unplugTitle: '拔除选中的线缆（Delete）',
  cableVisibility: '线缆可见性',
  cablesOnHover: '悬停时显示线缆',
  cablesAlways: '始终显示线缆',
  cablesHidden: '隐藏线缆',
  labels: '名称',
  hideLabelsTitle: '隐藏线缆名称，选中的线缆仍显示自身名称',
  showLabelsTitle: '在画布上显示线缆名称',
  importLinks: '导入连接',
  importLinksTitle: '一次性从逻辑画布上已绘制的连接生成跳线',
  cablesImported: (count: number) => `已从网络画布导入 ${count} 条线缆`,
  noMatchingLink: '未找到匹配的连接，请先将设备装入机架',

  // RackSettingsModal
  rackSettings: '机架设置',
  name: '名称',
  rackName: '机架名称',
  location: '位置',
  heightUsed: (used: number, total: number) => `高度 — 已用 ${used}U，共 ${total}U`,
  widthStandard: '宽度标准',
  width19: '19 英寸',
  width10: '10 英寸（迷你）',
  uNumbering: 'U 位编号',
  numberingBottomUp: '1 在底部',
  numberingTopDown: '1 在顶部',
  frame: '框架',
  rail: '导轨',
  interior: '内部',
  showUNumbers: '显示 U 位编号',
  enclosedCabinet: '封闭式机柜',
  deleteRack: '删除机架',
  deleteRackWithDevices: (name: string, count: number) =>
    `删除“${name}”并卸下 ${count} 台设备？相关线缆也会移除，设备清单不受影响。`,
  deleteRackOnly: (name: string) => `删除“${name}”？`,
  notEnoughRoom: '机架空间不足，无法缩小，请先卸下设备',
  done: '完成',
  rackHeight: '机架高度',

  // RackCanvas
  loadError: '机架画布加载失败。',
  empty: '此机架画布为空。',
  addARack: '添加机架',
  loadSampleRack: '加载示例机架',

  // RackFlowNode
  portAlreadyPatched: '该端口已跳线，请先拔除线缆',

  // AccessoryTray
  accessories: '配件',
  accessoriesHint: '拖到机架上即可安装。设备来自设备清单，请使用“+ 设备”。',
}

export const rackViewMessages = { en, 'zh-CN': zhCN }
