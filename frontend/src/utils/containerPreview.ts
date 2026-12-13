import type { Node } from '@xyflow/react'
import type { NodeData } from '@/types'
import type { ContainerManifest, ManifestItem } from './containerManifest'
import { readContainerFields } from './containerFields'

export type PreviewKind = 'add' | 'update' | 'same' | 'conflict'
export type PreviewReason =
  | 'new'
  | 'changed'
  | 'same'
  | 'duplicate'
  | 'ambiguous'
  | 'identity'
  | 'name'
  | 'host'

export interface PreviewRow {
  item: ManifestItem
  kind: PreviewKind
  reason: PreviewReason
  nodeId?: string
}

type ContainerFields = Partial<ManifestItem> & { source?: string }

interface HostContainer {
  node: Node<NodeData>
  fields: ContainerFields
  /** The name a person sees, used for collision checks. */
  label: string
}

function nodeType(node: Node<NodeData>): string | undefined {
  return node.data.type ?? node.type
}

function sameText(a: string | undefined, b: string | undefined): boolean {
  return (a ?? '') === (b ?? '')
}

function samePorts(a: string[] | undefined, b: string[] | undefined): boolean {
  const left = a ?? []
  const right = b ?? []
  return left.length === right.length && left.every((port, index) => port === right[index])
}

/** Only fields this import owns are compared; user layout and edits stay out. */
function unchanged(fields: ContainerFields, item: ManifestItem): boolean {
  return (
    sameText(fields.name, item.name) &&
    sameText(fields.image, item.image) &&
    sameText(fields.state, item.state) &&
    samePorts(fields.ports, item.ports) &&
    sameText(fields.composeProject, item.composeProject) &&
    sameText(fields.composeService, item.composeService)
  )
}

function namedAs(container: HostContainer, name: string): boolean {
  return container.label === name || container.fields.name === name
}

/**
 * Dry-run an offline container manifest against one existing Docker host.
 *
 * Matching uses the host node, the manifest source and the container ID. A
 * rebuilt container keeps its name but changes ID, so it is reported as an
 * identity conflict instead of being rebound. Compose project/service pairs
 * are never identity on their own — replicas share them — so they only add a
 * conservative identity warning.
 */
export function previewContainers(
  manifest: ContainerManifest,
  hostId: string,
  nodes: Node<NodeData>[],
): PreviewRow[] {
  const items = manifest.containers
  if (!items.length) return []

  const host = nodes.find((node) => node.id === hostId && nodeType(node) === 'docker_host')
  if (!host) return items.map((item) => ({ item, kind: 'conflict', reason: 'host' }))

  const containers: HostContainer[] = nodes
    .filter(
      (node) =>
        nodeType(node) === 'docker_container' &&
        (node.parentId ?? node.data.parent_id) === hostId,
    )
    .map((node) => {
      const fields = readContainerFields(node.data)
      return {
        node,
        fields,
        label: node.data.label,
      }
    })

  const idCounts = new Map<string, number>()
  const nameCounts = new Map<string, number>()
  for (const item of items) {
    idCounts.set(item.id, (idCounts.get(item.id) ?? 0) + 1)
    nameCounts.set(item.name, (nameCounts.get(item.name) ?? 0) + 1)
  }

  return items.map((item) => {
    const duplicate =
      (idCounts.get(item.id) ?? 0) > 1 || (nameCounts.get(item.name) ?? 0) > 1
    if (duplicate) return { item, kind: 'conflict', reason: 'duplicate' }

    const matched = containers.filter(
      (container) =>
        container.fields.source === manifest.source && container.fields.id === item.id,
    )
    if (matched.length > 1) return { item, kind: 'conflict', reason: 'ambiguous' }

    if (matched.length === 1) {
      const match = matched[0]
      // A new manifest name must not silently merge into another node's name.
      const clash = containers.find(
        (container) => container !== match && namedAs(container, item.name),
      )
      if (clash) return { item, kind: 'conflict', reason: 'name', nodeId: clash.node.id }

      const kind = unchanged(match.fields, item) ? 'same' : 'update'
      return {
        item,
        kind,
        reason: kind === 'same' ? 'same' : 'changed',
        nodeId: match.node.id,
      }
    }

    // Same source and name but a different ID: the container was rebuilt. We
    // cannot prove it is the same workload, so do not rebind it automatically.
    const recreated = containers.find(
      (container) =>
        container.fields.source === manifest.source && namedAs(container, item.name),
    )
    if (recreated) {
      return { item, kind: 'conflict', reason: 'identity', nodeId: recreated.node.id }
    }

    // Compose project/service is shared by replicas, never enough to identify
    // one instance. An explicit warning is safer than adopting the wrong node.
    const composeMatch =
      item.composeProject && item.composeService
        ? containers.find(
            (container) =>
              container.fields.source === manifest.source &&
              container.fields.composeProject === item.composeProject &&
              container.fields.composeService === item.composeService,
          )
        : undefined
    if (composeMatch) {
      return { item, kind: 'conflict', reason: 'identity', nodeId: composeMatch.node.id }
    }

    // Any other same-name node on this host — manual or from another source —
    // would be duplicated by adding the item, so block it.
    const sameName = containers.find((container) => namedAs(container, item.name))
    if (sameName) {
      return { item, kind: 'conflict', reason: 'name', nodeId: sameName.node.id }
    }

    return { item, kind: 'add', reason: 'new' }
  })
}
