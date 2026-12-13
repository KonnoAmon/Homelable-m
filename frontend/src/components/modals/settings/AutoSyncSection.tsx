import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { IMPORTER, type ImporterKey } from '@/utils/importers'
import { useLocale } from '@/lib/locale'
import { settingsMessages } from '@/i18n/upstreamSync'
import { liveSettingsMessages } from '@/i18n/liveSettings'
import { ConnectionEditor } from './ConnectionEditor'
import { MAX_SYNC_INTERVAL, MIN_SYNC_INTERVAL, type AutoSyncControls } from './useAutoSync'

interface AutoSyncSectionProps {
  importer: ImporterKey
  sync: AutoSyncControls
  /** The saved connection holds what the auto-sync needs. */
  ready: boolean
  /** Shown instead of the controls when not `ready`. */
  missing: ReactNode
  /** Default: "Auto-sync <name> inventory". */
  toggleLabel?: string
  description?: string
  /** Importer-specific options; they apply to auto-sync and Re-sync now alike. */
  children?: ReactNode
  /** Shown instead of Re-sync now when the connection cannot run one (e.g. no host). */
  syncBlocked?: ReactNode
  /** Re-sync now is greyed out (e.g. no source selected). */
  syncDisabled?: boolean
  syncNote?: string
  /** Reload this importer's config after its connection is saved. */
  onApplied?: () => Promise<void>
  /** Keep the title row and its connection editor visible even when the
   *  importer's config could not be loaded, so an unconnected source can still
   *  be configured. Default: hide the whole section (standalone, tests). */
  showWhenUnloaded?: boolean
}

const NOOP_APPLIED = () => Promise.resolve()

/**
 * One importer's auto-sync controls in Settings. Its connection is edited in
 * the ConnectionEditor on the title row; this toggles the scheduled
 * activation, sets its interval and offers an immediate re-sync. Hidden until
 * the config loads, unless the parent asks to keep the row for configuring an
 * unconnected source.
 */
export function AutoSyncSection({
  importer, sync, ready, missing, toggleLabel, description, children,
  syncBlocked, syncDisabled, syncNote, onApplied, showWhenUnloaded,
}: AutoSyncSectionProps) {
  const locale = useLocale()
  const t = settingsMessages[locale]
  const live = liveSettingsMessages[locale]
  if (!sync.config && !showWhenUnloaded) return null
  const { name, accent } = IMPORTER[importer]
  return (
    <div className="pt-3 border-t border-border space-y-2">
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-xs font-medium text-muted-foreground uppercase tracking-wider">
          {t.autoSyncTitle(name)}
        </span>
        <ConnectionEditor kind={importer} configured={ready} onApplied={onApplied ?? NOOP_APPLIED} />
      </div>
      {!sync.config || !ready ? (
        <p className="text-[10px] text-muted-foreground leading-tight">{missing}</p>
      ) : (
        <>
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-xs text-foreground">{toggleLabel ?? t.autoSyncInventory(name)}</span>
            <input
              type="checkbox"
              checked={sync.enabled}
              onChange={(e) => sync.setEnabled(e.target.checked)}
              className="cursor-pointer"
              style={{ accentColor: accent }}
              aria-label={t.toggleAutoSyncAria(name)}
            />
          </label>
          <div className={sync.enabled ? 'space-y-1.5' : 'space-y-1.5 opacity-50 pointer-events-none'}>
            <label className="text-xs text-muted-foreground">{t.syncInterval}</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={MIN_SYNC_INTERVAL}
                max={MAX_SYNC_INTERVAL}
                value={sync.interval}
                onChange={(e) => { const v = Number(e.target.value); if (!isNaN(v)) sync.setInterval(v) }}
                className="w-24 px-2 py-1 rounded-md text-xs font-mono bg-background border border-border text-foreground focus:outline-none"
                aria-label={t.syncIntervalAria(name)}
              />
              <span className="text-xs text-muted-foreground">{t.seconds}</span>
            </div>
            {description && <p className="text-[10px] text-muted-foreground leading-tight">{description}</p>}
          </div>
          {children}
          {syncBlocked ?? (
            <div className="flex items-center gap-2 pt-1">
              <Button
                variant="outline"
                onClick={sync.syncNow}
                disabled={sync.syncing || syncDisabled}
                className="h-7 text-xs"
                style={{ borderColor: accent, color: accent }}
              >
                {sync.syncing ? t.syncing : t.reSyncNow}
              </Button>
              <span className="text-[10px] text-muted-foreground leading-tight">{syncNote ?? live.reSyncHint}</span>
            </div>
          )}
        </>
      )}
    </div>
  )
}

/** A checkbox option inside a section, with an optional hint under its label. */
export function SyncOption({
  label, hint, checked, onChange, ariaLabel, accent,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: (v: boolean) => void
  ariaLabel: string
  accent: string
}) {
  return (
    <label className="flex items-start justify-between gap-2 cursor-pointer">
      <span className="min-w-0">
        <span className="text-xs text-foreground">{label}</span>
        {hint && <span className="block text-[10px] text-muted-foreground leading-tight">{hint}</span>}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 cursor-pointer"
        style={{ accentColor: accent }}
        aria-label={ariaLabel}
      />
    </label>
  )
}
