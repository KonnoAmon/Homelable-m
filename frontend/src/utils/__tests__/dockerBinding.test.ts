import { describe, it, expect, vi } from 'vitest'
import type { Node } from '@xyflow/react'
import type { NodeData } from '@/types'
import yaml from 'js-yaml'
import { dockerSourceFor, withDockerSource } from '@/utils/dockerBinding'
import { serializeNode, deserializeApiNode, type ApiNode } from '@/utils/canvasSerializer'
import { createDesign, saveCanvas, loadCanvas } from '@/utils/standaloneStorage'
import { exportCanvasToYaml } from '@/utils/exportYaml'
import { parseYamlToCanvas } from '@/utils/importYaml'

// Keep the import test independent from the dagre pass.
vi.mock('../layout', () => ({
  applyDagreLayout: (nodes: Node<NodeData>[]) =>
    nodes.map((n, i) => ({ ...n, position: { x: i * 200, y: 0 } })),
}))

function makeNode(
  id: string,
  type: NodeData['type'] = 'docker_host',
  data: Partial<NodeData> = {},
): Node<NodeData> {
  return {
    id,
    type,
    position: { x: 10, y: 20 },
    width: 300,
    data: { label: id, type, status: 'online', services: [], ...data },
  }
}

function makeHost(
  id: string,
  custom_colors: NodeData['custom_colors'] = {},
  data: Partial<NodeData> = {},
): Node<NodeData> {
  return makeNode(id, 'docker_host', { ip: '10.0.0.5', custom_colors, ...data })
}

describe('dockerSourceFor', () => {
  it('returns an empty string when unset, empty or malformed', () => {
    expect(dockerSourceFor(makeNode('bare').data)).toBe('')
    expect(dockerSourceFor(makeHost('h', {}).data)).toBe('')
    expect(dockerSourceFor(makeHost('h', { docker_source: '' }).data)).toBe('')
    expect(dockerSourceFor(makeHost('h', { docker_source: '_home' }).data)).toBe('')
    expect(dockerSourceFor(makeHost('h', { docker_source: 'not a key' }).data)).toBe('')
    expect(dockerSourceFor(makeHost('h', { docker_source: 42 as unknown as string }).data)).toBe('')
  })

  it('accepts the backend key rule, including the 64-character limit', () => {
    expect(dockerSourceFor(makeHost('h', { docker_source: 'home-lab_1.2' }).data)).toBe('home-lab_1.2')
    const longest = 'a'.repeat(64)
    expect(dockerSourceFor(makeHost('h', { docker_source: longest }).data)).toBe(longest)
    expect(dockerSourceFor(makeHost('h', { docker_source: 'a'.repeat(65) }).data)).toBe('')
  })
})

