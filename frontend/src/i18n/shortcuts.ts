const en = {
  shortcutsTitle: 'Keyboard Shortcuts',
  shortcutsClose: 'Close',
  shortcutGroups: {
    canvas: 'Canvas',
    nodes: 'Nodes',
    navigation: 'Navigation',
  },
  shortcutDescriptions: {
    saveCanvas: 'Save canvas',
    undo: 'Undo',
    redo: 'Redo',
    searchNodes: 'Search nodes',
    showHelp: 'Show this help',
    copyNodes: 'Copy selected nodes',
    pasteNodes: 'Paste nodes',
    deleteSelection: 'Delete selected node/edge',
    zoom: 'Zoom in / out',
    pan: 'Pan canvas',
    fitView: 'Fit view',
  },
  exportTitle: 'Export Canvas',
  exportSvgHint: 'vector — scalable, small file',
  exportBackground: 'Background',
  exportCancel: 'Cancel',
  exportDownload: 'Download',
  exportExporting: 'Exporting…',
  exportQuality: {
    standard: { label: 'Standard', hint: '1× — small file' },
    high: { label: 'High', hint: '2× — recommended' },
    ultra: { label: 'Ultra', hint: '4× — print quality, large file' },
  },
  exportBackgroundOptions: {
    dark: { label: 'Dark', hint: 'screen / docs' },
    white: { label: 'White', hint: 'printing' },
  },
  walkthroughInviteAria: 'Not now',
  walkthroughInviteTitle: 'New here? Take the tour',
  walkthroughInviteBody: 'A 2-minute walkthrough of scanning, devices, and building your canvas.',
  walkthroughDontShowAgain: "Don't show again",
  walkthroughGettingStarted: 'Getting started',
  walkthroughOverlayAria: 'Getting started walkthrough',
  walkthroughSkipAria: 'Skip walkthrough',
  walkthroughPreviousAria: 'Previous step',
  walkthroughNext: 'Next',
  walkthroughFinish: 'Finish',
  walkthroughSteps: {
    welcome: {
      title: 'Welcome to Homelable-m',
      body: 'Take a quick tour of the main features : scanning your network, managing devices, and building your canvas. You can skip anytime and restart later from Settings.',
    },
    scan: {
      title: 'Scan your network',
      body: 'Start here: run an IP scan to auto-discover devices on your network. Pick the ranges and ports, then launch, discovered devices land in your inventory for review.',
    },
    'scan-history': {
      title: 'Follow scan progress',
      body: 'Scan History shows every run live. A running scan updates in place with elapsed time and device count. You can stop it here too. (This is example data.)',
    },
    inventory: {
      title: 'Review discovered devices',
      body: 'Discovered devices wait in your inventory. For each one you can approve it onto the canvas, hide it, or delete it, with detected services and vendor shown. (Example devices.)',
    },
    nodes: {
      title: 'Your devices on the canvas',
      body: 'Devices you put in the canvas become nodes. Each shows live status, IP, hostname and running services. Drag to arrange them and draw links between them.',
    },
    'node-edit': {
      title: 'Edit a device',
      body: 'Double-click any node to edit it: name, type, IP, the status-check method, appearance, and its parent (e.g. a VM inside a Proxmox host). Changes are yours until you Save.',
    },
    'text-zone': {
      title: 'Annotate with text & zones',
      body: 'Add free Text labels and Zones (colored rectangles) to document your layout to group a rack, mark a VLAN, or leave a note. Both live under the canvas actions.',
    },
    grouping: {
      title: 'Group related devices',
      body: 'Select multiple nodes, then Create Group to box them together and drag them as one. Perfect for a rack, a site, or a subnet.',
    },
    rack: {
      title: 'Map the physical side',
      body: 'A canvas can also be a Rack: real racks, the gear mounted in them, and the patch cables between their ports. Create one from the canvas switcher (New Canvas, Kind: Rack), drop a rack, mount devices with + Device, then hit Patch and drag from one port to another.',
    },
    docs: {
      title: 'Document your homelab',
      body: 'Documentation sits beside the canvas, not inside a design: every device gets its own page, and the Library holds the runbooks, overviews and decisions that span several of them. A device is documented once and reads the same wherever it is drawn.',
    },
    'docs-write': {
      title: 'Start from a template',
      body: 'New document opens a template picker — Runbook, Incident, Decision (ADR), Network overview and more, each with its sections already laid out. Write in Markdown, type [[ to link another document, and every page lists what links back to it. Earlier versions stay one click away.',
    },
    'docs-devices': {
      title: 'A page per device',
      body: 'Under Devices, every inventory entry has a page whose header is generated from the database — regenerate it after a change (the old body is kept in the history). Pivot the tree by zone, type, subnet, rack or tag, and reach a page straight from a node or an inventory row.',
    },
    style: {
      title: 'Make it yours',
      body: 'Switch the canvas theme from Style, or fine-tune colors, borders and fonts per node type. Your homelab, your look.',
    },
    imports: {
      title: 'Import from your stack',
      body: 'Already running Zigbee2MQTT, Z-Wave JS, Proxmox or UniFi? Import devices straight from them instead of scanning — pick a source and the whole topology comes in.',
    },
    end: {
      title: "You're all set",
      body: "That's the tour! Build your map, save it, and share a read-only view. In full mode you also get network scanning, a device inventory, and Zigbee / Z-Wave / Proxmox / UniFi import. Have a question or an idea?",
      linkLabel: 'Open on GitHub',
    },
  },
}

