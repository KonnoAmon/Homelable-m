/**
 * Rack settings — name, capacity, chrome.
 *
 * Same reasoning as `RackDeviceModal`: the rack canvas has no right rail, so the
 * settings live in a dialog. Opened by double-clicking a rack's chassis.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useRackStore } from '../store'
import { homeRackMessages } from '@/i18n/homeRack'
import { HOME_FRAME, validRack } from '../physical'
import type { RackSpace } from '@/types'
import { freeUnits } from '../layout'
import { MAX_RACK_U, MIN_RACK_U } from '../rackDefaults'
import { rackViewMessages } from '@/i18n/rackView'
import { useLocale } from '@/lib/locale'
import type { RackNumbering, RackWidthStandard } from '@/types'

const inputClass =
  'w-full rounded border border-border bg-secondary px-2 py-1 text-sm text-foreground outline-none focus:border-primary'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  )
}

export function RackSettingsModal() {
  const locale = useLocale()
  const t = rackViewMessages[locale]
  const home = homeRackMessages[locale]
  const rackId = useRackStore((s) => s.rackEditorId)
  const close = useRackStore((s) => s.closeRackEditor)
  const rack = useRackStore((s) => s.racks.find((r) => r.id === s.rackEditorId))
  const devices = useRackStore((s) => s.devices)
  const updateRack = useRackStore((s) => s.updateRack)
  const updateRackStyle = useRackStore((s) => s.updateRackStyle)
  const removeRack = useRackStore((s) => s.removeRack)

  if (!rackId || !rack) return null
  const used = rack.uHeight - freeUnits(rack, devices)
  const populated = devices.some(d => d.rackId === rack.id)
  const colorLabels = { frame: t.frame, rail: t.rail, interior: t.interior } as const

  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-md border-border bg-popover text-foreground max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-sm font-semibold">{t.rackSettings}</DialogTitle>
        </DialogHeader>

        <div className="mt-2 flex flex-col gap-3">
          <Field label={t.name}>
            <input
              className={inputClass}
              aria-label={t.rackName}
              value={rack.name}
              onChange={(e) => updateRack(rack.id, { name: e.target.value })}
            />
          </Field>
          <Field label={t.location}>
            <input
              className={inputClass}
              aria-label={t.location}
              value={rack.location ?? ''}
              onChange={(e) => updateRack(rack.id, { location: e.target.value })}
            />
          </Field>
          <Field label={home.mode}>
            <select className={inputClass} aria-label={home.mode} disabled={populated}
              value={rack.physical ? 'mm' : 'grid'}
              onChange={e => updateRack(rack.id, {
                physical: e.target.value === 'mm' ? { ...HOME_FRAME } : undefined,
              })}>
              <option value="grid">{home.grid}</option>
              <option value="mm">{home.mm}</option>
            </select>
            {populated && <p className="text-xs text-muted-foreground">{home.emptyOnly}</p>}
          </Field>
          {rack.physical ? (
            <FrameFields key={rack.id} rackId={rack.id} space={rack.physical} />
          ) : <>
            <Field label={t.heightUsed(used, rack.uHeight)}>
              <HeightField rackId={rack.id} uHeight={rack.uHeight} />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label={t.widthStandard}>
                <select
                  className={inputClass}
                  aria-label={t.widthStandard}
                  value={rack.widthStandard}
                  onChange={(e) =>
                    updateRack(rack.id, { widthStandard: e.target.value as RackWidthStandard })
                  }
                >
                  <option value="19">{t.width19}</option>
                  <option value="10">{t.width10}</option>
                </select>
              </Field>
              <Field label={t.uNumbering}>
                <select
                  className={inputClass}
                  aria-label={t.uNumbering}
                  value={rack.numbering}
                  onChange={(e) => updateRack(rack.id, { numbering: e.target.value as RackNumbering })}
                >
                  <option value="bottom-up">{t.numberingBottomUp}</option>
                  <option value="top-down">{t.numberingTopDown}</option>
                </select>
              </Field>
            </div>
          </>}
          <div className="grid grid-cols-3 gap-3">
            {(['frame', 'rail', 'interior'] as const).map((key) => (
              <Field key={key} label={colorLabels[key]}>
                <input
                  type="color"
                  aria-label={colorLabels[key]}
                  className="h-8 w-full cursor-pointer rounded border border-border bg-secondary"
                  value={rack.style[key]}
                  onChange={(e) => updateRackStyle(rack.id, { [key]: e.target.value })}
                />
              </Field>
            ))}
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={rack.style.showNumbers}
              onChange={(e) => updateRackStyle(rack.id, { showNumbers: e.target.checked })}
            />
            {rack.physical ? home.ruler : t.showUNumbers}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={rack.style.enclosed}
              onChange={(e) => updateRackStyle(rack.id, { enclosed: e.target.checked })}
            />
            {t.enclosedCabinet}
          </label>

          <div className="mt-1 flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                // Takes every mount and every patch touching them with it, and
                // the rack canvas has no undo. Ask first.
                const mounted = devices.filter((d) => d.rackId === rack.id).length
                const warning = mounted
                  ? t.deleteRackWithDevices(rack.name, mounted)
                  : t.deleteRackOnly(rack.name)
                if (!confirm(warning)) return
                removeRack(rack.id)
                close()
              }}
              className="cursor-pointer text-destructive hover:bg-[#f8514922] hover:text-destructive"
            >
              {t.deleteRack}
            </Button>
            <Button type="button" onClick={close} className="ml-auto cursor-pointer">
              {t.done}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function FrameFields({ rackId, space }: { rackId: string; space: RackSpace }) {
  const t = homeRackMessages[useLocale()]
  const updateRack = useRackStore(s => s.updateRack)
  const [draft, setDraft] = useState(space)
  function commit() {
    if (!validRack(draft)) {
      toast.error(t.invalid)
    } else if (updateRack(rackId, { physical: draft })) {
      return
    } else {
      toast.error(t.shrink)
    }
    setDraft(space)
  }
  function fields(title: string, keys: (keyof RackSpace)[]) {
    return (
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium">{title}</legend>
        <div className="grid grid-cols-3 gap-2">
          {keys.map(k => (
            <Field key={k} label={t[k]}>
              <input type="number" className={inputClass} aria-label={t[k]} min={1} max={5000}
                placeholder={k.startsWith('usable') ? t.estimate : undefined}
                value={draft[k] ?? ''}
                onChange={e => setDraft({ ...draft, [k]: e.target.value ? Number(e.target.value) : undefined })}
                onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
                onBlur={commit} />
            </Field>
          ))}
        </div>
      </fieldset>
    )
  }
  return (
    <>
      {fields(t.outer, ['width', 'depth', 'height'])}
      {fields(t.clear, ['usableWidth', 'usableDepth', 'usableHeight'])}
      <p className="text-xs leading-relaxed text-muted-foreground">{t.estimatedHint}</p>
    </>
  )
}

/**
 * Rack height, committed on blur or Enter rather than per keystroke.
 *
 * Typing into a controlled number input walks through intermediate values —
 * backspacing "24" yields "2" — and `updateRack` relocates the mounts a shrink
 * pushes past the top rail. Those relocations are not undone when the digits
 * come back, and the rack canvas has no undo, so a per-keystroke commit quietly
 * rearranged the rack. Only the settled value reaches the store.
 */
