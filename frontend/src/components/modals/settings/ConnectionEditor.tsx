import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { connectionApi, type ConnectionKind, type ConnectionState } from '@/api/connections'
import { IMPORTER } from '@/utils/importers'
import { useLocale } from '@/lib/locale'
import { connectionEditorMessages } from '@/i18n/connectionEditor'
import { ConnectionFields } from './ConnectionFields'

// The stable codes the connection routes return as `detail`. Anything else is
// shown as a generic failure so a server message can never leak a value.
const ERROR_CODES = [
  'invalid_connection',
  'credentials_required',
  'connection_changed',
  'invalid_git_target',
  'connection_storage_error',
  'unknown_provider',
  'connection_busy',
] as const

type ErrorCode = (typeof ERROR_CODES)[number]
type ShownError = ErrorCode | 'request_failed'
type PendingAction = 'save' | 'clear' | 'restore'

const GIT_ACCENT = '#00d4ff'

function errorCode(err: unknown): ErrorCode | null {
  const detail = (err as { response?: { data?: { detail?: unknown } } } | null)?.response?.data?.detail
  if (typeof detail !== 'string') return null
  return (ERROR_CODES as readonly string[]).includes(detail) ? (detail as ErrorCode) : null
}

/** What the trigger and dialog title call this source. */
function sourceNames(kind: ConnectionKind): { source: string; product: string; accent: string } {
  if (kind === 'git') return { source: 'Git', product: 'Git', accent: GIT_ACCENT }
  const importer = IMPORTER[kind]
  return { source: importer.name, product: importer.product, accent: importer.accent }
}

interface ConnectionEditorProps {
  kind: ConnectionKind
  /** Why the trigger says Configure or Edit; the values themselves are loaded on open. */
  configured: boolean
  /** Reload the caller's view of this source. Never starts a sync. */
  onApplied: () => Promise<void>
}

/**
 * Settings → one source's connection. The editor only reads the server when
 * opened, keeps no credentials after closing, and saves that source alone.
 * Auto-sync switches, intervals and import scopes stay on their own controls.
 */
