import yaml from 'js-yaml'
import type { Node, Edge } from '@xyflow/react'
import type { NodeData, EdgeData, NodeProperty } from '@/types'
import type { YamlNode, YamlNodeConnection } from '@/types/yaml'
import { isEnvironmentField } from '@/utils/deviceEnvironment'
import { generateUUID } from '@/utils/uuid'
import { applyDagreLayout } from '@/utils/layout'
import { placeDockerChildren } from '@/utils/importDockerHosts'
import { migrateClusterHandles } from '@/utils/canvasSerializer'
import { normalizePortLabels } from '@/utils/handleUtils'
import { getAppPrompts } from '@/i18n/appPrompts'

/**
 * Hardware specs as canvas properties.
 *
 * A node draws its `properties`, never the `cpu_*` / `ram_gb` / `disk_gb`
 * fields — those are inventory data, kept for the YAML round trip and the
 * Proxmox import. An import that only filled them produced specs that showed
 * until the first save and then silently vanished, so it mints the same four
 * properties the 3.x migration and the Proxmox import already create.
 */
function hardwareProperties(yn: YamlNode): NodeProperty[] {
  const props: NodeProperty[] = []
  if (yn.cpuModel) props.push({ key: 'CPU Model', value: String(yn.cpuModel), icon: 'Cpu', visible: true })
  if (yn.cpuCore) props.push({ key: 'CPU Cores', value: String(yn.cpuCore), icon: 'Cpu', visible: true })
  if (yn.ram) props.push({ key: 'RAM', value: `${yn.ram} GB`, icon: 'MemoryStick', visible: true })
  if (yn.disk) props.push({ key: 'Disk', value: `${yn.disk} GB`, icon: 'HardDrive', visible: true })
  return props
}

/**
 * The file's own `properties` list (#608), minus entries with no usable key.
 * `undefined` when the entry has no such list — a legacy export, which falls
 * back to minting the hardware specs.
 */
function yamlProperties(raw: unknown): NodeProperty[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const props: NodeProperty[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const p = entry as Record<string, unknown>
    if (typeof p.key !== 'string' || !p.key.trim()) continue
    props.push({
      key: p.key,
      value: typeof p.value === 'string' ? p.value : String(p.value ?? ''),
      icon: typeof p.icon === 'string' && p.icon ? p.icon : null,
      visible: p.visible !== false,
    })
  }
  return props
}

type NodeStyle = NonNullable<NodeData['custom_colors']>

/**
 * The type each scalar `nodeStyle` key must have; anything else is dropped.
 * `environment_fields` is an ordered list of known field names, checked below.
 */
const STYLE_KEY_TYPES: Record<string, 'string' | 'number' | 'boolean'> = {
  border: 'string',
  background: 'string',
  icon: 'string',
  show_services: 'boolean',
  text_color: 'string',
  text_position: 'string',
  font: 'string',
  border_style: 'string',
  border_width: 'number',
  label_position: 'string',
  text_size: 'number',
  z_order: 'number',
  show_border: 'boolean',
}

/**
 * The file's `nodeStyle`, keeping only the known appearance keys with a value
 * of the right type — a hand-edited file must not smuggle arbitrary data into
 * `custom_colors`. `undefined` when nothing usable is left.
 */
function yamlNodeStyle(raw: unknown): NodeStyle | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const style: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (key === 'environment_fields') {
      // Older files have no such key. A file that carries a malformed list
      // keeps only the known names, in order, so bad values cannot leak into
      // the node while valid selections still round-trip.
      if (!Array.isArray(value)) continue
      const fields = [...new Set(value.filter(isEnvironmentField))]
      if (fields.length > 0) style[key] = fields
      continue
    }
    if (!Object.hasOwn(STYLE_KEY_TYPES, key)) continue
    const expected = STYLE_KEY_TYPES[key]
    if (typeof value !== expected) continue
    if (expected === 'number' && !Number.isFinite(value)) continue
    style[key] = value
  }
  return Object.keys(style).length > 0 ? (style as NodeStyle) : undefined
}

