import { useState } from 'react'
import { ImportModalShell } from '@/components/import/ImportModalShell'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { unifiApi, type UnifiImportModes } from '@/api/client'
import { toast } from 'sonner'
import { getLocale, useLocale } from '@/lib/locale'
import { integrationsMessages } from '@/i18n/integrations'
import { useConnectionTest } from '@/hooks/useConnectionTest'
import { IMPORTER } from '@/utils/importers'
import { apiErrorDetail } from '@/utils/apiError'

const ACCENT = IMPORTER.unifi.accent

interface UnifiImportModalProps {
  open: boolean
  onClose: () => void
  onInventoryImported?: () => void
}

interface ConnectionForm {
  host: string
  port: string
  site: string
  api_key: string
  username: string
  password: string
  verify_tls: boolean
}

const DEFAULT_FORM: ConnectionForm = {
  host: '',
  port: '443',
  site: 'default',
  api_key: '',
  username: '',
  password: '',
  verify_tls: false,
}

const DEFAULT_MODES: UnifiImportModes = {
  infrastructure: true,
  known_clients: false,
  active_clients: false,
}

/**
 * The controller holds three inventories and they are not interchangeable, so
 * each is its own opt-in rather than one "import everything" button.
 */
const SOURCES: {
  key: keyof UnifiImportModes
  endpoint: string
}[] = [
  { key: 'infrastructure', endpoint: 'stat/device' },
  { key: 'known_clients', endpoint: 'list/user' },
  { key: 'active_clients', endpoint: 'stat/sta' },
]

