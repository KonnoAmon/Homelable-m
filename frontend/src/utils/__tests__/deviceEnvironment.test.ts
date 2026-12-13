import { describe, expect, it } from 'vitest'
import type { Node } from '@xyflow/react'
import type { EnvironmentField, NodeData, NodeProperty } from '@/types'
import {
  environmentFields,
  environmentValue,
  isEnvironmentProperty,
  selectedEnvironmentFields,
  setEnvironmentValue,
} from '../deviceEnvironment'
import { parseYamlToCanvas } from '../importYaml'
import { exportCanvasToYaml } from '../exportYaml'
import sample from '@/data/homelable-m.yaml?raw'

function makeData(overrides: Partial<NodeData> = {}): NodeData {
  return {
    label: 'Server',
    type: 'server',
    status: 'unknown',
    services: [],
    ...overrides,
  }
}

const PURPOSE = 'hm.environment.purpose'
const RUNTIME = 'hm.environment.runtime'

describe('device environment fields', () => {
  it('offers the six fields in summary order', () => {
    expect(environmentFields).toEqual(['os', 'cpu', 'ram', 'disk', 'runtime', 'purpose'])
  })

  it('returns an empty string for every missing fact', () => {
    const data = makeData()
    for (const field of environmentFields) {
      expect(environmentValue(data, field)).toBe('')
    }
  })

  it('reads OS, CPU, RAM and disk from the existing device facts', () => {
    const data = makeData({
      os: 'Ubuntu 24.04 LTS',
      cpu_model: 'Intel Xeon E5',
      cpu_count: 8,
      ram_gb: 32,
      disk_gb: 512,
      properties: [
        { key: RUNTIME, value: 'Docker', icon: null, visible: false },
        { key: PURPOSE, value: '测试', icon: null, visible: false },
      ],
    })
    expect(environmentValue(data, 'os')).toBe('Ubuntu 24.04 LTS')
    expect(environmentValue(data, 'cpu')).toBe('Intel Xeon E5 · 8C')
    expect(environmentValue(data, 'ram')).toBe('32 GB')
    expect(environmentValue(data, 'disk')).toBe('512 GB')
    expect(environmentValue(data, 'runtime')).toBe('Docker')
    expect(environmentValue(data, 'purpose')).toBe('测试')
  })

  it('keeps the CPU model or core count alone when only one is present', () => {
    expect(environmentValue(makeData({ cpu_model: 'Ryzen 7' }), 'cpu')).toBe('Ryzen 7')
    expect(environmentValue(makeData({ cpu_count: 4 }), 'cpu')).toBe('4C')
    expect(environmentValue(makeData({ cpu_model: '  ', cpu_count: 4 }), 'cpu')).toBe('4C')
    expect(environmentValue(makeData({ cpu_count: 0 }), 'cpu')).toBe('')
  })

  it('treats blank facts and non-positive storage as absent', () => {
    expect(environmentValue(makeData({ os: '   ' }), 'os')).toBe('')
    expect(environmentValue(makeData({ ram_gb: 0 }), 'ram')).toBe('')
    expect(environmentValue(makeData({ disk_gb: -1 }), 'disk')).toBe('')
    expect(environmentValue(makeData({
      properties: [{ key: PURPOSE, value: '  ', icon: null, visible: false }],
    }), 'purpose')).toBe('')
  })

  it('recognises only the two reserved property keys', () => {
    expect(isEnvironmentProperty(PURPOSE)).toBe(true)
    expect(isEnvironmentProperty(RUNTIME)).toBe(true)
    expect(isEnvironmentProperty('hm.environment.os')).toBe(false)
    expect(isEnvironmentProperty('Purpose')).toBe(false)
  })
})

describe('setEnvironmentValue', () => {
  const existing: NodeProperty[] = [
    { key: 'CPU Model', value: 'Intel Xeon', icon: 'Cpu', visible: true },
    { key: RUNTIME, value: 'Docker', icon: 'Box', visible: true },
    { key: 'Note', value: 'keep me', icon: null, visible: true },
  ]

  it('appends a hidden purpose without mutating or reordering other properties', () => {
    const data = makeData({ properties: existing })
    const next = setEnvironmentValue(data, 'purpose', '测试')
    expect(next).not.toBe(existing)
    expect(existing).toHaveLength(3)
    expect(next.map((property) => property.key)).toEqual([
      'CPU Model',
      RUNTIME,
      'Note',
      PURPOSE,
    ])
    expect(next[3]).toEqual({ key: PURPOSE, value: '测试', icon: null, visible: false })
  })

  it('updates the reserved entry in place, keeping its icon and order', () => {
    const next = setEnvironmentValue(makeData({ properties: existing }), 'runtime', 'Podman')
    expect(next.map((property) => property.key)).toEqual(['CPU Model', RUNTIME, 'Note'])
    expect(next[1]).toEqual({ key: RUNTIME, value: 'Podman', icon: 'Box', visible: false })
  })

  it('clears one reserved value and keeps every other property', () => {
    const next = setEnvironmentValue(makeData({ properties: existing }), 'runtime', '   ')
    expect(next).toEqual([
      { key: 'CPU Model', value: 'Intel Xeon', icon: 'Cpu', visible: true },
      { key: 'Note', value: 'keep me', icon: null, visible: true },
    ])
    expect(existing).toHaveLength(3)
  })
})

