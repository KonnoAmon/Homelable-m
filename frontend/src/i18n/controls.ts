const en = {
  close: 'Close',
  notifications: 'Notifications',
  ariaLabelConfig: {
    'controls.ariaLabel': 'Control Panel',
    'controls.zoomIn.ariaLabel': 'Zoom In',
    'controls.zoomOut.ariaLabel': 'Zoom Out',
    'controls.fitView.ariaLabel': 'Fit View',
    'controls.interactive.ariaLabel': 'Toggle Interactivity',
  },
  switchToPanMode: 'Switch to pan mode (Space to pan)',
  switchToLassoMode: 'Switch to lasso mode',
}

const zhCN: typeof en = {
  close: '关闭',
  notifications: '通知',
  ariaLabelConfig: {
    'controls.ariaLabel': '控制面板',
    'controls.zoomIn.ariaLabel': '放大',
    'controls.zoomOut.ariaLabel': '缩小',
    'controls.fitView.ariaLabel': '适应画布',
    'controls.interactive.ariaLabel': '切换交互锁定',
  },
  switchToPanMode: '切换到平移模式（按住空格平移）',
  switchToLassoMode: '切换到框选模式',
}

export const controlsMessages = { en, 'zh-CN': zhCN }