// Space kept between the existing canvas and the imported block. The imported
// nodes get their own layout pass, so this is the only thing placing them apart.
const IMPORT_GAP = 80

// A node with no explicit or measured size still needs a footprint for the
// right-edge calculation; 180 is the plain node card used by the layout pass.
const FALLBACK_NODE_WIDTH = 180

/** The X of a node in canvas coordinates (child positions are parent-relative). */
function absoluteX(node: Node<NodeData>, byId: Map<string, Node<NodeData>>): number {
  let x = node.position.x
  let current = node
  const seen = new Set<string>()
  while (current.parentId && !seen.has(current.parentId)) {
    const parent = byId.get(current.parentId)
    if (!parent) break
    seen.add(current.parentId)
    x += parent.position.x
    current = parent
  }
  return x
}

/**
 * The right edge of everything already on the canvas. Uses absolute positions so
 * a negative offset or a nested child is treated as part of the drawing, and the
 * measured/explicit width when the browser has one.
 */
function rightmostEdge(nodes: Node<NodeData>[]): number | null {
  if (nodes.length === 0) return null
  const byId = new Map(nodes.map((n) => [n.id, n]))
  let right = -Infinity
  for (const node of nodes) {
    const width = node.width ?? node.measured?.width ?? FALLBACK_NODE_WIDTH
    right = Math.max(right, absoluteX(node, byId) + width)
  }
  return Number.isFinite(right) ? right : null
}

/**
 * Parse a YAML string and merge the resulting nodes/edges into the existing canvas.
 * - Nodes with the same label as an existing node are skipped (no duplicates).
 * - An all-duplicate import returns the canvas untouched.
 * - Only the imported top-level nodes are laid out, then shifted to the right of
 *   the existing drawing. Child positions stay relative to the parent.
 */
