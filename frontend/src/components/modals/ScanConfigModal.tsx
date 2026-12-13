import { useState, useEffect } from 'react'
import { Plus, Trash2, Settings, ChevronRight, ChevronDown } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { scanApi, type DeepScanConfig } from '@/api/client'
import { useLocale, getLocale } from '@/lib/locale'
import { historyLabelsMessages } from '@/i18n/historyLabels'
import { toast } from 'sonner'

interface ScanConfigModalProps {
  open: boolean
  onClose: () => void
  onScanNow: () => void
}

const DEEP_DEFAULTS: DeepScanConfig = { http_ranges: [], http_probe_enabled: false, verify_tls: false }

export function ScanConfigModal({ open, onClose, onScanNow }: ScanConfigModalProps) {
  const locale = useLocale()
  const t = historyLabelsMessages[locale]
  const [ranges, setRanges] = useState<string[]>([''])
  const [saving, setSaving] = useState(false)
  // Per-scan override only: the saved scan defaults do not carry this value.
  const [hostTimeoutText, setHostTimeoutText] = useState('300')

  // Deep-scan section. Pre-filled from persisted defaults; edits here are a
  // per-scan override passed to trigger() — they do NOT change the saved defaults.
  const [deepOpen, setDeepOpen] = useState(false)
  const [deepDefaults, setDeepDefaults] = useState<DeepScanConfig>(DEEP_DEFAULTS)
  const [httpProbe, setHttpProbe] = useState(false)
  const [verifyTls, setVerifyTls] = useState(false)
  const [httpRangesText, setHttpRangesText] = useState('')

  useEffect(() => {
    if (!open) return
    setHostTimeoutText('300')
    scanApi.getConfig()
      .then((res) => {
        const d = res.data
        setRanges(d.ranges.length > 0 ? d.ranges : [''])
        const deep: DeepScanConfig = {
          http_ranges: d.http_ranges ?? [],
          http_probe_enabled: d.http_probe_enabled ?? false,
          verify_tls: d.verify_tls ?? false,
        }
        setDeepDefaults(deep)
        setHttpProbe(deep.http_probe_enabled)
        setVerifyTls(deep.verify_tls)
        setHttpRangesText(deep.http_ranges.join(', '))
        setDeepOpen(deep.http_probe_enabled || deep.http_ranges.length > 0)
      })
      .catch(() => {/* use defaults */})
  }, [open])

  const parseHttpRanges = () =>
    httpRangesText.split(',').map((r) => r.trim()).filter(Boolean)

  const hostTimeout = Number(hostTimeoutText.trim())
  const hostTimeoutValid =
    /^\d+$/.test(hostTimeoutText.trim()) &&
    Number.isInteger(hostTimeout) &&
    hostTimeout >= 10 &&
    hostTimeout <= 3600

  const handleScanNow = async () => {
    const messages = historyLabelsMessages[getLocale()]
    const cleaned = ranges.map((r) => r.trim()).filter(Boolean)
    if (cleaned.length === 0) { toast.error(messages.addRangeFirst); return }
    if (!hostTimeoutValid) { toast.error(messages.hostTimeoutInvalid); return }
    setSaving(true)
    try {
      // Persist IP ranges; leave deep-scan defaults as configured in Options.
      await scanApi.saveConfig({ ranges: cleaned, ...deepDefaults })
      // Per-scan deep-scan and host-timeout overrides from this dialog.
      await scanApi.trigger({
        http_ranges: parseHttpRanges(),
        http_probe_enabled: httpProbe,
        verify_tls: verifyTls,
        host_timeout_seconds: hostTimeout,
      })
      onScanNow()
      onClose()
    } catch {
      toast.error(messages.scanStartFailed)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="bg-popover border-border max-w-md max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-foreground">{t.scanConfiguration}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* IP Ranges */}
          <div className="space-y-2">
            <Label className="text-sm text-muted-foreground">{t.ipRanges}</Label>
            {ranges.map((r, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  value={r}
                  onChange={(e) => {
                    const next = [...ranges]
                    next[i] = e.target.value
                    setRanges(next)
                  }}
                  placeholder="192.168.1.0/24"
                  className="font-mono text-sm bg-background border-border"
                />
                <Button
                  size="icon"
                  variant="ghost"
                  className="shrink-0 text-muted-foreground hover:text-destructive"
                  onClick={() => setRanges(ranges.filter((_, j) => j !== i))}
                  disabled={ranges.length === 1}
                  aria-label={t.removeRange}
                  title={t.removeRange}
                >
                  <Trash2 size={14} />
                </Button>
              </div>
            ))}
            <Button
              size="sm"
              variant="ghost"
              className="gap-1.5 text-muted-foreground hover:text-foreground"
              onClick={() => setRanges([...ranges, ''])}
            >
              <Plus size={13} /> {t.addRange}
            </Button>
          </div>

          {/* Per-scan host timeout */}
          <div className="space-y-1.5">
            <Label htmlFor="scan-host-timeout" className="text-sm text-muted-foreground">
              {t.hostTimeoutSeconds}
            </Label>
            <Input
              id="scan-host-timeout"
              type="number"
              inputMode="numeric"
              min={10}
              max={3600}
              step={1}
              value={hostTimeoutText}
              onChange={(e) => setHostTimeoutText(e.target.value)}
              aria-invalid={!hostTimeoutValid}
              className="font-mono text-sm bg-background border-border"
            />
            <p className={`text-[10px] ${hostTimeoutValid ? 'text-muted-foreground' : 'text-destructive'}`}>
              {hostTimeoutValid ? t.hostTimeoutHelp : t.hostTimeoutInvalid}
            </p>
          </div>

          {/* Deep Scan (opt-in) */}
          <div className="space-y-2 border-t border-border pt-3">
            <button
              type="button"
              onClick={() => setDeepOpen((v) => !v)}
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            >
              {deepOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              {t.deepScan}
            </button>

            {deepOpen && (
              <div className="space-y-3 pl-1">
                <p className="text-xs text-muted-foreground">
                  {t.deepScanDescription}
                </p>

                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">{t.extraPortRanges}</Label>
                  <Input
                    value={httpRangesText}
                    onChange={(e) => setHttpRangesText(e.target.value)}
                    placeholder="8000-8100, 9000-9100"
                    className="font-mono text-sm bg-background border-border"
                  />
                </div>

                <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={httpProbe}
                    onChange={(e) => setHttpProbe(e.target.checked)}
                    className="accent-primary"
                  />
                  {t.enableHttpProbe}
                </label>

                <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={verifyTls}
                    onChange={(e) => setVerifyTls(e.target.checked)}
                    className="accent-primary"
                  />
                  {t.verifyTls}
                </label>
              </div>
            )}
          </div>

          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Settings size={11} />
            {t.statusCheckHint}
          </p>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose}>{t.cancel}</Button>
          <Button
            onClick={handleScanNow}
            disabled={saving}
            style={{ background: '#00d4ff', color: '#0d1117' }}
          >
            {t.scanNow}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
