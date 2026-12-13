import { HousePlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { homeRackMessages } from '@/i18n/homeRack'
import { faceplateLabel } from '@/i18n/rackPorts'
import { useLocale } from '@/lib/locale'
import { useRackPalette } from '../rackTheme'
import { getFaceplate } from '../faceplates'
import { HOME_FRAME, initialMount, sizeLabel } from '../physical'
import { useRackStore } from '../store'

export function HomeRackButton({ example = false }: { example?: boolean }) {
  const locale = useLocale()
  const t = homeRackMessages[locale]
  const palette = useRackPalette()
  function add() {
    const store = useRackStore.getState()
    const id = store.addRack({
      name: example ? t.example : t.add,
      style: { ...palette.defaultRackStyle, enclosed: false },
      physical: { ...HOME_FRAME },
    })
    if (!example) {
      store.openRackEditor(id)
      return
    }
    // A trial layout uses rack-only mounts, even on a connected server.
    const items: [string, number, number, string?][] = [
      ['apc-bk650m2-ch', 15, 0, 'APC BK650M2-CH'],
      ['shelf-1u', 0, 155, t.shelf],
      ['nas-desktop-4', 15, 167, 'DS423+'],
      ['industrial-pc', 252, 167],
      ['shelf-1u', 0, 375, t.shelf],
      ['power-strip', 15, 387, 'PDU · 6'],
    ]
    for (const [plate, left, bottom, label] of items) {
      const physical = { ...initialMount(plate, HOME_FRAME), left, bottom }
      // Leave a channel at the right for a vertical strip, and room behind the shelf.
      if (plate === 'shelf-1u') Object.assign(physical, { width: 445, depth: 250 })
      const mount = store.mountAccessory(plate, id, { physical })
      if (mount) store.updateDevice(mount, { label: label ?? faceplateLabel(getFaceplate(plate), locale) })
    }
  }

  return (
    <Button type="button" size="sm" variant={example ? 'outline' : 'ghost'}
      className="cursor-pointer gap-1.5 text-xs text-primary" onClick={add} title={sizeLabel(HOME_FRAME)}>
      <HousePlus size={14} /> {example ? t.example : t.add}
    </Button>
  )
}
