import type { Edge, Node } from '@xyflow/react'
import type { EdgeData, NodeData } from '@/types'
import type { ContainerManifest, ManifestItem } from './containerManifest'
import { previewContainers } from './containerPreview'
import { readContainerFields, writeContainerFields } from './containerFields'
import { placeDockerChildren } from './importDockerHosts'
import { generateUUID } from './uuid'

type CanvasNode = Node<NodeData>
type CanvasEdge = Edge<EdgeData>

interface MergeResult {
  nodes: CanvasNode[]
  edges: CanvasEdge[]
  added: number
  updated: number
}

function newContainer(hostId: string, source: string, item: ManifestItem): CanvasNode {
  const data: NodeData = {
    label: item.name,
    type: 'docker_container',
    status: 'unknown',
    check_method: 'none',
    services: [],
    parent_id: hostId,
    properties: [],
  }
  // One write gives the node both its identity and the rows shown on its card.
  data.properties = writeContainerFields(data, source, item)

  return {
    id: generateUUID(),
    type: 'docker_container',
    position: { x: 0, y: 0 },
    parentId: hostId,
    extent: 'parent',
    data,
  }
}

/**
 * Keep a name the user chose by hand, but follow the manifest while the label
 * still equals the managed name written by the previous import.
 */
function nextLabel(node: CanvasNode, item: ManifestItem): string {
  const previous = readContainerFields(node.data).name
  return previous !== undefined && node.data.label === previous ? item.name : node.data.label
}

function virtualEdge(hostId: string, childId: string): CanvasEdge {
  return {
    id: generateUUID(),
    source: hostId,
    target: childId,
    sourceHandle: 'bottom',
    targetHandle: 'top-t',
    type: 'virtual',
    data: { type: 'virtual' },
  }
}

/**
 * Apply an offline container manifest to one existing Docker host.
 *
 * The preview is the authority: a conflict anywhere blocks the whole batch,
 * and a manifest that only repeats what the canvas already holds is a no-op
 * returning the original arrays. Existing nodes keep their layout, edges,
 * inventory ids and custom properties; only the managed rows and an automatic
 * label follow the manifest. New cards are appended below the host's current
 * children by the shared placement helper, which never moves old nodes.
 */
export function mergeContainers(
  manifest: ContainerManifest,
  hostId: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): MergeResult {
  const rows = previewContainers(manifest, hostId, nodes)
  const unchanged = { nodes, edges, added: 0, updated: 0 }

  if (rows.length === 0) return unchanged
  if (rows.some((row) => row.kind === 'conflict')) return unchanged

  const updates = rows.filter((row) => row.kind === 'update' && row.nodeId)
  const additions = rows.filter((row) => row.kind === 'add')
  if (updates.length === 0 && additions.length === 0) return unchanged

  const replacement = new Map<string, CanvasNode>()
  for (const row of updates) {
    const node = nodes.find((candidate) => candidate.id === row.nodeId)
    if (!node) continue
    replacement.set(node.id, {
      ...node,
      data: {
        ...node.data,
        label: nextLabel(node, row.item),
        properties: writeContainerFields(node.data, manifest.source, row.item),
      },
    })
  }

  const updatedExisting = nodes.map((node) => replacement.get(node.id) ?? node)
  const incoming = additions.map((row) => newContainer(hostId, manifest.source, row.item))
  const mergedNodes = incoming.length
    ? placeDockerChildren(updatedExisting, incoming)
    : updatedExisting

  const mergedEdges = incoming.length
    ? [...edges, ...incoming.map((node) => virtualEdge(hostId, node.id))]
    : edges

  return {
    nodes: mergedNodes,
    edges: mergedEdges,
    added: incoming.length,
    updated: replacement.size,
  }
}
