import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ChevronDown, Loader2, RefreshCw } from 'lucide-react'
import { scanApi, type ScanDeviceDetail, type ScanProgressStage } from '@/api/client'
import { useLocale } from '@/lib/locale'
import { historyLabelsMessages } from '@/i18n/historyLabels'

interface ScanDeviceDetailsProps {
  runId: string
  detailCount: number
  detailSource?: 'scan' | 'logs'
  initialDetails?: ScanDeviceDetail[]
  /** List progress stage; a change while expanded refreshes the details. */
  stage?: ScanProgressStage
  running: boolean
  /** Tour mode: show supplied details, never touch the backend. */
  demo?: boolean
}

const STATUS_STYLES: Record<ScanDeviceDetail['status'], string> = {
  done: 'bg-success/10 text-success',
  timeout: 'bg-warning/10 text-warning',
  failed: 'bg-destructive/10 text-destructive',
  cancelled: 'bg-secondary text-muted-foreground',
}

const ipOrder = new Intl.Collator('en', { numeric: true })

/** Preserve scan order between ranges and sort addresses inside each range. */
function groupByRange(details: ScanDeviceDetail[]) {
  const groups = new Map<string, ScanDeviceDetail[]>()
  for (const detail of details) {
    const rows = groups.get(detail.range)
    if (rows) rows.push(detail)
    else groups.set(detail.range, [detail])
  }
  return Array.from(groups, ([range, items]) => ({
    range,
    items: items.sort((a, b) => ipOrder.compare(a.ip, b.ip)),
  }))
}

/**
 * Collapsible per-device list for one scan run. Detail rows are fetched on
 * demand; the list poll still owns the count and stage, so a running scan only
 * refetches when one of those changes.
 */
export function ScanDeviceDetails({
  runId,
  detailCount,
  detailSource,
  initialDetails,
  stage,
  running,
  demo,
}: ScanDeviceDetailsProps) {
  const t = historyLabelsMessages[useLocale()]
  const [expanded, setExpanded] = useState(false)
  const [details, setDetails] = useState<ScanDeviceDetail[]>(() => initialDetails ?? [])
  const [source, setSource] = useState<'scan' | 'logs' | undefined>(detailSource)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const requestRef = useRef(0)
  const lastKeyRef = useRef('')

  useEffect(() => () => { requestRef.current += 1 }, [])

  const loadDetails = useCallback(async () => {
    if (demo) {
      setDetails(initialDetails ?? [])
      setSource(detailSource)
      return
    }
    const ticket = ++requestRef.current
    setLoading(true)
    setError(false)
    try {
      const { data } = await scanApi.run(runId)
      if (ticket !== requestRef.current) return
      const progress = data.progress
      setDetails(progress?.details ?? [])
      setSource(progress?.detail_source ?? detailSource)
    } catch {
      if (ticket !== requestRef.current) return
      setError(true)
    } finally {
      if (ticket === requestRef.current) setLoading(false)
    }
  }, [demo, detailSource, initialDetails, runId])

  useEffect(() => {
    if (!expanded) return
    // A list poll rerenders with the same count and stage: do not refetch.
    const key = `${runId}:${detailCount}:${stage ?? ''}:${running ? 'running' : 'settled'}`
    if (lastKeyRef.current === key) return
    lastKeyRef.current = key
    void loadDetails()
  }, [expanded, detailCount, stage, running, runId, loadDetails])

  const groups = useMemo(() => groupByRange(details), [details])

  const retry = () => {
    lastKeyRef.current = ''
    void loadDetails()
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className="flex w-full items-center gap-1.5 rounded-md border border-border/70 bg-background/40 px-2.5 py-1.5 text-left text-[11px] font-medium text-foreground transition-colors hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronDown
          size={13}
          className={`shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`}
        />
        <span>{expanded ? t.detailsCollapse(detailCount) : t.detailsExpand(detailCount)}</span>
        {expanded && loading && <Loader2 size={11} className="ml-auto animate-spin text-muted-foreground" />}
      </button>

      {expanded && (
        <div className="mt-1.5 min-w-0 rounded-md border border-border/70 bg-background/40">
          {source === 'logs' && (
            <p className="border-b border-border/60 px-2.5 py-1.5 text-[10px] leading-snug text-muted-foreground">
              {t.detailsFromLogs}
            </p>
          )}

          {error && (
            <div className="flex flex-wrap items-center gap-2 px-2.5 py-2 text-[11px] text-destructive">
              <AlertTriangle size={12} className="shrink-0" />
              <span className="min-w-0 flex-1">{t.detailsLoadFailed}</span>
              <button
                type="button"
                onClick={retry}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[10px] text-foreground transition-colors hover:bg-secondary/40"
              >
                <RefreshCw size={10} />
                {t.detailsRetry}
              </button>
            </div>
          )}

          {loading && details.length === 0 && !error && (
            <div className="flex justify-center py-3">
              <Loader2 size={14} className="animate-spin text-muted-foreground" />
            </div>
          )}

          {!loading && details.length === 0 && !error && (
            <p className="px-2.5 py-2 text-[11px] text-muted-foreground">{t.detailsEmpty}</p>
          )}

          {details.length > 0 && (
            <div className="max-h-[min(23rem,42dvh)] overflow-y-auto overscroll-contain" role="region" aria-label={t.detailsAria}>
              {groups.map((group) => (
                <section key={group.range} className="border-b border-border/60 last:border-b-0">
                  <div className="sticky top-0 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 bg-secondary px-2.5 py-1.5 text-[11px]">
                    <span className="min-w-0 break-all font-mono text-foreground">{group.range}</span>
                    <span className="ml-auto shrink-0 text-muted-foreground">
                      {t.detailsRangeCount(group.items.length)}
                    </span>
                  </div>
                  <ul>
                    {group.items.map((detail, index) => {
                      const name = detail.label?.trim() || t.detailsUnnamed
                      return (
                        <li
                          key={`${detail.range}:${detail.ip}:${index}`}
                          className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t border-border/40 px-2.5 py-2 text-xs first:border-t-0 hover:bg-secondary/30 sm:grid-cols-[minmax(0,1fr)_8.5rem_5rem_6.5rem]"
                        >
                          <span className="min-w-0 [overflow-wrap:anywhere] text-foreground" title={name}>
                            {name}
                          </span>
                          <span className="col-start-1 row-start-2 break-all font-mono text-muted-foreground sm:col-auto sm:row-auto">{detail.ip}</span>
                          <span className={`col-start-2 row-start-1 w-fit justify-self-end rounded px-1.5 py-0.5 text-[11px] sm:col-auto sm:row-auto sm:justify-self-start font-medium ${STATUS_STYLES[detail.status]}`}>
                            {t.detailsStatus[detail.status]}
                          </span>
                          <span className="text-right font-mono text-[11px] text-muted-foreground">
                            {detail.duration_ms == null ? '—' : detail.duration_ms < 1000
                              ? t.underSecond : t.duration(detail.duration_ms)}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
