import { beforeEach, describe, expect, it } from 'vitest'
import type { Edge, Node } from '@xyflow/react'
import type { EdgeData, NodeData, NodeProperty } from '@/types'
import type { ContainerManifest, ManifestItem } from '../containerManifest'
import { mergeContainers } from '../mergeContainers'
import { readContainerFields, writeContainerFields } from '../containerFields'
import { useCanvasStore } from '@/stores/canvasStore'

const HOST = 'host-a'

const web: ManifestItem = {
  id: 'a1',
  name: 'web',
  image: 'nginx:alpine',
  state: 'running',
  ports: ['8080:80/tcp'],
  composeProject: 'lab',
  composeService: 'web',
}

const db: ManifestItem = {
  id: 'a2',
  name: 'db',
  image: 'postgres:16',
  state: 'running',
  ports: ['5432:5432/tcp'],
}

function manifestOf(...containers: ManifestItem[]): ContainerManifest {
  return { source: 'demo', containers }
}

function hostNode(
  id = HOST,
  options: { position?: { x: number; y: number }; width?: number; height?: number } = {},
): Node<NodeData> {
  return {
    id,
    type: 'docker_host',
    position: options.position ?? { x: 100, y: 100 },
    width: options.width ?? 200,
    height: options.height ?? 100,
    data: {
      label: id,
      type: 'docker_host',
      status: 'unknown',
      services: [],
    },
  }
}

function containerNode(
  id: string,
  source: string,
  item: ManifestItem,
  options: {
    label?: string
    parentId?: string
    position?: { x: number; y: number }
    properties?: NodeProperty[]
  } = {},
): Node<NodeData> {
  const parentId = options.parentId ?? HOST
  const base: NodeData = {
    label: options.label ?? item.name,
    type: 'docker_container',
    status: 'unknown',
    services: [],
    properties: options.properties,
  }
  return {
    id,
    type: 'docker_container',
    position: options.position ?? { x: 0, y: 0 },
    parentId,
    extent: 'parent',
    data: {
      ...base,
      parent_id: parentId,
      properties: writeContainerFields(base, source, item),
    },
  }
}

function edge(id: string, source: string, target: string): Edge<EdgeData> {
  return {
    id,
    source,
    target,
    type: 'ethernet',
    sourceHandle: 'bottom',
    targetHandle: 'top-t',
    data: { type: 'ethernet' },
  }
}

function byLabel(nodes: Node<NodeData>[], label: string): Node<NodeData> {
  const node = nodes.find((candidate) => candidate.data.label === label)
  if (!node) throw new Error(`missing node ${label}`)
  return node
}

beforeEach(() => {
  useCanvasStore.getState().loadCanvas([], [])
})

