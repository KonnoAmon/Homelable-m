import type { Node } from '@xyflow/react'
import type { NodeData } from '@/types'
import { environmentValue, isEnvironmentProperty, selectedEnvironmentFields } from './deviceEnvironment'
import { CONTAINER_LAYOUT as grid } from './proxmoxContainerLayout'
import { CONTAINER_MODE_TYPES } from './virtualEdgeParent'

type Device = Node<NodeData>
type Size = { width: number; height: number }
type Point = { x: number; y: number }

/** Matches the fixed line height of EnvironmentSummary. */
const ENVIRONMENT_ROW_HEIGHT = 18

function hasEnvironmentRow(data: NodeData): boolean {
  return selectedEnvironmentFields(data).some((field) => environmentValue(data, field).trim() !== '')
}

// YAML has no measurements. Budget for the label, the property divider and
// each visible row in BaseNode before React Flow measures the cards.
function cardHeight(node: Device): number {
  const rows = node.data.properties?.filter((p) => p.visible && !isEnvironmentProperty(p.key)).length ?? 0
  return grid.childHeight + (rows ? 12 + rows * 20 : 0) +
    (hasEnvironmentRow(node.data) ? ENVIRONMENT_ROW_HEIGHT : 0)
}

function nodeSize(node: Device): Size {
  return {
    width: node.width ?? node.measured?.width ?? grid.childWidth,
    height: node.height ?? node.measured?.height ?? cardHeight(node),
  }
}

/** Types the store already lets behave as a box around nested guests. */
function isContainerParent(node: Device): boolean {
  return CONTAINER_MODE_TYPES.has(node.data.type)
}

interface ChildLayout {
  positions: Map<string, Point>
  width: number
  height: number
}

/**
 * Row-major child grid. Columns grow to fit the widest child in that column and
 * rows to the tallest child, so a nested VM with its own guests never overlaps
 * the container or its siblings.
 */
function layoutChildren(
  children: Device[],
  sizes: Size[],
  top: number,
  uniformRows = false,
): ChildLayout {
  const positions = new Map<string, Point>()
  if (children.length === 0) return { positions, width: 0, height: 0 }

  const cols = Math.max(1, Math.min(grid.maxCols, children.length))
  const rows = Math.ceil(children.length / cols)
  const colWidths = Array.from({ length: cols }, () => 0)
  const rowHeights = Array.from({ length: rows }, () => 0)

  children.forEach((_, index) => {
    const col = index % cols
    const row = Math.floor(index / cols)
    colWidths[col] = Math.max(colWidths[col], sizes[index].width)
    rowHeights[row] = Math.max(rowHeights[row], sizes[index].height)
  })
  // Docker siblings keep their historical uniform row height; nested guests
  // use their own row so one tall VM does not leave every other row empty.
  if (uniformRows) {
    const height = Math.max(...rowHeights)
    rowHeights.fill(height)
  }

  const offsetX = (col: number) =>
    grid.padX + colWidths.slice(0, col).reduce((sum, width) => sum + width, 0) + col * grid.gapX
  const offsetY = (row: number) =>
    top + rowHeights.slice(0, row).reduce((sum, height) => sum + height, 0) + row * grid.gapY

  children.forEach((child, index) => {
    positions.set(child.id, {
      x: offsetX(index % cols),
      y: offsetY(Math.floor(index / cols)),
    })
  })

  return {
    positions,
    width: colWidths.reduce((sum, width) => sum + width, 0) + (cols - 1) * grid.gapX,
    height: rowHeights.reduce((sum, height) => sum + height, 0) + (rows - 1) * grid.gapY,
  }
}

/** Parents must precede their children for React Flow; a cycle just ends the walk. */
function orderParentsFirst(nodes: Device[]): Device[] {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const ordered: Device[] = []
  const done = new Set<string>()
  const visiting = new Set<string>()

  const visit = (node: Device) => {
    if (done.has(node.id) || visiting.has(node.id)) return
    visiting.add(node.id)
    const parent = node.parentId ? byId.get(node.parentId) : undefined
    if (parent) visit(parent)
    visiting.delete(node.id)
    done.add(node.id)
    ordered.push(node)
  }

  nodes.forEach(visit)
  return ordered
}

/**
 * Place only newly imported nested children. Never rearrange saved siblings.
 *
 * Every supported parent (proxmox, vm, lxc, docker_host) becomes a container
 * box sized around its guests. Sizes are measured from the leaves outwards so a
 * three-level Proxmox → VM → container tree fits without covering the parent's
 * title or its other children. A parent that already exists only grows: new
 * children are appended below its saved ones and the existing positions stay.
 */
