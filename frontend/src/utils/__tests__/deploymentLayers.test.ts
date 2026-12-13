import { describe, expect, it } from 'vitest'
import type { Node } from '@xyflow/react'
import type { NodeData, NodeType } from '@/types'
import example from '@/data/deployment.example.yaml?raw'
import { parseYamlToCanvas } from '../importYaml'
import { deploymentLayer, deploymentRows, layerVisibility } from '../deploymentLayers'

function makeNode(
  id: string,
  type: NodeType,
  parentId?: string,
  overrides: Partial<NodeData> = {},
): Node<NodeData> {
  const node: Node<NodeData> = {
    id,
    type,
    position: { x: 0, y: 0 },
    data: {
      label: id,
      type,
      status: 'unknown',
      services: [],
      ...overrides,
    },
  }
  if (parentId) node.parentId = parentId
  return node
}

describe('deploymentLayer', () => {
  it('classifies devices and ignores canvas furniture', () => {
    expect(deploymentLayer(makeNode('zone', 'group').data)).toBeNull()
    expect(deploymentLayer(makeNode('zone', 'groupRect').data)).toBeNull()
    expect(deploymentLayer(makeNode('note', 'text').data)).toBeNull()

    expect(deploymentLayer(makeNode('vm', 'vm').data)).toBe('vm')
    expect(deploymentLayer(makeNode('container', 'docker_container').data)).toBe('container')
    expect(deploymentLayer(makeNode('lxc', 'lxc').data)).toBe('container')

    expect(deploymentLayer(makeNode('pve', 'proxmox').data)).toBe('device')
    expect(deploymentLayer(makeNode('docker', 'docker_host').data)).toBe('device')
    expect(deploymentLayer(makeNode('switch', 'switch').data)).toBe('device')
    expect(deploymentLayer(makeNode('nas', 'nas').data)).toBe('device')
  })
})

describe('deploymentRows', () => {
  it('walks parent-first and depth-first in current canvas order', () => {
    const nodes = [
      makeNode('vm', 'vm', 'pve'),
      makeNode('pve', 'proxmox'),
      makeNode('db', 'docker_container', 'vm'),
      makeNode('other', 'server'),
    ]

    expect(deploymentRows(nodes)).toEqual([
      { id: 'pve', depth: 0, layer: 'device' },
      { id: 'vm', depth: 1, layer: 'vm', parentId: 'pve' },
      { id: 'db', depth: 2, layer: 'container', parentId: 'vm' },
      { id: 'other', depth: 0, layer: 'device' },
    ])
  })

  it('falls back to data.parent_id when React Flow parentId is absent', () => {
    const host = makeNode('host', 'docker_host')
    const guest = makeNode('guest', 'docker_container', undefined, { parent_id: 'host' })

    expect(deploymentRows([guest, host])).toEqual([
      { id: 'host', depth: 0, layer: 'device' },
      { id: 'guest', depth: 1, layer: 'container', parentId: 'host' },
    ])
  })

  it('excludes furniture rows and ignores a furniture parent relationship', () => {
    const zone = makeNode('zone', 'groupRect')
    const host = makeNode('host', 'docker_host', 'zone')
    const note = makeNode('note', 'text', 'host')

    expect(deploymentRows([zone, host, note])).toEqual([
      { id: 'host', depth: 0, layer: 'device' },
    ])
  })

  it('keeps devices with a self or missing parent as roots', () => {
    const self = makeNode('self', 'server', 'self')
    const orphan = makeNode('orphan', 'vm', 'gone')

    expect(deploymentRows([self, orphan])).toEqual([
      { id: 'self', depth: 0, layer: 'device' },
      { id: 'orphan', depth: 0, layer: 'vm' },
    ])
  })

  it('degrades a bad cycle without losing or duplicating devices', () => {
    const a = makeNode('a', 'server', 'b')
    const b = makeNode('b', 'docker_host', 'a')
    const child = makeNode('child', 'docker_container', 'a')

    const rows = deploymentRows([a, b, child])

    expect(rows.map((row) => row.id)).toEqual(['a', 'b', 'child'])
    expect(new Set(rows.map((row) => row.id)).size).toBe(3)
    expect(rows[0]).toMatchObject({ depth: 0, layer: 'device' })
    expect(rows[0].parentId).toBeUndefined()
    expect(rows[1]).toMatchObject({ depth: 1, layer: 'device', parentId: 'a' })
    expect(rows[2]).toMatchObject({ depth: 1, layer: 'container', parentId: 'a' })
  })
})

