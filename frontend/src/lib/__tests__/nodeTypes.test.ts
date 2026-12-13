import { describe, expect, it } from 'vitest'
import { NODE_TYPE_LABELS, type NodeType } from '@/types'
import { NODE_TYPE_GROUPS } from '@/utils/nodeTypeGroups'
import { getLocale } from '@/lib/locale'
import { nodeGroupLabel, nodeStatusLabel, nodeTypeLabel } from '@/i18n/nodeTypes'

/** These labels carry no prose to translate, so English and Chinese match. */
const UNCHANGED_ZH_TYPE_LABELS = new Set<NodeType>(['proxmox', 'nas', 'ups'])
const UNCHANGED_ZH_GROUP_LABELS = new Set(['Zigbee', 'Z-Wave'])

describe('nodeTypeLabel', () => {
  it('keeps the original English labels', () => {
    for (const type of Object.keys(NODE_TYPE_LABELS) as NodeType[]) {
      expect(nodeTypeLabel(type, 'en')).toBe(NODE_TYPE_LABELS[type])
    }
  })

  it('translates every known node type into Simplified Chinese', () => {
    for (const type of Object.keys(NODE_TYPE_LABELS) as NodeType[]) {
      const label = nodeTypeLabel(type, 'zh-CN')
      expect(label.length, `missing zh-CN label for ${type}`).toBeGreaterThan(0)
      if (UNCHANGED_ZH_TYPE_LABELS.has(type)) {
        expect(label).toBe(NODE_TYPE_LABELS[type])
      } else {
        expect(label, `untranslated zh-CN label for ${type}`).not.toBe(NODE_TYPE_LABELS[type])
      }
    }
  })

  it('falls back to the original type for unknown values', () => {
    expect(nodeTypeLabel('future_type', 'en')).toBe('future_type')
    expect(nodeTypeLabel('future_type', 'zh-CN')).toBe('future_type')
  })
})

describe('nodeGroupLabel', () => {
  it('keeps the original English group labels', () => {
    for (const { label } of NODE_TYPE_GROUPS) {
      expect(nodeGroupLabel(label, 'en')).toBe(label)
    }
  })

  it('translates every picker group into Simplified Chinese', () => {
    for (const { label } of NODE_TYPE_GROUPS) {
      const translated = nodeGroupLabel(label, 'zh-CN')
      expect(translated.length, `missing zh-CN group ${label}`).toBeGreaterThan(0)
      if (UNCHANGED_ZH_GROUP_LABELS.has(label)) {
        expect(translated).toBe(label)
      } else {
        expect(translated, `untranslated zh-CN group ${label}`).not.toBe(label)
      }
    }
  })

  it('falls back to the original group for unknown values', () => {
    expect(nodeGroupLabel('Future Group', 'en')).toBe('Future Group')
    expect(nodeGroupLabel('Future Group', 'zh-CN')).toBe('Future Group')
  })
})

describe('nodeStatusLabel', () => {
  it('keeps the original lowercase status values in English', () => {
    for (const status of ['online', 'offline', 'pending', 'unknown']) {
      expect(nodeStatusLabel(status, 'en')).toBe(status)
    }
  })

  it('translates every known status into Simplified Chinese', () => {
    expect(nodeStatusLabel('online', 'zh-CN')).toBe('在线')
    expect(nodeStatusLabel('offline', 'zh-CN')).toBe('离线')
    expect(nodeStatusLabel('pending', 'zh-CN')).toBe('待定')
    expect(nodeStatusLabel('unknown', 'zh-CN')).toBe('未知')
  })

  it('falls back to the original status for unknown values', () => {
    expect(nodeStatusLabel('maintenance', 'en')).toBe('maintenance')
    expect(nodeStatusLabel('maintenance', 'zh-CN')).toBe('maintenance')
  })
})

describe('default locale', () => {
  it('uses the live locale when the second argument is omitted', () => {
    const locale = getLocale()
    expect(nodeTypeLabel('router')).toBe(nodeTypeLabel('router', locale))
    expect(nodeGroupLabel('Hardware')).toBe(nodeGroupLabel('Hardware', locale))
    expect(nodeStatusLabel('online')).toBe(nodeStatusLabel('online', locale))
  })
})
