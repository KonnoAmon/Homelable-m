import { getLocale, type Locale } from '@/lib/locale'
import { EDGE_TYPE_LABELS, type EdgeType } from '@/types'

const en = {
  customTitle: 'Custom Style Editor',
  tabNodes: 'Nodes',
  tabEdges: 'Edges',
  selectNodeHint: 'Select a node type from the list to edit its style',
  selectEdgeHint: 'Select an edge type from the list to edit its style',
  cancel: 'Cancel',
  saveCustomStyle: 'Save Custom Style',
  applyAllToCanvas: 'Apply All to Canvas',
  border: 'Border',
  background: 'Background',
  icon: 'Icon',
  color: 'Color',
  defaultSize: 'Default size',
  defaultSizeHint: '0 = auto (min 140 × 50 px, grows with content)',
  widthShort: 'W',
  heightShort: 'H',
  widthAria: 'Default width',
  heightAria: 'Default height',
  connectionPoints: 'Default connection points',
  connectionPointsHint: (nodeLabel: string) =>
    `New ${nodeLabel} nodes start with these (0–64 per side)`,
  sides: {
    top: 'Top',
    right: 'Right',
    bottom: 'Bottom',
    left: 'Left',
  },
  sideAria: (sideLabel: string) => `${sideLabel} default connection points`,
  applyToNodes: (nodeLabel: string) => `Apply to existing ${nodeLabel} nodes`,
  lineStyle: 'Line style',
  lineStyles: {
    solid: 'Solid',
    dashed: 'Dashed',
    dotted: 'Dotted',
  },
  lineWidth: 'Line width',
  lineWidthAria: 'Line width multiplier',
  pathStyle: 'Path style',
  pathStyles: {
    bezier: 'Bezier',
    smooth: 'Smooth',
  },
  animation: 'Animation',
  animModes: {
    none: 'None',
    basic: 'Basic',
    flow: 'Flow',
    snake: 'Snake',
  },
  animSpeed: 'Animation speed',
  animSpeedAria: 'Animation speed multiplier',
  animColor: 'Animation color',
  animColorHint: 'Snake and Flow highlight. Basic keeps the line color.',
  animColorAria: 'Animation color',
  sameAsLine: 'Same as line',
  reset: 'Reset',
  endpoints: 'Endpoints',
  markerStart: 'Start',
  markerEnd: 'End',
  showLqi: 'Show LQI on the link',
  applyToEdges: (edgeLabel: string) => `Apply to existing ${edgeLabel} edges`,
  toastAppliedNodes: (nodeLabel: string) => `Applied style to all ${nodeLabel} nodes`,
  toastAppliedEdges: (edgeLabel: string) => `Applied style to all ${edgeLabel} edges`,
  toastSaved: 'Custom style saved — save your canvas to persist',
  toastAppliedAll: 'Custom style applied to all nodes and edges',
  themeTitle: 'Choose Canvas Style',
  interface: 'Interface',
  interfaceAria: 'Interface theme',
  canvas: 'Canvas',
  applyStyle: 'Apply Style',
  editCustomStyle: 'Edit custom style',
  toastStyleApplied: 'Style applied — save your canvas to make it permanent',
  interfaceOptions: {
    classic: {
      label: 'Classic',
      title: 'The original always-dark Homelable look',
    },
    dark: {
      label: 'Dark',
      title: 'Flat dark interface',
    },
    light: {
      label: 'Light',
      title: 'Flat light interface',
    },
    system: {
      label: 'Auto',
      title: 'Dark or light, following your system setting',
    },
  },
  themeDescriptions: {
    default: 'Dark futuristic — the original Homelable look',
    dark: 'Pure black with maximum contrast',
    light: 'Clean light theme with dark text',
    neon: 'Cyberpunk vibes with vivid glowing accents',
    matrix: 'Everything in terminal green',
    custom: 'Your own colors per node and edge type',
  },
}

