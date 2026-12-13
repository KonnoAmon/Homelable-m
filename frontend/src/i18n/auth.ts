import { entryMessages } from './entry'

/**
 * Login screen copy. Reuse the shared entry strings and override only the
 * product brand, split so the wordmark keeps its two-tone treatment.
 */
const brand = {
  brandLead: 'Homelable',
  brandSuffix: '-m',
} as const

const en = {
  ...entryMessages.en,
  ...brand,
  loginHint: 'Sign in with the administrator account set up during deployment.',
}
const zhCN: typeof en = {
  ...entryMessages['zh-CN'],
  ...brand,
  loginHint: '请使用部署时设置的管理员账号登录。',
}

export const authMessages = { en, 'zh-CN': zhCN }
