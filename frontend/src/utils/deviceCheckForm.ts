import type { CheckMethod, InventoryEntry, ServiceInfo } from '@/types'
import { splitIps } from './maskIp'
import { checkTarget, recommendCheck } from './deviceCheck'

// Keep automatic choices out of the API. Both editors preview and submit
// the same concrete method and target, including in standalone mode.
export interface CheckDraft {
  method?: CheckMethod
  ip?: string
  target?: string
}

type CheckSource = Partial<Pick<InventoryEntry, 'type' | 'suggested_type' | 'services' | 'ip' | 'check_method' | 'check_target'>>

export function initialCheck(data: CheckSource): CheckDraft {
  const method = data.check_method || undefined
  const target = data.check_target
  if (!target) return { method }

  // Restore a device IP selection only for exact generated targets. A custom
  // URL, port or hostname remains verbatim across edits.
  const type = data.type ?? data.suggested_type ?? ''
  const selected = splitIps(data.ip ?? '').find((ip) =>
    target === (method ? checkTarget(method, ip, type, data.services ?? []) : ip)
  )
  return selected ? { method, ip: selected } : { method: method ?? 'ping', target }
}

export function deviceCheckForm(
  draft: CheckDraft,
  { type = '', ip = '', services = [] }: { type?: string, ip?: string, services?: ServiceInfo[] },
) {
  const ips = splitIps(ip)
  const address = draft.ip && ips.includes(draft.ip) ? draft.ip : ips[0] ?? ''
  const recommended = recommendCheck(type, services)
  const method = recommended === 'none' ? 'none' : draft.method ?? recommended
  const suggested = checkTarget(method, address, type, services)
  const target = draft.target ?? suggested
  // Leave an implicit primary Ping/SSH address implicit so the checker
  // continues following the device if its address changes.
  const followsPrimary = !draft.ip && !draft.target?.trim() && suggested === ips[0] && (method === 'ping' || method === 'ssh')
  const payload = {
    check_method: method,
    check_target: followsPrimary ? undefined : draft.target?.trim() || suggested || undefined,
  }
  return { draft, ips, address, recommended, method, target, payload }
}