export function parseYamlToCanvas(
  yamlString: string,
  existingNodes: Node<NodeData>[],
  existingEdges: Edge<EdgeData>[],
): { nodes: Node<NodeData>[]; edges: Edge<EdgeData>[]; imported: number } {
  const raw = yaml.load(yamlString)

  if (!Array.isArray(raw)) {
    throw new Error(getAppPrompts().yamlMustBeList)
  }

  const entries = raw as unknown[]

  // Build lookup: label → existing node id (existing canvas + nodes being added)
  const labelToId = new Map<string, string>()
  for (const n of existingNodes) {
    labelToId.set(n.data.label, n.id)
  }

  // First pass: validate and create nodes (without positions — dagre will assign them)
  const newNodes: Node<NodeData>[] = []
  const yamlNodes: YamlNode[] = []

  for (const entry of entries) {
    const entryRecord = entry as Record<string, unknown>

    if (!entryRecord.nodeType || typeof entryRecord.nodeType !== 'string') {
      throw new Error(getAppPrompts().yamlEntryNodeType)
    }
    if (!entryRecord.label || typeof entryRecord.label !== 'string') {
      throw new Error(getAppPrompts().yamlEntryLabel)
    }

    const yn = entryRecord as unknown as YamlNode

    // Skip if a node with this label already exists on the canvas
    if (labelToId.has(yn.label)) {
      console.warn(`[importYaml] Skipping duplicate label: "${yn.label}"`)
      continue
    }

    const id = generateUUID()
    labelToId.set(yn.label, id)

    // A file that carries `properties` already holds the hardware rows (the
    // node drew them from there), so minting them again would duplicate them.
    const properties = yamlProperties(yn.properties) ?? hardwareProperties(yn)
    const nodeStyle = yamlNodeStyle(yn.nodeStyle)
    // The per-point labels, minus any entry the file mangled (#495).
    const portLabels = normalizePortLabels(yn.portLabels)

    const data: NodeData = {
      label: yn.label,
      type: yn.nodeType,
      status: 'unknown',
      services: [],
      ...(yn.hostname ? { hostname: yn.hostname } : {}),
      // Old files have no `os`; a hand-edited non-string is ignored rather than
      // cast into the node's inventory fields.
      ...(typeof yn.os === 'string' ? { os: yn.os } : {}),
      ...(yn.ipAddress ? { ip: yn.ipAddress } : {}),
      ...(yn.checkMethod ? { check_method: yn.checkMethod } : {}),
      ...(yn.checkTarget ? { check_target: yn.checkTarget } : {}),
      ...(yn.notes ? { notes: yn.notes } : {}),
      ...(yn.nodeIcon ? { custom_icon: yn.nodeIcon } : {}),
      ...(yn.cpuModel ? { cpu_model: yn.cpuModel } : {}),
      ...(yn.cpuCore ? { cpu_count: yn.cpuCore } : {}),
      ...(yn.ram ? { ram_gb: yn.ram } : {}),
      ...(yn.disk ? { disk_gb: yn.disk } : {}),
      // Kept as structured fields for the export round trip; drawn through the
      // properties above.
      ...(properties.length > 0 ? { properties } : {}),
      ...(nodeStyle ? { custom_colors: nodeStyle } : {}),
      // Restore custom connection-point counts so the edges below attach to the
      // slots they were exported on instead of collapsing onto slot 0.
      // A count of 0 is meaningful (side with no connection point), so test for
      // a number rather than truthiness.
      ...(typeof yn.topHandles === 'number' ? { top_handles: yn.topHandles } : {}),
      ...(typeof yn.bottomHandles === 'number' ? { bottom_handles: yn.bottomHandles } : {}),
      ...(typeof yn.leftHandles === 'number' ? { left_handles: yn.leftHandles } : {}),
      ...(typeof yn.rightHandles === 'number' ? { right_handles: yn.rightHandles } : {}),
      // Restore the port-number toggle (issue #272).
      ...(yn.showPortNumbers ? { show_port_numbers: true } : {}),
      ...(portLabels ? { port_labels: portLabels } : {}),
    }

    newNodes.push({
      id,
      type: yn.nodeType,
      position: { x: 0, y: 0 },
      data,
    })

    yamlNodes.push(yn)
  }

  // Resolve nesting before writing it. A file can name its parents in any order
  // and even let two nodes name each other; React Flow needs an acyclic tree, so
  // drop the edge that would close a loop instead of handing it a cycle.
  const resolvedParent = new Map<string, string>()
  const labelById = new Map(newNodes.map((node) => [node.id, node.data.label]))
  for (let i = 0; i < newNodes.length; i++) {
    const node = newNodes[i]
    const yn = yamlNodes[i]
    if (!yn.parent) continue
    const parentId = labelToId.get(yn.parent.label)
    if (!parentId) {
      console.warn(`[importYaml] parent label not found: "${yn.parent.label}" — skipping relationship`)
      continue
    }
    if (parentId === node.id) {
      // Parents resolve by label, so a node naming itself — or naming a
      // duplicate label that maps back to it — would nest it inside itself
      // and freeze it on the canvas (#370).
      console.warn(`[importYaml] node "${yn.parent.label}" is its own parent — skipping relationship`)
      continue
    }
    resolvedParent.set(node.id, parentId)
  }

  const wouldCycle = (childId: string, parentId: string): boolean => {
    const seen = new Set<string>()
    let current: string | undefined = parentId
    while (current) {
      if (current === childId) return true
      // Another loop further up would also trap the import; break this edge.
      if (seen.has(current)) return true
      seen.add(current)
      current = resolvedParent.get(current)
    }
    return false
  }

  for (const [childId, parentId] of [...resolvedParent]) {
    if (!wouldCycle(childId, parentId)) continue
    resolvedParent.delete(childId)
    console.warn(
      `[importYaml] parent cycle involving "${labelById.get(childId) ?? childId}" — skipping relationship`,
    )
  }

  // Second pass: apply parent relationships (parentId / parent_id)
  const newEdges: Edge<EdgeData>[] = []
  // Track edge pairs to deduplicate (store as "sourceId|targetId")
  const edgePairs = new Set<string>(
    existingEdges.map((e) => `${e.source}|${e.target}`)
  )

  function addEdgeIfNew(
    sourceId: string,
    targetId: string,
    conn: YamlNodeConnection,
    sourceHandle = 'bottom',
    targetHandle = 'top-t',
  ) {
    const key = `${sourceId}|${targetId}`
    const reverseKey = `${targetId}|${sourceId}`
    if (edgePairs.has(key) || edgePairs.has(reverseKey)) return
    edgePairs.add(key)
    const edgeType = conn.linkType ?? 'ethernet'
    // Prefer the exported connection points; fall back to the legacy defaults for
    // YAML written before handles were persisted.
    newEdges.push({
      id: generateUUID(),
      source: sourceId,
      target: targetId,
      sourceHandle: conn.sourceHandle ?? sourceHandle,
      targetHandle: conn.targetHandle ?? targetHandle,
      type: edgeType,
      data: {
        type: edgeType,
        ...(conn.linkLabel ? { label: conn.linkLabel } : {}),
      },
    })
  }

  for (let i = 0; i < newNodes.length; i++) {
    const node = newNodes[i]
    const yn = yamlNodes[i]

    if (yn.parent) {
      const parentId = resolvedParent.get(node.id)
      if (parentId) {
        // Set React Flow parentId for nesting
        node.data = { ...node.data, parent_id: parentId }
        node.parentId = parentId
        node.extent = 'parent'
        // Also create an edge (parent bottom → child top)
        addEdgeIfNew(parentId, node.id, yn.parent, 'bottom', 'top-t')
      }
    }

    if (yn.links) {
      for (const link of yn.links) {
        const targetId = labelToId.get(link.label)
        if (!targetId) {
          console.warn(`[importYaml] links label not found: "${link.label}" — skipping`)
        } else {
          addEdgeIfNew(node.id, targetId, link, 'bottom', 'top-t')
        }
      }
    }

    if (yn.clusterR) {
      const targetId = labelToId.get(yn.clusterR.label)
      if (!targetId) {
        console.warn(`[importYaml] clusterR label not found: "${yn.clusterR.label}" — skipping`)
      } else {
        addEdgeIfNew(node.id, targetId, yn.clusterR, 'cluster-right', 'cluster-left')
      }
    }

    if (yn.clusterL) {
      const sourceId = labelToId.get(yn.clusterL.label)
      if (!sourceId) {
        console.warn(`[importYaml] clusterL label not found: "${yn.clusterL.label}" — skipping`)
      } else {
        addEdgeIfNew(sourceId, node.id, yn.clusterL, 'cluster-right', 'cluster-left')
      }
    }
  }

  // Nothing new: a repeated import must not rerun layout or otherwise move the
  // canvas the user already arranged.
  if (newNodes.length === 0) {
    return { nodes: existingNodes, edges: existingEdges, imported: 0 }
  }

  const mergedEdges = [...existingEdges, ...newEdges]

  // A container box can grow when a new child is appended. Use that updated
  // size when reserving space, without moving any existing card.
  const prepared = placeDockerChildren(existingNodes, newNodes)
  const kept = prepared.slice(0, existingNodes.length)
  const incoming = prepared.slice(existingNodes.length)
  const roots = incoming.filter((node) => !node.parentId)
  const laidOut = roots.length ? applyDagreLayout(roots, newEdges) : []
  const right = rightmostEdge(kept)
  const dx = right === null || !laidOut.length
    ? 0
    : right + IMPORT_GAP - Math.min(...laidOut.map((node) => node.position.x))
  const placed = new Map(laidOut.map((node) => [
    node.id, { ...node, position: { x: node.position.x + dx, y: node.position.y } },
  ]))
  const mergedNodes = [...kept, ...incoming.map((node) => placed.get(node.id) ?? node)]

  // Cluster links are imported on the legacy 'cluster-left/right' handles;
  // remap them to the per-side connection points (and give the side a point).
  const migrated = migrateClusterHandles(mergedNodes, mergedEdges)

  return { nodes: migrated.nodes, edges: migrated.edges, imported: newNodes.length }
}
