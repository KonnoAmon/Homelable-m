import { describe, expect, it } from 'vitest'
import type { Node } from '@xyflow/react'
import type { NodeData } from '@/types'
import type { ContainerManifest, ManifestItem } from '../containerManifest'
import { previewContainers } from '../containerPreview'

const HOST = 'host-a'

const web: ManifestItem = {
  id: 'a1',
  name: 'web',
  image: 'nginx:alpine',
  state: 'running',
  ports: ['8080:80/tcp'],
}

function hostNode(id = HOST): Node<NodeData> {
  return {
    id,
    type: 'docker_host',
    position: { x: 0, y: 0 },
    data: {
      label: id,
      type: 'docker_host',
      status: 'unknown',
      services: [],
      container_mode: true,
    },
  }
}

function props(source: string, item: ManifestItem): NodeData['properties'] {
  const values: [string, string][] = [
    ['hm.docker.source', source],
    ['hm.docker.id', item.id],
    ['hm.docker.name', item.name],
    ['hm.docker.image', item.image],
    ['hm.docker.state', item.state],
    ['hm.docker.ports', item.ports.join(', ')],
  ]
  if (item.composeProject) values.push(['hm.docker.composeProject', item.composeProject])
  if (item.composeService) values.push(['hm.docker.composeService', item.composeService])
  const visible = new Set(['hm.docker.image', 'hm.docker.state', 'hm.docker.ports'])
  return values.map(([key, value]) => ({ key, value, icon: null, visible: visible.has(key) }))
}

function containerNode(
  nodeId: string,
  source: string,
  item: ManifestItem,
  options: { parentId?: string; label?: string; parentFieldOnly?: boolean } = {},
): Node<NodeData> {
  const parentId = options.parentId ?? HOST
  return {
    id: nodeId,
    type: 'docker_container',
    position: { x: 0, y: 0 },
    ...(options.parentFieldOnly ? {} : { parentId }),
    data: {
      label: options.label ?? item.name,
      type: 'docker_container',
      status: 'unknown',
      services: [],
      parent_id: parentId,
      properties: props(source, item),
    },
  }
}

function manualNode(nodeId: string, label: string): Node<NodeData> {
  return {
    id: nodeId,
    type: 'docker_container',
    position: { x: 0, y: 0 },
    parentId: HOST,
    data: {
      label,
      type: 'docker_container',
      status: 'unknown',
      services: [],
      parent_id: HOST,
    },
  }
}

function manifestOf(...containers: ManifestItem[]): ContainerManifest {
  return { source: 'demo', containers }
}

