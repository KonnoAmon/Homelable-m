import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Node as FlowNode } from '@xyflow/react'
import { ChevronDown, Layers, Network, Search, X } from 'lucide-react'
import { useLocale } from '@/lib/locale'
import { deploymentNavigatorMessages } from '@/i18n/deploymentNavigator'
import { nodeTypeLabel } from '@/i18n/nodeTypes'
import {
  deploymentLayer,
  deploymentRows,
  type DeploymentLayer,
} from '@/utils/deploymentLayers'
import type { NodeData } from '@/types'

interface DeploymentNavigatorProps {
  nodes: FlowNode<NodeData>[]
  layer: DeploymentLayer
  onLayerChange: (layer: DeploymentLayer) => void
  onLocate: (id: string) => void
}

interface TreeEntry {
  id: string
  label: string
  typeLabel: string
  /** Ancestor labels, joined for display. Empty for a root device. */
  path: string
  /** Ancestors plus the device itself, for the accessible name and tooltip. */
  fullPath: string
  depth: number
  searchText: string
}

/**
 * Canvas overlay: a persistent deployment-layer selector and a deployment tree.
 *
 * The tree follows the stored parent links only (never physical or virtual
 * edges), is laid out independently of the canvas, and asks the parent to
 * locate a device. It never edits nodes, edges, layout or saved data.
 */
