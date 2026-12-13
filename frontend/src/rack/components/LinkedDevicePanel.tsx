/**
 * What is known about the device a mount stands for.
 *
 * A mount points at a Device Inventory entry, which the backend correlates with
 * a canvas node (IEEE, then IP) when it can. Everything here is read-only: the
 * inventory and the logical canvas own these facts, the rack only prints them
 * so the user does not have to open the other canvas to read an IP off it.
 *
 * Node values win over the inventory row's — the node is the record the user
 * curates, the inventory row is what discovery last saw — and each row is
 * dropped when neither side has anything to show. A device on no canvas still
 * prints everything discovery found; only the canvas-side rows go missing.
 */
import { useRackPalette } from '../rackTheme'
import { SectionHeader } from './SectionHeader'
import { useLocale, type Locale } from '@/lib/locale'
import { rackEditMessages } from '@/i18n/rackEdit'
import { nodeStatusLabel, nodeTypeLabel } from '@/i18n/nodeTypes'
import type { DeviceStatus, InventoryDevice } from '@/types'

interface Row {
  label: string
  value: string
  /** Technical values (IP, MAC) are set in JetBrains Mono, per the design system. */
  mono?: boolean
}

function firstOf(...values: (string | null | undefined)[]): string | null {
  for (const value of values) {
    const trimmed = value?.trim()
    if (trimmed) return trimmed
  }
  return null
}

/** Absolute local time — a rack is read at a glance, "3 days ago" hides the date. */
function formatSeen(iso: string | null | undefined, locale: Locale): string | null {
  if (!iso) return null
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleString(locale === 'zh-CN' ? 'zh-CN' : 'en-US')
}

function serviceLabel(service: { port: number | null; name: string | null }): string {
  if (service.name && service.port !== null) return `${service.name}:${service.port}`
  return service.name ?? String(service.port)
}

export function LinkedDevicePanel({
  entry,
  status,
  onLink,
}: {
  /** The inventory row behind the mount. Absent for accessories. */
  entry: InventoryDevice | null | undefined
  /** Status already resolved for the plate, so both agree on `auto`. */
  status: DeviceStatus
  /**
   * Opens the inventory picker. Omitted when relinking is not on offer — a
   * mount that does not exist yet has nothing to hang a link on, and an
   * accessory stands for no device.
   */
  onLink?: () => void
}) {
  const palette = useRackPalette()
  const locale = useLocale()
  const m = rackEditMessages[locale]
  if (!entry) return null

  const node = entry.node ?? null
  const rows: Row[] = []
  const push = (label: string, value: string | null, mono = false) => {
    if (value) rows.push({ label, value, mono })
  }

  push(m.name, firstOf(node?.label, entry.label))
  push(
    m.type,
    firstOf(
      node?.type ? nodeTypeLabel(node.type, locale) : null,
      entry.type ? nodeTypeLabel(entry.type, locale) : null,
    ),
  )
  push(m.hostname, firstOf(node?.hostname, entry.hostname))
  push(m.ip, firstOf(node?.ip, entry.ip), true)
  push(m.mac, firstOf(node?.mac, entry.mac), true)
  push(m.os, firstOf(node?.os, entry.os))
  push(m.check, firstOf(node?.checkMethod))
  push(m.canvas, firstOf(node?.designName))
  push(m.lastSeen, formatSeen(node?.lastSeen, locale))

  const services = entry.services ?? []

  // The title sits on a section rule, level with the faceplate's own, and takes
  // the status with it: the two halves of the strip must read as one row.
  const header = (
    <SectionHeader
      aside={
        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span
            aria-hidden
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: palette.status[status] }}
          />
          {nodeStatusLabel(status, locale)}
        </span>
      }
    >
      {m.linkedDevice}
    </SectionHeader>
  )

  return (
    <div aria-label={m.linkedDevice} className="flex flex-col gap-2">
      {header}

      <section className="flex flex-1 flex-col rounded border border-border bg-background p-2.5">
      {rows.length === 0 && (
        <p className="text-[11px] text-muted-foreground">{m.nothingKnown}</p>
      )}

      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        {rows.map((row) => (
          <div key={row.label} className="contents">
            <dt className="text-[11px] text-muted-foreground">{row.label}</dt>
            <dd className={`truncate text-[11px] ${row.mono ? 'font-mono' : ''}`} title={row.value}>
              {row.value}
            </dd>
          </div>
        ))}
      </dl>

      {services.length > 0 && (
        <div className="mt-2 flex flex-col gap-1">
          <span className="text-[11px] text-muted-foreground">{m.services}</span>
          <ul className="flex flex-wrap gap-1">
            {services.map((service) => (
              <li
                key={serviceLabel(service)}
                className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
              >
                {serviceLabel(service)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Discovery only guesses the canvas node behind an entry, so saying so is
          part of the reading: no canvas node means `auto` status resolves to
          `unknown` and no link can be imported. */}
      {!node && (
        <p className="mt-2 text-[11px] text-muted-foreground">{m.notOnCanvas}</p>
      )}

      {/* The device behind a plate is a choice — a placeholder created from the
          rack, or the wrong twin of two look-alikes — so it must be changeable
          from where it is read. */}
      {onLink && (
        <button
          type="button"
          onClick={onLink}
          className="mt-2 cursor-pointer text-[11px] text-primary hover:underline"
        >
          {m.linkAnother}
        </button>
      )}
      </section>
    </div>
  )
}
