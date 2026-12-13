import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { useGitSyncStore } from '@/stores/gitSyncStore'
import { useCanvasStore } from '@/stores/canvasStore'
import { useRackStore } from '@/rack/store'
import { useDesignStore } from '@/stores/designStore'
import { formatRelative } from '@/utils/timeFormat'
import { useLocale } from '@/lib/locale'
import { preferencesMessages } from '@/i18n/preferences'
import { securitySyncMessages } from '@/i18n/securitySync'
import { liveSettingsMessages } from '@/i18n/liveSettings'
import { ConnectionEditor } from './settings/ConnectionEditor'
import type { GitSyncLast } from '@/api/client'

const ACCENT = '#00d4ff'

function LastSync({ last }: { last: GitSyncLast }) {
  const locale = useLocale()
  const t = preferencesMessages[locale]
  const when = formatRelative(last.at, undefined, locale)
  if (last.status === 'failed') {
    return (
      <p className="text-[10px] text-destructive leading-tight break-words" role="status">
        {t.lastSyncFailed(when, last.error ?? '')}
      </p>
    )
  }
  const sha = last.commit ? last.commit.slice(0, 7) : null
  return (
    <p className="text-[10px] text-muted-foreground leading-tight" role="status">
      {last.status === 'pushed' ? t.lastSyncPushed(when, last.files_changed) : t.lastSyncUpToDate(when)}
      {sha && <> · <span className="font-mono">{sha}</span></>}
    </p>
  )
}

/**
 * Settings → Git sync. Edits the connection in its own dialog; sync now pushes
 * what is saved. The token or SSH key never leaves the server.
 */
export function GitSyncSettings() {
  const locale = useLocale()
  const t = preferencesMessages[locale]
  const m = securitySyncMessages[locale]
  const live = liveSettingsMessages[locale]
  const status = useGitSyncStore((s) => s.status)
  const syncing = useGitSyncStore((s) => s.syncing)
  const load = useGitSyncStore((s) => s.load)
  const sync = useGitSyncStore((s) => s.sync)
  const isRack = useDesignStore((s) => s.activeDesignType) === 'rack'
  const canvasDirty = useCanvasStore((s) => s.hasUnsavedChanges)
  const rackDirty = useRackStore((s) => s.hasUnsavedChanges)
  const unsaved = isRack ? rackDirty : canvasDirty

  useEffect(() => { void load() }, [load])

  return (
    <div className="pt-3 border-t border-border space-y-2">
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-xs font-medium text-muted-foreground uppercase tracking-wider">{t.gitSyncTitle}</span>
        <ConnectionEditor kind="git" configured={Boolean(status?.configured)} onApplied={load} />
      </div>
      {!status?.configured ? (
        <p className="text-[10px] text-muted-foreground leading-tight">{live.gitNotConnected}</p>
      ) : (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs" aria-label={t.gitSyncTarget}>
            <dt className="text-muted-foreground">{t.repository}</dt>
            <dd className="font-mono text-foreground break-all">{status.repo_url}</dd>
            <dt className="text-muted-foreground">{t.branch}</dt>
            <dd className="font-mono text-foreground">{status.branch}</dd>
            <dt className="text-muted-foreground">{t.folder}</dt>
            <dd className="font-mono text-foreground">{status.path || t.repoRoot}</dd>
            <dt className="text-muted-foreground">{t.auth}</dt>
            <dd className="text-foreground">{t.authLabels[status.auth ?? 'none']}</dd>
          </dl>
          {status.last && <LastSync last={status.last} />}
          <div className="flex items-center gap-2 pt-1">
            <Button
              variant="outline"
              onClick={() => { void sync({ unsaved }) }}
              disabled={syncing || status.running}
              className="h-7 text-xs"
              style={{ borderColor: ACCENT, color: ACCENT }}
            >
              {syncing || status.running ? t.syncing : t.syncNow}
            </Button>
            <span className="text-[10px] text-muted-foreground leading-tight">
              {m.gitSyncHint(Boolean(status.mask_passwords))}
            </span>
          </div>
        </>
      )}
    </div>
  )
}