const zhCN: typeof en = {
  customTitle: '自定义样式编辑器',
  tabNodes: '节点',
  tabEdges: '连线',
  selectNodeHint: '从列表中选择节点类型以编辑样式',
  selectEdgeHint: '从列表中选择连线类型以编辑样式',
  cancel: '取消',
  saveCustomStyle: '保存自定义样式',
  applyAllToCanvas: '应用到整个画布',
  border: '边框',
  background: '背景',
  icon: '图标',
  color: '颜色',
  defaultSize: '默认尺寸',
  defaultSizeHint: '0 = 自动（最小 140 × 50 px，随内容增长）',
  widthShort: '宽',
  heightShort: '高',
  widthAria: '默认宽度',
  heightAria: '默认高度',
  connectionPoints: '默认连接点',
  connectionPointsHint: (nodeLabel: string) =>
    `新建的${nodeLabel}节点默认使用这些连接点（每边 0–64 个）`,
  sides: {
    top: '上',
    right: '右',
    bottom: '下',
    left: '左',
  },
  sideAria: (sideLabel: string) => `${sideLabel}默认连接点`,
  applyToNodes: (nodeLabel: string) => `应用到现有${nodeLabel}节点`,
  lineStyle: '线条样式',
  lineStyles: {
    solid: '实线',
    dashed: '虚线',
    dotted: '点线',
  },
  lineWidth: '线宽',
  lineWidthAria: '线宽倍数',
  pathStyle: '路径样式',
  pathStyles: {
    bezier: '贝塞尔曲线',
    smooth: '平滑折线',
  },
  animation: '动画',
  animModes: {
    none: '无',
    basic: '基础',
    flow: '流动',
    snake: '蛇形',
  },
  animSpeed: '动画速度',
  animSpeedAria: '动画速度倍数',
  animColor: '动画颜色',
  animColorHint: '蛇形和流动模式会高亮。基础模式保留线条颜色。',
  animColorAria: '动画颜色',
  sameAsLine: '与线条同色',
  reset: '重置',
  endpoints: '端点',
  markerStart: '起点',
  markerEnd: '终点',
  showLqi: '在连线上显示 LQI',
  applyToEdges: (edgeLabel: string) => `应用到现有${edgeLabel}连线`,
  toastAppliedNodes: (nodeLabel: string) => `已将该样式应用到所有${nodeLabel}节点`,
  toastAppliedEdges: (edgeLabel: string) => `已将该样式应用到所有${edgeLabel}连线`,
  toastSaved: '自定义样式已保存，保存画布后即可保留',
  toastAppliedAll: '自定义样式已应用到所有节点和连线',
  themeTitle: '选择画布样式',
  interface: '界面',
  interfaceAria: '界面主题',
  canvas: '画布',
  applyStyle: '应用样式',
  editCustomStyle: '编辑自定义样式',
  toastStyleApplied: '样式已应用，保存画布后可永久保留',
  interfaceOptions: {
    classic: {
      label: '经典',
      title: '原版始终深色的 Homelable 外观',
    },
    dark: {
      label: '深色',
      title: '扁平深色界面',
    },
    light: {
      label: '浅色',
      title: '扁平浅色界面',
    },
    system: {
      label: '自动',
      title: '跟随系统设置切换深色或浅色',
    },
  },
  themeDescriptions: {
    default: '深色未来风，Homelable 的经典外观',
    dark: '纯黑背景，对比度最高',
    light: '清爽浅色主题，深色文字',
    neon: '赛博朋克风格，鲜艳发光强调色',
    matrix: '全终端绿配色',
    custom: '按节点和连线类型自定义颜色',
  },
}

export const stylesMessages = { en, 'zh-CN': zhCN }

const zhCNEdgeTypes: Record<EdgeType, string> = {
  ethernet: '以太网',
  wifi: 'Wi-Fi',
  iot: '物联网 / Zigbee',
  zigbee_mesh: 'Zigbee 网状网络',
  vlan: 'VLAN',
  virtual: '虚拟',
  cluster: '集群',
  fibre: '光纤',
  electrical: '电线',
}

/** Display label for an edge type; English always uses the original label. */
export function edgeTypeLabel(type: EdgeType, locale: Locale = getLocale()): string {
  const english = EDGE_TYPE_LABELS[type] ?? type
  if (locale === 'zh-CN') return zhCNEdgeTypes[type] ?? english
  return english
}

/** Display label for a theme description; theme names stay untranslated. */
export function themeDescription(
  themeId: keyof typeof en.themeDescriptions,
  locale: Locale = getLocale(),
): string {
  return stylesMessages[locale].themeDescriptions[themeId]
}

/** Display label and tooltip for an interface theme option. */
export function interfaceOption(
  id: keyof typeof en.interfaceOptions,
  locale: Locale = getLocale(),
): { label: string; title: string } {
  return stylesMessages[locale].interfaceOptions[id]
}

export function lineStyleLabel(
  style: keyof typeof en.lineStyles,
  locale: Locale = getLocale(),
): string {
  return stylesMessages[locale].lineStyles[style]
}

export function pathStyleLabel(
  style: keyof typeof en.pathStyles,
  locale: Locale = getLocale(),
): string {
  return stylesMessages[locale].pathStyles[style]
}

export function animModeLabel(
  mode: keyof typeof en.animModes,
  locale: Locale = getLocale(),
): string {
  return stylesMessages[locale].animModes[mode]
}
