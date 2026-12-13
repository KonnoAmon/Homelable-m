import type { Dimensions, MountSpace, RackSpace, RackDevice } from '@/types'
import { getFaceplate } from './faceplates'

export const HOME_FRAME: RackSpace = { width: 509, depth: 300, height: 512 }

export function usable(p: RackSpace): Dimensions {
  return {
    width: p.usableWidth ?? p.width,
    depth: p.usableDepth ?? p.depth,
    height: p.usableHeight ?? p.height,
  }
}

export function estimated(p: RackSpace) {
  return p.usableWidth == null || p.usableDepth == null || p.usableHeight == null
}

export function sizeLabel(p: Dimensions) {
  return `${p.width} × ${p.depth} × ${p.height} mm`
}

const axes = ['width', 'depth', 'height'] as const
function validSize(p: Dimensions, limit?: Dimensions) {
  return axes.every(k => Number.isInteger(p[k]) && p[k] > 0 && p[k] <= (limit?.[k] ?? 5000))
}

export function validRack(p: RackSpace) {
  return validSize(p) && validSize(usable(p), p)
}

// W × D × H. Generic templates are editable estimates. The 4-bay starting
// point is a DS423+, and the APC preset uses the China model's long side across.
const examples: Record<string, [number, number, number]> = {
  'nas-desktop-2': [110, 230, 165],
  'nas-desktop-4': [199, 223, 166],
  'nas-desktop-5': [230, 230, 170],
  'industrial-pc': [160, 120, 52],
  'sff-half': [180, 180, 40],
  'mini-third': [115, 115, 45],
  'switch-8': [150, 100, 28],
  'ups-desktop': [100, 230, 160],
  'apc-bk650m2-ch': [286, 171, 105],
  'power-strip': [330, 55, 45],
  'power-strip-vertical': [45, 55, 330],
  'pdu-1u': [483, 70, 44],
}

export const HOME_PLATES = [
  'nas-desktop-4', 'industrial-pc', 'apc-bk650m2-ch', 'ups-desktop',
  'power-strip', 'power-strip-vertical', 'nas-desktop-2', 'nas-desktop-5',
]

export function initialMount(id: string, frame: RackSpace): MountSpace {
  const plate = getFaceplate(id)
  const space = usable(frame)
  const [width, depth, height] = examples[id] ?? (id === 'shelf-1u'
    ? [space.width, space.depth, 12]
    : [Math.round(483 * plate.colSpan / 12), 250, Math.round(44.45 * plate.uHeight)])
  return { width, depth, height, left: 0, bottom: 0 }
}

export function inOpening(frame: RackSpace, p: MountSpace) {
  const space = usable(frame)
  return validSize(p, space) &&
    Number.isInteger(p.left) && p.left >= 0 && p.left + p.width <= space.width &&
    Number.isInteger(p.bottom) && p.bottom >= 0 && p.bottom + p.height <= space.height
}

function intersects(a: MountSpace, b: MountSpace) {
  return a.left < b.left + b.width && a.left + a.width > b.left &&
    a.bottom < b.bottom + b.height && a.bottom + a.height > b.bottom
}

/** Only obstacle edges and the requested point can be the nearest free corner.
 * Work in integer mm even when zoomed. Touching a shelf is allowed. */
export function nearestMount(
  frame: RackSpace, rackId: string, devices: RackDevice[], p: MountSpace, ignoreId?: string,
): MountSpace | null {
  const space = usable(frame)
  if (!validSize(p, space) || !Number.isInteger(p.left) || !Number.isInteger(p.bottom)) return null
  const mounts = devices.flatMap(d =>
    d.rackId === rackId && d.id !== ignoreId && d.physical ? [d.physical] : [])
  const xs = new Set([Math.max(0, Math.min(p.left, space.width - p.width))])
  const ys = new Set([Math.max(0, Math.min(p.bottom, space.height - p.height))])
  for (const m of mounts) {
    xs.add(m.left - p.width).add(m.left + m.width)
    ys.add(m.bottom - p.height).add(m.bottom + m.height)
  }
  let best: MountSpace | null = null
  let distance = Infinity
  for (const bottom of ys) {
    for (const left of xs) {
      const d = (left - p.left) ** 2 + (bottom - p.bottom) ** 2
      if (d >= distance) continue
      const candidate = { ...p, left, bottom }
      if (!inOpening(frame, candidate) || mounts.some(m => intersects(m, candidate))) continue
      if (d === 0) return candidate
      best = candidate
      distance = d
    }
  }
  return best
}
