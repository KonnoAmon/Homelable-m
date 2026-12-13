import { getLocale, type Locale } from '@/lib/locale'

/**
 * Stable reserved keys for container facts stored in `NodeProperty` rows.
 * Their values are written by the container import utilities; these helpers
 * only shape how an already-stored fact is displayed.
 */
const CONTAINER_PROPERTY_KEYS = [
  'hm.docker.source',
  'hm.docker.id',
  'hm.docker.name',
  'hm.docker.image',
  'hm.docker.state',
  'hm.docker.ports',
  'hm.docker.composeProject',
  'hm.docker.composeService',
] as const

export type ContainerPropertyKey = (typeof CONTAINER_PROPERTY_KEYS)[number]

interface ContainerPropertiesMessages {
  labels: Record<ContainerPropertyKey, string>
  /** Docker state strings, shown localized when recognized. */
  states: Record<string, string>
}

const en: ContainerPropertiesMessages = {
  labels: {
    'hm.docker.source': 'Source',
    'hm.docker.id': 'Container ID',
    'hm.docker.name': 'Container name',
    'hm.docker.image': 'Image',
    'hm.docker.state': 'State',
    'hm.docker.ports': 'Ports',
    'hm.docker.composeProject': 'Compose project',
    'hm.docker.composeService': 'Compose service',
  },
  states: {
    created: 'Created',
    running: 'Running',
    restarting: 'Restarting',
    paused: 'Paused',
    exited: 'Exited',
    dead: 'Dead',
    removing: 'Removing',
    unknown: 'Unknown',
  },
}

const zhCN: typeof en = {
  labels: {
    'hm.docker.source': '来源',
    'hm.docker.id': '容器 ID',
    'hm.docker.name': '容器名称',
    'hm.docker.image': '镜像',
    'hm.docker.state': '运行状态',
    'hm.docker.ports': '端口',
    'hm.docker.composeProject': 'Compose 项目',
    'hm.docker.composeService': 'Compose 服务',
  },
  states: {
    created: '已创建',
    running: '运行中',
    restarting: '重启中',
    paused: '已暂停',
    exited: '已退出',
    dead: '已终止',
    removing: '移除中',
    unknown: '未知',
  },
}

export const containerPropertiesMessages = { en, 'zh-CN': zhCN }

const CONTAINER_PROPERTY_KEY_SET: ReadonlySet<string> = new Set(CONTAINER_PROPERTY_KEYS)

export function isContainerPropertyKey(key: string): key is ContainerPropertyKey {
  return CONTAINER_PROPERTY_KEY_SET.has(key)
}

/**
 * Readable label for a reserved container property key. Every other key is
 * returned untouched, so user-defined property names are never rewritten.
 */
export function containerPropertyLabel(key: string, locale: Locale = getLocale()): string {
  if (!isContainerPropertyKey(key)) return key
  return containerPropertiesMessages[locale].labels[key]
}

/**
 * Display value for a reserved container property. Only the docker state gets
 * a localized label; other values (including custom ones) pass through as-is.
 */
export function containerPropertyValueLabel(key: string, value: string, locale: Locale = getLocale()): string {
  if (key !== 'hm.docker.state') return value
  const states = containerPropertiesMessages[locale].states
  if (!Object.hasOwn(states, value)) return value
  return states[value]
}
