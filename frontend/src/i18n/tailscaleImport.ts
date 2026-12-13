// Tailscale import dialog. Tailnet addresses, credential prefixes, tags and the
// API scopes are data and stay as written; only the surrounding UI is translated.
const en = {
  title: 'Tailscale Import',
  credential: 'Credential',
  oauthClient: 'OAuth client',
  apiToken: 'API access token',
  clientIdLabel: 'Client ID (optional)',
  clientSecretLabel: 'Client secret (optional)',
  oauthNoteBefore:
    'Create it under Settings → Trust credentials → + Credential → OAuth in the Tailscale admin console, with the ',
  oauthNoteScopeMiddle: ' scope (add ',
  oauthNoteAfter: ' for subnet routes). It cannot change anything and does not expire.',
  apiTokenLabel: 'API access token (optional)',
  apiTokenNote:
    "An access token carries its owner's full rights and expires after at most 90 days. Prefer a read-only OAuth client.",
  tailnet: 'Tailnet',
  tailnetHint: "Blank: the credential's own tailnet",
  tagsLabel: 'Only these tags (optional)',
  tagsHint: 'Blank imports every device',
  includeShared: 'Include devices shared in from other tailnets',
  importToInventory: 'Import to Inventory',
  hint:
    'Leave the credential blank to use the one in the server .env. Each device lands in the ' +
    'device inventory as pending with its tailnet address. Tailscale reports no MAC address, ' +
    'so a machine an IP scan also found is merged by hand once; later syncs keep it merged.',
  halfOauth: 'Enter both the client id and the client secret',
  importSuccess: (devices: number, online: number, created: number, updated: number) =>
    `Imported ${devices} device(s), ${online} online — ${created} new, ${updated} updated`,
  importFailed: 'Tailscale import failed',
}

const zhCN: typeof en = {
  title: 'Tailscale 导入',
  credential: '凭据',
  oauthClient: 'OAuth 客户端',
  apiToken: 'API 访问令牌',
  clientIdLabel: '客户端 ID（可选）',
  clientSecretLabel: '客户端密钥（可选）',
  oauthNoteBefore:
    '请在 Tailscale 管理控制台的“Settings → Trust credentials → + Credential → OAuth”中创建，并授予 ',
  oauthNoteScopeMiddle: ' 权限（如需子网路由，请再添加 ',
  oauthNoteAfter: '）。该凭据无法更改任何内容，也不会过期。',
  apiTokenLabel: 'API 访问令牌（可选）',
  apiTokenNote:
    '访问令牌拥有其所有者的全部权限，且最多 90 天后过期。建议优先使用只读 OAuth 客户端。',
  tailnet: 'Tailnet',
  tailnetHint: '留空则使用凭据自身的 tailnet',
  tagsLabel: '仅这些标签（可选）',
  tagsHint: '留空则导入所有设备',
  includeShared: '包含从其他 Tailscale 网络共享进来的设备',
  importToInventory: '导入到设备清单',
  hint:
    '凭据留空则使用服务器 .env 中的凭据。每台设备都会带着其 tailnet 地址以待处理状态进入设备清单。' +
    'Tailscale 不报告 MAC 地址，因此 IP 扫描也发现的同一台机器需手动合并一次；之后的同步会保持合并状态。',
  halfOauth: '请同时填写客户端 ID 和客户端密钥',
  importSuccess: (devices, online, created, updated) =>
    `已导入 ${devices} 台设备，其中 ${online} 台在线 — 新增 ${created}，更新 ${updated}`,
  importFailed: 'Tailscale 导入失败',
}

export const tailscaleImportMessages = { en, 'zh-CN': zhCN }
