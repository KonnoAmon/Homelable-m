import { getLocale } from '@/lib/locale'

const en = {
  yamlMustBeList: 'YAML must be a list of node objects (top-level array)',
  yamlEntryNodeType: 'Each YAML entry must have a "nodeType" string field',
  yamlEntryLabel: 'Each YAML entry must have a "label" string field',
}

const zhCN: typeof en = {
  yamlMustBeList: 'YAML 必须是节点对象列表（顶层数组）',
  yamlEntryNodeType: '每个 YAML 条目都必须有 "nodeType" 字符串字段',
  yamlEntryLabel: '每个 YAML 条目都必须有 "label" 字符串字段',
}

export const appPromptsMessages = { en, 'zh-CN': zhCN }

// Read at throw time so a language switch applies to the next import.
export function getAppPrompts() {
  return appPromptsMessages[getLocale()]
}
