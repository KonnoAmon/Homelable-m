import { ArrowRight, StickyNote } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useLocale } from '@/lib/locale'
import { docEditorMessages } from '@/i18n/docEditor'

/**
 * The one-time move from `device_inventory.notes` to real documents.
 *
 * Explicit rather than automatic, and non-destructive: the old column is left
 * exactly as it was, so nothing is lost and the migration can be run again for
 * devices added later.
 */
export function MigrateNotesBanner({ count, onMigrate }: { count: number; onMigrate: () => void }) {
  const locale = useLocale()
  const t = docEditorMessages[locale].migrateNotes
  return (
    <div className="flex items-center gap-2 border-b border-border bg-primary/5 px-4 py-1.5 text-xs">
      <StickyNote size={13} className="shrink-0 text-primary" />
      <span>
        {t.pending(count)}{' '}
        <span className="text-muted-foreground">{t.copied}</span>
      </span>
      <Button size="xs" variant="secondary" className="ml-auto cursor-pointer gap-1" onClick={onMigrate}>
        {t.migrate} <ArrowRight size={11} />
      </Button>
    </div>
  )
}
