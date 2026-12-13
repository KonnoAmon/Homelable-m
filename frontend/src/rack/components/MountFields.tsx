import { useLocale } from '@/lib/locale'
import { homeRackMessages } from '@/i18n/homeRack'
import { estimated, sizeLabel, usable } from '../physical'
import type { MountSpace, RackSpace } from '@/types'

interface Props {
  frame: RackSpace
  value: MountSpace
  faceplate: string
  slot: MountSpace | null
  onChange: (next: MountSpace) => void
}

export function MountFields({ frame, value, faceplate, slot, onChange }: Props) {
  const t = homeRackMessages[useLocale()]
  const space = usable(frame)
  const depthLeft = space.depth - value.depth
  function field(k: keyof MountSpace) {
    const min = k === 'left' || k === 'bottom' ? 0 : 1
    return (
      <label className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">
        {t[k]}
        <input type="number" required min={min} step={1}
          className="h-8 w-full rounded-md border border-border bg-secondary px-2 font-mono text-sm text-foreground"
          value={Number.isFinite(value[k]) ? value[k] : ''}
          onChange={e => onChange({ ...value, [k]: e.target.valueAsNumber })} />
      </label>
    )
  }
  return (
    <div className="flex flex-col gap-3 text-xs">
      <div className="flex items-center justify-between">
        <span>{t.size}</span>
        <button type="button" className="cursor-pointer text-primary"
          onClick={() => onChange({ ...value, width: value.depth, depth: value.width })}>{t.turn}</button>
      </div>
      <div className="grid grid-cols-3 gap-2">{field('width')}{field('depth')}{field('height')}</div>
      {faceplate === 'apc-bk650m2-ch' && <p>{t.spec}</p>}
      <div className="rounded border border-border bg-background px-3 py-2 leading-relaxed">
        <div className="font-mono">{sizeLabel(space)}{estimated(frame) && ' · ' + t.estimate}</div>
        {Number.isFinite(depthLeft) &&
          <span className={depthLeft < 0 ? 'text-destructive' : 'text-foreground'}>{t.depthLeft(depthLeft)}</span>}
        <p className="text-muted-foreground">{t.sample}</p>
      </div>
      <span>{t.offsets}</span>
      <div className="grid grid-cols-2 gap-2">{field('left')}{field('bottom')}</div>
      {!slot ? (
        <p role="alert" className="text-destructive">{t.noSpace}</p>
      ) : slot.left !== value.left || slot.bottom !== value.bottom ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-warning">{t.exact}</span>
          <button type="button" className="cursor-pointer text-primary" onClick={() => onChange(slot)}>
            {t.useFree} ({slot.left}, {slot.bottom})
          </button>
        </div>
      ) : null}
    </div>
  )
}
