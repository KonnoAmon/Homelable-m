import type { Node } from '@xyflow/react'
import type { NodeData } from '@/types'
import { environmentValue, isEnvironmentProperty, selectedEnvironmentFields } from './deviceEnvironment'
import { CONTAINER_LAYOUT as grid } from './proxmoxContainerLayout'

type Device = Node<NodeData>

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

/** Place only newly imported Docker children. Never rearrange saved siblings. */
export function placeDockerChildren(existing: Device[], incoming: Device[]): Device[] {
  const additions = new Map<string, Device[]>()
  for (const node of incoming) {
    if (node.data.type !== 'docker_container' || !node.parentId) continue
    const children = additions.get(node.parentId) ?? []
    children.push(node)
    additions.set(node.parentId, children)
  }

  const nodes = [...existing, ...incoming]
  if (!additions.size) return nodes
  // Existing children may have been dragged freely, so append below them.
  const nextRow = new Map<string, number>()
  for (const child of existing) {
    if (!child.parentId || !additions.has(child.parentId)) continue
    const height = child.height ?? child.measured?.height ?? cardHeight(child)
    const bottom = child.position.y + height + grid.gapY
    nextRow.set(child.parentId, Math.max(nextRow.get(child.parentId) ?? 0, bottom))
  }
  const replacements = new Map<string, Device>()
  for (const host of nodes) {
    const children = additions.get(host.id)
    if (!children || host.data.type !== 'docker_host') continue
    const cols = Math.min(grid.maxCols, children.length)
    const rowHeight = Math.max(...children.map(cardHeight))
    const top = Math.max(cardHeight(host) + grid.gapY, nextRow.get(host.id) ?? 0)
    const rows = Math.ceil(children.length / cols)
    const width = grid.padX * 2 + cols * grid.childWidth + (cols - 1) * grid.gapX
    const height = top + rows * rowHeight + (rows - 1) * grid.gapY + grid.padBottom
    replacements.set(host.id, {
      ...host,
      data: { ...host.data, container_mode: true },
      width: Math.max(host.width ?? host.measured?.width ?? 0, grid.minHostWidth, width),
      height: Math.max(host.height ?? host.measured?.height ?? 0, grid.minHostHeight, height),
    })
    children.forEach((child, index) => {
      replacements.set(child.id, {
        ...child,
        width: grid.childWidth,
        position: {
          x: grid.padX + (index % cols) * (grid.childWidth + grid.gapX),
          y: top + Math.floor(index / cols) * (rowHeight + grid.gapY),
        },
      })
    })
  }
  return nodes.map((node) => replacements.get(node.id) ?? node)
}
