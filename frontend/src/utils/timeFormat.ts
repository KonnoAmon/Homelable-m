import { getLocale, type Locale } from '@/lib/locale'
import { timeMessages } from '@/i18n/time'

// Shared timestamp formatting. Backend timestamps may arrive without a timezone
// suffix (naive UTC); append 'Z' when absent so the browser parses them as UTC
// rather than local time.

export function toUtcIso(value: string): string {
  return /[Zz]|[+-]\d{2}:?\d{2}$/.test(value) ? value : value + 'Z'
}

/** Full locale date+time, e.g. for tooltips and the detail panel. */
export function formatTimestamp(value: string): string {
  return new Date(toUtcIso(value)).toLocaleString()
}

/**
 * Compact relative time, e.g. "just now", "5m ago", "3h ago", "2d ago",
 * "4w ago", "5mo ago", "2y ago". Future timestamps clamp to "just now".
 * `now` is injectable for deterministic tests; `locale` follows the UI
 * language by default.
 */
export function formatRelative(
  value: string,
  now: number = Date.now(),
  locale: Locale = getLocale(),
): string {
  const t = timeMessages[locale]
  const then = new Date(toUtcIso(value)).getTime()
  if (Number.isNaN(then)) return ''
  const sec = Math.floor((now - then) / 1000)
  if (sec < 60) return t.justNow
  const min = Math.floor(sec / 60)
  if (min < 60) return t.minutesAgo(min)
  const hr = Math.floor(min / 60)
  if (hr < 24) return t.hoursAgo(hr)
  const day = Math.floor(hr / 24)
  if (day < 7) return t.daysAgo(day)
  const week = Math.floor(day / 7)
  if (week < 5) return t.weeksAgo(week)
  const month = Math.floor(day / 30)
  if (month < 12) return t.monthsAgo(month)
  const year = Math.floor(day / 365)
  return t.yearsAgo(year)
}
