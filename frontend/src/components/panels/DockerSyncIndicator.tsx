import { Clock, Square } from 'lucide-react'
import { useLocale } from '@/lib/locale'
import { dockerSyncMessages } from '@/i18n/dockerSync'
import { dockerSourcesDemo } from '@/api/dockerSources'
import { useCanvasStore } from '@/stores/canvasStore'
import type { DockerSyncControl, DockerSyncStatus } from '@/hooks/useDockerSync'

/** Colour only reinforces the status; the label always spells it out. */
const STATUS_DOT: Record<DockerSyncStatus, string> = {
  waiting: 'bg-muted-foreground',
  ok: 'bg-emerald-500',
  offline: 'bg-destructive',
  empty: 'bg-warning',
  conflict: 'bg-destructive',
}

interface DockerSyncIndicatorProps {
  sync: DockerSyncControl
}

/**
 * Compact, canvas-local status for the read-only Docker sync. Rendered only
 * while a target is active, so it never takes space when sync is off.
 */
export function DockerSyncIndicator({ sync }: DockerSyncIndicatorProps) {
  const t = dockerSyncMessages[useLocale()]
  const target = sync.target
  const hostId = target?.hostId
  const hostLabel = useCanvasStore((s) =>
    hostId ? s.nodes.find((n) => n.id === hostId)?.data.label : undefined,
  )

  if (!target) return null

  const targetLabel = hostLabel?.trim() || target.hostId

  return (
    <div className="pointer-events-none absolute left-3 top-3 z-40 max-w-[18rem]">
      <div
        role="group"
        aria-label={t.regionLabel}
        title={t.title}
        className="pointer-events-auto rounded-md border border-border bg-popover/95 px-2.5 py-2 text-xs text-popover-foreground shadow-md backdrop-blur-sm"
      >
        <div className="flex items-center gap-2">
          <Clock size={13} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium" title={t.targetLabel(targetLabel)}>
              {targetLabel}
            </p>
            <p className="truncate text-[11px] text-muted-foreground" title={t.sourceLabel(target.source)}>
              {t.sourceLabel(target.source)}
            </p>
          </div>
          {dockerSourcesDemo && (
            <span
              title={t.demo}
              className="shrink-0 rounded border border-border px-1 py-0.5 text-[10px] text-muted-foreground"
            >
              {t.demoShort}
            </span>
          )}
          <button
            type="button"
            onClick={sync.stop}
            title={t.stop}
            aria-label={t.stop}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <Square size={10} aria-hidden="true" />
            <span>{t.stopShort}</span>
          </button>
        </div>
        <div
          role="status"
          aria-live="polite"
          className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground"
        >
          <span
            aria-hidden="true"
            className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT[sync.status]}`}
          />
          <span className="truncate">{t.status[sync.status]}</span>
        </div>
      </div>
    </div>
  )
}
