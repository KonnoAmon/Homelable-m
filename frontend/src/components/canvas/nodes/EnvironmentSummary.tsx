import type { EnvironmentField, NodeData } from '@/types'
import { environmentFields, environmentValue, selectedEnvironmentFields } from '@/utils/deviceEnvironment'
import { environmentMessages } from '@/i18n/environment'
import { useLocale } from '@/lib/locale'

interface EnvironmentSummaryProps {
  data: NodeData
  /** Subtext colour supplied by the node's current theme. */
  color: string
  /** Optional divider colour. A summary with nothing to show renders no divider. */
  dividerColor?: string
  /**
   * Use the shorter line that fits inside a container's existing bottom padding.
   * Proxmox guests keep their absolute positions; the footer does not push them.
   */
  compact?: boolean
}

interface SummaryItem {
  field: EnvironmentField
  label: string
  value: string
}

const knownFields: ReadonlySet<string> = new Set<string>(environmentFields)

/**
 * One compact, ellipsised line of device environment facts.
 *
 * The text sits in an absolutely positioned layer inside a fixed-height wrapper,
 * so a long OS or CPU string cannot widen a narrow node. The title carries the
 * complete text, including values clipped by the visible line.
 */
export function EnvironmentSummary({ data, color, dividerColor, compact }: EnvironmentSummaryProps) {
  const locale = useLocale()
  const seen = new Set<EnvironmentField>()
  const items: SummaryItem[] = []

  for (const field of selectedEnvironmentFields(data)) {
    if (!knownFields.has(field) || seen.has(field)) continue
    seen.add(field)
    const value = environmentValue(data, field)
    if (!value.trim()) continue
    items.push({ field, label: environmentMessages[locale].fields[field], value })
  }

  if (!items.length) return null

  const title = `${environmentMessages[locale].title}: ${items
    .map(({ label, value }) => `${label}: ${value}`)
    .join(' · ')}`

  return (
    <div
      className={compact ? 'relative h-4 shrink-0' : 'relative h-[18px] shrink-0'}
      style={!compact && dividerColor ? { borderTop: `1px solid ${dividerColor}` } : undefined}
      data-testid="environment-summary"
      role="group"
      aria-label={title}
      title={title}
    >
      <div
        className="absolute inset-0 flex items-center overflow-hidden whitespace-nowrap px-2.5 font-mono text-[10px]"
        style={{ color }}
      >
        {items.map(({ field, label, value }, index) => (
          <span key={field} className="flex min-w-0 shrink items-center gap-1">
            {index > 0 && <span className="shrink-0 opacity-40">·</span>}
            <span className="shrink-0 opacity-70">{label}</span>
            <span className="min-w-0 truncate">{value}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
