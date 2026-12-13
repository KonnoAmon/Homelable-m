/**
 * Sidebar section for rack designs: rack accessories, as drag sources.
 *
 * Devices themselves are not listed here — they live in the app's **Device
 * Inventory** (`pending_devices`), under its "Rack devices" source filter, so
 * they get the same search / filter / hide / delete tooling as scanned gear.
 * Mounting one is the `+ Device` modal's job. Accessories (blanks, shelves,
 * cable managers) are rack-only artwork with no inventory row, so they stay.
 */
import { toast } from 'sonner'
import { FACEPLATES, getFaceplate } from '../faceplates'
import { homeRackMessages } from '@/i18n/homeRack'
import { HOME_PLATES, initialMount, sizeLabel } from '../physical'
import { useRackStore } from '../store'
import { faceplateLabel } from '@/i18n/rackPorts'
import { rackViewMessages } from '@/i18n/rackView'
import { useLocale } from '@/lib/locale'
import { endDrag, startDrag } from './dragPayload'

export function AccessoryTray() {
  const locale = useLocale()
  const t = rackViewMessages[locale]
  const home = homeRackMessages[locale]
  const racks = useRackStore(s => s.racks)
  const selectedRack = useRackStore(s => s.selectedRackId)
  const deviceRack = useRackStore(s => s.devices.find(d => d.id === s.selectedDeviceId)?.rackId)
  const frame = racks.find(r => r.physical && r.id === (selectedRack ?? deviceRack))
    ?? racks.find(r => r.physical)
  const space = frame?.physical
  const accessories = FACEPLATES.filter((f) => f.kind === 'accessory')

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-2 text-sm text-foreground">
      {frame && space && (
        <>
          <h2 className="pt-2 text-xs font-semibold text-muted-foreground">{home.templates}</h2>
          <p className="my-1 text-[11px] leading-snug text-muted-foreground">{home.plan}</p>
          <ul className="space-y-1 pb-2">
            {['shelf-1u', ...HOME_PLATES].map(id => {
              const plate = getFaceplate(id)
              const label = id === 'shelf-1u' ? home.shelf : faceplateLabel(plate, locale)
              const physical = initialMount(id, space)
              return (
                <li key={id}>
                  <button type="button" draggable title={frame.name}
                    className="w-full cursor-grab rounded border border-border bg-popover px-2 py-1 text-left text-xs hover:border-primary"
                    onDragStart={e => startDrag(e.dataTransfer, { kind: 'template', id, faceplateId: id })}
                    onDragEnd={endDrag}
                    onClick={() => {
                      const store = useRackStore.getState()
                      const mounted = store.mountAccessory(id, frame.id, { physical })
                      if (mounted) store.updateDevice(mounted, { label })
                      else toast.error(home.noSpace)
                    }}>
                    {label}
                    <span className="block font-mono text-[10px] text-muted-foreground">{sizeLabel(physical)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
      <h2 className="pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t.accessories}
      </h2>
      <p className="mb-2 text-[11px] leading-snug text-muted-foreground">
        {t.accessoriesHint}
      </p>
      <ul className="space-y-1">
        {accessories.map((plate) => (
          <li
            key={plate.id}
            draggable
            onDragStart={(e) =>
              startDrag(e.dataTransfer, {
                kind: 'accessory',
                id: plate.id,
                faceplateId: plate.id,
              })
            }
            onDragEnd={endDrag}
            className="cursor-grab rounded border border-border bg-popover px-2 py-1.5 text-xs hover:border-primary"
          >
            {faceplateLabel(plate, locale)}
          </li>
        ))}
      </ul>
    </div>
  )
}
