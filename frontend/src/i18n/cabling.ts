// Rack cabling copy: the SVG cable overlay and the right panel for a selected
// cable. Cable labels, property keys/values, port names and colours are user
// data and stay as entered.
const en = {
  cable: 'Cable',
  unknownDevice: 'Unknown device',
  closePanel: 'Close panel',
  endpoints: 'Endpoints',
  type: 'Type',
  colour: 'Colour',
  cableColour: (color: string) => `Cable colour ${color}`,
  cableColourHex: 'Cable colour hex',
  label: 'Label',
  cableLabel: 'Cable label',
  labelPlaceholder: 'e.g. Uplink to core',
  showOnCanvas: 'Show on canvas',
  putLabelBack: 'Put the label back on the cable',
  unplug: 'Unplug cable',
  propertyKeyPlaceholder: 'Label (e.g. Length)',
  propertyValuePlaceholder: 'Value — optional (e.g. 2 m)',
  propertyEmptyHint: 'No properties — add a length, a VLAN, whatever this run needs.',
  dragHint: 'Drag to move this label, click to select its cable',
  typeLabels: {
    ethernet: 'Ethernet',
    fiber: 'Fibre',
  },

  /** The hover title of a run: its label and type, plus the click hint. */
  cableTitle: (label: string | undefined, type: string) =>
    `${label ? `${label} — ${type}` : type} (click to select, Delete to remove)`,
}

const zhCN: typeof en = {
  cable: '线缆',
  unknownDevice: '未知设备',
  closePanel: '关闭面板',
  endpoints: '两端',
  type: '类型',
  colour: '颜色',
  cableColour: (color: string) => `线缆颜色 ${color}`,
  cableColourHex: '线缆颜色十六进制值',
  label: '名称',
  cableLabel: '线缆名称',
  labelPlaceholder: '例如：上联至核心',
  showOnCanvas: '在画布上显示',
  putLabelBack: '将名称放回线缆',
  unplug: '拔出线缆',
  propertyKeyPlaceholder: '名称（例如：长度）',
  propertyValuePlaceholder: '值（可选，例如 2 m）',
  propertyEmptyHint: '暂无属性，可添加长度、VLAN 或这条线缆需要的其他信息。',
  dragHint: '拖动可移动名称，单击可选中对应线缆',
  typeLabels: {
    ethernet: '以太网',
    fiber: '光纤',
  },

  cableTitle: (label: string | undefined, type: string) =>
    `${label ? `${label} — ${type}` : type}（单击选中，按 Delete 删除）`,
}

export const cablingMessages = { en, 'zh-CN': zhCN }
