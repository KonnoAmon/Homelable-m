// Copy for the compact read-only Docker sync indicator. Source keys, host names
// and every container value stay as data and are never translated.
const en = {
  regionLabel: 'Docker sync status',
  title: 'Docker sync',
  sessionsLabel: 'Active hosts',
  sourceLabel: (source: string) => `Source: ${source}`,
  targetLabel: (host: string) => `Host: ${host}`,
  stop: 'Stop sync',
  stopShort: 'Stop',
  stopHost: (host: string) => `Stop sync for ${host}`,
  stopAll: 'Stop all syncs',
  stopAllShort: 'Stop all',
  demo: 'Local demo · simulated data',
  demoShort: 'Demo',
  status: {
    waiting: 'Waiting for next refresh',
    ok: 'Synced',
    offline: 'Source offline — will retry',
    empty: 'No containers — nothing written, will retry',
    conflict: 'Conflicts — nothing written, will retry',
  },
}

const zhCN: typeof en = {
  regionLabel: 'Docker 同步状态',
  title: 'Docker 同步',
  sessionsLabel: '活动宿主机',
  sourceLabel: (source) => `来源：${source}`,
  targetLabel: (host) => `宿主机：${host}`,
  stop: '停止同步',
  stopShort: '停止',
  stopHost: (host) => `停止 ${host} 的同步`,
  stopAll: '停止全部同步',
  stopAllShort: '全部停止',
  demo: '本地演示 · 模拟数据',
  demoShort: '演示',
  status: {
    waiting: '等待下次刷新',
    ok: '已同步',
    offline: '来源离线，将自动重试',
    empty: '未获取到容器，未写入，将重试',
    conflict: '存在冲突，未写入，将重试',
  },
}

export const dockerSyncMessages = { en, 'zh-CN': zhCN }
