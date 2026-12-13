import { Filter } from 'lucide-react'
import { useLocale } from '@/lib/locale'
import { purposeFilterMessages } from '@/i18n/purposeFilter'
import type { PurposeOption } from '@/utils/purposeFilter'

interface PurposeFilterProps {
  /** Options computed once by the parent canvas. */
  options: PurposeOption[]
  /** Selected purpose, or null for "all". */
  value: string | null
  onChange: (purpose: string | null) => void
}

/**
 * Small top-right canvas select: all purposes, then every purpose currently
 * used with its device count. Renders nothing when the canvas has no purpose,
 * so it does not take space on ordinary or empty canvases.
 */
export function PurposeFilter({ options, value, onChange }: PurposeFilterProps) {
  const locale = useLocale()
  const t = purposeFilterMessages[locale]

  if (options.length === 0) return null

  return (
    <div
      data-testid="purpose-filter"
      className="nodrag nowheel absolute right-4 top-4 z-[1000] flex items-center gap-1.5 rounded-md border border-border bg-popover/95 px-2 py-1 text-xs text-popover-foreground shadow-md backdrop-blur-sm"
      style={{ pointerEvents: 'all' }}
    >
      <Filter size={12} aria-hidden="true" className="shrink-0 text-muted-foreground" />
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? null : e.target.value)}
        aria-label={t.label}
        title={t.label}
        className="max-w-[11rem] cursor-pointer truncate bg-transparent text-xs text-popover-foreground outline-none"
      >
        <option value="">{t.allPurposes}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {t.option(option.value, option.count)}
          </option>
        ))}
      </select>
    </div>
  )
}
