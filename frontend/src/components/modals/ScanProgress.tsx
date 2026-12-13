import { toUtcIso } from '@/utils/timeFormat'
import { AlertTriangle, Loader2 } from 'lucide-react'
import type { ScanRunProgress } from '@/api/client'
import { useLocale } from '@/lib/locale'
import { historyLabelsMessages } from '@/i18n/historyLabels'

/** Milliseconds a host has been running, never negative. */
function scanElapsed(ts: string, now: number): number {
  const started = Date.parse(toUtcIso(ts))
  if (!Number.isFinite(started)) return 0
  return Math.max(0, now - started)
}

const TERMINAL_STAGES: ReadonlySet<string> = new Set(['done', 'cancelled', 'error'])

interface ScanProgressProps {
  progress: ScanRunProgress
  /** Run kind; a single-device deep scan reports batches instead of hosts. */
  kind?: string
  /** Current time, ticked once a second by the history modal. */
  now: number
}

/**
 * Live progress for one scan run. Deliberately understated: stage, range,
 * processed count, in-flight hosts and timeouts — the found-device count stays
 * on the run header, so progress is never mistaken for new devices.
 */
export function ScanProgress({ progress, kind, now }: ScanProgressProps) {
  const t = historyLabelsMessages[useLocale()]
  const stage = progress.stage
  const isTerminal = TERMINAL_STAGES.has(stage)
  const isDiscovery = stage === 'discovery'
  const isDevice = kind === 'device'

  const total = Number.isFinite(progress.total) ? Math.max(0, progress.total) : 0
  const completed = Number.isFinite(progress.completed) ? Math.max(0, progress.completed) : 0
  const hasKnownTotal = total > 0
  const active = progress.active ?? []
  const timedOut = progress.timed_out ?? []
  const timeoutSeconds = Math.max(0, Math.round(progress.host_timeout_seconds || 0))

  const clampedCompleted = hasKnownTotal ? Math.min(completed, total) : completed
  const percent = hasKnownTotal ? Math.round((clampedCompleted / total) * 100) : null
  const showIndeterminate = isDiscovery || (!hasKnownTotal && !isTerminal)
  const barPercent = percent ?? (stage === 'done' ? 100 : 0)

  const showRange =
    !isDevice &&
    (stage === 'discovery' || stage === 'scanning' || stage === 'saving') &&
    progress.range_index > 0
  const showRangeText = showRange && progress.range.trim() !== ''

  const stageLabel = {
    discovery: t.stageDiscovery,
    scanning: isDevice ? t.stageDeviceScanning : t.stageScanning,
    saving: t.stageSaving,
    finishing: t.stageFinishing,
    done: t.stageDone,
    cancelled: t.stageCancelled,
    error: t.stageError,
  }[stage]

  const unprocessed = isTerminal && hasKnownTotal ? Math.max(0, total - completed) : 0
  const showCounts = !isDiscovery && (hasKnownTotal || stage === 'done')

  return (
    <div className="mt-2 min-w-0 rounded-md border border-border/70 bg-background/40 px-2.5 py-2">
      {/* Stage and range */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
        {!isTerminal && <Loader2 size={11} className="shrink-0 animate-spin text-primary" />}
        <span
          className={`font-medium ${
            stage === 'error'
              ? 'text-destructive'
              : stage === 'cancelled'
                ? 'text-muted-foreground'
                : 'text-foreground'
          }`}
        >
          {stageLabel}
        </span>
        {showRange && (
          <span className="shrink-0 rounded-full border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            {t.rangeProgress(Math.max(1, progress.range_index), progress.range_count)}
          </span>
        )}
        {showRangeText && (
          <span className="min-w-0 flex-1 basis-24 truncate font-mono text-muted-foreground" title={progress.range}>
            {progress.range}
          </span>
        )}
        {!showIndeterminate && percent !== null && (
          <span className="ml-auto shrink-0 font-mono text-muted-foreground">{t.percent(percent)}</span>
        )}
      </div>

      {/* Bar: no percentage is invented while discovery has no total. */}
      <div
        role="progressbar"
        aria-label={t.progressAria}
        aria-valuemin={0}
        aria-valuemax={hasKnownTotal ? total : undefined}
        aria-valuenow={hasKnownTotal ? clampedCompleted : undefined}
        className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary"
      >
        {showIndeterminate ? (
          <div className="h-full w-1/3 animate-pulse rounded-full bg-primary/70" />
        ) : (
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-500"
            style={{ width: `${barPercent ?? 0}%` }}
          />
        )}
      </div>

      {/* Counts keep timeouts distinct from found devices. */}
      <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
        {showCounts ? (
          <span className="font-mono text-foreground">
            {isDevice
              ? t.batchProcessed(completed, total)
              : t.processed(completed, total)}
          </span>
        ) : (
          <span>{t.totalUnknown}</span>
        )}
        {timedOut.length > 0 && (
          <span className="text-warning">{t.timedOutCount(timedOut.length)}</span>
        )}
        {timeoutSeconds > 0 && (
          <span className="ml-auto shrink-0">{t.hostTimeout(timeoutSeconds)}</span>
        )}
      </div>

      {/* In-flight hosts, with their own elapsed time. */}
      {active.length > 0 && (
        <div className="mt-1.5 min-w-0">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {t.activeTitle(active.length)}
          </div>
          <ul className="mt-0.5 space-y-0.5">
            {active.map((host) => (
              <li
                key={host.ip}
                className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]"
              >
                <span className="min-w-0 break-all font-mono text-foreground">{host.ip}</span>
                {host.label && (
                  <span className="min-w-0 flex-1 basis-24 truncate text-muted-foreground" title={host.label}>
                    {host.label}
                  </span>
                )}
                <span className="ml-auto shrink-0 font-mono text-muted-foreground">
                  {t.duration(scanElapsed(host.started_at, now))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Timeout list and the reason it exists. It stays visible when finished. */}
      {timedOut.length > 0 && (
        <div className="mt-1.5 min-w-0 rounded bg-warning/10 px-2 py-1.5 text-[10px] text-warning">
          <div className="flex items-center gap-1.5 font-medium">
            <AlertTriangle size={11} className="shrink-0" />
            <span>
              {isTerminal
                ? t.timedOutSkippedTitle(timedOut.length)
                : t.timedOutTitle(timedOut.length)}
            </span>
          </div>
          <div className="mt-0.5 max-h-24 overflow-y-auto break-all font-mono text-foreground/90">
            {timedOut.join(', ')}
          </div>
          {timeoutSeconds > 0 && (
            <div className="mt-0.5 text-muted-foreground">
              {isTerminal
                ? t.timedOutHint(timeoutSeconds)
                : t.hostTimeoutHint(timeoutSeconds)}
            </div>
          )}
        </div>
      )}

      {/* Completion must make any skipped hosts unmistakable. */}
      {unprocessed > 0 && (
        <div className="mt-1.5 text-[10px] font-medium text-warning">
          {isDevice ? t.unprocessedBatches(unprocessed) : stage === 'done'
            ? t.skippedCount(unprocessed)
            : t.notProcessedCount(unprocessed)}
        </div>
      )}
    </div>
  )
}
