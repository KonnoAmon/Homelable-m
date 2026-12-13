import { Layers } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useLocale } from '@/lib/locale'
import { linkMessages } from '@/i18n/link'

/** Labels past this many are summarized as "+N more" instead of listed. */
const MAX_LISTED_LABELS = 5

interface ConfirmAddToGroupModalProps {
  open: boolean
  /** Labels of the nodes being added — one entry for a single drop, several for
   *  a multi-selection. */
  nodeLabels: string[]
  /** Label of the destination group/container. */
  targetLabel: string
  /** Destination kind — drives the wording. Defaults to 'group'. */
  variant?: 'group' | 'container' | 'zone'
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmAddToGroupModal({
  open,
  nodeLabels,
  targetLabel,
  variant = 'group',
  onConfirm,
  onCancel,
}: ConfirmAddToGroupModalProps) {
  const locale = useLocale()
  const t = linkMessages[locale]
  const noun = t.nouns[variant]
  const action = t.addTo(noun)
  const count = nodeLabels.length
  const listed = nodeLabels.slice(0, MAX_LISTED_LABELS).join(', ')
  const subject =
    count === 1
      ? nodeLabels[0]
      : count <= MAX_LISTED_LABELS
        ? t.nodesListed(count, listed)
        : t.nodesListedMore(count, listed, count - MAX_LISTED_LABELS)
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onCancel() }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers size={16} className="text-primary" />
            {action}
          </DialogTitle>
          <DialogDescription>
            {t.add}<span className="font-medium text-foreground">{subject}</span>{t.addToThe(noun)}{' '}
            <span className="font-medium text-foreground">{targetLabel}</span>{t.question}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={onCancel}>{t.cancel}</Button>
          <Button
            size="sm"
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={onConfirm}
          >
            {action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
