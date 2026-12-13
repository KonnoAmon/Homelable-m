/**
 * D4 acceptance: a merged container manifest survives standalone persistence
 * and the existing API serializer without losing identity, inventory ids,
 * manual layout or parentage.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import type { Node } from '@xyflow/react'
import type { NodeData } from '@/types'
import { readContainerFields, writeContainerFields } from '@/utils/containerFields'
import type { ContainerManifest, ManifestItem } from '@/utils/containerManifest'
import { mergeContainers } from '@/utils/mergeContainers'
import {
  deserializeApiCanvas,
  serializeEdge,
  serializeNode,
  type ApiEdge,
  type ApiNode,
} from '@/utils/canvasSerializer'
import * as standaloneStorage from '@/utils/standaloneStorage'

const HOST_ID = 'docker-host-demo'
const SOURCE = 'demo'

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
  id: 'b2',
  name: 'db',
  image: 'postgres:15-alpine',
  state: 'running',
  ports: ['5432:5432/tcp'],
  composeProject: 'lab',
  composeService: 'db',
}

function manifestOf(...containers: ManifestItem[]): ContainerManifest {
  return { source: SOURCE, containers }
}

function hostNode(): Node<NodeData> {
  return {
    id: HOST_ID,
    type: 'docker_host',
    position: { x: 320, y: 160 },
    width: 360,
    height: 240,
    data: {
      label: 'demo-host',
      type: 'docker_host',
      status: 'unknown',
      services: [],
      container_mode: true,
      device_id: 'inventory-host',
    },
  }
}

function managedFields(item: ManifestItem) {
  return writeContainerFields(
    { label: item.name, type: 'docker_container', status: 'unknown', services: [] },
    SOURCE,
    item,
  )
}

function containerNode(item: ManifestItem): Node<NodeData> {
  return {
    id: 'container-web',
    type: 'docker_container',
    position: { x: 24, y: 56 },
    parentId: HOST_ID,
    extent: 'parent',
    data: {
      label: item.name,
      type: 'docker_container',
      status: 'unknown',
      services: [],
      parent_id: HOST_ID,
      device_id: 'inventory-web',
      properties: managedFields(item),
    },
  }
}

function findManaged(nodes: Node<NodeData>[], id: string): Node<NodeData> {
  const node = nodes.find((candidate) => readContainerFields(candidate.data).id === id)
  if (!node) throw new Error(`missing managed container ${id}`)
  return node
}

describe('container manifest persistence', () => {
  beforeEach(() => localStorage.clear())

  it('round-trips identity, inventory ids and manual layout through merge and storage', () => {
    const webBefore = { ...web, image: 'nginx:1.25-alpine', ports: ['80:80/tcp'] }
    const webAfter = { ...web, image: 'nginx:1.27-alpine', ports: ['8080:80/tcp'] }
    const design = standaloneStorage.createDesign('D4 container roundtrip')

    const first = mergeContainers(
      manifestOf(webAfter, db),
      HOST_ID,
      [hostNode(), containerNode(webBefore)],
      [],
    )
    expect(first.added).toBe(1)
    expect(first.updated).toBe(1)

    const firstWeb = findManaged(first.nodes, 'a1')
    expect(firstWeb.id).toBe('container-web')
    expect(firstWeb.position).toEqual({ x: 24, y: 56 })
    expect(firstWeb.data.device_id).toBe('inventory-web')
    expect(readContainerFields(firstWeb.data)).toEqual({ source: SOURCE, ...webAfter })

    standaloneStorage.saveCanvas(design.id, { nodes: first.nodes, edges: first.edges })
    const loaded = standaloneStorage.loadCanvas(design.id)!
    const loadedHost = loaded.nodes.find((node) => node.id === HOST_ID)!
    const loadedWeb = findManaged(loaded.nodes, 'a1')
    const loadedDb = findManaged(loaded.nodes, 'b2')

    expect(loadedHost.position).toEqual({ x: 320, y: 160 })
    expect(loadedHost.data.device_id).toBe('inventory-host')
    expect(loadedWeb.id).toBe('container-web')
    expect(loadedWeb.position).toEqual({ x: 24, y: 56 })
    expect(loadedWeb.data.device_id).toBe('inventory-web')
    expect(readContainerFields(loadedWeb.data)).toEqual({ source: SOURCE, ...webAfter })
    expect(loaded.devices?.some((device) => device.id === 'inventory-web')).toBe(true)
    expect(loadedDb.parentId).toBe(HOST_ID)
    expect(loaded.edges).toHaveLength(first.edges.length)

    // Importing the same manifest again must not add or rewrite anything.
    const repeated = mergeContainers(manifestOf(webAfter, db), HOST_ID, loaded.nodes, loaded.edges)
    expect(repeated.added).toBe(0)
    expect(repeated.updated).toBe(0)
    expect(repeated.nodes).toHaveLength(loaded.nodes.length)
    expect(repeated.edges).toHaveLength(loaded.edges.length)
    expect(findManaged(repeated.nodes, 'a1').position).toEqual({ x: 24, y: 56 })
    expect(findManaged(repeated.nodes, 'b2').position).toEqual(loadedDb.position)

    // A later changed manifest updates only the managed fields, then persists.
    const dbAfter = { ...db, image: 'postgres:16-alpine', ports: ['5433:5432/tcp'] }
    const updated = mergeContainers(
      manifestOf(webAfter, dbAfter),
      HOST_ID,
      repeated.nodes,
      repeated.edges,
    )
    expect(updated.added).toBe(0)
    expect(updated.updated).toBe(1)

    const updatedDb = findManaged(updated.nodes, 'b2')
    expect(updatedDb.id).toBe(loadedDb.id)
    expect(updatedDb.position).toEqual(loadedDb.position)
    expect(updatedDb.data.device_id).toBe(loadedDb.data.device_id)

    standaloneStorage.saveCanvas(design.id, { nodes: updated.nodes, edges: updated.edges })
    const reloaded = standaloneStorage.loadCanvas(design.id)!
    const reloadedDb = findManaged(reloaded.nodes, 'b2')

    expect(reloadedDb.id).toBe(loadedDb.id)
    expect(reloadedDb.position).toEqual(loadedDb.position)
    expect(reloadedDb.data.device_id).toBe(loadedDb.data.device_id)
    expect(readContainerFields(reloadedDb.data)).toEqual({ source: SOURCE, ...dbAfter })
  })
})

describe('container API serializer round-trip', () => {
  it('keeps managed fields, parentage, positions and edges', () => {
    const merged = mergeContainers(manifestOf(web), HOST_ID, [hostNode()], [])
    const container = findManaged(merged.nodes, 'a1')

    const apiNodes = merged.nodes.map((node): ApiNode => serializeNode(node) as unknown as ApiNode)
    const apiEdges = merged.edges.map((edge): ApiEdge => serializeEdge(edge) as unknown as ApiEdge)
    const roundTripped = deserializeApiCanvas(apiNodes, apiEdges)

    const host = roundTripped.nodes.find((node) => node.id === HOST_ID)!
    expect(host.type).toBe('docker_host')
    expect(host.position).toEqual({ x: 320, y: 160 })
    expect(host.data.container_mode).toBe(true)

    const restored = findManaged(roundTripped.nodes, 'a1')
    expect(restored.type).toBe('docker_container')
    expect(restored.data.type).toBe('docker_container')
    expect(restored.parentId).toBe(HOST_ID)
    expect(restored.extent).toBe('parent')
    expect(restored.position).toEqual(container.position)
    expect(readContainerFields(restored.data)).toEqual({ source: SOURCE, ...web })

    expect(roundTripped.edges).toHaveLength(merged.edges.length)
    const edge = roundTripped.edges.find(
      (candidate) => candidate.source === HOST_ID && candidate.target === container.id,
    )
    expect(edge).toBeDefined()
    expect(edge?.target).toBe(restored.id)
  })
})
