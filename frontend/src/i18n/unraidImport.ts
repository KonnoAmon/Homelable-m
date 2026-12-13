import { getLocale } from '@/lib/locale'
import { integrationsMessages } from '@/i18n/integrations'

// The Unraid dialog reuses the Unraid entries already maintained in
// integrations.ts, so both the old and the refactored dialog keep one source of
// truth. Addresses, API keys, container names and raw backend errors stay data.
export const unraidImportMessages = {
  en: integrationsMessages.en.unraid,
  'zh-CN': integrationsMessages['zh-CN'].unraid,
}

// Read at notification time, including in callbacks started before a language change.
export function getUnraidImportMessages() {
  return unraidImportMessages[getLocale()]
}
