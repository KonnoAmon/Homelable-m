import { useLocale } from '@/lib/locale'
import { importCommonMessages } from '@/i18n/importCommon'

export type ImportDestinationMode = 'pending' | 'canvas'

interface ImportDestinationProps {
  /** The radio group's name; one per modal. */
  name: string
  value: ImportDestinationMode
  onChange: (mode: ImportDestinationMode) => void
  accent: string
}

const CHOICES: { mode: ImportDestinationMode; label: 'inventoryOnly' | 'inventoryAndCanvas' }[] = [
  { mode: 'pending', label: 'inventoryOnly' },
  { mode: 'canvas', label: 'inventoryAndCanvas' },
]

/** "Send devices to": the inventory alone, or the inventory and a device pick for the canvas. */
export function ImportDestination({ name, value, onChange, accent }: ImportDestinationProps) {
  const t = importCommonMessages[useLocale()]
  return (
    <div className="space-y-2 rounded-md border border-border bg-background/60 px-3 py-2.5">
      <span className="block text-xs text-muted-foreground">{t.sendDevicesTo}</span>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
        {CHOICES.map(({ mode, label }) => (
          <label key={mode} className="flex items-center gap-1.5 cursor-pointer text-foreground">
            <input
              type="radio"
              name={name}
              checked={value === mode}
              onChange={() => onChange(mode)}
              className="cursor-pointer"
              style={{ accentColor: accent }}
            />
            {t[label]}
          </label>
        ))}
      </div>
    </div>
  )
}