export function UnifiImportModal({ open, onClose, onInventoryImported }: UnifiImportModalProps) {
  const locale = useLocale()
  const t = integrationsMessages[locale].unifi
  const [form, setForm] = useState<ConnectionForm>(DEFAULT_FORM)
  const [modes, setModes] = useState<UnifiImportModes>(DEFAULT_MODES)
  const connection = useConnectionTest(t.connectionFailed)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [importing, setImporting] = useState(false)

  const anyMode = modes.infrastructure || modes.known_clients || modes.active_clients

  const updateField = (field: keyof ConnectionForm, value: string) =>
    setForm((f) => ({ ...f, [field]: value }))

  const toggleMode = (key: keyof UnifiImportModes) =>
    setModes((m) => ({ ...m, [key]: !m[key] }))

  const buildPayload = () => ({
    host: form.host.trim(),
    port: Number(form.port) || 443,
    site: form.site.trim() || 'default',
    // Blank falls back to the server env, like every other import. The
    // backend prefers the key when both a key and a login are sent.
    api_key: form.api_key.trim() || undefined,
    username: form.username.trim() || undefined,
    password: form.password || undefined,
    verify_tls: form.verify_tls,
    modes,
  })

  const handleClose = () => {
    setForm(DEFAULT_FORM)
    setModes(DEFAULT_MODES)
    connection.reset()
    setCounts({})
    onClose()
  }

  const handleTestConnection = async () => {
    if (!form.host.trim()) { toast.error(t.hostRequired); return }
    const res = await connection.run(async () => (await unifiApi.testConnection(buildPayload())).data)
    setCounts(res?.counts ?? {})
  }

  const handleImport = async () => {
    if (!form.host.trim()) { toast.error(t.hostRequired); return }
    if (!anyMode) { toast.error(t.selectAtLeastOneToast); return }
    setImporting(true)
    try {
      const res = await unifiApi.importToPending(buildPayload())
      const { pending_created, pending_updated, infra_count, client_count } = res.data
      const messages = integrationsMessages[getLocale()].unifi
      toast.success(
        messages.importSuccess(infra_count, client_count, pending_created, pending_updated),
      )
      onInventoryImported?.()
      handleClose()
    } catch (e) {
      toast.error(apiErrorDetail(e, integrationsMessages[getLocale()].unifi.importFailed))
    } finally {
      setImporting(false)
    }
  }

  return (
    <ImportModalShell
      importer="unifi"
      open={open}
      onClose={handleClose}
      connection={connection}
      onTest={handleTestConnection}
      action={{ label: t.importToInventory, onClick: handleImport, disabled: !anyMode }}
      busy={importing}
      title={t.title}
      wide
      options={
        <div className="space-y-2 rounded-md border border-border bg-background/60 px-3 py-2.5">
          <span className="block text-xs text-muted-foreground">{t.importFrom}</span>
          <div className="grid gap-x-4 gap-y-2 sm:grid-cols-3">
            {SOURCES.map((s) => (
              <label
                key={s.key}
                className="flex items-start gap-2 text-xs cursor-pointer text-foreground"
              >
                <input
                  type="checkbox"
                  checked={modes[s.key]}
                  onChange={() => toggleMode(s.key)}
                  aria-label={t.sources[s.key].label}
                  className="w-3 h-3 mt-0.5 cursor-pointer"
                  style={{ accentColor: ACCENT }}
                />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-x-2">
                    {t.sources[s.key].label}
                    <code className="font-mono text-[10px] text-muted-foreground/70">{s.endpoint}</code>
                    {counts[s.key] !== undefined && (
                      <span style={{ color: ACCENT }}>{t.sourceFound(counts[s.key])}</span>
                    )}
                  </span>
                  <span className="block text-muted-foreground/60">{t.sources[s.key].hint}</span>
                </span>
              </label>
            ))}
          </div>
          {!anyMode && (
            <span className="block text-xs text-warning">{t.selectAtLeastOne}</span>
          )}
        </div>
      }
      hint={t.footerNote}
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3">
        <div className="col-span-2 space-y-1">
          <Label className="text-xs text-muted-foreground">{t.controllerHostLabel}</Label>
          <Input
            value={form.host}
            onChange={(e) => updateField('host', e.target.value)}
            placeholder={t.hostPlaceholder}
            className="font-mono text-sm bg-background border-border"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{t.portLabel}</Label>
          <Input
            value={form.port}
            onChange={(e) => updateField('port', e.target.value)}
            placeholder="443"
            type="number"
            className="font-mono text-sm bg-background border-border"
          />
          <p className="text-[11px] text-muted-foreground/60">{t.portHint}</p>
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{t.siteLabel}</Label>
          <Input
            value={form.site}
            onChange={(e) => updateField('site', e.target.value)}
            placeholder="default"
            className="font-mono text-sm bg-background border-border"
          />
        </div>
        <div className="col-span-2 space-y-1">
          <Label htmlFor="unifi-api-key" className="text-xs text-muted-foreground">
            {t.apiKeyLabel}
          </Label>
          <Input
            id="unifi-api-key"
            value={form.api_key}
            onChange={(e) => updateField('api_key', e.target.value)}
            placeholder={t.apiKeyPlaceholder}
            type="password"
            autoComplete="off"
            className="font-mono text-sm bg-background border-border"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{t.usernameLabel}</Label>
          <Input
            value={form.username}
            onChange={(e) => updateField('username', e.target.value)}
            placeholder="admin"
            className="text-sm bg-background border-border"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{t.passwordLabel}</Label>
          <Input
            value={form.password}
            onChange={(e) => updateField('password', e.target.value)}
            placeholder="••••••••"
            type="password"
            autoComplete="new-password"
            className="text-sm bg-background border-border"
          />
        </div>
        <p className="col-span-2 sm:col-span-4 text-[11px] text-muted-foreground/60">
          {t.credentialsNote}
        </p>
        <div className="col-span-2 sm:col-span-4 flex flex-wrap items-center gap-x-6 gap-y-2 pt-1">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={form.verify_tls}
              onChange={(e) => setForm((f) => ({ ...f, verify_tls: e.target.checked }))}
              className="w-3 h-3 cursor-pointer"
              style={{ accentColor: ACCENT }}
            />
            {t.verifyTls}
            <span className="text-muted-foreground/50">{t.verifyTlsHint}</span>
          </label>
        </div>
      </div>
    </ImportModalShell>
  )
}