describe('mergeContainers', () => {
  it('adds the first import below the host with virtual edges and identity rows', () => {
    const host = hostNode()
    const unrelated: Node<NodeData> = {
      id: 'switch-1',
      type: 'switch',
      position: { x: 600, y: 100 },
      data: { label: 'switch-1', type: 'switch', status: 'online', services: [] },
    }
    const existingEdge = edge('e1', 'switch-1', HOST)
    const before = JSON.parse(JSON.stringify([host, unrelated]))

    const result = mergeContainers(manifestOf(web, db), HOST, [host, unrelated], [existingEdge])

    expect(result.added).toBe(2)
    expect(result.updated).toBe(0)
    expect(result.nodes).toHaveLength(4)
    expect(result.nodes[1]).toBe(unrelated)
    expect(result.edges).toHaveLength(3)
    expect(result.edges[0]).toBe(existingEdge)

    const webNode = byLabel(result.nodes, 'web')
    const dbNode = byLabel(result.nodes, 'db')
    for (const node of [webNode, dbNode]) {
      expect(node.type).toBe('docker_container')
      expect(node.data.type).toBe('docker_container')
      expect(node.data.status).toBe('unknown')
      expect(node.data.check_method).toBe('none')
      expect(node.data.services).toEqual([])
      expect(node.parentId).toBe(HOST)
      expect(node.data.parent_id).toBe(HOST)
      expect(node.extent).toBe('parent')
      expect(node.position.y).toBeGreaterThan(0)
    }
    expect(readContainerFields(webNode.data)).toMatchObject({ ...web, source: 'demo' })
    expect(readContainerFields(dbNode.data)).toMatchObject({ ...db, source: 'demo' })
    expect(webNode.position).not.toEqual(dbNode.position)

    const hostAfter = result.nodes[0]
    expect(hostAfter.width).toBeGreaterThan(host.width!)
    expect(hostAfter.height).toBeGreaterThan(host.height!)
    expect(hostAfter.data.container_mode).toBe(true)

    const virtual = result.edges.slice(1)
    for (const item of virtual) {
      expect(item).toMatchObject({ source: HOST, type: 'virtual', data: { type: 'virtual' } })
      expect(item.sourceHandle).toBe('bottom')
      expect(item.targetHandle).toBe('top-t')
    }
    expect(virtual.map((item) => item.target).sort()).toEqual([webNode.id, dbNode.id].sort())
    expect([host, unrelated]).toEqual(before)
  })

  it('returns the original arrays when the same manifest is imported twice', () => {
    const first = mergeContainers(manifestOf(web, db), HOST, [hostNode()], [])
    const repeated = mergeContainers(manifestOf(web, db), HOST, first.nodes, first.edges)

    expect(repeated.added).toBe(0)
    expect(repeated.updated).toBe(0)
    expect(repeated.nodes).toBe(first.nodes)
    expect(repeated.edges).toBe(first.edges)
    expect(repeated.nodes.filter((node) => node.data.type === 'docker_container')).toHaveLength(2)
  })

  it('keeps the same container name independent on two hosts', () => {
    const hostB = hostNode('host-b')
    const first = mergeContainers(manifestOf(web), HOST, [hostNode(), hostB], [])
    const second = mergeContainers(manifestOf(web), 'host-b', first.nodes, first.edges)

    expect(first.added).toBe(1)
    expect(second.added).toBe(1)

    const containers = second.nodes.filter((node) => node.data.type === 'docker_container')
    expect(containers).toHaveLength(2)
    expect(containers.map((node) => node.data.label)).toEqual(['web', 'web'])
    expect(containers.map((node) => node.parentId).sort()).toEqual([HOST, 'host-b'])
    expect(new Set(containers.map((node) => node.id)).size).toBe(2)

    const again = mergeContainers(manifestOf(web), HOST, second.nodes, second.edges)
    expect(again.added).toBe(0)
    expect(again.updated).toBe(0)
    expect(again.nodes).toBe(second.nodes)
  })

  it('blocks the whole batch when any row conflicts', () => {
    const host = hostNode()
    const manual = containerNode('manual', 'demo', { ...db, id: 'manual-id' }, { label: 'db' })
    const nodes = [host, manual]
    const edges = [edge('e1', HOST, 'manual')]

    const result = mergeContainers(manifestOf(web, db), HOST, nodes, edges)

    expect(result).toEqual({ nodes, edges, added: 0, updated: 0 })
    expect(result.nodes).toBe(nodes)
    expect(result.edges).toBe(edges)
    expect(result.nodes.some((node) => node.data.label === 'web')).toBe(false)
  })

  it('updates managed rows without moving nodes, custom properties or edges', () => {
    const host = hostNode(HOST, { position: { x: 40, y: 60 }, width: 500, height: 400 })
    const owner: NodeProperty = { key: 'Owner', value: 'ops', icon: null, visible: true }
    const auto = containerNode('auto', 'demo', web, {
      position: { x: 30, y: 80 },
      properties: [owner],
    })
    const manual = containerNode(
      'manual',
      'demo',
      { ...db, id: 'b1' },
      { label: 'my-db', position: { x: 220, y: 80 } },
    )
    const link = edge('e1', 'auto', 'manual')
    const nodes = [host, auto, manual]
    const edges = [link]

    const result = mergeContainers(
      manifestOf(
        { ...web, name: 'web-next', image: 'nginx:1.27', ports: ['8080:80/tcp', '8443:443/tcp'] },
        { ...db, id: 'b1', name: 'db-next', image: 'postgres:17' },
      ),
      HOST,
      nodes,
      edges,
    )

    expect(result.added).toBe(0)
    expect(result.updated).toBe(2)
    expect(result.edges).toBe(edges)
    expect(result.nodes).toHaveLength(3)
    expect(result.nodes[0]).toBe(host)

    const autoAfter = byLabel(result.nodes, 'web-next')
    expect(autoAfter.id).toBe('auto')
    expect(autoAfter.position).toEqual({ x: 30, y: 80 })
    expect(autoAfter.data.properties?.find((property) => property.key === 'Owner')).toEqual(owner)
    expect(readContainerFields(autoAfter.data)).toMatchObject({
      source: 'demo',
      id: 'a1',
      name: 'web-next',
      image: 'nginx:1.27',
      ports: ['8080:80/tcp', '8443:443/tcp'],
    })

    const manualAfter = byLabel(result.nodes, 'my-db')
    expect(manualAfter.id).toBe('manual')
    expect(manualAfter.position).toEqual({ x: 220, y: 80 })
    expect(readContainerFields(manualAfter.data)).toMatchObject({
      name: 'db-next',
      image: 'postgres:17',
    })

    expect(result.nodes.find((node) => node.id === 'auto')).toBe(autoAfter)
    expect(host.width).toBe(500)
    expect(host.height).toBe(400)
  })

  it('applies one batch through applyLayout and undoes it as a whole', () => {
    const host = hostNode(HOST, { position: { x: 80, y: 90 }, width: 300, height: 250 })
    const saved = containerNode('saved', 'demo', web, { position: { x: 20, y: 70 } })
    const switchNode: Node<NodeData> = {
      id: 'sw',
      type: 'switch',
      position: { x: 700, y: 90 },
      data: { label: 'sw', type: 'switch', status: 'online', services: [] },
    }
    const link = edge('e1', 'sw', HOST)
    useCanvasStore.getState().loadCanvas([host, saved, switchNode], [link])

    const beforeNodes = useCanvasStore.getState().nodes
    const beforeEdges = useCanvasStore.getState().edges
    const merged = mergeContainers(
      manifestOf({ ...web, image: 'nginx:1.27' }, { ...db, id: 'c3' }),
      HOST,
      beforeNodes,
      beforeEdges,
    )
    expect(merged.updated).toBe(1)
    expect(merged.added).toBe(1)

    useCanvasStore.getState().applyLayout(merged.nodes, merged.edges)

    const applied = useCanvasStore.getState()
    expect(applied.nodes).toHaveLength(4)
    expect(applied.edges).toHaveLength(2)
    expect(applied.nodes.find((node) => node.id === 'saved')?.data.properties).toEqual(
      writeContainerFields(saved.data, 'demo', { ...web, image: 'nginx:1.27' }),
    )
    expect(applied.past).toHaveLength(1)

    useCanvasStore.getState().undo()

    const undone = useCanvasStore.getState()
    expect(undone.nodes).toEqual(beforeNodes)
    expect(undone.edges).toEqual(beforeEdges)
    expect(undone.nodes.some((node) => node.data.label === 'db')).toBe(false)
    expect(readContainerFields(undone.nodes.find((node) => node.id === 'saved')!.data)).toMatchObject({
      image: 'nginx:alpine',
    })
    expect(undone.past).toHaveLength(0)
  })
})
