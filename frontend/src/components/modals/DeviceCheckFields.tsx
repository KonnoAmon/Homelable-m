import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { nodeEditorMessages } from '@/i18n/nodeEditor'
import { useLocale } from '@/lib/locale'
import type { CheckMethod } from '@/types'
import type { CheckDraft, deviceCheckForm } from '@/utils/deviceCheckForm'
import modalStyles from './modal-interactive.module.css'

const METHODS: CheckMethod[] = ['ping', 'http', 'https', 'tcp', 'ssh', 'prometheus', 'health', 'none']

interface Props {
  check: ReturnType<typeof deviceCheckForm>
  onChange: (draft: CheckDraft) => void
}

export function DeviceCheckFields({ check, onChange }: Props) {
  const t = nodeEditorMessages[useLocale()]
  const { draft, ips, address, recommended, method, target } = check
  if (recommended === 'none') return null
  const autoLabel = t.automaticCheck(t.checkMethods[recommended])
  const placeholder = method === 'ping' || method === 'ssh' ? t.checkHost
    : method === 'tcp' ? t.checkHostPort : t.checkTargetPlaceholder

  return (
    <div className={`grid gap-x-3 gap-y-1.5 ${method === 'ping' ? 'grid-cols-2' : 'grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'}`}>
      <div className="flex flex-col gap-1.5">
        <Label className="text-xs text-muted-foreground">{t.checkMethod}</Label>
        <Select value={draft.method ?? 'auto'} onValueChange={(value) => {
          if (!value) return
          onChange(value === 'auto' ? { ip: draft.ip } : { ...draft, method: value as CheckMethod })
        }}>
          <SelectTrigger className={`bg-secondary border-border text-sm h-8 w-full cursor-pointer ${modalStyles['modal-interactive']} ${modalStyles['modal-radius']}`} aria-label={t.checkMethodSelector}>
            <SelectValue>{draft.method ? t.checkMethods[method] : autoLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent className="bg-secondary border-border w-max min-w-(--anchor-width)">
            <SelectItem value="auto" className="text-sm">{autoLabel}</SelectItem>
            {METHODS.map((m) => (
              <SelectItem key={m} value={m} className="text-sm">{t.checkMethods[m]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {method !== 'none' && (
        <div className="flex flex-col gap-1.5 min-w-0">
          <Label className="text-xs text-muted-foreground">{t.checkTarget}</Label>
          <div className="relative">
            <Input
              aria-label={t.checkTarget}
              value={target}
              title={target}
              onChange={(e) => onChange({ method, target: e.target.value })}
              onBlur={() => {
                if (draft.target !== undefined && !draft.target.trim()) onChange({ method })
              }}
              placeholder={placeholder}
              className={`bg-secondary border-border font-mono md:text-xs h-8 ${ips.length ? 'pr-8' : ''} ${modalStyles['modal-radius']}`}
            />
            {ips.length > 0 && (
              <Select value={draft.target == null ? address : ''} onValueChange={(value) => {
                if (value) onChange({ method: draft.method, ip: value === ips[0] ? undefined : value })
              }}>
                <SelectTrigger
                  aria-label={t.chooseDeviceIp}
                  title={t.chooseDeviceIp}
                  className="absolute top-0 right-0 h-8 w-8 justify-center border-0 px-0 cursor-pointer dark:bg-transparent hover:bg-muted"
                />
                <SelectContent align="end" alignItemWithTrigger={false} className="w-max max-w-[85vw] bg-secondary border-border">
                  {ips.map((ip, i) => (
                    <SelectItem key={ip} value={ip} className="font-mono text-xs">
                      {i === 0 ? t.defaultIp(ip) : ip}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>
      )}
      {method === 'ping' && (
        <p className="col-span-2 text-[11px] leading-4 text-muted-foreground">{t.arpHint}</p>
      )}
    </div>
  )
}