export function placeDockerChildren(existing: Device[], incoming: Device[]): Device[] {
  const all = [...existing, ...incoming]
  if (incoming.length === 0) return all

  const incomingIds = new Set(incoming.map((node) => node.id))
  const byId = new Map(all.map((node) => [node.id, node]))
  const childrenOf = new Map<string, Device[]>()

  for (const node of incoming) {
    if (!node.parentId) continue
    const parent = byId.get(node.parentId)
    if (!parent || !isContainerParent(parent)) continue
    const children = childrenOf.get(parent.id) ?? []
    children.push(node)
    childrenOf.set(parent.id, children)
  }

  if (childrenOf.size === 0) return all

  const replacements = new Map<string, Device>()
  const measured = new Map<string, Size>()
  const measuring = new Set<string>()

  function measure(nodeId: string): Size {
    const cached = measured.get(nodeId)
    if (cached) return cached

    const node = byId.get(nodeId)
    if (!node) return { width: grid.childWidth, height: grid.childHeight }
    if (measuring.has(nodeId)) {
      // A hand-written file can loop. Stop descending instead of recursing.
      const leaf = nodeSize(node)
      measured.set(nodeId, leaf)
      return leaf
    }

    measuring.add(nodeId)
    const children = incomingIds.has(nodeId) ? childrenOf.get(nodeId) ?? [] : []
    let size: Size

    if (children.length === 0) {
      size = nodeSize(node)
      if (node.data.type === 'docker_container' && node.width == null && node.measured?.width == null) {
        replacements.set(nodeId, { ...node, width: grid.childWidth })
      }
    } else {
      const childSizes = children.map((child) => measure(child.id))
      const top = cardHeight(node) + grid.gapY
      const layout = layoutChildren(
        children,
        childSizes,
        top,
        children.every((child) => child.data.type === 'docker_container'),
      )

      children.forEach((child, index) => {
        const updated = replacements.get(child.id) ?? child
        replacements.set(child.id, {
          ...updated,
          width: updated.width ?? childSizes[index].width,
          position: layout.positions.get(child.id)!,
        })
      })

      size = {
        width: Math.max(grid.minHostWidth, grid.padX * 2 + layout.width),
        height: Math.max(grid.minHostHeight, top + layout.height + grid.padBottom),
      }
      replacements.set(nodeId, {
        ...node,
        data: isContainerParent(node)
          ? { ...node.data, container_mode: true }
          : node.data,
        width: size.width,
        height: size.height,
      })
    }

    measuring.delete(nodeId)
    measured.set(nodeId, size)
    return size
  }

  // Measure new subtrees, plus the immediate new children of saved containers.
  for (const node of incoming) {
    const parent = node.parentId ? byId.get(node.parentId) : undefined
    const savedParent = parent !== undefined && !incomingIds.has(parent.id) && isContainerParent(parent)
    if (childrenOf.has(node.id) || savedParent) measure(node.id)
  }

  // Append to a saved container without moving its existing children.
  const touched = new Set<string>()
  for (const [parentId, children] of childrenOf) {
    const parent = byId.get(parentId)
    if (!parent || incomingIds.has(parentId) || !isContainerParent(parent)) continue

    const sizes = children.map((child) => measured.get(child.id) ?? nodeSize(child))
    const savedChildren = all.filter(
      (candidate) => candidate.parentId === parentId && !incomingIds.has(candidate.id),
    )
    let nextRow = 0
    let right: number = grid.padX
    for (const child of savedChildren) {
      const size = nodeSize(child)
      right = Math.max(right, child.position.x + size.width)
      nextRow = Math.max(nextRow, child.position.y + size.height + grid.gapY)
    }

    const top = Math.max(cardHeight(parent) + grid.gapY, nextRow)
    const layout = layoutChildren(
      children,
      sizes,
      top,
      children.every((child) => child.data.type === 'docker_container'),
    )
    children.forEach((child, index) => {
      const updated = replacements.get(child.id) ?? child
      replacements.set(child.id, {
        ...updated,
        width: updated.width ?? sizes[index].width,
        position: layout.positions.get(child.id)!,
      })
    })

    const base = replacements.get(parentId) ?? parent
    replacements.set(parentId, {
      ...base,
      data: { ...base.data, container_mode: true },
      width: Math.max(
        base.width ?? base.measured?.width ?? 0,
        grid.minHostWidth,
        right + grid.padX,
        grid.padX * 2 + layout.width,
      ),
      height: Math.max(
        base.height ?? base.measured?.height ?? 0,
        grid.minHostHeight,
        top + layout.height + grid.padBottom,
      ),
    })
    touched.add(parentId)
  }

  // Growing a saved host may need its own saved container ancestors to grow too.
  function ensureFits(nodeId: string, seen: Set<string>) {
    if (seen.has(nodeId)) return
    const original = byId.get(nodeId)
    if (!original || incomingIds.has(nodeId)) return
    seen.add(nodeId)

    const node = replacements.get(nodeId) ?? original
    const children = all.filter((candidate) => candidate.parentId === nodeId)
    if (children.length > 0) {
      let right = 0
      let bottom = 0
      for (const child of children) {
        const current = replacements.get(child.id) ?? child
        const size = nodeSize(current)
        right = Math.max(right, current.position.x + size.width)
        bottom = Math.max(bottom, current.position.y + size.height)
      }
      const supported = isContainerParent(node)
      const width = Math.max(
        node.width ?? node.measured?.width ?? 0,
        supported ? grid.minHostWidth : 0,
        right + grid.padX,
      )
      const height = Math.max(
        node.height ?? node.measured?.height ?? 0,
        supported ? grid.minHostHeight : 0,
        bottom + grid.padBottom,
      )
      if (width !== node.width || height !== node.height ||
          (supported && node.data.container_mode !== true)) {
        replacements.set(nodeId, {
          ...node,
          ...(supported ? { data: { ...node.data, container_mode: true } } : {}),
          width,
          height,
        })
      }
    }

    if (original.parentId) ensureFits(original.parentId, seen)
  }

  for (const parentId of touched) {
    const parent = byId.get(parentId)
    if (parent?.parentId) ensureFits(parent.parentId, new Set())
  }

  const orderedIncoming = orderParentsFirst(incoming)
  return [
    ...existing.map((node) => replacements.get(node.id) ?? node),
    ...orderedIncoming.map((node) => replacements.get(node.id) ?? node),
  ]
}