export function DeploymentNavigator({
  nodes,
  layer,
  onLayerChange,
  onLocate,
}: DeploymentNavigatorProps) {
  const locale = useLocale()
  const t = deploymentNavigatorMessages[locale]
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const rows = useMemo(() => deploymentRows(nodes), [nodes])
  const nodesById = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes])
  const rowById = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows])

  // Device counts per layer; furniture types are ignored by deploymentLayer.
  const counts = useMemo(() => {
    const next: Record<DeploymentLayer, number> = { all: 0, device: 0, vm: 0, container: 0 }
    for (const node of nodes) {
      const nodeLayer = deploymentLayer(node.data)
      if (nodeLayer === null) continue
      next.all += 1
      next[nodeLayer] += 1
    }
    return next
  }, [nodes])

  // One display row per device, in the depth-first order chosen by
  // deploymentRows. The ancestor path disambiguates same-named devices.
  const entries = useMemo<TreeEntry[]>(() => {
    return rows.flatMap((row): TreeEntry[] => {
      const node = nodesById.get(row.id)
      if (!node) return []
      const ancestors: string[] = []
      const seen = new Set<string>([row.id])
      let parentId = row.parentId
      while (parentId && !seen.has(parentId)) {
        seen.add(parentId)
        const parentRow = rowById.get(parentId)
        const parent = nodesById.get(parentId)
        if (!parentRow || !parent) break
        ancestors.push(parent.data.label)
        parentId = parentRow.parentId
      }
      ancestors.reverse()
      const typeLabel = nodeTypeLabel(node.data.type, locale)
      const path = ancestors.join(t.pathSeparator)
      const searchText = [
        node.data.label,
        node.data.hostname,
        node.data.ip,
        node.data.type,
        typeLabel,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return [{
        id: row.id,
        label: node.data.label,
        typeLabel,
        path,
        fullPath: path ? `${path}${t.pathSeparator}${node.data.label}` : node.data.label,
        depth: ancestors.length,
        searchText,
      }]
    })
  }, [rows, nodesById, rowById, locale, t.pathSeparator])

  const query = search.trim().toLowerCase()
  const filteredEntries = useMemo(() => {
    if (!query) return entries
    const matched = new Set(
      entries.filter((entry) => entry.searchText.includes(query)).map((entry) => entry.id),
    )
    if (matched.size === 0) return []
    // Keep the ancestors of every match so the indentation and path still read
    // as a branch, never as floating rows.
    const keep = new Set(matched)
    for (const id of matched) {
      let parentId = rowById.get(id)?.parentId
      const seen = new Set<string>([id])
      while (parentId && !seen.has(parentId)) {
        seen.add(parentId)
        keep.add(parentId)
        parentId = rowById.get(parentId)?.parentId
      }
    }
    return entries.filter((entry) => keep.has(entry.id))
  }, [entries, query, rowById])

  const close = useCallback(() => {
    setOpen(false)
    setSearch('')
  }, [])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
    }
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return
      close()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open, close])

  useEffect(() => {
    if (open) searchRef.current?.focus()
  }, [open])

  const layerOptions: Array<{ value: DeploymentLayer; label: string }> = [
    { value: 'all', label: t.layerAll },
    { value: 'device', label: t.layerDevice },
    { value: 'vm', label: t.layerVm },
    { value: 'container', label: t.layerContainer },
  ]

  return (
    <div
      ref={rootRef}
      data-testid="deployment-navigator"
      className="nodrag nowheel absolute bottom-9 right-4 z-[1000] flex max-w-[calc(100vw-2rem)] items-center gap-1.5"
      style={{ pointerEvents: 'all' }}
    >
      <div className="flex min-w-0 items-center gap-1.5 rounded-md border border-border bg-popover/95 px-2 py-1 text-xs text-popover-foreground shadow-md backdrop-blur-sm">
        <Layers size={12} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        <select
          value={layer}
          onChange={(e) => onLayerChange(e.target.value as DeploymentLayer)}
          aria-label={t.layerLabel}
          title={t.layerLabel}
          className="max-w-[9.5rem] cursor-pointer truncate bg-transparent text-xs text-popover-foreground outline-none sm:max-w-[11rem]"
        >
          {layerOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {t.layerOption(option.label, counts[option.value])}
            </option>
          ))}
        </select>
      </div>

      <button
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-label={t.treeButton}
        title={t.treeButton}
        className="flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-popover/95 px-2 py-1 text-xs text-popover-foreground shadow-md backdrop-blur-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <Network size={12} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        <span className="hidden whitespace-nowrap sm:inline">{t.treeButton}</span>
        <ChevronDown
          size={12}
          aria-hidden="true"
          className={`shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          data-testid="deployment-tree"
          role="dialog"
          aria-label={t.treeTitle}
          className="absolute bottom-full right-0 mb-2 flex max-h-[min(24rem,70vh)] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-lg border border-border bg-popover/95 text-popover-foreground shadow-xl backdrop-blur-sm"
        >
          <div className="flex shrink-0 items-center gap-2 border-b border-border px-2.5 py-1.5">
            <span className="min-w-0 flex-1 truncate text-xs font-semibold">{t.treeTitle}</span>
            <span className="shrink-0 text-[10px] text-muted-foreground">
              {t.deviceCount(entries.length)}
            </span>
            <button
              type="button"
              onClick={close}
              aria-label={t.closeTree}
              title={t.closeTree}
              className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <X size={12} />
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 border-b border-border px-2.5 py-1.5">
            <Search size={12} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            <input
              ref={searchRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="min-w-0 flex-1 bg-transparent text-xs text-popover-foreground outline-none placeholder:text-muted-foreground"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={t.clearSearch}
                title={t.clearSearch}
                className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {filteredEntries.length === 0 ? (
            <p className="px-3 py-4 text-center text-[11px] text-muted-foreground">
              {entries.length === 0 ? t.noDevices : t.noMatches}
            </p>
          ) : (
            <div
              role="tree"
              aria-label={t.treeTitle}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1"
            >
              {filteredEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  role="treeitem"
                  aria-level={entry.depth + 1}
                  aria-label={entry.fullPath}
                  title={entry.fullPath}
                  onClick={() => {
                    close()
                    onLocate(entry.id)
                  }}
                  className="flex w-full items-start gap-2 py-1 pr-2 text-left hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
                  style={{ paddingLeft: 8 + Math.min(entry.depth, 10) * 12 }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">{entry.label}</span>
                    {entry.path && (
                      <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                        {entry.path}
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 shrink-0 rounded border border-border px-1 py-px text-[10px] text-muted-foreground">
                    {entry.typeLabel}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
