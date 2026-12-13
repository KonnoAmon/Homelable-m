import { useId } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useLocale } from '@/lib/locale'
import { proxmoxEndpointsMessages } from '@/i18n/proxmoxEndpoints'
import { IMPORTER } from '@/utils/importers'

interface ProxmoxEndpointsProps {
  values: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

/** Port left as '' while the user is retyping it; the backend rejects it at save. */
type PortValue = number | ''

interface EndpointRow {
  name: string
  host: string
  port: PortValue
  token_id: string
  /** undefined = keep the saved secret, null = clear it when saved. */
  token_secret: string | null | undefined
  token_secret_set: boolean
  verify_tls: boolean
}

const ACCENT = IMPORTER.proxmox.accent

const EMPTY_ROW: EndpointRow = {
  name: '',
  host: '',
  port: 8006,
  token_id: '',
  token_secret: undefined,
  token_secret_set: false,
  verify_tls: true,
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asPort(value: unknown): PortValue {
  if (value === '') return ''
  if (typeof value === 'number' && Number.isInteger(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const port = Number(value)
    if (Number.isInteger(port)) return port
  }
  return 8006
}

function asSecret(value: unknown): string | null | undefined {
  if (typeof value === 'string') return value
  return value === null ? null : undefined
}

/** Read the wire list defensively: the state may be partial or malformed. */
function readRows(values: Record<string, unknown>): EndpointRow[] {
  const raw: unknown = values.proxmox_endpoints
  if (!Array.isArray(raw)) return []
  const items = raw as unknown[]
  const rows: EndpointRow[] = []
  for (const item of items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const record = item as Record<string, unknown>
    rows.push({
      name: asText(record.name),
      host: asText(record.host),
      port: asPort(record.port),
      token_id: asText(record.token_id),
      token_secret: asSecret(record.token_secret),
      token_secret_set: record.token_secret_set === true,
      verify_tls: record.verify_tls !== false,
    })
  }
  return rows
}

/**
 * Keep `token_secret_set` in the list: the parent replaces its values with what
 * we emit, so dropping the marker would hide the saved-secret hint and the
 * clear action after the next edit. The server treats it as read-only.
 * An untouched secret is omitted so the server keeps it.
 */
function toWire(rows: EndpointRow[]): Record<string, unknown>[] {
  return rows.map((row) => {
    const wire: Record<string, unknown> = {
      name: row.name,
      host: row.host,
      port: row.port,
      token_id: row.token_id,
      verify_tls: row.verify_tls,
      token_secret_set: row.token_secret_set,
    }
    if (row.token_secret !== undefined) wire.token_secret = row.token_secret
    return wire
  })
}

/** Repeatable extra Proxmox hosts, rendered below the main single-host fields. */
export function ProxmoxEndpoints({ values, onChange }: ProxmoxEndpointsProps) {
  const locale = useLocale()
  const t = proxmoxEndpointsMessages[locale]
  const idPrefix = useId()
  const rows = readRows(values)

  const commit = (next: EndpointRow[]) => onChange('proxmox_endpoints', toWire(next))

  const updateRow = (index: number, patch: Partial<EndpointRow>) => {
    commit(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  }

  const addRow = () => commit([...rows, { ...EMPTY_ROW }])

  const removeRow = (index: number) => commit(rows.filter((_, i) => i !== index))

  return (
    <section className="space-y-3" aria-label={t.sectionTitle}>
      <div className="space-y-1">
        <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          {t.sectionTitle}
        </h4>
        <p className="text-[10px] text-muted-foreground leading-tight">{t.sectionHint}</p>
      </div>

      {rows.length === 0 && <p className="text-[11px] text-muted-foreground">{t.empty}</p>}

      {rows.map((row, index) => {
        const rowNumber = index + 1
        const id = (field: string) => `${idPrefix}-${index}-${field}`
        const aria = (label: string) => t.fieldAria(rowNumber, label)
        return (
          <div key={index} className="rounded-lg border border-border bg-background/40 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-foreground">{t.rowTitle(rowNumber)}</span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => removeRow(index)}
                aria-label={t.removeAria(rowNumber)}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 aria-hidden="true" />
                {t.remove}
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-2">
              <div className="space-y-1">
                <Label htmlFor={id('name')} className="text-[11px] text-muted-foreground">
                  {t.nameLabel}
                </Label>
                <Input
                  id={id('name')}
                  value={row.name}
                  onChange={(e) => updateRow(index, { name: e.target.value })}
                  placeholder={t.namePlaceholder}
                  aria-label={aria(t.nameLabel)}
                  className="font-mono text-sm bg-background border-border"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor={id('host')} className="text-[11px] text-muted-foreground">
                  {t.hostLabel}
                </Label>
                <Input
                  id={id('host')}
                  value={row.host}
                  onChange={(e) => updateRow(index, { host: e.target.value })}
                  placeholder={t.hostPlaceholder}
                  aria-label={aria(t.hostLabel)}
                  className="font-mono text-sm bg-background border-border"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor={id('port')} className="text-[11px] text-muted-foreground">
                  {t.portLabel}
                </Label>
                <Input
                  id={id('port')}
                  type="number"
                  min={1}
                  max={65535}
                  value={row.port === '' ? '' : String(row.port)}
                  onChange={(e) => {
                    const raw = e.target.value
                    const port = Number(raw)
                    updateRow(index, {
                      port: raw === '' ? '' : Number.isInteger(port) ? port : row.port,
                    })
                  }}
                  placeholder="8006"
                  aria-label={aria(t.portLabel)}
                  className="font-mono text-sm bg-background border-border"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor={id('token-id')} className="text-[11px] text-muted-foreground">
                  {t.tokenIdLabel}
                </Label>
                <Input
                  id={id('token-id')}
                  value={row.token_id}
                  onChange={(e) => updateRow(index, { token_id: e.target.value })}
                  placeholder={t.tokenIdPlaceholder}
                  aria-label={aria(t.tokenIdLabel)}
                  className="font-mono text-sm bg-background border-border"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor={id('token-secret')} className="text-[11px] text-muted-foreground">
                  {t.tokenSecretLabel}
                </Label>
                <div className="flex items-center gap-2">
                  <Input
                    id={id('token-secret')}
                    type="password"
                    autoComplete="new-password"
                    value={typeof row.token_secret === 'string' ? row.token_secret : ''}
                    onChange={(e) => updateRow(index, { token_secret: e.target.value })}
                    placeholder={
                      row.token_secret_set && row.token_secret !== null
                        ? t.secretPlaceholder
                        : '••••••••-••••-••••-••••-••••••••••••'
                    }
                    aria-label={aria(t.tokenSecretLabel)}
                    className="text-sm bg-background border-border"
                  />
                  {row.token_secret_set && row.token_secret !== null && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => updateRow(index, { token_secret: null })}
                      className="shrink-0 text-muted-foreground hover:text-destructive"
                    >
                      {t.clearSecret}
                    </Button>
                  )}
                </div>
                {row.token_secret === null ? (
                  <p className="text-[10px] text-warning leading-tight">{t.secretCleared}</p>
                ) : row.token_secret_set && typeof row.token_secret !== 'string' ? (
                  <p className="text-[10px] text-muted-foreground leading-tight">{t.secretSet}</p>
                ) : null}
              </div>

              <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer sm:col-span-2">
                <input
                  type="checkbox"
                  checked={row.verify_tls}
                  onChange={(e) => updateRow(index, { verify_tls: e.target.checked })}
                  className="w-3 h-3 cursor-pointer"
                  style={{ accentColor: ACCENT }}
                  aria-label={aria(t.verifyTls)}
                />
                {t.verifyTls}
              </label>
            </div>
          </div>
        )
      })}

      <Button type="button" variant="outline" size="sm" onClick={addRow}>
        <Plus aria-hidden="true" />
        {t.add}
      </Button>
    </section>
  )
}
