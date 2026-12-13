import type { ChangeEvent, ReactNode } from 'react'
import type { ConnectionState } from '@/api/connections'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { connectionFieldsMessages } from '@/i18n/connectionFields'
import { useLocale } from '@/lib/locale'
import { ProxmoxEndpoints } from './ProxmoxEndpoints'

type Messages = (typeof connectionFieldsMessages)['en']
type Values = Record<string, unknown>
type Change = (key: string, value: unknown) => void

interface FieldsProps {
  state: ConnectionState
  values: Values
  onChange: Change
}

interface FormProps extends FieldsProps {
  t: Messages
}

const WIDE = 'sm:col-span-2'

function fieldId(state: ConnectionState, name: string): string {
  return `connection-${state.kind}-${name}`
}

function textOf(value: unknown): string {
  if (value === null || value === undefined) return ''
  return typeof value === 'string' ? value : String(value)
}

function boolOf(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function Section({
  title, description, children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="space-y-2" aria-label={title}>
      <div className="space-y-1">
        <h4 className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          {title}
        </h4>
        {description && <p className="text-[10px] leading-tight text-muted-foreground">{description}</p>}
      </div>
      <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">{children}</div>
    </section>
  )
}

function FieldHint({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="text-[10px] leading-tight text-muted-foreground">
      {children}
    </p>
  )
}

function TextField({
  state, values, onChange, name, label, hint, placeholder, type = 'text', wide, mono = true,
  autoComplete = 'off',
}: FormProps & {
  name: string
  label: string
  hint?: string
  placeholder?: string
  type?: 'text' | 'url' | 'email'
  wide?: boolean
  mono?: boolean
  autoComplete?: string
}) {
  const id = fieldId(state, name)
  const hintId = `${id}-hint`
  return (
    <div className={`min-w-0 space-y-1 ${wide ? WIDE : ''}`}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
      <Input
        id={id}
        name={name}
        type={type}
        value={textOf(values[name])}
        onChange={(event) => onChange(name, event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        spellCheck={false}
        aria-describedby={hint ? hintId : undefined}
        className={`text-sm ${mono ? 'font-mono' : ''}`}
      />
      {hint && <FieldHint id={hintId}>{hint}</FieldHint>}
    </div>
  )
}

function NumberField({
  state, values, onChange, name, label, hint, placeholder, min, max, wide, allowNull = false,
}: FormProps & {
  name: string
  label: string
  hint?: string
  placeholder?: string
  min?: number
  max?: number
  wide?: boolean
  /** A blank input means "use the default" instead of leaving the value unchanged. */
  allowNull?: boolean
}) {
  const id = fieldId(state, name)
  const hintId = `${id}-hint`
  return (
    <div className={`min-w-0 space-y-1 ${wide ? WIDE : ''}`}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
      <Input
        id={id}
        name={name}
        type="number"
        inputMode="numeric"
        value={textOf(values[name])}
        min={min}
        max={max}
        step={1}
        onChange={(event) => {
          const raw = event.target.value
          if (raw.trim() === '') {
            onChange(name, allowNull ? null : undefined)
            return
          }
          const parsed = Number(raw)
          if (Number.isFinite(parsed)) onChange(name, parsed)
        }}
        placeholder={placeholder}
        autoComplete="off"
        aria-describedby={hint ? hintId : undefined}
        className="font-mono text-sm"
      />
      {hint && <FieldHint id={hintId}>{hint}</FieldHint>}
    </div>
  )
}

function SecretField({
  state, values, onChange, t, name, label, hint, placeholder, multiline = false,
}: FormProps & {
  name: string
  label: string
  hint?: string
  placeholder?: string
  multiline?: boolean
}) {
  const id = fieldId(state, name)
  const statusId = `${id}-status`
  const hintId = `${id}-hint`
  const value = values[name]
  const configured = state.secrets.includes(name)
  const entered = typeof value === 'string' && value.length > 0
  const clearing = value === null

  const status = clearing
    ? t.secretWillClear
    : entered
      ? (configured ? t.secretWillReplace : t.secretNew)
      : (configured ? t.secretConfigured : t.secretNotConfigured)

  const describedBy = [statusId, hint ? hintId : ''].filter(Boolean).join(' ')
  const inputClass = 'text-sm font-mono'
  const common = {
    id,
    name,
    value: typeof value === 'string' ? value : '',
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(name, event.target.value),
    placeholder,
    autoComplete: 'new-password',
    spellCheck: false,
    'aria-describedby': describedBy,
  }

  return (
    <div className={`min-w-0 space-y-1 ${multiline ? WIDE : ''}`}>
      <div className="flex min-h-4 items-center justify-between gap-2">
        <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
        {configured && !clearing && (
          <span className="rounded border border-border px-1.5 py-0.5 text-[9px] text-muted-foreground">
            {t.saved}
          </span>
        )}
      </div>
      {multiline ? (
        <Textarea {...common} rows={5} className={`${inputClass} min-h-24 resize-y`} />
      ) : (
        <Input {...common} type="password" className={inputClass} />
      )}
      <div className="flex items-start justify-between gap-2">
        <p
          id={statusId}
          role={clearing ? 'status' : undefined}
          className={`text-[10px] leading-tight ${clearing ? 'text-warning' : 'text-muted-foreground'}`}
        >
          {status}
        </p>
        {(configured || entered || clearing) && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => onChange(name, clearing ? '' : null)}
            aria-label={clearing ? t.undoClearSecretAria(label) : t.clearSecretAria(label)}
            className={`h-6 shrink-0 px-1.5 text-[10px] ${clearing ? 'text-muted-foreground' : 'text-destructive'}`}
          >
            {clearing ? t.undoClear : t.clear}
          </Button>
        )}
      </div>
      {hint && <FieldHint id={hintId}>{hint}</FieldHint>}
    </div>
  )
}

function CheckboxField({
  state, values, onChange, name, label, hint, wide, fallback = false,
}: FormProps & {
  name: string
  label: string
  hint?: string
  wide?: boolean
  fallback?: boolean
}) {
  const id = fieldId(state, name)
  const hintId = `${id}-hint`
  return (
    <div className={`min-w-0 ${wide ? WIDE : ''}`}>
      <label htmlFor={id} className="flex cursor-pointer items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-xs text-foreground">{label}</span>
          {hint && (
            <span id={hintId} className="block text-[10px] leading-tight text-muted-foreground">
              {hint}
            </span>
          )}
        </span>
        <input
          id={id}
          name={name}
          type="checkbox"
          checked={boolOf(values[name], fallback)}
          onChange={(event) => onChange(name, event.target.checked)}
          aria-describedby={hint ? hintId : undefined}
          className="mt-0.5 h-3 w-3 shrink-0 cursor-pointer accent-primary"
        />
      </label>
    </div>
  )
}

function GitFields({ state, values, onChange, t }: FormProps) {
  const { labels, placeholders: p, hints: h } = t
  return (
    <>
      <Section title={t.groups.repository}>
        <TextField state={state} values={values} onChange={onChange} t={t} wide
          name="git_sync_repo_url" label={labels.git_sync_repo_url}
          placeholder={p.git_sync_repo_url} hint={h.git_sync_repo_url} />
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="git_sync_branch" label={labels.git_sync_branch}
          placeholder={p.git_sync_branch} hint={h.git_sync_branch} />
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="git_sync_path" label={labels.git_sync_path}
          placeholder={p.git_sync_path} hint={h.git_sync_path} />
      </Section>

      <Section title={t.groups.authentication} description={t.notes.gitAuthentication}>
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="git_sync_username" label={labels.git_sync_username}
          placeholder={p.git_sync_username} hint={h.git_sync_username} />
        <SecretField state={state} values={values} onChange={onChange} t={t}
          name="git_sync_token" label={labels.git_sync_token}
          placeholder={p.git_sync_token} hint={h.git_sync_token} />
        <SecretField state={state} values={values} onChange={onChange} t={t} multiline
          name="git_sync_ssh_key" label={labels.git_sync_ssh_key}
          placeholder={p.git_sync_ssh_key} hint={t.notes.gitSshKey} />
      </Section>

      <Section title={t.groups.advanced}>
        <TextField state={state} values={values} onChange={onChange} t={t} mono={false}
          name="git_sync_author_name" label={labels.git_sync_author_name}
          placeholder={p.git_sync_author_name} hint={h.git_sync_author_name} />
        <TextField state={state} values={values} onChange={onChange} t={t} type="email" mono={false}
          name="git_sync_author_email" label={labels.git_sync_author_email}
          placeholder={p.git_sync_author_email} hint={h.git_sync_author_email} />
        <CheckboxField state={state} values={values} onChange={onChange} t={t} wide
          name="git_sync_mask_passwords" label={labels.git_sync_mask_passwords}
          hint={h.git_sync_mask_passwords} />
      </Section>
    </>
  )
}

function ZigbeeFields({ state, values, onChange, t }: FormProps) {
  const { labels, placeholders: p, hints: h } = t
  return (
    <>
      <Section title={t.groups.broker}>
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="zigbee_mqtt_host" label={labels.zigbee_mqtt_host}
          placeholder={p.zigbee_mqtt_host} hint={h.zigbee_mqtt_host} />
        <NumberField state={state} values={values} onChange={onChange} t={t} min={1} max={65535}
          name="zigbee_mqtt_port" label={labels.zigbee_mqtt_port}
          placeholder={p.zigbee_mqtt_port} hint={h.zigbee_mqtt_port} />
        <TextField state={state} values={values} onChange={onChange} t={t} wide
          name="zigbee_base_topic" label={labels.zigbee_base_topic}
          placeholder={p.zigbee_base_topic} hint={h.zigbee_base_topic} />
      </Section>

      <Section title={t.groups.authentication}>
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="zigbee_mqtt_username" label={labels.zigbee_mqtt_username}
          placeholder={p.zigbee_mqtt_username} />
        <SecretField state={state} values={values} onChange={onChange} t={t}
          name="zigbee_mqtt_password" label={labels.zigbee_mqtt_password}
          placeholder={p.zigbee_mqtt_password} />
      </Section>

      <Section title={t.groups.tls}>
        <CheckboxField state={state} values={values} onChange={onChange} t={t} wide
          name="zigbee_mqtt_tls" label={labels.zigbee_mqtt_tls} hint={h.zigbee_mqtt_tls} />
        <CheckboxField state={state} values={values} onChange={onChange} t={t} wide
          name="zigbee_mqtt_tls_insecure" label={labels.zigbee_mqtt_tls_insecure}
          hint={h.zigbee_mqtt_tls_insecure} />
      </Section>
    </>
  )
}

function ZwaveFields({ state, values, onChange, t }: FormProps) {
  const { labels, placeholders: p, hints: h } = t
  return (
    <>
      <Section title={t.groups.broker}>
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="zwave_mqtt_host" label={labels.zwave_mqtt_host}
          placeholder={p.zwave_mqtt_host} hint={h.zwave_mqtt_host} />
        <NumberField state={state} values={values} onChange={onChange} t={t} min={1} max={65535}
          name="zwave_mqtt_port" label={labels.zwave_mqtt_port}
          placeholder={p.zwave_mqtt_port} hint={h.zwave_mqtt_port} />
      </Section>

      <Section title={t.groups.gateway}>
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="zwave_prefix" label={labels.zwave_prefix}
          placeholder={p.zwave_prefix} hint={h.zwave_prefix} />
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="zwave_gateway_name" label={labels.zwave_gateway_name}
          placeholder={p.zwave_gateway_name} hint={h.zwave_gateway_name} />
      </Section>

      <Section title={t.groups.authentication}>
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="zwave_mqtt_username" label={labels.zwave_mqtt_username}
          placeholder={p.zwave_mqtt_username} />
        <SecretField state={state} values={values} onChange={onChange} t={t}
          name="zwave_mqtt_password" label={labels.zwave_mqtt_password}
          placeholder={p.zwave_mqtt_password} />
      </Section>

      <Section title={t.groups.tls}>
        <CheckboxField state={state} values={values} onChange={onChange} t={t} wide
          name="zwave_mqtt_tls" label={labels.zwave_mqtt_tls} hint={h.zwave_mqtt_tls} />
        <CheckboxField state={state} values={values} onChange={onChange} t={t} wide
          name="zwave_mqtt_tls_insecure" label={labels.zwave_mqtt_tls_insecure}
          hint={h.zwave_mqtt_tls_insecure} />
      </Section>
    </>
  )
}

function ProxmoxFields({ state, values, onChange, t }: FormProps) {
  const { labels, placeholders: p, hints: h } = t
  return (
    <>
      <Section title={t.groups.server}>
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="proxmox_host" label={labels.proxmox_host}
          placeholder={p.proxmox_host} hint={h.proxmox_host} />
        <NumberField state={state} values={values} onChange={onChange} t={t} min={1} max={65535}
          name="proxmox_port" label={labels.proxmox_port}
          placeholder={p.proxmox_port} hint={h.proxmox_port} />
      </Section>

      <Section title={t.groups.authentication} description={t.notes.proxmoxToken}>
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="proxmox_token_id" label={labels.proxmox_token_id}
          placeholder={p.proxmox_token_id} hint={h.proxmox_token_id} />
        <SecretField state={state} values={values} onChange={onChange} t={t}
          name="proxmox_token_secret" label={labels.proxmox_token_secret}
          placeholder={p.proxmox_token_secret} />
      </Section>

      <Section title={t.groups.tls}>
        <CheckboxField state={state} values={values} onChange={onChange} t={t} wide fallback
          name="proxmox_verify_tls" label={labels.proxmox_verify_tls}
          hint={h.proxmox_verify_tls} />
      </Section>

      <ProxmoxEndpoints values={values} onChange={onChange} />
    </>
  )
}

function UnraidFields({ state, values, onChange, t }: FormProps) {
  const { labels, placeholders: p, hints: h } = t
  return (
    <>
      <Section title={t.groups.server}>
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="unraid_host" label={labels.unraid_host}
          placeholder={p.unraid_host} hint={h.unraid_host} />
        <NumberField state={state} values={values} onChange={onChange} t={t} min={1} max={65535} allowNull
          name="unraid_port" label={labels.unraid_port}
          placeholder={p.unraid_port} hint={h.unraid_port} />
        <CheckboxField state={state} values={values} onChange={onChange} t={t} wide
          name="unraid_use_https" label={labels.unraid_use_https} hint={h.unraid_use_https} />
      </Section>

      <Section title={t.groups.authentication}>
        <SecretField state={state} values={values} onChange={onChange} t={t}
          name="unraid_api_key" label={labels.unraid_api_key}
          placeholder={p.unraid_api_key} />
      </Section>

      <Section title={t.groups.tls}>
        <CheckboxField state={state} values={values} onChange={onChange} t={t} wide
          name="unraid_verify_tls" label={labels.unraid_verify_tls} hint={h.unraid_verify_tls} />
      </Section>
    </>
  )
}

function UnifiFields({ state, values, onChange, t }: FormProps) {
  const { labels, placeholders: p, hints: h } = t
  return (
    <>
      <Section title={t.groups.controller}>
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="unifi_host" label={labels.unifi_host}
          placeholder={p.unifi_host} hint={h.unifi_host} />
        <NumberField state={state} values={values} onChange={onChange} t={t} min={1} max={65535}
          name="unifi_port" label={labels.unifi_port}
          placeholder={p.unifi_port} hint={h.unifi_port} />
        <TextField state={state} values={values} onChange={onChange} t={t} wide
          name="unifi_site" label={labels.unifi_site}
          placeholder={p.unifi_site} hint={h.unifi_site} />
      </Section>

      <Section title={t.groups.credentials} description={t.notes.unifiCredentials}>
        <SecretField state={state} values={values} onChange={onChange} t={t} name="unifi_api_key"
          label={labels.unifi_api_key} placeholder={p.unifi_api_key} />
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="unifi_username" label={labels.unifi_username} placeholder={p.unifi_username} />
        <SecretField state={state} values={values} onChange={onChange} t={t}
          name="unifi_password" label={labels.unifi_password} placeholder={p.unifi_password} />
      </Section>

      <Section title={t.groups.tls}>
        <CheckboxField state={state} values={values} onChange={onChange} t={t} wide
          name="unifi_verify_tls" label={labels.unifi_verify_tls} hint={h.unifi_verify_tls} />
      </Section>
    </>
  )
}

function OmadaFields({ state, values, onChange, t }: FormProps) {
  const { labels, placeholders: p, hints: h } = t
  return (
    <>
      <Section title={t.groups.controller}>
        <TextField state={state} values={values} onChange={onChange} t={t} wide type="url"
          name="omada_url" label={labels.omada_url}
          placeholder={p.omada_url} hint={h.omada_url} />
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="omada_id" label={labels.omada_id}
          placeholder={p.omada_id} hint={h.omada_id} />
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="omada_site" label={labels.omada_site}
          placeholder={p.omada_site} hint={h.omada_site} />
      </Section>

      <Section title={t.groups.credentials}>
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="omada_client_id" label={labels.omada_client_id}
          placeholder={p.omada_client_id} hint={h.omada_client_id} />
        <SecretField state={state} values={values} onChange={onChange} t={t}
          name="omada_client_secret" label={labels.omada_client_secret}
          placeholder={p.omada_client_secret} hint={h.omada_client_secret} />
      </Section>

      <Section title={t.groups.tls}>
        <CheckboxField state={state} values={values} onChange={onChange} t={t} wide
          name="omada_verify_tls" label={labels.omada_verify_tls} hint={h.omada_verify_tls} />
      </Section>
    </>
  )
}

function TailscaleFields({ state, values, onChange, t }: FormProps) {
  const { labels, placeholders: p, hints: h } = t
  return (
    <>
      <Section title={t.groups.tailnet}>
        <TextField state={state} values={values} onChange={onChange} t={t} wide
          name="tailscale_tailnet" label={labels.tailscale_tailnet}
          placeholder={p.tailscale_tailnet} hint={h.tailscale_tailnet} />
      </Section>

      <Section title={t.groups.credentials} description={t.notes.tailscaleCredentials}>
        <SecretField state={state} values={values} onChange={onChange} t={t}
          name="tailscale_api_key" label={labels.tailscale_api_key}
          placeholder={p.tailscale_api_key} hint={h.tailscale_api_key} />
        <TextField state={state} values={values} onChange={onChange} t={t}
          name="tailscale_oauth_client_id" label={labels.tailscale_oauth_client_id}
          placeholder={p.tailscale_oauth_client_id} hint={h.tailscale_oauth_client_id} />
        <SecretField state={state} values={values} onChange={onChange} t={t}
          name="tailscale_oauth_client_secret" label={labels.tailscale_oauth_client_secret}
          placeholder={p.tailscale_oauth_client_secret} hint={h.tailscale_oauth_client_secret} />
      </Section>
    </>
  )
}

/**
 * Every editable connection field, controlled by the editor's `values` draft.
 * This component owns no state and has no save action: credentials are omitted
 * from `state.values`, so a blank secret input means "keep the saved one" and
 * the Clear action writes `null` to tell the server to remove it.
 */
export function ConnectionFields({ state, values, onChange }: FieldsProps) {
  const t = connectionFieldsMessages[useLocale()]
  const props: FormProps = { state, values, onChange, t }

  return (
    <div className="space-y-5">
      {state.kind === 'git' && <GitFields {...props} />}
      {state.kind === 'zigbee' && <ZigbeeFields {...props} />}
      {state.kind === 'zwave' && <ZwaveFields {...props} />}
      {state.kind === 'proxmox' && <ProxmoxFields {...props} />}
      {state.kind === 'unraid' && <UnraidFields {...props} />}
      {state.kind === 'unifi' && <UnifiFields {...props} />}
      {state.kind === 'omada' && <OmadaFields {...props} />}
      {state.kind === 'tailscale' && <TailscaleFields {...props} />}
    </div>
  )
}
