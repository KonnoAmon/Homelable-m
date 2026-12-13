import type { SecurityWarning } from '@/api/client'

const securityWarningsEn: Record<SecurityWarning, string> = {
  default_admin_password: 'the admin password is still the default one (admin)',
  weak_secret_key: 'SECRET_KEY is the example value or shorter than 32 characters',
  default_mcp_service_key: 'MCP_SERVICE_KEY is still the example value',
}

const en = {
  gitSyncHint: (maskPasswords: boolean) =>
    `Pushes what is saved: README (first sync only), Documentation/, Diagrams/, Inventory/ and .homelable/ (document settings, history, app settings).${
      maskPasswords ? ' Passwords inside URLs are masked.' : ''
    }`,
  securityWarningTitle: 'Security warning:',
  securityWarningIntro:
    'for your security, change the default credentials before exposing Homelable-m on a network.',
  securityWarnings: securityWarningsEn,
  securityWarningFixHint:
    "Update them in .env.homelable-m (or your deployment's environment file), then recreate the backend service.",
  dismissSecurityWarning: 'Dismiss security warning',
}

const zhCN: typeof en = {
  gitSyncHint: (maskPasswords: boolean) =>
    `推送已保存的内容：README（仅首次同步）、Documentation/、Diagrams/、Inventory/ 和 .homelable/（文档设置、历史记录、应用设置）。${
      maskPasswords ? ' URL 中的密码已掩码。' : ''
    }`,
  securityWarningTitle: '安全警告：',
  securityWarningIntro: '为了安全，请在将 Homelable-m 暴露到网络之前更改默认凭据。',
  securityWarnings: {
    default_admin_password: '管理员密码仍为默认值（admin）',
    weak_secret_key: 'SECRET_KEY 仍是示例值或长度不足 32 个字符',
    default_mcp_service_key: 'MCP_SERVICE_KEY 仍为示例值',
  },
  securityWarningFixHint: '请在 .env.homelable-m（或其他部署方式的环境配置文件）中更新这些值，然后重新创建后端服务。',
  dismissSecurityWarning: '关闭安全警告',
}

export const securitySyncMessages = { en, 'zh-CN': zhCN }