describe('previewContainers', () => {
  it('returns nothing for an empty manifest', () => {
    expect(previewContainers(manifestOf(), HOST, [hostNode()])).toEqual([])
  })

  it('marks every row when the target is not an existing docker host', () => {
    const server = { ...hostNode('server-1'), type: 'server' as const }
    server.data = { ...server.data, type: 'server' }

    expect(previewContainers(manifestOf(web), 'missing', [hostNode()])).toEqual([
      { item: web, kind: 'conflict', reason: 'host' },
    ])
    expect(previewContainers(manifestOf(web), 'server-1', [server])[0]).toMatchObject({
      kind: 'conflict',
      reason: 'host',
    })
  })

  it('adds a new container and ignores the same name on another host', () => {
    const remote = containerNode('remote', 'demo', web, { parentId: 'host-b' })
    const rows = previewContainers(manifestOf(web), HOST, [hostNode(), hostNode('host-b'), remote])

    expect(rows).toEqual([{ item: web, kind: 'add', reason: 'new' }])
  })

  it('finds children through parent_id when parentId is absent', () => {
    const saved = containerNode('saved', 'demo', web, { parentFieldOnly: true })
    const next = { ...web, image: 'nginx:1.27' }
    const rows = previewContainers(manifestOf(next), HOST, [hostNode(), saved])

    expect(rows[0]).toMatchObject({ kind: 'update', reason: 'changed', nodeId: 'saved' })
  })

  it('marks every duplicate input id or name as duplicate', () => {
    const rows = previewContainers(
      manifestOf(web, { ...web, name: 'api' }, { ...web, id: 'a2' }),
      HOST,
      [hostNode()],
    )

    expect(rows.map((row) => row.reason)).toEqual(['duplicate', 'duplicate', 'duplicate'])
    expect(rows.every((row) => row.kind === 'conflict')).toBe(true)
  })

  it('reports unchanged managed fields as same', () => {
    const saved = containerNode('saved', 'demo', web)
    const rows = previewContainers(manifestOf(web), HOST, [hostNode(), saved])

    expect(rows).toEqual([{ item: web, kind: 'same', reason: 'same', nodeId: 'saved' }])
  })

  it('reports changed image or ports as update without touching the node', () => {
    const saved = containerNode('saved', 'demo', web)
    const next = { ...web, image: 'nginx:1.27', ports: ['8080:80/tcp', '8443:443/tcp'] }
    const rows = previewContainers(manifestOf(next), HOST, [hostNode(), saved])

    expect(rows).toEqual([{ item: next, kind: 'update', reason: 'changed', nodeId: 'saved' }])
  })

  it('keeps a manually renamed label from blocking its own update', () => {
    const saved = containerNode('saved', 'demo', web, { label: 'my-web' })
    const rows = previewContainers(manifestOf({ ...web, image: 'nginx:1.27' }), HOST, [
      hostNode(),
      saved,
    ])

    expect(rows[0]).toMatchObject({ kind: 'update', reason: 'changed', nodeId: 'saved' })
  })

  it('keeps a manually renamed label reserved for another id', () => {
    const saved = containerNode('saved', 'demo', web, { label: 'my-web' })
    const rows = previewContainers(manifestOf({ ...web, id: 'a2', name: 'my-web' }), HOST, [
      hostNode(),
      saved,
    ])

    expect(rows[0]).toMatchObject({ kind: 'conflict', reason: 'identity', nodeId: 'saved' })
  })

  it('flags several existing nodes with the same source and id as ambiguous', () => {
    const rows = previewContainers(manifestOf(web), HOST, [
      hostNode(),
      containerNode('one', 'demo', web),
      containerNode('two', 'demo', web),
    ])

    expect(rows[0]).toMatchObject({ kind: 'conflict', reason: 'ambiguous' })
    expect(rows[0].nodeId).toBeUndefined()
  })

  it('blocks a name taken by a manual node or another source', () => {
    const manual = previewContainers(manifestOf({ ...web, id: 'new' }), HOST, [
      hostNode(),
      manualNode('manual', 'web'),
    ])
    expect(manual[0]).toMatchObject({ kind: 'conflict', reason: 'name', nodeId: 'manual' })

    const otherSource = previewContainers(manifestOf(web), HOST, [
      hostNode(),
      containerNode('other', 'backup', { ...web, id: 'b1' }),
    ])
    expect(otherSource[0]).toMatchObject({ kind: 'conflict', reason: 'name', nodeId: 'other' })
  })

  it('blocks a renamed same-id row when the new name is already taken by hand', () => {
    const rows = previewContainers(manifestOf({ ...web, name: 'api' }), HOST, [
      hostNode(),
      containerNode('saved', 'demo', web),
      manualNode('manual', 'api'),
    ])

    expect(rows[0]).toMatchObject({ kind: 'conflict', reason: 'name', nodeId: 'manual' })
  })

  it('treats the same source and name with a new id as an identity conflict', () => {
    const saved = containerNode('saved', 'demo', { ...web, id: 'old' })
    const rows = previewContainers(manifestOf({ ...web, id: 'new' }), HOST, [hostNode(), saved])

    expect(rows[0]).toMatchObject({ kind: 'conflict', reason: 'identity', nodeId: 'saved' })
  })

  it('does not use a shared Compose project/service as identity', () => {
    const saved = containerNode('saved', 'demo', {
      ...web,
      id: 'old',
      name: 'api-old',
      composeProject: 'lab',
      composeService: 'web',
    })
    const next = {
      ...web,
      id: 'new',
      name: 'api-new',
      composeProject: 'lab',
      composeService: 'web',
    }
    const rows = previewContainers(manifestOf(next), HOST, [hostNode(), saved])

    expect(rows[0]).toMatchObject({ kind: 'conflict', reason: 'identity', nodeId: 'saved' })
  })

  it('does not mutate nodes or invent ids', () => {
    const nodes = [hostNode(), containerNode('saved', 'demo', { ...web, image: 'old' })]
    const before = JSON.parse(JSON.stringify(nodes))

    previewContainers(manifestOf(web), HOST, nodes)

    expect(nodes).toEqual(before)
    expect(nodes.map((node) => node.id)).toEqual(['host-a', 'saved'])
  })
})