export function ConnectionEditor({ kind, configured, onApplied }: ConnectionEditorProps) {
  const locale = useLocale()
  const t = connectionEditorMessages[locale]
  const { source, product, accent } = sourceNames(kind)

  const [open, setOpen] = useState(false)
  const [state, setState] = useState<ConnectionState | null>(null)
  const [values, setValues] = useState<Record<string, unknown>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<ShownError | null>(null)
  const [confirm, setConfirm] = useState<'clear' | 'restore' | null>(null)
  const [pending, setPending] = useState<PendingAction | null>(null)

  // Bumped on every open and close: a response that lands after the dialog was
  // closed or reopened can never paint values, or keep a credential in memory.
  const generation = useRef(0)

  const reset = () => {
    setState(null)
    setValues({})
    setError(null)
    setConfirm(null)
    setPending(null)
    setLoading(false)
  }

  const close = () => {
    generation.current += 1
    setOpen(false)
    reset()
  }

  const load = async () => {
    const run = ++generation.current
    setLoading(true)
    setState(null)
    setValues({})
    setError(null)
    setConfirm(null)
    try {
      const next = await connectionApi.get(kind)
      if (generation.current !== run) return
      setState(next)
      setValues({ ...next.values })
    } catch (err) {
      if (generation.current !== run) return
      setError(errorCode(err) ?? 'request_failed')
    } finally {
      if (generation.current === run) setLoading(false)
    }
  }

  const openEditor = () => {
    setPending(null)
    setConfirm(null)
    setOpen(true)
    void load()
  }

  const refreshCaller = async () => {
    // The write is already persisted; a failed refresh must not turn it into a
    // save error the user would retry.
    await onApplied().catch(() => { /* best-effort refresh */ })
  }

  const save = async () => {
    if (!state) return
    const run = generation.current
    setPending('save')
    setError(null)
    try {
      await connectionApi.save(kind, values)
      toast.success(t.saved(source))
      if (generation.current === run) close()
      await refreshCaller()
    } catch (err) {
      if (generation.current === run) {
        setError(errorCode(err) ?? 'request_failed')
        setPending(null)
      }
    }
  }

  const remove = async (restore: boolean) => {
    const run = generation.current
    setPending(restore ? 'restore' : 'clear')
    setError(null)
    try {
      await connectionApi.clear(kind, restore)
      toast.success(restore ? t.restored(source) : t.cleared(source))
      if (generation.current === run) close()
      await refreshCaller()
    } catch (err) {
      if (generation.current === run) {
        setError(errorCode(err) ?? 'request_failed')
        setPending(null)
      }
    }
  }

  const errorText =
    error === null ? null : error === 'request_failed' ? t.requestFailed : t.errors[error]

  return (
    <>
      <Button
        variant="outline"
        size="xs"
        className="h-7 text-xs"
        style={{ borderColor: accent, color: accent }}
        aria-label={configured ? t.editAria(product) : t.configureAria(product)}
        title={configured ? t.editAria(product) : t.configureAria(product)}
        onClick={openEditor}
      >
        {configured ? t.edit : t.configure}
      </Button>

      <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) close() }}>
        <DialogContent className="bg-popover border-border max-w-[calc(100%-2rem)] sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-foreground">
              {t.title(source, state?.configured ?? configured)}
            </DialogTitle>
          </DialogHeader>

          <div className="max-h-[60vh] space-y-3 overflow-y-auto py-1 pr-1">
            <p className="text-xs text-muted-foreground">{t.intro}</p>
            <p className="text-xs text-muted-foreground">{t.secretHint}</p>

            {loading && (
              <p className="text-xs text-muted-foreground" role="status">{t.loading}</p>
            )}

            {!loading && !state && (
              <div className="space-y-2">
                <p className="text-xs text-destructive" role="alert">{errorText ?? t.loadFailed}</p>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => { void load() }}
                >
                  {t.retry}
                </Button>
              </div>
            )}

            {state && (
              <ConnectionFields
                state={state}
                values={values}
                onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))}
              />
            )}

            {confirm && (
              <div className="space-y-1 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2">
                <p className="text-xs text-foreground">
                  {confirm === 'restore' ? t.restoreConfirm(source) : t.clearConfirm(source)}
                </p>
              </div>
            )}

            {state && errorText && (
              <p className="text-xs text-destructive" role="alert">{errorText}</p>
            )}
          </div>

          <DialogFooter className="flex-wrap gap-2">
            {confirm ? (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirm(null)}
                  disabled={pending !== null}
                >
                  {t.keep}
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => { void remove(confirm === 'restore') }}
                  disabled={pending !== null}
                >
                  {pending === 'restore'
                    ? t.restoring
                    : pending === 'clear'
                      ? t.deleting
                      : confirm === 'restore'
                        ? t.confirmRestore
                        : t.confirmClear}
                </Button>
              </>
            ) : (
              <>
                <div className="flex flex-wrap gap-2 sm:mr-auto">
                  {state?.configured && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => { setError(null); setConfirm('clear') }}
                      disabled={pending !== null}
                    >
                      {t.clear}
                    </Button>
                  )}
                  {state?.overridden && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => { setError(null); setConfirm('restore') }}
                      disabled={pending !== null}
                    >
                      {t.restore}
                    </Button>
                  )}
                </div>
                <Button variant="ghost" size="sm" onClick={close} disabled={pending !== null}>
                  {t.cancel}
                </Button>
                <Button
                  size="sm"
                  onClick={() => { void save() }}
                  disabled={!state || pending !== null}
                  style={{ backgroundColor: `${accent}33`, color: accent }}
                >
                  {pending === 'save' ? t.saving : t.save}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
