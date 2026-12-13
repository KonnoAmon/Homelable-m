import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ReactFlow,
  Background,
  Controls,
  ControlButton,
  BackgroundVariant,
  ConnectionMode,
  SelectionMode,
  useReactFlow,
  type Node,
  type Edge,
  type Connection,
  type Viewport,
} from '@xyflow/react'
import { MousePointer2, Hand } from 'lucide-react'
import '@xyflow/react/dist/style.css'
import { useCanvasStore } from '@/stores/canvasStore'
import { useDesignStore } from '@/stores/designStore'
import { useLocale } from '@/lib/locale'
import { controlsMessages } from '@/i18n/controls'
import { deploymentCanvasMessages } from '@/i18n/deploymentCanvas'
import { useThemeStore } from '@/stores/themeStore'
import { THEMES } from '@/utils/themes'
import { computeCollapseInfo, rewireEdgesForCollapse } from '@/utils/collapseFilter'
import {
  layerVisibility,
  type DeploymentLayer,
} from '@/utils/deploymentLayers'
import {
  buildPurposeOptions,
  computePurposeFilter,
  isPurposeEdgeRelevant,
  PURPOSE_CONTEXT_OPACITY,
  PURPOSE_DIMMED_EDGE_OPACITY,
  PURPOSE_DIMMED_NODE_OPACITY,
} from '@/utils/purposeFilter'
import { nodeTypes } from './nodes/nodeTypes'
import { edgeTypes } from './edges/edgeTypes'
import { SearchBar } from './SearchBar'
import { PurposeFilter } from './PurposeFilter'
import { DeploymentNavigator } from './DeploymentNavigator'
import { AlignmentGuides } from './AlignmentGuides'
import { FloorMapLayer } from './FloorMapLayer'
import { useAlignmentGuides } from '@/hooks/useAlignmentGuides'
import { setViewportCenterProjector } from '@/utils/viewportCenter'
import { isTypingTarget } from '@/utils/keyboard'
import { readHoverHighlightSettings, subscribeHoverHighlightSettings } from '@/utils/hoverHighlightSettings'
import type { NodeData, EdgeData } from '@/types'

interface CanvasContainerProps {
  onConnect?: (connection: Connection) => void
  onEdgeDoubleClick?: (edge: Edge<EdgeData>) => void
  onNodeDoubleClick?: (node: Node<NodeData>) => void
  onNodeDragStart?: () => void
  onRequestAddToGroup?: (payload: { nodeIds: string[]; groupId: string }) => void
  onRequestAddToContainer?: (payload: { nodeIds: string[]; containerId: string }) => void
  onRequestAddToZone?: (payload: { nodeIds: string[]; zoneId: string }) => void
  onOpenInventory?: (deviceId: string) => void
}

const DEFAULT_NODE_WIDTH = 200
const DEFAULT_NODE_HEIGHT = 80

/**
 * Sum the parent chain so a nested node centres where it is actually drawn.
 * React Flow stores a child's position relative to its parent; the deployment
 * rows and search both need the absolute spot. A malformed parent cycle stops
 * at the last visited node instead of looping forever.
 */
function absoluteNodePosition(
  node: Node<NodeData>,
  nodes: Node<NodeData>[],
): { x: number; y: number } {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const walked = new Set<string>()
  let x = 0
  let y = 0
  let current: Node<NodeData> | undefined = node
  while (current && !walked.has(current.id)) {
    walked.add(current.id)
    x += current.position.x
    y += current.position.y
    current = current.parentId ? byId.get(current.parentId) : undefined
  }
  return { x, y }
}

