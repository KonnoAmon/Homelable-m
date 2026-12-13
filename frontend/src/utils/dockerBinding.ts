import type { Node } from '@xyflow/react'
import type { NodeData } from '@/types'

/**
 * The backend's `DOCKER_SOURCES` key rule: one ASCII letter/digit, then up to
 * 63 letters, digits, `_`, `-` or `.`. A binding that does not match this can
 * never name a configured source, so it is treated as absent.
 */
const SOURCE_KEY_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/

function isDockerHost(node: Node<NodeData>): boolean {
  return (node.data.type ?? node.type) === 'docker_host'
}

/** The raw stored value, without validation (invalid values are cleared on write). */
function storedSource(data: NodeData): string {
  const source = data.custom_colors?.docker_source
  return typeof source === 'string' ? source : ''
}

/**
 * The configured Docker source key bound to this node, or `''` when there is no
 * usable binding. Only the configured source name is returned — no URL or
 * credential is stored on the canvas.
 */
export function dockerSourceFor(data: NodeData): string {
  const source = storedSource(data)
  return SOURCE_KEY_RE.test(source) ? source : ''
}

/**
 * Bind (or unbind, with `''`) one Docker host's source key without touching
 * anything else. The node's position, facts and every other `custom_colors`
 * entry are preserved, and the input array/nodes are never mutated. An unknown
 * host, a non-Docker node, an invalid key or an unchanged binding returns the
 * original array so callers can skip a needless save or undo entry.
 */
export function withDockerSource(
  nodes: Node<NodeData>[],
  hostId: string,
  source: string,
): Node<NodeData>[] {
  // Reject a malformed key rather than persisting something the backend cannot
  // resolve. An empty string is the explicit unbind request.
  if (source !== '' && !SOURCE_KEY_RE.test(source)) return nodes

  const index = nodes.findIndex((node) => node.id === hostId && isDockerHost(node))
  if (index === -1) return nodes

  const node = nodes[index]
  if (storedSource(node.data) === source) return nodes

  const data: NodeData = { ...node.data }
  if (source === '') {
    const custom = { ...(data.custom_colors ?? {}) }
    delete custom.docker_source
    if (Object.keys(custom).length > 0) data.custom_colors = custom
    else delete data.custom_colors
  } else {
    data.custom_colors = { ...data.custom_colors, docker_source: source }
  }

  const next = [...nodes]
  next[index] = { ...node, data }
  return next
}
