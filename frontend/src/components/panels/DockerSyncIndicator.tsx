import { Clock, Square } from 'lucide-react'
import { useLocale } from '@/lib/locale'
import { dockerSyncMessages } from '@/i18n/dockerSync'
import { dockerSourcesDemo } from '@/api/dockerSources'
import { useCanvasStore } from '@/stores/canvasStore'
import type { DockerSyncControl, DockerSyncStatus, DockerSyncTarget } from '@/hooks/useDockerSync'

/** Colour only reinforces the status; the label always spells it out. */
const STATUS_DOT: Record<DockerSyncStatus, string> = {
  waiting: 'bg-muted-foreground',
  ok: 'bg-emerald-500',
  offline: 'bg-destructive',
  empty: 'bg-warning',
  conflict: 'bg-destructive',
}

type DockerSyncCopy = (typeof dockerSyncMessages)['en']

interface DockerSyncIndicatorProps {
  sync: DockerSyncControl
}

interface SessionRowProps {
  session: DockerSyncTarget & { status: DockerSyncStatus }
  t: DockerSyncCopy
  onStop: (hostId: string) => void
}

function SessionRow({ session, t, onStop }: SessionRowProps) {
  const hostLabel = useCanvasStore(
    (s) => s.nodes.find((n) => n.id === session.hostId)?.data.label,
  )
  const targetLabel = hostLabel?.trim() || session.hostId
  const statusLabel = t.status[session.status]

  return (
    <li className="flex items-start gap-2 px-2.5 py-1.5">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium" title={t.targetLabel(targetLabel)}>
          {targetLabel}
        </p>
        <p
          className="truncate text-[11px] text-muted-foreground"
          title={t.sourceLabel(session.source)}
        >
          {t.sourceLabel(session.source)}
        </p>
        <div
          role="status"
          aria-live="polite"
          aria-label={`${targetLabel}: ${statusLabel}`}
          className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground"
        >
          <span
            aria-hidden="true"
            className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT[session.status]}`}
          />
          <span className="truncate">{statusLabel}</span>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onStop(session.hostId)}
        title={t.stopHost(targetLabel)}
        aria-label={t.stopHost(targetLabel)}
        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <Square size={10} aria-hidden="true" />
        <span>{t.stopShort}</span>
      </button>
    </li>
  )
}

/**
 * Compact, canvas-local status for the read-only Docker sync. Rendered only
 * while at least one host is syncing, so it never takes space when sync is off.
 * Each host keeps its own status and stop control; the list scrolls instead of
 * growing over the canvas.
 */
export function DockerSyncIndicator({ sync }: DockerSyncIndicatorProps) {
  const t = dockerSyncMessages[useLocale()]
  const sessions = sync.sessions

  if (sessions.length === 0) return null

  return (
    <div className="pointer-events-none absolute left-3 top-3 z-40 max-w-[18rem]">
      <div
        role="group"
        aria-label={t.regionLabel}
        title={t.title}
        className="pointer-events-auto overflow-hidden rounded-md border border-border bg-popover/95 text-xs text-popover-foreground shadow-md backdrop-blur-sm"
      >
        <div className="flex items-center gap-2 px-2.5 py-1.5">
          <Clock size={13} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          <p className="min-w-0 flex-1 truncate font-medium">{t.title}</p>
          {dockerSourcesDemo && (
            <span
              title={t.demo}
              className="shrink-0 rounded border border-border px-1 py-0.5 text-[10px] text-muted-foreground"
            >
              {t.demoShort}
            </span>
          )}
          {sessions.length > 1 && (
            <button
              type="button"
              onClick={() => sync.stop()}
              title={t.stopAll}
              aria-label={t.stopAll}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <Square size={10} aria-hidden="true" />
              <span>{t.stopAllShort}</span>
            </button>
          )}
        </div>
        <ul
          aria-label={t.sessionsLabel}
          className="max-h-56 divide-y divide-border/60 overflow-y-auto border-t border-border/60"
        >
          {sessions.map((session) => (
            <SessionRow
              key={session.hostId}
              session={session}
              t={t}
              onStop={sync.stop}
            />
          ))}
        </ul>
      </div>
    </div>
  )
}
