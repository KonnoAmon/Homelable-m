// Read-only Docker source picker copy. Source names are configuration keys and
// stay exactly as the server reports them.
const en = {
  title: 'Docker source options',
  sourceLabel: 'Read-only Docker source',
  offlineOption: 'Offline JSON (default)',
  fetch: 'Fetch preview',
  fetching: 'Fetching…',

  sourcesLoading: 'Loading Docker sources…',
  sourcesFailed: 'Could not load the Docker source list.',
  noSources: 'No read-only Docker source is configured.',
  noSourcesHint:
    'An administrator can set DOCKER_SOURCES on the server. Offline JSON import still works below.',

  demoBadge: 'Local demo',
  demoHint: 'Sample data only. This demo never contacts a Docker host.',

  boundLabel: 'Remembered source:',
  boundInvalid: (source: string) =>
    `“${source}” is not in the server’s configured sources. The configuration may have changed. Pick another source or switch to offline JSON.`,
  unbind: 'Remove binding',
  unbindHint:
    'Removes this host’s source binding only. Containers stay in place, and other hosts are not affected.',
  sourceUnavailable: (source: string) => `${source} (not configured)`,

  rememberToggle: 'Remember this host’s data source',
  rememberHint:
    'Saved with the canvas after a clean preview and confirm. A binding never starts sync by itself.',
  rememberNeedsPreview: 'Fetch a clean preview to save or change this binding.',
  bindingSaved: (source: string) => `Remembered source ${source} for this host.`,
  bindingRemoved: 'Source binding removed. Containers were left in place.',

  syncToggle: 'Sync every 60 seconds while this canvas is open',
  syncHint:
    'Only new and changed containers are merged. Manual layout and undo history are kept.',
  syncNeedsPreview: 'Fetch a preview without conflicts to enable sync.',

  idle: 'Fetch a preview to load this source. Nothing is requested until you do.',
  ready: (count: number) =>
    `Fetched ${count} container${count === 1 ? '' : 's'}. Preview below.`,
  offline:
    'The source is offline or returned unreadable data. Nothing was written. You can try again next time.',
  empty:
    'This source returned no containers. Nothing was written. You can try again later.',
  conflict: (count: number) =>
    `${count} container${count === 1 ? '' : 's'} need attention. Confirmation and sync are blocked.`,
}

const zhCN: typeof en = {
  title: 'Docker 数据源选项',
  sourceLabel: '只读 Docker 数据源',
  offlineOption: '离线 JSON（默认）',
  fetch: '获取预览',
  fetching: '正在获取…',

  sourcesLoading: '正在加载 Docker 数据源…',
  sourcesFailed: '无法加载 Docker 数据源列表。',
  noSources: '未配置只读 Docker 数据源。',
  noSourcesHint:
    '管理员可以在服务器上设置 DOCKER_SOURCES。仍可在下方使用离线 JSON 导入。',

  demoBadge: '本地演示',
  demoHint: '仅使用虚构样例，本地演示不会连接任何 Docker 宿主机。',

  boundLabel: '已绑定来源：',
  boundInvalid: (source) =>
    `来源“${source}”不在服务器已配置的来源中，配置可能已失效。请重新选择来源，或切换到离线 JSON。`,
  unbind: '解除绑定',
  unbindHint: '仅解除此宿主机的来源绑定，不会删除容器，也不会影响其他宿主机。',
  sourceUnavailable: (source) => `${source}（未配置）`,

  rememberToggle: '记住此宿主机的数据源',
  rememberHint: '在无冲突预览后确认时随画布保存。绑定本身不会自动开启同步。',
  rememberNeedsPreview: '请先获取无冲突的预览，再保存或更换绑定。',
  bindingSaved: (source) => `已为此宿主机记住来源 ${source}。`,
  bindingRemoved: '已解除来源绑定，容器保持不变。',

  syncToggle: '画布打开期间每 60 秒同步一次',
  syncHint: '只合并新增和变更的容器，保留手工布局与撤销记录。',
  syncNeedsPreview: '请先获取无冲突的预览，再启用同步。',

  idle: '选择来源后点“获取预览”。在此之前不会请求任何数据。',
  ready: (count) => `已获取 ${count} 个容器，预览如下。`,
  offline: '来源离线或返回了无法解析的数据，未写入任何内容。可下次重试。',
  empty: '来源未返回任何容器，未写入任何内容。可稍后重试。',
  conflict: (count) => `有 ${count} 个容器存在冲突，已禁止确认和同步。`,
}

export const dockerSourcePickerMessages = { en, 'zh-CN': zhCN }