export function CanvasContainer({ onConnect: onConnectProp, onEdgeDoubleClick, onNodeDoubleClick, onNodeDragStart, onRequestAddToGroup, onRequestAddToContainer, onRequestAddToZone, onOpenInventory }: CanvasContainerProps) {
  const locale = useLocale()
  const t = controlsMessages[locale]
  const d = deploymentCanvasMessages[locale]
  const activeDesignId = useDesignStore((s) => s.activeDesignId)
  // The selected purpose belongs to one canvas only: keep the design id next
  // to it so switching canvases falls back to "all" even if the same purpose
  // exists on the next canvas. Null means "all purposes".
  const [purposeSelection, setPurposeSelection] = useState<{ designId: string | null; value: string } | null>(null)
  // The deployment layer belongs to one canvas too. A switch clears it back to
  // "all", so the next canvas never opens on the previous one's hidden subset.
  const [layerSelection, setLayerSelection] = useState<{ designId: string | null; layer: DeploymentLayer }>({
    designId: activeDesignId,
    layer: 'all',
  })
  const layerSelectionStale = layerSelection.designId !== activeDesignId
  if (layerSelectionStale) {
    setLayerSelection({ designId: activeDesignId, layer: 'all' })
  }
  const activeLayer: DeploymentLayer = layerSelectionStale ? 'all' : layerSelection.layer
  const [locateNotice, setLocateNotice] = useState<{ designId: string | null; message: string } | null>(null)
  const [lassoMode, setLassoMode] = useState(true)
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null)
  const [hoverHighlight, setHoverHighlight] = useState(readHoverHighlightSettings)
  useEffect(() => subscribeHoverHighlightSettings(setHoverHighlight), [])
  const {
    nodes, edges,
    onNodesChange, onEdgesChange,
    setSelectedNode, snapshotHistory,
    fitViewPending, clearFitViewPending,
    savedViewport, setSavedViewport,
    copySelectedNodes, pasteNodes,
    removeNodesFromGroup,
  } = useCanvasStore()
  const { fitView, getViewport, screenToFlowPosition, getIntersectingNodes, setCenter } = useReactFlow<Node<NodeData>>()

  // Purpose focus is view-only: it never rewrites nodes, edges or history.
  const purposeOptions = useMemo(() => buildPurposeOptions(nodes), [nodes])
  // Switching canvas, or removing the last device with the selected purpose,
  // restores "all purposes". Clear our own stale state during render so the
  // selection cannot survive the condition that invalidated it.
  const purposeSelectionStale = purposeSelection !== null &&
    (purposeSelection.designId !== activeDesignId ||
      !purposeOptions.some((option) => option.value === purposeSelection.value))
  if (purposeSelectionStale) setPurposeSelection(null)
  const activePurpose = purposeSelectionStale ? null : (purposeSelection?.value ?? null)
  const purposeFilter = useMemo(
    () => activePurpose !== null ? computePurposeFilter(nodes, activePurpose) : null,
    [nodes, activePurpose],
  )

  // React Flow reads defaultViewport once, on mount. Leaving the canvas
  // (Documentation) unmounts it, so hold the stored pan/zoom as it was at first
  // render: later saves must not feed back into the prop.
  const [initialViewport] = useState(savedViewport)

  // Track the last cursor position over the canvas so paste lands under it.
  const cursorRef = useRef<{ x: number; y: number } | null>(null)
  const onMouseMove = useCallback((e: React.MouseEvent) => {
    cursorRef.current = { x: e.clientX, y: e.clientY }
  }, [])

  // Expose the visible-canvas centre (in flow coords) to add-node handlers that
  // live outside ReactFlowProvider, so new nodes land where the user is looking.
  const wrapperRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    setViewportCenterProjector(() => {
      const rect = wrapperRef.current?.getBoundingClientRect()
      const screen = rect
        ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
        : { x: window.innerWidth / 2, y: window.innerHeight / 2 }
      return screenToFlowPosition(screen)
    })
    return () => setViewportCenterProjector(null)
  }, [screenToFlowPosition])

  // Copy / paste shortcuts. Registered here (inside ReactFlowProvider) so paste
  // can project the cursor / viewport center into flow coordinates.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      if (isTypingTarget(e)) return
      if (e.key === 'c') {
        copySelectedNodes()
      } else if (e.key === 'v') {
        const screen = cursorRef.current ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 }
        pasteNodes(screenToFlowPosition(screen))
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [copySelectedNodes, pasteNodes, screenToFlowPosition])

  // Fit view after canvas loads (fitViewPending is set by loadCanvas)
  useEffect(() => {
    if (!fitViewPending || nodes.length === 0) return
    const id = setTimeout(() => {
      void fitView({ padding: 0.12, duration: 350 }).then(() => {
        // Where the fit landed is the viewport to come back to.
        setSavedViewport(getViewport())
      })
      clearFitViewPending()
    }, 50)
    return () => clearTimeout(id)
  }, [fitViewPending, nodes.length, fitView, getViewport, setSavedViewport, clearFitViewPending])

  const activeTheme = useThemeStore((s) => s.activeTheme)
  const theme = THEMES[activeTheme]

  // Filter nodes and edges based on collapsed state (memoized — O(n)).
  const collapseInfo = useMemo(() => computeCollapseInfo(nodes), [nodes])
  // Layer visibility is derived from the stored nodes only: it never rewrites
  // nodes, edges, coordinates or collapse state. "all" keeps the old view.
  const layerInfo = useMemo(
    () => activeLayer === 'all' ? null : layerVisibility(nodes, activeLayer),
    [nodes, activeLayer],
  )
  const visibleNodes = useMemo(
    () => nodes.filter((n) =>
      collapseInfo.visibleIds.has(n.id) &&
      (!layerInfo || layerInfo.visible.has(n.id)),
    ),
    [nodes, collapseInfo, layerInfo],
  )
  const visibleEdges = useMemo(() => {
    const collapsed = rewireEdgesForCollapse(edges, nodes, collapseInfo.visibleIds, collapseInfo.hiddenBy)
    if (!layerInfo) return collapsed
    // A layer can hide an endpoint the collapse pass kept (or rewired). Drop
    // those edges instead of leaving a line dangling off the visible canvas.
    const visibleIds = new Set(visibleNodes.map((n) => n.id))
    return collapsed.filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
  }, [edges, nodes, collapseInfo, layerInfo, visibleNodes])

  // Hover highlight: dim nodes and edges not connected to the hovered node.
  const hoveredConnected = useMemo(() => {
    if (!hoverHighlight.enabled || !hoveredNodeId) return null
    const nodeIds = new Set<string>([hoveredNodeId])
    const edgeIds = new Set<string>()
    for (const e of visibleEdges) {
      if (e.source === hoveredNodeId || e.target === hoveredNodeId) {
        edgeIds.add(e.id)
        nodeIds.add(e.source)
        nodeIds.add(e.target)
      }
    }
    // A lit device container (Proxmox host, Docker host…) keeps what it holds
    // lit, all the way down. Zones and groups don't: lighting one linked to the
    // hovered node would light every member inside it.
    const children = new Map<string, string[]>()
    const furniture = new Set<string>()
    for (const n of visibleNodes) {
      if (n.data.type === 'groupRect' || n.data.type === 'group') furniture.add(n.id)
      if (n.parentId) children.set(n.parentId, [...(children.get(n.parentId) ?? []), n.id])
    }
    const queue = [...nodeIds].filter((id) => !furniture.has(id))
    while (queue.length > 0) {
      for (const child of children.get(queue.pop()!) ?? []) {
        if (nodeIds.has(child)) continue
        nodeIds.add(child)
        if (!furniture.has(child)) queue.push(child)
      }
    }
    return { nodeIds, edgeIds }
  }, [hoverHighlight.enabled, hoveredNodeId, visibleEdges, visibleNodes])

  const displayNodes = useMemo(() => {
    if (!hoveredConnected && !purposeFilter) return visibleNodes
    return visibleNodes.map((n) => {
      let opacity = 1
      if (purposeFilter) {
        opacity = Math.min(
          opacity,
          purposeFilter.matching.has(n.id)
            ? 1
            : purposeFilter.retained.has(n.id)
              ? PURPOSE_CONTEXT_OPACITY
              : PURPOSE_DIMMED_NODE_OPACITY,
        )
      }
      // Hover can only add emphasis, never remove the purpose filter: the
      // minimum keeps a device faded by the filter faded while a neighbour is
      // hovered.
      if (hoveredConnected) {
        opacity = Math.min(opacity, hoveredConnected.nodeIds.has(n.id) ? 1 : 0.12)
      }
      return { ...n, style: { ...n.style, opacity } }
    })
  }, [visibleNodes, hoveredConnected, purposeFilter])

  const displayEdges = useMemo(() => {
    if (!hoveredConnected && !purposeFilter) return visibleEdges
    return visibleEdges.map((e) => {
      let opacity = 1
      if (purposeFilter) {
        opacity = Math.min(
          opacity,
          isPurposeEdgeRelevant(e, purposeFilter) ? 1 : PURPOSE_DIMMED_EDGE_OPACITY,
        )
      }
      if (hoveredConnected) {
        opacity = Math.min(opacity, hoveredConnected.edgeIds.has(e.id) ? 1 : 0.08)
      }
      return { ...e, style: { ...e.style, opacity } }
    })
  }, [visibleEdges, hoveredConnected, purposeFilter])

  const handlePurposeChange = useCallback((purpose: string | null) => {
    setPurposeSelection(purpose === null ? null : { designId: activeDesignId, value: purpose })
  }, [activeDesignId])

  const handleLayerChange = useCallback((layer: DeploymentLayer) => {
    setLayerSelection({ designId: activeDesignId, layer })
    setHoveredNodeId(null)
    setLocateNotice(null)
  }, [activeDesignId])

  /**
   * Deployment-tree selection: return to the complete view, drop a purpose
   * filter that would keep the device faded, select it and centre its absolute
   * position. A device inside a collapsed area is not un-collapsed: locate the
   * nearest visible parent and say so, leaving the user's persisted collapse
   * untouched. Viewport/selection changes never rewrite the canvas data.
   */
  const handleLocate = useCallback((id: string) => {
    setLayerSelection({ designId: activeDesignId, layer: 'all' })
    setPurposeSelection(null)
    setHoveredNodeId(null)

    const node = nodes.find((n) => n.id === id)
    if (!node) {
      setLocateNotice({ designId: activeDesignId, message: d.missingDevice })
      return
    }

    let target: Node<NodeData> | undefined = node
    let locatedParent = false
    const walked = new Set<string>()
    while (target && !collapseInfo.visibleIds.has(target.id)) {
      if (walked.has(target.id)) {
        target = undefined
        break
      }
      walked.add(target.id)
      const hiderId = collapseInfo.hiddenBy.get(target.id)
      target = hiderId ? nodes.find((n) => n.id === hiderId) : undefined
      locatedParent = true
    }

    if (!target) {
      setLocateNotice({ designId: activeDesignId, message: d.missingDevice })
      return
    }

    setSelectedNode(node.id)
    const position = absoluteNodePosition(target, nodes)
    const width = target.measured?.width ?? target.width ?? DEFAULT_NODE_WIDTH
    const height = target.measured?.height ?? target.height ?? DEFAULT_NODE_HEIGHT
    setCenter(position.x + width / 2, position.y + height / 2, { zoom: 1.5, duration: 500 })
    setLocateNotice(locatedParent
      ? { designId: activeDesignId, message: d.collapsedNotice(target.data.label || target.id) }
      : null)
  }, [activeDesignId, nodes, collapseInfo, setSelectedNode, setCenter, d])

  const onNodeClick = useCallback((e: React.MouseEvent, node: Node<NodeData>) => {
    if (e.ctrlKey || e.metaKey) {
      setSelectedNode(null)
    } else {
      setSelectedNode(node.id)
    }
  }, [setSelectedNode])

  const onPaneClick = useCallback(() => {
    setSelectedNode(null)
    setLocateNotice(null)
  }, [setSelectedNode])

  // Every pan / zoom the user ends is remembered, so leaving the canvas and
  // coming back does not reset the view to 1:1 at the origin.
  const handleMoveEnd = useCallback((_: unknown, viewport: Viewport) => {
    setSavedViewport(viewport)
  }, [setSavedViewport])

  const handleEdgeDoubleClick = useCallback((_: React.MouseEvent, edge: Edge<EdgeData>) => {
    onEdgeDoubleClick?.(edge)
  }, [onEdgeDoubleClick])

  const handleNodeDoubleClick = useCallback((_: React.MouseEvent, node: Node<NodeData>) => {
    onNodeDoubleClick?.(node)
  }, [onNodeDoubleClick])

  const handleBeforeDelete = useCallback(async () => {
    snapshotHistory()
    return true
  }, [snapshotHistory])

  const isValidConnection = useCallback(
    (connection: { source: string | null; target: string | null }) => connection.source !== connection.target,
    []
  )

  // Canvas furniture (zones, groups, text) carries no links of its own: hovering
  // one would dim the whole canvas, and a zone background sits under the cursor
  // most of the time, so it clears the highlight instead.
  const handleNodeMouseEnter = useCallback((_: React.MouseEvent, node: Node<NodeData>) => {
    const furniture = node.data.type === 'groupRect' || node.data.type === 'group' || node.data.type === 'text'
    setHoveredNodeId(furniture ? null : node.id)
  }, [])

  const handleNodeMouseLeave = useCallback(() => {
    setHoveredNodeId(null)
  }, [])

  const { guides, onNodeDrag, onNodeDragStop } = useAlignmentGuides()

  // Drop a selection onto a group → ask App to confirm adding it. Runs before
  // the alignment snap so detection uses the dropped position. `dragNodes` is
  // the whole multi-selection being dragged; `dragNode` (the one under the
  // cursor) only picks the destination.
  const handleNodeDragStop = useCallback<NonNullable<typeof onNodeDragStop>>((event, dragNode, dragNodes) => {
    // A single drag reports an empty `dragNodes` in some React Flow paths, so
    // fall back to the dragged node itself.
    const dragged = dragNodes && dragNodes.length > 0 ? dragNodes : dragNode ? [dragNode] : []
    // Groups and zones are containers, never contents.
    const movable = dragged.filter((n) => n.data.type !== 'group' && n.data.type !== 'groupRect')

    if (dragNode && dragNode.data.type !== 'group' && dragNode.data.type !== 'groupRect' && movable.length > 0) {
      const intersecting = getIntersectingNodes(dragNode)
      const zoneParent = dragNode.parentId
        ? nodes.find((n) => n.id === dragNode.parentId && n.data.type === 'groupRect')
        : undefined
      if (zoneParent) {
        // Zone children are not extent-clamped, so a drop outside the zone is
        // how the user takes a node back out of it. The whole selection leaves
        // with it, not only the node under the cursor.
        if (!intersecting.some((n) => n.id === zoneParent.id)) {
          const leaving = movable.filter((n) => n.parentId === zoneParent.id).map((n) => n.id)
          // One history entry, so a single undo puts the whole selection back —
          // symmetric with the batched add.
          removeNodesFromGroup(zoneParent.id, leaving)
        }
      } else if (!dragNode.parentId) {
        // Only free nodes join a new parent; one already nested elsewhere in the
        // selection keeps its own parent.
        const nodeIds = movable.filter((n) => !n.parentId).map((n) => n.id)
        const group = intersecting.find((n) => n.data.type === 'group')
        const container = intersecting.find((n) => n.id !== dragNode.id && n.data.container_mode === true)
        // The destination can be part of the dragged selection (lasso over
        // everything); it cannot also be one of its own new children.
        const targetless = (targetId: string) => nodeIds.filter((id) => id !== targetId)
        if (group) {
          const ids = targetless(group.id)
          if (ids.length > 0) onRequestAddToGroup?.({ nodeIds: ids, groupId: group.id })
        } else if (container) {
          // Any node in container_mode (proxmox, docker_host, …) accepts children.
          const ids = targetless(container.id)
          if (ids.length > 0) onRequestAddToContainer?.({ nodeIds: ids, containerId: container.id })
        } else {
          // Zones come last: they are the loosest container and the largest, so
          // a group/container inside one still wins the drop.
          const zone = intersecting.find((n) => n.data.type === 'groupRect')
          if (zone) {
            const ids = targetless(zone.id)
            if (ids.length > 0) onRequestAddToZone?.({ nodeIds: ids, zoneId: zone.id })
          }
        }
      }
    }
    onNodeDragStop(event, dragNode, dragNodes)
  }, [onRequestAddToGroup, onRequestAddToContainer, onRequestAddToZone, removeNodesFromGroup, nodes, getIntersectingNodes, onNodeDragStop])

  const locateNoticeMessage = locateNotice && locateNotice.designId === activeDesignId
    ? locateNotice.message
    : null

  return (
    <div ref={wrapperRef} className="relative w-full h-full" style={{ background: theme.colors.canvasBackground }} onMouseMove={onMouseMove}>
      <ReactFlow
        nodes={displayNodes}
        edges={displayEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnectProp}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        onEdgeDoubleClick={handleEdgeDoubleClick}
        onNodeDoubleClick={handleNodeDoubleClick}
        onNodeDragStart={onNodeDragStart}
        onNodeDrag={onNodeDrag}
        onNodeDragStop={handleNodeDragStop}
        onMoveEnd={handleMoveEnd}
        defaultViewport={initialViewport ?? undefined}
        onNodeMouseEnter={handleNodeMouseEnter}
        onNodeMouseLeave={handleNodeMouseLeave}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        deleteKeyCode={['Backspace', 'Delete']}
        onBeforeDelete={handleBeforeDelete}
        selectionOnDrag={lassoMode}
        panOnDrag={lassoMode ? [1, 2] : true}
        panActivationKeyCode="Space"
        selectionMode={SelectionMode.Partial}
        multiSelectionKeyCode={['Meta', 'Control']}
        minZoom={0.25}
        maxZoom={2.5}
        snapToGrid
        snapGrid={[8, 8]}
        colorMode={theme.colors.reactFlowColorMode}
        elevateNodesOnSelect={false}
        connectionMode={ConnectionMode.Loose}
        connectionRadius={30}
        isValidConnection={isValidConnection}
        ariaLabelConfig={t.ariaLabelConfig}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={16}
          size={1}
          color={theme.colors.canvasDotColor}
        />
        <FloorMapLayer />
        <SearchBar onOpenInventory={onOpenInventory} />
        <AlignmentGuides guides={guides} />
        <Controls>
          <ControlButton
            onClick={() => setLassoMode((m) => !m)}
            title={lassoMode ? t.switchToPanMode : t.switchToLassoMode}
            aria-label={lassoMode ? t.switchToPanMode : t.switchToLassoMode}
          >
            {lassoMode ? <MousePointer2 size={12} /> : <Hand size={12} />}
          </ControlButton>
        </Controls>
      </ReactFlow>
      <PurposeFilter options={purposeOptions} value={activePurpose} onChange={handlePurposeChange} />
      <DeploymentNavigator
        nodes={nodes}
        layer={activeLayer}
        onLayerChange={handleLayerChange}
        onLocate={handleLocate}
      />
      {locateNoticeMessage && (
        <div
          role="status"
          data-testid="deployment-locate-notice"
          className="nodrag nowheel absolute bottom-4 left-1/2 z-[1000] flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-start gap-2 rounded-md border border-border bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-md backdrop-blur-sm"
          style={{ pointerEvents: 'all' }}
        >
          <span>{locateNoticeMessage}</span>
          <button
            type="button"
            onClick={() => setLocateNotice(null)}
            aria-label={d.dismissNotice}
            title={d.dismissNotice}
            className="shrink-0 text-muted-foreground hover:text-popover-foreground"
          >
            ×
          </button>
        </div>
      )}
    </div>
  )
}
