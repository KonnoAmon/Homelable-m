// Copy for the connection editor shell. Source names and product names stay as
// they are; only the surrounding interface text is translated.
const en = {
  configure: 'Configure connection',
  edit: 'Edit connection',
  configureAria: (product: string) => `Configure ${product} connection`,
  editAria: (product: string) => `Edit ${product} connection`,
  title: (source: string, configured: boolean) =>
    configured ? `Edit ${source} connection` : `Configure ${source} connection`,

  intro: 'Saving applies immediately and is kept after a restart. It does not run a sync or a push.',
  secretHint: 'Leave a credential blank to keep the saved one.',

  loading: 'Loading connection…',
  loadFailed: 'Could not load this connection.',
  retry: 'Retry',

  save: 'Save connection',
  saving: 'Saving…',
  cancel: 'Cancel',

  clear: 'Delete connection',
  restore: 'Restore default',
  clearConfirm: (source: string) =>
    `Delete the saved ${source} connection? Auto-sync for this source stops, and the deployment defaults are not restored.`,
  restoreConfirm: (source: string) =>
    `Restore the deployment defaults for ${source}? Saved overrides are removed.`,
  confirmClear: 'Delete connection',
  confirmRestore: 'Restore default',
  keep: 'Keep connection',
  deleting: 'Deleting…',
  restoring: 'Restoring…',

  saved: (source: string) => `${source} connection saved`,
  cleared: (source: string) => `${source} connection deleted; auto-sync stopped`,
  restored: (source: string) => `${source} connection restored to deployment defaults`,
  requestFailed: 'The connection request failed.',

  errors: {
    invalid_connection: 'Some values are not valid for this connection.',
    credentials_required: 'A credential is required for the new target. Enter it before saving.',
    connection_changed: 'The connection changed elsewhere. Close this dialog and open it again.',
    invalid_git_target: 'The Git repository target is not valid.',
    connection_storage_error: 'The server could not store the connection.',
    unknown_provider: 'This connection type is not supported by the server.',
    connection_busy: 'Another connection change is in progress. Try again in a moment.',
  },
}

const zhCN: typeof en = {
  configure: '配置连接',
  edit: '编辑连接',
  configureAria: (product) => `配置 ${product} 连接`,
  editAria: (product) => `编辑 ${product} 连接`,
  title: (source, configured) => `${configured ? '编辑' : '配置'} ${source} 连接`,

  intro: '保存后立即生效，重启后仍会保留；保存不会触发同步或推送。',
  secretHint: '凭据留空表示保留已保存的值。',

  loading: '正在加载连接…',
  loadFailed: '无法加载此连接。',
  retry: '重试',

  save: '保存连接',
  saving: '正在保存…',
  cancel: '取消',

  clear: '删除连接',
  restore: '恢复默认',
  clearConfirm: (source) =>
    `删除已保存的 ${source} 连接？此来源的自动同步将停止，且不会恢复部署默认值。`,
  restoreConfirm: (source) => `恢复 ${source} 的部署默认设置？已保存的覆盖值将被移除。`,
  confirmClear: '删除连接',
  confirmRestore: '恢复默认',
  keep: '保留连接',
  deleting: '正在删除…',
  restoring: '正在恢复…',

  saved: (source) => `${source} 连接已保存`,
  cleared: (source) => `${source} 连接已删除，自动同步已停止`,
  restored: (source) => `${source} 连接已恢复为部署默认值`,
  requestFailed: '连接请求失败。',

  errors: {
    invalid_connection: '连接配置中有无效的值。',
    credentials_required: '新的目标需要凭据，请填写后再保存。',
    connection_changed: '连接已在别处更改，请关闭此弹窗后重新打开。',
    invalid_git_target: 'Git 仓库目标无效。',
    connection_storage_error: '服务器无法保存连接配置。',
    unknown_provider: '服务器不支持此连接类型。',
    connection_busy: '另一项连接更改正在进行，请稍后重试。',
  },
}

export const connectionEditorMessages = { en, 'zh-CN': zhCN }
