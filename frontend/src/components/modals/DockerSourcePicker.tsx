import { useEffect, useState } from 'react'
import { Database, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useLocale } from '@/lib/locale'
import { dockerSourcePickerMessages } from '@/i18n/dockerSourcePicker'
import { listDockerSources } from '@/api/dockerSources'

/** What a fetched preview means for the confirm / sync controls. */
export type DockerSourceStatus = 'idle' | 'ok' | 'offline' | 'empty' | 'conflict'

export interface DockerSourcePickerProps {
  source: string
  onSourceChange: (source: string) => void
  onFetch: () => void
  fetching: boolean
  status: DockerSourceStatus
  containerCount: number
  conflictCount: number
  syncChecked: boolean
  onSyncCheckedChange: (checked: boolean) => void
  syncReady: boolean
  demo: boolean
  disabled?: boolean
}

/**
 * Read-only source selection for the container manifest preview.
 *
 * Only configured source keys are shown; the URL never reaches the browser.
 * Nothing is requested until the user picks a source and asks for a preview.
 */
export function DockerSourcePicker({
  source,
  onSourceChange,
  onFetch,
  fetching,
  status,
  containerCount,
  conflictCount,
  syncChecked,
  onSyncCheckedChange,
  syncReady,
  demo,
  disabled = false,
}: DockerSourcePickerProps) {
  const locale = useLocale()
  const t = dockerSourcePickerMessages[locale]
  const [sources, setSources] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    listDockerSources(controller.signal)
      .then((list) => {
        if (!active) return
        setSources(list)
        setLoadFailed(false)
      })
      .catch(() => {
        if (active) setLoadFailed(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [])

  const sourceControlId = 'container-source'
  const syncControlId = 'container-source-sync'
  const syncHintId = 'container-source-sync-hint'

  return (
    <section className="space-y-1.5" aria-label={t.title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={sourceControlId} className="text-xs text-muted-foreground">
          {t.sourceLabel}
        </Label>
        {demo && (
          <span className="rounded border border-border bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
            {t.demoBadge}
          </span>
        )}
      </div>

      {loading ? (
        <p role="status" className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Loader2 size={11} className="animate-spin" /> {t.sourcesLoading}
        </p>
      ) : loadFailed ? (
        <p role="alert" className="text-[11px] text-destructive">
          {t.sourcesFailed}
        </p>
      ) : sources.length === 0 ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-border bg-secondary px-3 py-2 text-xs text-muted-foreground"
        >
          <Database size={14} className="mt-0.5 shrink-0" />
          <div>
            <div className="font-medium text-foreground">{t.noSources}</div>
            <div>{t.noSourcesHint}</div>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-1.5">
            <select
              id={sourceControlId}
              value={source}
              onChange={(event) => onSourceChange(event.target.value)}
              aria-label={t.sourceLabel}
              disabled={disabled}
              className="h-8 min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
            >
              <option value="">{t.offlineOption}</option>
              {sources.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 shrink-0 text-xs"
              onClick={onFetch}
              disabled={!source || fetching || disabled}
            >
              {fetching ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <RefreshCw size={13} />
              )}
              {fetching ? t.fetching : t.fetch}
            </Button>
          </div>

          {source && (
            <div className="space-y-1 rounded-md border border-border bg-secondary px-3 py-2">
              <div className="flex items-start gap-2">
                <input
                  id={syncControlId}
                  type="checkbox"
                  checked={syncChecked}
                  onChange={(event) => onSyncCheckedChange(event.target.checked)}
                  disabled={!syncReady || disabled}
                  aria-describedby={syncHintId}
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-primary"
                />
                <Label htmlFor={syncControlId} className="text-xs font-normal text-foreground">
                  {t.syncToggle}
                </Label>
              </div>
              <p id={syncHintId} className="pl-5 text-[11px] text-muted-foreground">
                {syncReady ? t.syncHint : t.syncNeedsPreview}
              </p>
            </div>
          )}

          {source && status === 'idle' && !fetching && (
            <p role="status" className="text-[11px] text-muted-foreground">
              {t.idle}
            </p>
          )}
          {source && status === 'ok' && (
            <p role="status" className="text-[11px] text-muted-foreground">
              {t.ready(containerCount)}
            </p>
          )}
          {source && status === 'offline' && (
            <p role="alert" className="text-[11px] text-destructive">
              {t.offline}
            </p>
          )}
          {source && status === 'empty' && (
            <p role="alert" className="text-[11px] text-destructive">
              {t.empty}
            </p>
          )}
          {source && status === 'conflict' && (
            <p role="alert" className="text-[11px] text-destructive">
              {t.conflict(conflictCount)}
            </p>
          )}
        </>
      )}

      {demo && <p className="text-[11px] text-muted-foreground">{t.demoHint}</p>}
    </section>
  )
}
