import type { Node } from '@xyflow/react'
import type { NodeData, NodeType } from '@/types'

/** A deployment layer the canvas can focus on. */
export type DeploymentLayer = 'all' | 'device' | 'vm' | 'container'

/** Deployment layers that describe a real device; `all` is only a view mode. */
export type DeploymentNodeLayer = Exclude<DeploymentLayer, 'all'>

/** One device in the flat, depth-first deployment tree. */
export type DeploymentRow = {
  id: string
  depth: number
  layer: DeploymentNodeLayer
  parentId?: string
}

const FURNITURE_TYPES = new Set<NodeType>(['group', 'groupRect', 'text'])

/**
 * The layer a node belongs to, or null for canvas furniture.
 *
 * Only the node type decides this. Edges never imply a layer, and a device
 * whose parent is furniture still belongs to its own layer.
 */
export function deploymentLayer(data: NodeData): DeploymentNodeLayer | null {
  const type = data.type
  if (FURNITURE_TYPES.has(type)) return null
  if (type === 'vm') return 'vm'
  if (type === 'docker_container' || type === 'lxc') return 'container'
  return 'device'
}

/**
 * The stored parent id, preferring React Flow's `parentId` and falling back to
 * the saved `data.parent_id`. Import keeps both in sync, but older or partial
 * data may only carry one.
 */
function declaredParentId(node: Node<NodeData>): string | undefined {
  if (typeof node.parentId === 'string' && node.parentId.length > 0) return node.parentId
  const saved = node.data.parent_id
  return typeof saved === 'string' && saved.length > 0 ? saved : undefined
}

/**
 * Break parent cycles so the rows still form a real tree. For every cycle the
 * earliest node in canvas order becomes the fallback root: its parent link is
 * dropped, while the rest of the chain keeps pointing at it.
 */
function breakParentCycles(
  nodes: Node<NodeData>[],
  layers: Map<string, DeploymentNodeLayer>,
  parentOf: Map<string, string>,
): void {
  const order = new Map<string, number>(nodes.map((node, index) => [node.id, index]))
  const resolved = new Set<string>()

  for (const node of nodes) {
    if (!layers.has(node.id) || resolved.has(node.id)) continue

    const path: string[] = []
    const indexInPath = new Map<string, number>()
    let current: string | undefined = node.id

    while (current && layers.has(current) && !resolved.has(current)) {
      const cycleStart = indexInPath.get(current)
      if (cycleStart !== undefined) {
        let earliest = path[cycleStart]
        for (const id of path.slice(cycleStart)) {
          if ((order.get(id) ?? 0) < (order.get(earliest) ?? 0)) earliest = id
        }
        parentOf.delete(earliest)
        break
      }
      indexInPath.set(current, path.length)
      path.push(current)
      current = parentOf.get(current)
    }

    for (const id of path) resolved.add(id)
  }
}

/**
 * Flat deployment tree in current canvas order.
 *
 * Devices are emitted parent-first and children are visited depth-first in the
 * order their rows appear in `nodes`. Furniture never appears as a row and a
 * furniture parent is ignored, so a device dropped into a group is a root of
 * the deployment tree. Missing/self parents are roots too. A malformed cycle
 * has no natural parent, so its earliest node in canvas order becomes the
 * fallback root and every device is still emitted exactly once.
 */
export function deploymentRows(nodes: Node<NodeData>[]): DeploymentRow[] {
  const layers = new Map<string, DeploymentNodeLayer>()
  for (const node of nodes) {
    const layer = deploymentLayer(node.data)
    if (layer !== null) layers.set(node.id, layer)
  }

  // Only a real device can be a deployment parent. Groups, texts, missing ids
  // and self references are ignored rather than shown as broken relationships.
  const parentOf = new Map<string, string>()
  for (const node of nodes) {
    if (!layers.has(node.id)) continue
    const parentId = declaredParentId(node)
    if (!parentId || parentId === node.id || !layers.has(parentId)) continue
    parentOf.set(node.id, parentId)
  }
  breakParentCycles(nodes, layers, parentOf)

  const children = new Map<string, string[]>()
  for (const node of nodes) {
    if (!layers.has(node.id)) continue
    const parentId = parentOf.get(node.id)
    if (!parentId) continue
    const siblings = children.get(parentId)
    if (siblings) siblings.push(node.id)
    else children.set(parentId, [node.id])
  }

  const rows: DeploymentRow[] = []
  const seen = new Set<string>()

  const visit = (id: string, depth: number): void => {
    if (seen.has(id)) return
    seen.add(id)
    const layer = layers.get(id)
    if (!layer) return
    const parentId = parentOf.get(id)
    rows.push({
      id,
      depth,
      layer,
      ...(parentId ? { parentId } : {}),
    })
    for (const childId of children.get(id) ?? []) visit(childId, depth + 1)
  }

  // Normal roots keep the canvas order; every ordinary tree is emitted here.
  for (const node of nodes) {
    if (layers.has(node.id) && !parentOf.has(node.id)) visit(node.id, 0)
  }

  // Cycles (and anything only reachable through one) have no root. Emit the
  // remaining components from their first node in canvas order, without loops.
  for (const node of nodes) {
    if (layers.has(node.id) && !seen.has(node.id)) visit(node.id, 0)
  }

  return rows
}

/**
 * Resolve one layer against a canvas snapshot.
 *
 * `matches` holds the devices drawn by that layer. `visible` adds every
 * ancestor needed to keep their context — including group/groupRect/text
 * ancestors — while unrelated nodes stay hidden. `all` is the untouched view:
 * every original element is both a match and visible.
 */
export function layerVisibility(
  nodes: Node<NodeData>[],
  layer: DeploymentLayer,
): { matches: Set<string>; visible: Set<string> } {
  const matches = new Set<string>()
  const visible = new Set<string>()

  if (layer === 'all') {
    for (const node of nodes) {
      matches.add(node.id)
      visible.add(node.id)
    }
    return { matches, visible }
  }

  const byId = new Map(nodes.map((node) => [node.id, node]))
  for (const node of nodes) {
    if (deploymentLayer(node.data) !== layer) continue
    matches.add(node.id)
    visible.add(node.id)
  }

  // Walk the stored parent chain, including furniture ancestors, with a guard
  // against malformed cycles or a parent that is no longer on the canvas.
  for (const id of matches) {
    const walked = new Set<string>([id])
    let current = byId.get(id)
    while (current) {
      const parentId = declaredParentId(current)
      if (!parentId || walked.has(parentId)) break
      const parent = byId.get(parentId)
      if (!parent) break
      walked.add(parentId)
      visible.add(parentId)
      current = parent
    }
  }

  return { matches, visible }
}