const zhCN: typeof en = {
  shortcutsTitle: '键盘快捷键',
  shortcutsClose: '关闭',
  shortcutGroups: {
    canvas: '画布',
    nodes: '节点',
    navigation: '导航',
  },
  shortcutDescriptions: {
    saveCanvas: '保存画布',
    undo: '撤销',
    redo: '重做',
    searchNodes: '搜索节点',
    showHelp: '显示本帮助',
    copyNodes: '复制所选节点',
    pasteNodes: '粘贴节点',
    deleteSelection: '删除所选节点或连线',
    zoom: '放大 / 缩小',
    pan: '平移画布',
    fitView: '适应视图',
  },
  exportTitle: '导出画布',
  exportSvgHint: '矢量 — 可无损缩放，文件小',
  exportBackground: '背景',
  exportCancel: '取消',
  exportDownload: '下载',
  exportExporting: '正在导出…',
  exportQuality: {
    standard: { label: '标准', hint: '1× — 小文件' },
    high: { label: '高清', hint: '2× — 推荐' },
    ultra: { label: '超清', hint: '4× — 印刷质量，文件较大' },
  },
  exportBackgroundOptions: {
    dark: { label: '深色', hint: '屏幕 / 文档' },
    white: { label: '白色', hint: '打印' },
  },
  walkthroughInviteAria: '暂不',
  walkthroughInviteTitle: '初次使用？立即了解',
  walkthroughInviteBody: '用 2 分钟了解扫描、设备和画布搭建。',
  walkthroughDontShowAgain: '不再显示',
  walkthroughGettingStarted: '开始使用',
  walkthroughOverlayAria: '使用引导',
  walkthroughSkipAria: '跳过引导',
  walkthroughPreviousAria: '上一步',
  walkthroughNext: '下一步',
  walkthroughFinish: '完成',
  walkthroughSteps: {
    welcome: {
      title: '欢迎使用 Homelable-m',
      body: '快速了解主要功能：扫描网络、管理设备、搭建画布。随时可以跳过，之后也能在设置中重新开始。',
    },
    scan: {
      title: '扫描网络',
      body: '从这里开始：运行 IP 扫描可自动发现网络中的设备。选择网段和端口后启动，发现的设备会进入设备清单等待确认。',
    },
    'scan-history': {
      title: '查看扫描进度',
      body: '扫描历史会实时显示每次运行。正在进行的扫描会就地更新已用时间和设备数量，也可以在这里停止。（当前为示例数据。）',
    },
    inventory: {
      title: '查看发现的设备',
      body: '发现的设备会留在设备清单中。你可以选择加入画布、隐藏或删除，并查看检测到的服务和厂商。（当前为示例设备。）',
    },
    nodes: {
      title: '画布上的设备',
      body: '放入画布的设备会成为节点，显示实时状态、IP、主机名和运行中的服务。拖动即可排列，也可以在节点之间连线。',
    },
    'node-edit': {
      title: '编辑设备',
      body: '双击任意节点即可编辑：名称、类型、IP、状态检查方式、外观和父节点（例如 Proxmox 宿主机中的虚拟机）。保存前修改都不会生效。',
    },
    'text-zone': {
      title: '用文本和区域标注',
      body: '添加自由文本和区域（彩色矩形）来记录布局，可以圈出机架、标记 VLAN 或留下备注。两者都在画布操作中。',
    },
    grouping: {
      title: '分组相关设备',
      body: '选中多个节点后点击“创建分组”，即可将它们框在一起并作为一个整体拖动。适合表示机架、站点或子网。',
    },
    rack: {
      title: '绘制物理设备',
      body: '画布也可以是机架：真实的机架、安装在其中的设备，以及端口之间的跳线。在画布切换器中新建（新建画布，类型：机架），放入机架，用“+ 设备”安装设备，然后点击“跳线”从一个端口拖到另一个端口。',
    },
    docs: {
      title: '记录你的家庭实验室',
      body: '文档位于画布旁边，而不是画布内部：每台设备都有独立页面，文档库则存放跨设备的操作手册、概览和决策记录。设备只需记录一次，无论画在哪里显示的内容都一致。',
    },
    'docs-write': {
      title: '从模板开始',
      body: '新建文档会打开模板选择器——操作手册、事件、决策记录（ADR）、网络概览等，各章节已预先排好。使用 Markdown 编写，输入 [[ 可链接其他文档，每个页面都会列出反向链接，历史版本也只需点击一次即可查看。',
    },
    'docs-devices': {
      title: '每台设备一个页面',
      body: '在“设备”下，每个设备清单条目都有页面，其标题根据数据库生成——更改后可重新生成（旧正文会保留在历史中）。可按区域、类型、子网、机架或标签切换树视图，也能从节点或设备清单行直接打开页面。',
    },
    style: {
      title: '打造你的风格',
      body: '在“样式”中切换画布主题，或按节点类型微调颜色、边框和字体。你的家庭实验室，你的风格。',
    },
    imports: {
      title: '从现有平台导入',
      body: '已经在运行 Zigbee2MQTT、Z-Wave JS、Proxmox 或 UniFi？无需扫描，直接从这些平台导入设备——选择来源即可导入完整拓扑。',
    },
    end: {
      title: '一切就绪',
      body: '引导到此结束！搭建你的地图、保存并分享只读视图。完整模式还提供网络扫描、设备清单以及 Zigbee / Z-Wave / Proxmox / UniFi 导入。有问题或想法？',
      linkLabel: '在 GitHub 上查看',
    },
  },
}

export const shortcutsMessages = { en, 'zh-CN': zhCN }
