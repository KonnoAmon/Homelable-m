import { House } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useLocale } from '@/lib/locale'
import { docEditorMessages } from '@/i18n/docEditor'

interface Props {
  open: boolean
  /** The page about to become the homepage. */
  title: string
  /** The page that is the homepage now. */
  currentTitle: string
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}

/**
 * The confirmation for replacing the homepage. Only asked when there already is
 * one — setting the first homepage takes nothing away, so it needs no question.
 */
export function SetHomepageModal({ open, title, currentTitle, busy, onCancel, onConfirm }: Props) {
  const locale = useLocale()
  const t = docEditorMessages[locale].setHomepage
  return (
    <Dialog open={open} onOpenChange={(value) => !value && onCancel()}>
      <DialogContent className="max-w-md border-border bg-popover">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground">
            <House size={16} className="text-primary" />
            {t.title(title)}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {t.description(currentTitle, title)}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            {t.cancel}
          </Button>
          <Button onClick={onConfirm} disabled={busy} className="gap-1.5">
            <House size={13} />
            {busy ? t.setting : t.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
