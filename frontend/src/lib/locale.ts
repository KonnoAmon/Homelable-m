import { create } from 'zustand'

export type Locale = 'en' | 'zh-CN'

/** Key for the explicit language choice. Separate from canvas data. */
const STORAGE_KEY = 'homelable-m.locale'

function applyDocumentLang(locale: Locale) {
  if (typeof document !== 'undefined') document.documentElement.lang = locale
}

function readSaved(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    // Storage may be unavailable (private mode, quotas); fall back to browser.
    return null
  }
}

function readBrowser(): string {
  if (typeof navigator === 'undefined') return 'en'
  return navigator.language || navigator.languages?.[0] || 'en'
}

/**
 * Pick the initial locale: a valid explicit choice wins, otherwise any Chinese
 * browser locale maps to zh-CN and everything else to English.
 */
export function resolveLocale(saved: string | null, browser: string): Locale {
  if (saved === 'en' || saved === 'zh-CN') return saved
  const language = browser.toLowerCase()
  return language === 'zh' || language.startsWith('zh-') ? 'zh-CN' : 'en'
}

interface LocaleState {
  locale: Locale
  setLocale: (locale: Locale) => void
}

const initialLocale = resolveLocale(readSaved(), readBrowser())
applyDocumentLang(initialLocale)

export const useLocaleStore = create<LocaleState>((set) => ({
  locale: initialLocale,
  setLocale: (locale) => {
    applyDocumentLang(locale)
    try {
      localStorage.setItem(STORAGE_KEY, locale)
    } catch {
      // A failed write must not block the in-memory switch.
    }
    set({ locale })
  },
}))

/** Subscribed current locale for components. */
export function useLocale(): Locale {
  return useLocaleStore((s) => s.locale)
}

/** Live locale for non-reactive code. */
export function getLocale(): Locale {
  return useLocaleStore.getState().locale
}