describe('withDockerSource', () => {
  it('binds only the requested Docker host and preserves every other value', () => {
    const first = makeHost('h1', { border: '#123456' }, { notes: 'rack 2' })
    const second = makeHost('h2')
    const server = makeNode('s1', 'server')
    const nodes = [first, second, server]

    const next = withDockerSource(nodes, 'h1', 'home')

    expect(next).not.toBe(nodes)
    expect(next).toHaveLength(3)
    expect(next[1]).toBe(second)
    expect(next[2]).toBe(server)
    expect(next[0]).not.toBe(first)
    expect(next[0].position).toEqual(first.position)
    expect(next[0].width).toBe(300)
    expect(next[0].data.ip).toBe('10.0.0.5')
    expect(next[0].data.notes).toBe('rack 2')
    expect(next[0].data.custom_colors).toEqual({ border: '#123456', docker_source: 'home' })
    // The input is unchanged.
    expect(first.data.custom_colors).toEqual({ border: '#123456' })
  })

  it('replaces an existing binding while keeping other style entries', () => {
    const nodes = [makeHost('h1', { docker_source: 'home', border: '#123456' })]
    const next = withDockerSource(nodes, 'h1', 'prod')
    expect(next[0].data.custom_colors).toEqual({ docker_source: 'prod', border: '#123456' })
    expect(nodes[0].data.custom_colors?.docker_source).toBe('home')
  })

  it('returns the original array for an unchanged, missing, non-host or invalid target', () => {
    const nodes = [makeHost('h1', { docker_source: 'home' }), makeNode('s1', 'server')]
    expect(withDockerSource(nodes, 'h1', 'home')).toBe(nodes)
    expect(withDockerSource(nodes, 'missing', 'home')).toBe(nodes)
    expect(withDockerSource(nodes, 's1', 'home')).toBe(nodes)
    expect(withDockerSource(nodes, 'h1', 'bad key')).toBe(nodes)
    expect(withDockerSource(nodes, 'h1', 'a'.repeat(65))).toBe(nodes)
  })

  it('unbinds with an empty string and keeps other style entries and facts', () => {
    const nodes = [makeHost('h1', {
      border: '#123456',
      docker_source: 'home',
      environment_fields: ['os', 'purpose'],
    })]
    const next = withDockerSource(nodes, 'h1', '')

    expect(next).not.toBe(nodes)
    expect(dockerSourceFor(next[0].data)).toBe('')
    expect(next[0].data.custom_colors).toEqual({
      border: '#123456',
      environment_fields: ['os', 'purpose'],
    })
    expect(next[0].data.ip).toBe('10.0.0.5')
    expect(next[0].position).toEqual(nodes[0].position)
    expect(nodes[0].data.custom_colors?.docker_source).toBe('home')
  })

  it('drops an empty style blob and clears a malformed stored key on unbind', () => {
    const onlyBinding = [makeHost('h1', { docker_source: 'home' })]
    expect(withDockerSource(onlyBinding, 'h1', '')[0].data).not.toHaveProperty('custom_colors')

    const malformed = [makeHost('h1', { docker_source: 'bad key' })]
    const cleared = withDockerSource(malformed, 'h1', '')
    expect(cleared).not.toBe(malformed)
    expect(cleared[0].data).not.toHaveProperty('custom_colors')
  })

  it('returns the original array when unbinding a host with no binding', () => {
    const nodes = [makeHost('h1', { border: '#123456' })]
    expect(withDockerSource(nodes, 'h1', '')).toBe(nodes)
  })
})

describe('binding persistence', () => {
  it('round-trips through the API serializer and a JSON payload', () => {
    const host = makeHost('h1', { border: '#123456', docker_source: 'home' })
    const payload = JSON.parse(JSON.stringify(serializeNode(host))) as ApiNode
    expect(payload.custom_colors).toEqual({ border: '#123456', docker_source: 'home' })

    const restored = deserializeApiNode(payload, new Map(), new Set())
    expect(dockerSourceFor(restored.data)).toBe('home')
    expect(restored.data.custom_colors).toEqual({ border: '#123456', docker_source: 'home' })
    expect(restored.data.ip).toBe('10.0.0.5')
    expect(restored.type).toBe('docker_host')
  })

  it('survives a local standalone save and reload without entering the inventory row', () => {
    localStorage.clear()
    const design = createDesign('D7 binding')
    saveCanvas(design.id, {
      nodes: [makeHost('h1', { border: '#123456', docker_source: 'home' })],
      edges: [],
    })

    const stored = JSON.parse(localStorage.getItem(`homelable_canvas:${design.id}`) as string)
    expect(stored.nodes[0].data.custom_colors).toEqual({ border: '#123456', docker_source: 'home' })
    expect(stored.devices[0]).not.toHaveProperty('docker_source')

    const loaded = loadCanvas(design.id)!
    expect(dockerSourceFor(loaded.nodes[0].data)).toBe('home')
    expect(loaded.nodes[0].data.custom_colors).toEqual({ border: '#123456', docker_source: 'home' })
  })
})

describe('YAML boundary', () => {
  it('exports the remaining style but not the local binding', () => {
    const host = makeHost('h1', { border: '#123456', docker_source: 'home' })
    const text = exportCanvasToYaml([host], [])
    expect(text).not.toContain('docker_source')

    const [entry] = yaml.load(text) as Record<string, unknown>[]
    expect(entry.nodeStyle).toEqual({ border: '#123456' })
  })

  it('ignores a hand-written docker_source on import but keeps the rest of the style', () => {
    const text = `
- nodeType: docker_host
  label: "Host"
  nodeStyle:
    border: "#123456"
    docker_source: home
`
    const { nodes } = parseYamlToCanvas(text, [], [])
    expect(nodes[0].data.custom_colors).toEqual({ border: '#123456' })
    expect(dockerSourceFor(nodes[0].data)).toBe('')
  })
})
