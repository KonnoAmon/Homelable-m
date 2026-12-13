import { describe, expect, it } from 'vitest'
import type { Node } from '@xyflow/react'
import type { NodeData, NodeProperty, NodeType } from '@/types'
import {
  buildPurposeOptions,
  computePurposeFilter,
  isPurposeEdgeRelevant,
  purposeOfNode,
} from '../purposeFilter'

const PURPOSE_KEY = 'hm.environment.purpose'

function purposeProperty(value: string, visible = false): NodeProperty {
  return { key: PURPOSE_KEY, value, icon: null, visible }
}

function makeNode(
  id: string,
  overrides: Partial<NodeData> = {},
  parentId?: string,
): Node<NodeData> {
  return {
    id,
    type: 'server',
    position: { x: 0, y: 0 },
    ...(parentId ? { parentId } : {}),
    data: {
      label: id,
      type: 'server',
      status: 'unknown',
      services: [],
      ...overrides,
    },
  }
}

function nodeOfType(id: string, type: NodeType, overrides: Partial<NodeData> = {}, parentId?: string) {
  return makeNode(id, { ...overrides, type }, parentId)
}

const edge = (source: string, target: string) => ({ source, target })

describe('purpose filter', () => {
  it('reads only the hidden purpose property and trims it', () => {
    expect(purposeOfNode(makeNode('a', { properties: [purposeProperty(' 生产 ')] }).data)).toBe('生产')
    expect(purposeOfNode(makeNode('b', { properties: [purposeProperty('  ')] }).data)).toBe('')
    expect(purposeOfNode(makeNode('c', {
      properties: [{ key: '用途', value: '生产', icon: null, visible: true }],
    }).data)).toBe('')
  })

  it('builds purposes with device counts, busiest first, without furniture', () => {
    const nodes = [
      makeNode('a', { properties: [purposeProperty('测试')] }),
      makeNode('b', { properties: [purposeProperty('测试')] }),
      makeNode('c', { properties: [purposeProperty('备份')] }),
      makeNode('d'),
      nodeOfType('zone', 'groupRect', { properties: [purposeProperty('区域')] }),
      nodeOfType('note', 'text', { properties: [purposeProperty('备注')] }),
    ]
    expect(buildPurposeOptions(nodes)).toEqual([
      { value: '测试', count: 2 },
      { value: '备份', count: 1 },
    ])
  })

  it('returns no options when no device has a purpose', () => {
    expect(buildPurposeOptions([
      makeNode('a'),
      nodeOfType('zone', 'groupRect', { properties: [purposeProperty('区域')] }),
    ])).toEqual([])
  })

  it('keeps a matching guest, its parent path and its host containers', () => {
    const zone = nodeOfType('zone', 'groupRect')
    const host = nodeOfType('host', 'docker_host', { container_mode: true }, 'zone')
    const guest = nodeOfType('guest', 'docker_container', {
      properties: [purposeProperty('生产')],
    }, 'host')
    const sibling = nodeOfType('db', 'docker_container', {}, 'host')
    const other = makeNode('other')

    const filter = computePurposeFilter([zone, host, guest, sibling, other], '生产')

    expect(filter.purpose).toBe('生产')
    expect(filter.matching).toEqual(new Set(['guest']))
    expect(filter.retained).toEqual(new Set(['guest', 'host', 'zone', 'db']))
    expect(filter.retained.has('other')).toBe(false)
  })

  it('keeps the containers of a matching host, including nested hosts', () => {
    const pve = nodeOfType('pve', 'proxmox', {
      container_mode: true,
      properties: [purposeProperty('测试')],
    })
    const docker = nodeOfType('docker', 'docker_host', { container_mode: true }, 'pve')
    const app = nodeOfType('app', 'docker_container', {}, 'docker')

    const filter = computePurposeFilter([pve, docker, app], '测试')

    expect(filter.matching).toEqual(new Set(['pve']))
    expect(filter.retained).toEqual(new Set(['pve', 'docker', 'app']))
  })

  it('uses exact, non-empty purpose values only', () => {
    const node = makeNode('a', { properties: [purposeProperty('测试')] })
    expect(computePurposeFilter([node], '测试环境').matching.size).toBe(0)
    expect(computePurposeFilter([node], '').matching.size).toBe(0)
    expect(computePurposeFilter([node], ' 测试 ').matching).toEqual(new Set(['a']))
  })

  it('keeps edges touching a match or joining two retained nodes', () => {
    const zone = nodeOfType('zone', 'groupRect')
    const host = nodeOfType('host', 'docker_host', { container_mode: true }, 'zone')
    const guest = nodeOfType('guest', 'docker_container', { properties: [purposeProperty('生产')] }, 'host')
    const sibling = nodeOfType('db', 'docker_container', {}, 'host')
    const other = makeNode('other')
    const filter = computePurposeFilter([zone, host, guest, sibling, other], '生产')

    expect(isPurposeEdgeRelevant(edge('guest', 'other'), filter)).toBe(true)
    expect(isPurposeEdgeRelevant(edge('guest', 'db'), filter)).toBe(true)
    expect(isPurposeEdgeRelevant(edge('host', 'db'), filter)).toBe(true)
    expect(isPurposeEdgeRelevant(edge('other', 'zone'), filter)).toBe(false)
    expect(isPurposeEdgeRelevant(edge('host', 'other'), filter)).toBe(false)
  })
})