describe('selectedEnvironmentFields', () => {
  it('is empty until the node opts in', () => {
    expect(selectedEnvironmentFields(makeData())).toEqual([])
    expect(selectedEnvironmentFields(makeData({
      custom_colors: { border: '#123456' },
    }))).toEqual([])
  })

  it('drops duplicate, unknown and valueless selections in summary order', () => {
    const data = makeData({
      os: 'Debian 12',
      cpu_model: 'Xeon',
      cpu_count: 4,
      properties: [{ key: PURPOSE, value: '备份', icon: null, visible: false }],
      custom_colors: {
        border: '#123456',
        environment_fields: ['purpose', 'os', 'cpu', 'purpose', 'disk', 'nope' as EnvironmentField],
      },
    })
    expect(selectedEnvironmentFields(data)).toEqual(['os', 'cpu', 'purpose'])
    expect(data.custom_colors?.border).toBe('#123456')
  })

  it('treats a malformed selection as unset', () => {
    const data = makeData({
      os: 'Debian 12',
      custom_colors: { environment_fields: 'os' as unknown as EnvironmentField[] },
    })
    expect(selectedEnvironmentFields(data)).toEqual([])
  })
})

describe('YAML round trip and display isolation', () => {
  it('round-trips the selection and the hidden device facts without minting hardware rows', () => {
    const properties: NodeProperty[] = [
      { key: PURPOSE, value: '测试', icon: null, visible: false },
      { key: RUNTIME, value: 'Docker', icon: 'Box', visible: false },
      { key: '镜像', value: 'nginx:alpine', icon: null, visible: true },
    ]
    const source: Node<NodeData> = {
      id: 'apps',
      type: 'server',
      position: { x: 0, y: 0 },
      data: makeData({
        label: '应用服务器',
        os: 'Ubuntu 24.04 LTS',
        cpu_model: 'Intel Xeon E5',
        cpu_count: 8,
        ram_gb: 32,
        properties,
        custom_colors: {
          border: '#abcdef',
          environment_fields: ['os', 'cpu', 'ram', 'runtime', 'purpose'],
        },
      }),
    }

    const exported = exportCanvasToYaml([source], [])
    expect(exported).toContain('environment_fields')
    const [node] = parseYamlToCanvas(exported, [], []).nodes
    const data = node.data

    expect(data.custom_colors).toMatchObject({
      border: '#abcdef',
      environment_fields: ['os', 'cpu', 'ram', 'runtime', 'purpose'],
    })
    expect(data.properties).toEqual(properties)
    expect(data.os).toBe('Ubuntu 24.04 LTS')
    expect(data.cpu_count).toBe(8)
    expect(data.ram_gb).toBe(32)
    expect(selectedEnvironmentFields(data)).toEqual(['os', 'cpu', 'ram', 'runtime', 'purpose'])
    // The display selection is not a device property and never becomes one.
    expect(data.properties?.some((property) => property.key === 'environment_fields')).toBe(false)
    expect(isEnvironmentProperty('environment_fields')).toBe(false)
  })

  it('keeps a node without a selection free of an environment line', () => {
    const plain: Node<NodeData> = {
      id: 'plain',
      type: 'server',
      position: { x: 0, y: 0 },
      data: makeData({ label: 'Plain', os: 'Debian 12' }),
    }
    const [node] = parseYamlToCanvas(exportCanvasToYaml([plain], []), [], []).nodes
    expect(node.data.custom_colors).toBeUndefined()
    expect(selectedEnvironmentFields(node.data)).toEqual([])
  })

  it('keeps valid YAML field names and ignores unknown or malformed ones', () => {
    const yaml = `
- nodeType: server
  label: Mixed
  nodeStyle:
    border: "#123456"
    environment_fields: [os, bogus, runtime, os, 42]
- nodeType: server
  label: Malformed
  nodeStyle:
    environment_fields: os
`
    const { nodes } = parseYamlToCanvas(yaml, [], [])
    const mixed = nodes.find((node) => node.data.label === 'Mixed')!
    const malformed = nodes.find((node) => node.data.label === 'Malformed')!
    expect(mixed.data.custom_colors).toEqual({
      border: '#123456',
      environment_fields: ['os', 'runtime'],
    })
    expect(malformed.data.custom_colors).toBeUndefined()
  })

  it('leaves legacy YAML without nodeStyle unchanged', () => {
    const yaml = `
- nodeType: server
  label: Legacy
  hostname: legacy.example
  os: Debian 11
`
    const [node] = parseYamlToCanvas(yaml, [], []).nodes
    expect(node.data.custom_colors).toBeUndefined()
    expect(node.data.os).toBe('Debian 11')
  })

  it('keeps the fictional sample facts while showing the new hidden purpose and runtime', () => {
    const { nodes } = parseYamlToCanvas(sample, [], [])
    const storage = nodes.find((node) => node.data.label === '存储服务器')!
    const apps = nodes.find((node) => node.data.label === '应用服务器')!

    expect(storage.data.properties).toContainEqual({
      key: PURPOSE, value: '备份', icon: null, visible: false,
    })
    expect(selectedEnvironmentFields(storage.data)).toEqual(['purpose'])

    expect(apps.data.properties).toEqual([
      { key: PURPOSE, value: '测试', icon: null, visible: false },
      { key: RUNTIME, value: 'Docker', icon: null, visible: false },
    ])
    expect(apps.data.os).toBe('Ubuntu 24.04 LTS')
    expect(apps.data.cpu_count).toBe(8)
    expect(apps.data.ram_gb).toBe(32)
    expect(selectedEnvironmentFields(apps.data)).toEqual(['os', 'cpu', 'ram', 'runtime', 'purpose'])
    // The old hard-coded rows are gone, and no hardware row was minted as a fallback.
    expect(apps.data.properties?.some((property) =>
      property.visible && ['环境', '配置', 'CPU Model', 'CPU Cores', 'RAM', 'Disk'].includes(property.key),
    )).toBe(false)
  })
})
