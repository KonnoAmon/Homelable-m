import { useState } from 'react'
import { ImportModalShell } from '@/components/import/ImportModalShell'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { omadaApi, type OmadaImportModes } from '@/api/client'
import { toast } from 'sonner'
import { isCloudControllerUrl } from '@/utils/omada'
import { useConnectionTest } from '@/hooks/useConnectionTest'
import { IMPORTER } from '@/utils/importers'
import { apiErrorDetail } from '@/utils/apiError'
import { useLocale } from '@/lib/locale'
import { getOmadaImportMessages, omadaImportMessages } from '@/i18n/omadaImport'

const ACCENT = IMPORTER.omada.accent

interface OmadaImportModalProps {
  open: boolean
  onClose: () => void
  onInventoryImported?: () => void
}

interface ConnectionForm {
  url: string
  omada_id: string
  client_id: string
  client_secret: string
  site: string
  verify_tls: boolean
}

const DEFAULT_FORM: ConnectionForm = {
  url: '',
  omada_id: '',
  client_id: '',
  client_secret: '',
  site: '',
  verify_tls: false,
}

const DEFAULT_MODES: OmadaImportModes = {
  infrastructure: true,
  clients: false,
}

const SOURCES: (keyof OmadaImportModes)[] = ['infrastructure', 'clients']

export function OmadaImportModal({ open, onClose, onInventoryImported }: OmadaImportModalProps) {
  const t = omadaImportMessages[useLocale()]
  const [form, setForm] = useState<ConnectionForm>(DEFAULT_FORM)
  const [modes, setModes] = useState<OmadaImportModes>(DEFAULT_MODES)
  const connection = useConnectionTest()
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [importing, setImporting] = useState(false)

  const anyMode = modes.infrastructure || modes.clients
  const cloud = isCloudControllerUrl(form.url)
  const verifyTls = form.verify_tls || cloud

  const updateField = (field: Exclude<keyof ConnectionForm, 'verify_tls'>, value: string) =>
    setForm((f) => ({ ...f, [field]: value }))

  const toggleMode = (key: keyof OmadaImportModes) =>
    setModes((m) => ({ ...m, [key]: !m[key] }))

  const buildPayload = () => ({
    url: form.url.trim(),
    // Blank: read from a local controller, or from the server env.
    omada_id: form.omada_id.trim() || undefined,
    // Blank falls back to the server env, like every other import.
    client_id: form.client_id.trim() || undefined,
    client_secret: form.client_secret || undefined,
    site: form.site.trim(),
    verify_tls: verifyTls,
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
    const messages = getOmadaImportMessages()
    if (!form.url.trim()) { toast.error(messages.enterControllerUrl); return }
    const res = await connection.run(async () => (await omadaApi.testConnection(buildPayload())).data)
    setCounts(res?.counts ?? {})
  }

  const handleImport = async () => {
    const messages = getOmadaImportMessages()
    if (!form.url.trim()) { toast.error(messages.enterControllerUrl); return }
    if (!anyMode) { toast.error(messages.selectAtLeastOneToast); return }
    setImporting(true)
    try {
      const res = await omadaApi.importToPending(buildPayload())
      const { pending_created, pending_updated, infra_count, client_count } = res.data
      toast.success(
        messages.importSuccess(infra_count, client_count, pending_created, pending_updated),
      )
      onInventoryImported?.()
      handleClose()
    } catch (e) {
      toast.error(apiErrorDetail(e, messages.importFailed))
    } finally {
      setImporting(false)
    }
  }

  return (
    <ImportModalShell
      importer="omada"
      open={open}
      onClose={handleClose}
      connection={connection}
      onTest={handleTestConnection}
      title={t.title}
      action={{ label: t.importToInventory, onClick: handleImport, disabled: !anyMode }}
      busy={importing}
      options={
        <div className="space-y-2 rounded-md border border-border bg-background/60 px-3 py-2.5">
          <span className="block text-xs text-muted-foreground">{t.importFrom}</span>
          <div className="space-y-2">
            {SOURCES.map((key) => {
              const source = t.sources[key]
              const found = counts[key]
              return (
                <label
                  key={key}
                  className="flex items-start gap-2 text-xs cursor-pointer text-foreground"
                >
                  <input
                    type="checkbox"
                    checked={modes[key]}
                    onChange={() => toggleMode(key)}
                    aria-label={source.label}
                    className="w-3 h-3 mt-0.5 cursor-pointer"
                    style={{ accentColor: ACCENT }}
                  />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2">
                      {source.label}
                      {found !== undefined && (
                        <span style={{ color: ACCENT }}>{t.sourceFound(found)}</span>
                      )}
                    </span>
                    <span className="block text-muted-foreground/60">{source.hint}</span>
                  </span>
                </label>
              )
            })}
          </div>
          {!anyMode && (
            <span className="block text-xs text-warning">{t.selectAtLeastOne}</span>
          )}
        </div>
      }
      hint={t.footerNote}
    >
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <div className="col-span-2 space-y-1">
          <Label className="text-xs text-muted-foreground">{t.controllerUrlLabel}</Label>
          <Input
            value={form.url}
            onChange={(e) => updateField('url', e.target.value)}
            placeholder={t.controllerUrlPlaceholder}
            className="font-mono text-sm bg-background border-border"
          />
          <p className="text-[11px] text-muted-foreground/60">{t.controllerUrlHint}</p>
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{t.omadaIdLabel}</Label>
          <Input
            value={form.omada_id}
            onChange={(e) => updateField('omada_id', e.target.value)}
            placeholder={t.omadaIdPlaceholder}
            className="font-mono text-sm bg-background border-border"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{t.siteLabel}</Label>
          <Input
            value={form.site}
            onChange={(e) => updateField('site', e.target.value)}
            placeholder={t.sitePlaceholder}
            className="font-mono text-sm bg-background border-border"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{t.clientIdLabel}</Label>
          <Input
            value={form.client_id}
            onChange={(e) => updateField('client_id', e.target.value)}
            placeholder={t.clientIdPlaceholder}
            className="font-mono text-sm bg-background border-border"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{t.clientSecretLabel}</Label>
          <Input
            value={form.client_secret}
            onChange={(e) => updateField('client_secret', e.target.value)}
            placeholder={t.clientSecretPlaceholder}
            type="password"
            autoComplete="new-password"
            className="text-sm bg-background border-border"
          />
        </div>
        <p className="col-span-2 text-[11px] text-muted-foreground/60">{t.credentialsNote}</p>
        <div className="col-span-2 flex flex-wrap items-center gap-x-6 gap-y-2 pt-1">
          <label className={`flex items-center gap-1.5 text-xs text-muted-foreground ${cloud ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
            <input
              type="checkbox"
              checked={verifyTls}
              disabled={cloud}
              onChange={(e) => setForm((f) => ({ ...f, verify_tls: e.target.checked }))}
              className={`w-3 h-3 ${cloud ? 'cursor-not-allowed' : 'cursor-pointer'}`}
              style={{ accentColor: ACCENT }}
            />
            {t.verifyTls}
            <span className="text-muted-foreground/50">
              {cloud ? t.tlsCloudHint : t.tlsSelfSignedHint}
            </span>
          </label>
        </div>
      </div>
    </ImportModalShell>
  )
}
