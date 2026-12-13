import type { ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { withTls, type MqttConnection } from '@/utils/mqttConnection'
import { useLocale } from '@/lib/locale'
import { importCommonMessages } from '@/i18n/importCommon'

interface MqttConnectionFieldsProps {
  value: MqttConnection
  onChange: (next: MqttConnection) => void
  accent: string
  /** The source's own fields (topic, prefix…), laid in the grid after the port. */
  children?: ReactNode
  /** Extra checkboxes, after the TLS pair. */
  options?: ReactNode
}

/** Broker host, port, credentials and TLS, shared by the Zigbee and Z-Wave imports. */
export function MqttConnectionFields({ value, onChange, accent, children, options }: MqttConnectionFieldsProps) {
  const set = <K extends keyof MqttConnection>(field: K, v: MqttConnection[K]) =>
    onChange({ ...value, [field]: v })
  const t = importCommonMessages[useLocale()]

  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-3">
      <div className="col-span-2 space-y-1">
        <Label className="text-xs text-muted-foreground">{t.brokerHost}</Label>
        <Input
          value={value.host}
          onChange={(e) => set('host', e.target.value)}
          placeholder={t.brokerHostPlaceholder}
          className="font-mono text-sm bg-background border-border"
        />
      </div>
      <div className="space-y-1">
        <Label className="text-xs text-muted-foreground">{t.port}</Label>
        <Input
          value={value.port}
          onChange={(e) => onChange({ ...value, port: e.target.value, portUserEdited: true })}
          placeholder="1883"
          type="number"
          className="font-mono text-sm bg-background border-border"
        />
      </div>
      {children}
      <div className="space-y-1">
        <Label className="text-xs text-muted-foreground">{t.usernameOptional}</Label>
        <Input
          value={value.username}
          onChange={(e) => set('username', e.target.value)}
          placeholder="mqtt_user"
          className="text-sm bg-background border-border"
        />
      </div>
      <div className="space-y-1">
        <Label className="text-xs text-muted-foreground">{t.passwordOptional}</Label>
        <Input
          value={value.password}
          onChange={(e) => set('password', e.target.value)}
          placeholder="••••••••"
          type="password"
          autoComplete="new-password"
          className="text-sm bg-background border-border"
        />
      </div>
      <div className="col-span-2 flex flex-wrap items-center gap-x-6 gap-y-2 pt-1">
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={value.tls}
            onChange={(e) => onChange(withTls(value, e.target.checked))}
            className="w-3 h-3 cursor-pointer"
            style={{ accentColor: accent }}
          />
          {t.useTls}
        </label>
        <label
          className={`flex items-center gap-1.5 text-xs cursor-pointer ${
            value.tls ? 'text-destructive' : 'text-muted-foreground/40 cursor-not-allowed'
          }`}
        >
          <input
            type="checkbox"
            checked={value.tlsInsecure}
            disabled={!value.tls}
            onChange={(e) => set('tlsInsecure', e.target.checked)}
            className="w-3 h-3 accent-destructive cursor-pointer disabled:cursor-not-allowed"
          />
          {t.skipCertVerify}
        </label>
        {options}
      </div>
    </div>
  )
}