describe('layerVisibility', () => {
  const zone = makeNode('zone', 'groupRect')
  const pve = makeNode('pve', 'proxmox', 'zone')
  const vm = makeNode('vm', 'vm', 'pve')
  const container = makeNode('container', 'docker_container', 'vm')
  const docker = makeNode('docker', 'docker_host')
  const dockerChild = makeNode('docker-child', 'docker_container', 'docker')
  const note = makeNode('note', 'text')
  const nodes = [zone, pve, vm, container, docker, dockerChild, note]

  it('keeps every original element in the all view', () => {
    const view = layerVisibility(nodes, 'all')
    const allIds = new Set(nodes.map((node) => node.id))

    expect(view.matches).toEqual(allIds)
    expect(view.visible).toEqual(allIds)
  })

  it('shows one layer with its complete ancestor path', () => {
    const view = layerVisibility(nodes, 'vm')

    expect(view.matches).toEqual(new Set(['vm']))
    expect(view.visible).toEqual(new Set(['vm', 'pve', 'zone']))
  })

  it('combines every container host and hides unrelated devices', () => {
    const view = layerVisibility(nodes, 'container')

    expect(view.matches).toEqual(new Set(['container', 'docker-child']))
    expect(view.visible).toEqual(new Set([
      'container', 'vm', 'pve', 'zone',
      'docker-child', 'docker',
    ]))
    expect(view.visible.has('note')).toBe(false)
  })

  it('keeps group areas but not unrelated furniture in a device view', () => {
    const view = layerVisibility(nodes, 'device')

    expect(view.matches).toEqual(new Set(['pve', 'docker']))
    expect(view.visible).toEqual(new Set(['pve', 'zone', 'docker']))
    expect(view.visible.has('note')).toBe(false)
  })

  it('does not loop on an ancestor cycle', () => {
    const a = makeNode('a', 'vm', 'b')
    const b = makeNode('b', 'proxmox', 'a')

    const view = layerVisibility([a, b], 'vm')

    expect(view.matches).toEqual(new Set(['a']))
    expect(view.visible).toEqual(new Set(['a', 'b']))
  })
})

describe('deployment.example.yaml', () => {
  it('imports the Proxmox → VM → container example with real parseYamlToCanvas', () => {
    const { nodes, edges, imported } = parseYamlToCanvas(example, [], [])
    const byLabel = new Map(nodes.map((node) => [node.data.label, node]))

    expect(imported).toBe(9)
    expect(nodes).toHaveLength(9)
    expect(edges).toHaveLength(8)

    const pve = byLabel.get('虚拟化平台')!
    const vm = byLabel.get('应用虚拟机')!
    const api = byLabel.get('订单 API')!
    const backup = byLabel.get('备份代理')!
    const docker = byLabel.get('Docker 主机')!
    const metrics = byLabel.get('指标服务')!
    const logs = byLabel.get('日志服务')!

    expect(pve.data.type).toBe('proxmox')
    expect(vm.data.type).toBe('vm')
    expect(api.data.type).toBe('docker_container')
    expect(backup.data.type).toBe('lxc')
    expect(docker.data.type).toBe('docker_host')

    expect(vm.parentId).toBe(pve.id)
    expect(vm.data.parent_id).toBe(pve.id)
    expect(api.parentId).toBe(vm.id)
    expect(api.data.parent_id).toBe(vm.id)
    expect(backup.parentId).toBe(pve.id)
    expect(metrics.parentId).toBe(docker.id)
    expect(logs.parentId).toBe(docker.id)
    expect(edges.some((edge) =>
      edge.source === vm.id && edge.target === api.id && edge.type === 'virtual',
    )).toBe(true)

    const rows = deploymentRows(nodes)
    expect(rows).toHaveLength(nodes.length)
    expect(new Set(rows.map((row) => row.id)).size).toBe(nodes.length)
    expect(rows.find((row) => row.id === vm.id)).toEqual({
      id: vm.id, depth: 1, layer: 'vm', parentId: pve.id,
    })
    expect(rows.find((row) => row.id === api.id)).toEqual({
      id: api.id, depth: 2, layer: 'container', parentId: vm.id,
    })
    expect(rows.find((row) => row.id === backup.id)).toEqual({
      id: backup.id, depth: 1, layer: 'container', parentId: pve.id,
    })
  })

  it('resolves layer visibility from the imported graph', () => {
    const { nodes } = parseYamlToCanvas(example, [], [])
    const byLabel = new Map(nodes.map((node) => [node.data.label, node]))

    const pve = byLabel.get('虚拟化平台')!
    const vm = byLabel.get('应用虚拟机')!
    const api = byLabel.get('订单 API')!
    const backup = byLabel.get('备份代理')!
    const docker = byLabel.get('Docker 主机')!
    const metrics = byLabel.get('指标服务')!
    const logs = byLabel.get('日志服务')!
    const sw = byLabel.get('接入交换机')!
    const nas = byLabel.get('备份存储')!

    const vmView = layerVisibility(nodes, 'vm')
    expect(vmView.matches).toEqual(new Set([vm.id]))
    expect(vmView.visible).toEqual(new Set([vm.id, pve.id]))

    const containers = layerVisibility(nodes, 'container')
    expect(containers.matches).toEqual(new Set([api.id, backup.id, metrics.id, logs.id]))
    expect(containers.visible).toEqual(new Set([
      api.id, vm.id, pve.id,
      backup.id,
      metrics.id, logs.id, docker.id,
    ]))
    expect(containers.visible.has(sw.id)).toBe(false)
    expect(containers.visible.has(nas.id)).toBe(false)

    const devices = layerVisibility(nodes, 'device')
    expect(devices.matches).toEqual(new Set([sw.id, pve.id, docker.id, nas.id]))
    expect(devices.visible).toEqual(new Set([sw.id, pve.id, docker.id, nas.id]))
  })
})
