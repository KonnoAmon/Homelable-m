// Copy for the device-environment block in the detail panel. The six generic
// field names live in i18n/environment; everything specific to this editor is
// kept here.
const en = {
  title: 'Device environment',
  sharedHint: 'Purpose and runtime are shared device facts. Visibility only affects this canvas.',
  editHint: 'Checked fields appear as one summary line on the node.',
  emptyValue: 'Not set',
  purposePlaceholder: 'e.g. Production',
  runtimePlaceholder: 'e.g. Docker',
  clearValue: (label: string) => `Clear ${label}`,
  showField: (label: string) => `Show ${label} on this canvas`,
}

const zhCN: typeof en = {
  title: '设备环境',
  sharedHint: '同一设备在各画布共享用途和运行时。显示选项仅应用于当前画布。',
  editHint: '勾选的字段会在节点上显示为一行摘要。',
  emptyValue: '未填写',
  purposePlaceholder: '生产环境',
  runtimePlaceholder: 'Docker',
  clearValue: (label) => `清除${label}`,
  showField: (label) => `在此画布显示${label}`,
}

export const environmentPanelMessages = { en, 'zh-CN': zhCN }
