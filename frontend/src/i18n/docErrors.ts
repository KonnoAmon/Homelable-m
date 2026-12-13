import { getLocale } from '@/lib/locale'

const en = {
  loadDocuments: 'Could not load documents',
  openDocument: 'Could not open that document',
  compareDocument: 'Could not compare this document with the device',
  applyUpdate: 'Could not apply the update',
  save: 'Could not save',
  createDocument: 'Could not create that document',
  saveTags: 'Could not save the tags',
  setIcon: 'Could not set the icon',
  setHomepage: 'Could not set the homepage',
  loadHistory: 'Could not load the history',
  readVersion: 'Could not read that version',
  regenerateDocument: 'Could not regenerate that document',
  searchFailed: 'Search failed',
  loadPublicDocumentation: 'Could not load the documentation',
  uploadFailed: 'Upload failed',
}

const zhCN: typeof en = {
  loadDocuments: '无法加载文档',
  openDocument: '无法打开该文档',
  compareDocument: '无法将此文档与设备进行对比',
  applyUpdate: '无法应用更新',
  save: '无法保存',
  createDocument: '无法创建该文档',
  saveTags: '无法保存标签',
  setIcon: '无法设置图标',
  setHomepage: '无法设置主页',
  loadHistory: '无法加载历史记录',
  readVersion: '无法读取该版本',
  regenerateDocument: '无法重新生成该文档',
  searchFailed: '搜索失败',
  loadPublicDocumentation: '无法加载文档',
  uploadFailed: '上传失败',
}

export const docErrorsMessages = { en, 'zh-CN': zhCN }

// Read at call time so a language switch applies to the next failed request.
export function getDocErrors() {
  return docErrorsMessages[getLocale()]
}
