/**
 * Visual faceplate catalog.
 *
 * A plate is a drawing, not a name: "Switch 24 ports + 2 SFP" tells you far less
 * than seeing the plate. The picker renders every template with the same
 * component the canvas uses, at its real relative width (a half-width plate
 * draws half as wide) and a height proportional to its U count, so sizes compare
 * honestly against each other.
 */
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { initialMount, sizeLabel } from '../physical'
import type { RackSpace } from '@/types'
import { Faceplate } from './Faceplate'
import { faceplateGroups } from '../faceplates'
import { useRackPalette } from '../rackTheme'
import { RACK_COLUMNS, type FaceplateKind, type FaceplateTemplate, type Port } from '@/types'
import { useLocale, type Locale } from '@/lib/locale'
import { rackPortsMessages, faceplateLabel } from '@/i18n/rackPorts'

/** Pixel width of a full-width plate in the preview strip. */
const PREVIEW_WIDTH = 400
/** Pixel height of one U in the preview strip. */
const PREVIEW_U = 34
/**
 * The strip hugs the plate — a 1U plate in a 4U-tall box reads as a speck. Tall
 * plates simply make their tile taller, which is the honest cue anyway.
 */
const PREVIEW_MIN = 2 * PREVIEW_U

/** Ports carry no id in a template — seed stable ones for the preview only. */
function previewPorts(plate: FaceplateTemplate): Port[] {
  return plate.ports.map((p, i) => ({ ...p, id: `${plate.id}-${i}` }))
}

function matches(plate: FaceplateTemplate, query: string, locale: Locale): boolean {
  if (!query) return true
  const q = query.toLowerCase()
  const group = rackPortsMessages[locale].groupLabel(plate.group)
  const zhGroup = rackPortsMessages['zh-CN'].groupLabel(plate.group)
  // Accept both the English catalog name and its Chinese display name, whatever
  // the current locale — a user may type either one in the search field.
  return (
    (plate.id.startsWith('power-strip') && 'pdu'.includes(q)) ||
    plate.label.toLowerCase().includes(q) ||
    faceplateLabel(plate, locale).toLowerCase().includes(q) ||
    faceplateLabel(plate, 'zh-CN').toLowerCase().includes(q) ||
    plate.group.toLowerCase().includes(q) ||
    group.toLowerCase().includes(q) ||
    zhGroup.toLowerCase().includes(q)
  )
}

interface TileProps {
  frame?: RackSpace
  plate: FaceplateTemplate
  selected: boolean
  onPick: (id: string) => void
}

function FaceplateTile({ plate, selected, onPick, frame }: TileProps) {
  const dims = frame && initialMount(plate.id, frame)
  const scale = dims ? Math.min(PREVIEW_WIDTH / dims.width, 180 / dims.height) : 1
  const palette = useRackPalette()
  const locale = useLocale()
  const t = rackPortsMessages[locale]
  const widthLabel: Record<number, string> = {
    [RACK_COLUMNS]: t.fullWidth,
    [RACK_COLUMNS / 2]: t.halfWidth,
    [RACK_COLUMNS / 3]: t.thirdWidth,
    [RACK_COLUMNS / 4]: t.quarterWidth,
    [RACK_COLUMNS / 6]: t.sixthWidth,
  }
  const ports = useMemo(() => previewPorts(plate), [plate])

  return (
    <button
      type="button"
      aria-label={faceplateLabel(plate, locale)}
      aria-pressed={selected}
      onClick={() => onPick(plate.id)}
      className={`flex cursor-pointer flex-col gap-2 rounded border p-2 text-left transition-colors ${
        selected
          ? 'border-primary bg-[#00d4ff11]'
          : 'border-border hover:border-[#00d4ff66] hover:bg-secondary'
      }`}
    >
      <div
        className="flex items-center justify-center rounded p-2"
        style={{ background: palette.canvas, minHeight: PREVIEW_MIN }}
      >
        {/* The plate is drawn at a nominal size, then scaled to the tile by CSS:
            an SVG is a flex item and would otherwise be shrunk, never grown. A
            sub-width plate keeps its fraction of the strip, so widths compare. */}
        <div
          className="[&>svg]:h-auto [&>svg]:w-full"
          style={{ width: `${100 * (dims ? dims.width * scale / PREVIEW_WIDTH : plate.colSpan / RACK_COLUMNS)}%` }}
        >
          <Faceplate
            faceplateId={plate.id}
            label={faceplateLabel(plate, locale)}
            status="unknown"
            ports={ports}
            width={dims ? dims.width * scale : (PREVIEW_WIDTH * plate.colSpan) / RACK_COLUMNS}
            height={dims ? dims.height * scale : plate.uHeight * PREVIEW_U}
            revealed
          />
        </div>
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-xs text-foreground">{faceplateLabel(plate, locale)}</span>
        <span className="font-mono text-[10px] text-muted-foreground">
          {dims ? sizeLabel(dims) : <>{plate.uHeight}U · {widthLabel[plate.colSpan] ?? `${plate.colSpan}/${RACK_COLUMNS}`}</>} ·{' '}
          {t.portCount(plate.ports.length)}
        </span>
      </div>
    </button>
  )
}

interface Props {
  frame?: RackSpace
  open: boolean
  /** Currently applied plate, highlighted in the grid. */
  value: string
  /** Restrict the catalog — accessories are rack furniture, not devices. */
  kind?: FaceplateKind
  onPick: (id: string) => void
  onClose: () => void
}

export function FaceplatePicker({ open, value, kind, onPick, onClose, frame }: Props) {
  const [query, setQuery] = useState('')
  const locale = useLocale()
  const t = rackPortsMessages[locale]

  const groups = useMemo(
    () =>
      faceplateGroups()
        .map(({ group, items }) => ({
          group,
          items: items.filter((p) => (!kind || p.kind === kind) && matches(p, query, locale)),
        }))
        .filter((g) => g.items.length > 0),
    [kind, query, locale],
  )

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      {/* `sm:max-w-sm` on the shared DialogContent is media-scoped, so it beats a
          plain `max-w-*` here — the override has to carry the same prefix. */}
      <DialogContent className="w-[96vw] max-w-[96vw] sm:max-w-[1440px] border-border bg-popover text-foreground max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-sm font-semibold">{t.chooseFaceplate}</DialogTitle>
        </DialogHeader>

        <div className="relative">
          <Search
            size={13}
            className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            autoFocus
            aria-label={t.searchFaceplates}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full rounded border border-border bg-secondary py-1 pl-7 pr-2 text-sm text-foreground outline-none focus:border-primary"
          />
        </div>

        <div className="flex flex-col gap-4">
          {groups.map(({ group, items }) => (
            <section key={group} className="flex flex-col gap-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {t.groupLabel(group)}
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((plate) => (
                  <FaceplateTile
                    key={plate.id}
                    plate={plate}
                    frame={frame}
                    selected={plate.id === value}
                    onPick={(id) => {
                      onPick(id)
                      onClose()
                    }}
                  />
                ))}
              </div>
            </section>
          ))}
          {groups.length === 0 && (
            <p className="py-6 text-center text-xs text-muted-foreground">
              {t.noFaceplateMatches(query)}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