function HeightField({ rackId, uHeight }: { rackId: string; uHeight: number }) {
  const locale = useLocale()
  const t = rackViewMessages[locale]
  const updateRack = useRackStore((s) => s.updateRack)
  const [draft, setDraft] = useState(String(uHeight))

  // Follow the store when the height changes elsewhere — a clamp, or another
  // rack opened into the same field. Adjusted during render rather than in an
  // effect, which would render the stale draft first.
  const [seen, setSeen] = useState({ rackId, uHeight })
  if (seen.rackId !== rackId || seen.uHeight !== uHeight) {
    setSeen({ rackId, uHeight })
    setDraft(String(uHeight))
  }

  const commit = () => {
    // An empty or unparseable field is "no edit", not "1 U". `Number('')` is 0,
    // so a select-all + Delete followed by a click elsewhere used to shrink an
    // empty rack to a single U — silently, with no undo behind it.
    const next = Number(draft.trim())
    if (!draft.trim() || !Number.isFinite(next) || next === uHeight) {
      setDraft(String(uHeight))
      return
    }
    if (!updateRack(rackId, { uHeight: next })) {
      toast.error(t.notEnoughRoom)
      setDraft(String(uHeight))
    }
  }

  return (
    <input
      type="number"
      min={MIN_RACK_U}
      max={MAX_RACK_U}
      className={inputClass}
      aria-label={t.rackHeight}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      // Escape needs no branch here: the dialog closes on it, and the draft
      // dies with the field having committed nothing.
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
    />
  )
}
