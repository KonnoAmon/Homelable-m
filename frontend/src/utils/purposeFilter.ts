import type { Edge, Node } from '@xyflow/react'
import type { EdgeData, NodeData } from '@/types'
import { environmentValue } from './deviceEnvironment'

/** One deployment purpose present on the canvas, with the devices using it. */
export interface PurposeOption {
  value: string
  count: number
}

/** A purpose filter resolved against one canvas snapshot. */
export interface PurposeFilter {
  purpose: string
  /** Devices whose own purpose matches. These stay fully opaque. */
  matching: Set<string>
  /**
   * Matching devices plus the context that must not disappear with them: their
   * parent path (zone, host…) and the containers of every retained host. These
   * stay readable, at a lower emphasis than the matches.
   */
  retained: Set<string>
}

/** Context (ancestor path / host containers) — readable, but not highlighted. */
export const PURPOSE_CONTEXT_OPACITY = 0.55
/** Unrelated node. Matches the existing hover-highlight dim level. */
export const PURPOSE_DIMMED_NODE_OPACITY = 0.12
/** Unrelated edge. Matches the existing hover-highlight dim level. */
export const PURPOSE_DIMMED_EDGE_OPACITY = 0.08

/** Canvas furniture draws no device and can never carry a deployment purpose. */
export function isCanvasFurnitureNode(node: Pick<Node<NodeData>, 'data'>): boolean {
  const type = node.data.type
  return type === 'group' || type === 'groupRect' || type === 'text'
}

/** The trimmed deployment purpose stored as a hidden environment property. */
export function purposeOfNode(data: NodeData): string {
  return environmentValue(data, 'purpose').trim()
}

/**
 * Purposes present on the canvas and how many devices use each.
 *
 * Furniture and blank facts are skipped. The busiest purpose comes first so the
 * small select keeps the most useful entries at the top; equal counts keep
 * their first-seen order.
 */
export function buildPurposeOptions(nodes: Node<NodeData>[]): PurposeOption[] {
  const counts = new Map<string, number>()
  for (const node of nodes) {
    if (isCanvasFurnitureNode(node)) continue
    const purpose = purposeOfNode(node.data)
    if (!purpose) continue
    counts.set(purpose, (counts.get(purpose) ?? 0) + 1)
  }
  return [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count)
}

function childrenByParent(nodes: Node<NodeData>[]): Map<string, string[]> {
  const children = new Map<string, string[]>()
  for (const node of nodes) {
    if (!node.parentId) continue
    const list = children.get(node.parentId)
    if (list) list.push(node.id)
    else children.set(node.parentId, [node.id])
  }
  return children
}

/**
 * Resolve one purpose against the canvas graph without touching the store.
 *
 * A match keeps its parent chain visible, and every retained container host
 * keeps its children — so filtering a guest still shows its host box intact,
 * and filtering a host still shows the containers it deploys.
 */
export function computePurposeFilter(nodes: Node<NodeData>[], purpose: string): PurposeFilter {
  const wanted = purpose.trim()
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const matching = new Set<string>()
  if (wanted) {
    for (const node of nodes) {
      if (isCanvasFurnitureNode(node)) continue
      if (purposeOfNode(node.data) === wanted) matching.add(node.id)
    }
  }

  const retained = new Set(matching)
  // Parent path first, with a guard against malformed cycles.
  for (const id of matching) {
    const walked = new Set<string>([id])
    let parentId = byId.get(id)?.parentId
    while (parentId && !walked.has(parentId)) {
      walked.add(parentId)
      retained.add(parentId)
      parentId = byId.get(parentId)?.parentId
    }
  }

  // A retained host keeps the containers it owns. Walking the retained set as
  // a queue also covers nested hosts (Proxmox → Docker host → containers).
  const children = childrenByParent(nodes)
  const queue = [...retained]
  const visited = new Set<string>()
  while (queue.length > 0) {
    const id = queue.shift()!
    if (visited.has(id)) continue
    visited.add(id)
    if (byId.get(id)?.data.container_mode !== true) continue
    for (const childId of children.get(id) ?? []) {
      if (!retained.has(childId)) retained.add(childId)
      queue.push(childId)
    }
  }

  return { purpose: wanted, matching, retained }
}

/**
 * Whether an edge belongs to the focused part of the graph.
 *
 * An edge is relevant when it touches a matching device (its uplink still
 * explains where the device sits) or when both endpoints survive as context.
 * Everything else fades with its endpoints.
 */
export function isPurposeEdgeRelevant(
  edge: Pick<Edge<EdgeData>, 'source' | 'target'>,
  filter: PurposeFilter,
): boolean {
  if (filter.matching.has(edge.source) || filter.matching.has(edge.target)) return true
  return filter.retained.has(edge.source) && filter.retained.has(edge.target)
}
