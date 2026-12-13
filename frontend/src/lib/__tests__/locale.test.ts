import { describe, expect, it } from 'vitest'
import { resolveLocale } from '@/lib/locale'

describe('resolveLocale', () => {
  it('uses a saved choice before the browser language', () => {
    expect(resolveLocale('en', 'zh-CN')).toBe('en')
    expect(resolveLocale('zh-CN', 'en-US')).toBe('zh-CN')
  })

  it('defaults to Simplified Chinese for Chinese locales and English otherwise', () => {
    expect(resolveLocale(null, 'zh')).toBe('zh-CN')
    expect(resolveLocale('unknown', 'zh-Hans-CN')).toBe('zh-CN')
    expect(resolveLocale(null, 'fr-FR')).toBe('en')
  })
})
