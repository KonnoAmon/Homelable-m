const en = {
  collapsedNotice: (label: string) =>
    `This device is inside a collapsed area. Centered on the visible parent: ${label}`,
  missingDevice: 'This device is no longer on the canvas.',
  dismissNotice: 'Dismiss',
}

const zhCN: typeof en = {
  collapsedNotice: (label) =>
    `设备位于折叠区域内，已定位到可见的父级：${label}`,
  missingDevice: '该设备已不在画布中。',
  dismissNotice: '关闭提示',
}

export const deploymentCanvasMessages = { en, 'zh-CN': zhCN }
