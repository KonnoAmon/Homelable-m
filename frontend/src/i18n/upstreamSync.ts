import { preferencesMessages } from '@/i18n/preferences'

// Strings added with the upstream settings refactor: Omada and Tailscale
// auto-sync, plus the shared source picker and Re-sync now errors. The
// original settings vocabulary stays in preferences.ts.
const en = {
  sourceImportOmadaAria: (label: string) => `Import Omada ${label}`,

  omadaSources: {
    infrastructure: {
      label: 'Infrastructure',
      hint: 'Adopted gateways, switches and APs.',
    },
    clients: {
      label: 'Clients',
      hint: 'Connected right now, with IP and switch port or AP.',
    },
  },
  omadaNoControllerPrefix: 'No Omada controller configured. Set ',
  omadaNoControllerComma: ', ',
  omadaNoControllerAnd: ' and ',
  omadaNoControllerSuffix: ' in the server .env to enable auto-sync.',
  omadaSyncDone: (devices: number, clients: number) =>
    `Omada sync done — ${devices} device(s), ${clients} client(s)`,
  saveBlockedOmadaTitle: 'Select at least one Omada source to import.',

  tailscaleAutoSyncInventory: 'Auto-sync tailnet devices',
  tailscaleNoCredentialPrefix: 'No Tailscale credential configured. Set ',
  tailscaleNoCredentialAnd: ' and ',
  tailscaleNoCredentialOr: ' (or ',
  tailscaleNoCredentialSuffix: ') in the server .env to enable auto-sync.',
  tailscaleSyncNote:
    'Runs one import immediately with the server .env credential and the saved filters.',
  tailscaleTags: 'Only these tags',
  tailscaleTagsPlaceholder: 'tag:server, tag:nas — blank imports every device',
  tailscaleTagsAria: 'Tailscale tag filter',
  tailscaleIncludeShared: 'Include devices shared in from other tailnets',
  tailscaleIncludeSharedAria: 'Include shared-in Tailscale devices',
  tailscaleSyncDone: (devices: number, online: number) =>
    `Tailscale sync done — ${devices} device(s), ${online} online`,

  failedToRunSync: (source: string, detail: string) =>
    `Failed to run ${source} sync — ${detail}`,
  unknownError: 'unknown error',
}

const zhCN: typeof en = {
  sourceImportOmadaAria: (label) => `导入 Omada ${label}`,

  omadaSources: {
    infrastructure: {
      label: '基础设施',
      hint: '已纳管的网关、交换机和 AP。',
    },
    clients: {
      label: '客户端',
      hint: '当前已连接，包含 IP 以及交换机端口或 AP。',
    },
  },
  omadaNoControllerPrefix: '未配置 Omada 控制器。请在服务器的 .env 中设置 ',
  omadaNoControllerComma: '、',
  omadaNoControllerAnd: ' 和 ',
  omadaNoControllerSuffix: ' 以启用自动同步。',
  omadaSyncDone: (devices, clients) =>
    `Omada 同步完成 — ${devices} 台设备，${clients} 个客户端`,
  saveBlockedOmadaTitle: '请至少选择一个 Omada 来源以便导入。',

  tailscaleAutoSyncInventory: '自动同步 Tailscale 网络设备',
  tailscaleNoCredentialPrefix: '未配置 Tailscale 凭据。请在服务器的 .env 中设置 ',
  tailscaleNoCredentialAnd: ' 和 ',
  tailscaleNoCredentialOr: '（或 ',
  tailscaleNoCredentialSuffix: '）以启用自动同步。',
  tailscaleSyncNote: '使用服务器 .env 中的凭据和已保存的筛选条件立即执行一次导入。',
  tailscaleTags: '仅这些标签',
  tailscaleTagsPlaceholder: 'tag:server, tag:nas — 留空则导入所有设备',
  tailscaleTagsAria: 'Tailscale 标签筛选',
  tailscaleIncludeShared: '包含从其他 Tailscale 网络共享进来的设备',
  tailscaleIncludeSharedAria: '包含共享进来的 Tailscale 设备',
  tailscaleSyncDone: (devices, online) =>
    `Tailscale 同步完成 — ${devices} 台设备，${online} 台在线`,

  failedToRunSync: (source, detail) => `运行 ${source} 同步失败 — ${detail}`,
  unknownError: '未知错误',
}

export const upstreamSyncMessages = { en, 'zh-CN': zhCN }

/** The whole settings page: the original preferences vocabulary plus the
 *  strings added with the upstream auto-sync refactor. */
export const settingsMessages = {
  en: { ...preferencesMessages.en, ...en },
  'zh-CN': { ...preferencesMessages['zh-CN'], ...zhCN },
}
