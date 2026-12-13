/**
 * Rack-specific middle group of the header toolbar.
 *
 * Replaces the logical canvas actions (auto layout, YAML import/export) with the
 * ones a rack canvas actually has: adding racks, patching, and controlling how
 * much of the cabling is on screen.
 */
import { useState } from 'react'
import { Cable, Eye, EyeOff, Link2, MousePointer2, Plus, Tag, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { HomeRackButton } from '@/rack/components/HomeRackButton'
import { useRackStore } from '@/rack/store'
import { useRackPalette } from '@/rack/rackTheme'
import { loadNetworkLinks } from '@/rack/networkLinks'
import { useDesignStore } from '@/stores/designStore'
import { rackViewMessages } from '@/i18n/rackView'
import { useLocale } from '@/lib/locale'
import type { CableVisibility } from '@/types'

const STANDALONE = import.meta.env.VITE_STANDALONE === 'true'

const ghost =
  'gap-1.5 text-muted-foreground hover:text-foreground cursor-pointer hover:bg-secondary'
/** Reads as one of the ghost buttons around it: no box until you hover it. */
const triggerClass =
  'gap-1.5 border-transparent bg-transparent px-2 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground dark:bg-transparent dark:hover:bg-secondary cursor-pointer'

const VISIBILITY_OPTIONS: { value: CableVisibility; icon: typeof Eye }[] = [
  { value: 'hover', icon: MousePointer2 },
  { value: 'always', icon: Eye },
  { value: 'hidden', icon: EyeOff },
]

export function RackToolbarActions() {
  const locale = useLocale()
  const t = rackViewMessages[locale]
  const palette = useRackPalette()
  const addRack = useRackStore((s) => s.addRack)
  const cableMode = useRackStore((s) => s.cableMode)
  const toggleCableMode = useRackStore((s) => s.toggleCableMode)
  const cableVisibility = useRackStore((s) => s.cableVisibility)
  const setCableVisibility = useRackStore((s) => s.setCableVisibility)
  const labelsVisible = useRackStore((s) => s.cableLabelsVisible)
  const setLabelsVisible = useRackStore((s) => s.setCableLabelsVisible)
  const cableDraft = useRackStore((s) => s.cableDraft)
  const cancelCableDraft = useRackStore((s) => s.cancelCableDraft)
  const selectedCableId = useRackStore((s) => s.selectedCableId)
  const removeSelectedCable = useRackStore((s) => s.removeSelectedCable)
  const importCables = useRackStore((s) => s.importCablesFromNetwork)
  const designs = useDesignStore((s) => s.designs)
  const [importing, setImporting] = useState(false)

  async function handleImport() {
    setImporting(true)
    try {
      const hints = STANDALONE ? [] : await loadNetworkLinks(designs)
      const created = importCables(hints)
      toast[created > 0 ? 'success' : 'info'](
        created > 0 ? t.cablesImported(created) : t.noMatchingLink,
      )
    } finally {
      setImporting(false)
    }
  }

  const visibilityLabel: Record<CableVisibility, string> = {
    hover: t.cablesOnHover,
    always: t.cablesAlways,
    hidden: t.cablesHidden,
  }

  return (
    <>
      <Button size="sm" variant="ghost" className={ghost} onClick={() => addRack({ style: palette.defaultRackStyle })}>
        <Plus size={14} /> {t.addRack}
      </Button>
      <HomeRackButton />

      <Button
        size="sm"
        variant="ghost"
        className={`${ghost} ${cableMode ? 'text-primary' : ''}`}
        onClick={toggleCableMode}
        title={t.patchHint}
      >
        <Cable size={14} /> {cableMode ? t.exitPatching : t.patch}
      </Button>

      {cableMode && cableDraft && (
        <Button
          size="sm"
          variant="ghost"
          className={`${ghost} text-warning`}
          onClick={cancelCableDraft}
        >
          <X size={14} /> {t.cancelCable}
        </Button>
      )}

      {cableMode && selectedCableId && (
        <Button
          size="sm"
          variant="ghost"
          className={`${ghost} text-destructive`}
          onClick={removeSelectedCable}
          title={t.unplugTitle}
        >
          <Trash2 size={14} /> {t.unplug}
        </Button>
      )}

      <Select value={cableVisibility} onValueChange={(v) => setCableVisibility(v as CableVisibility)}>
        <SelectTrigger size="sm" className={triggerClass} aria-label={t.cableVisibility}>
          <SelectValue>
            {(() => {
              const { icon: Icon } = VISIBILITY_OPTIONS.find((o) => o.value === cableVisibility)!
              return <><Icon size={14} /> {visibilityLabel[cableVisibility]}</>
            })()}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="bg-secondary border-border">
          {VISIBILITY_OPTIONS.map(({ value, icon: Icon }) => (
            <SelectItem key={value} value={value} className="text-xs">
              <Icon size={14} /> {visibilityLabel[value]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Button
        size="sm"
        variant="ghost"
        className={`${ghost} ${labelsVisible ? 'text-primary' : ''}`}
        onClick={() => setLabelsVisible(!labelsVisible)}
        aria-pressed={labelsVisible}
        title={labelsVisible ? t.hideLabelsTitle : t.showLabelsTitle}
      >
        <Tag size={14} /> {t.labels}
      </Button>

      {!STANDALONE && (
        <Button
          size="sm"
          variant="ghost"
          className={ghost}
          disabled={importing}
          onClick={() => void handleImport()}
          title={t.importLinksTitle}
        >
          <Link2 size={14} /> {t.importLinks}
        </Button>
      )}
    </>
  )
}
