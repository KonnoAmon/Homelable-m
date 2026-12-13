import { useState, useEffect, useCallback, useRef } from 'react'
import { RefreshCw, X, Loader2, StopCircle, Clock, ScanLine, Network, RadioTower, Server, Wifi, HardDrive, Inbox } from 'lucide-react'
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { scanApi } from '@/api/client'
import { useCanvasStore } from '@/stores/canvasStore'
import { useLocale, getLocale } from '@/lib/locale'
import { historyLabelsMessages } from '@/i18n/historyLabels'
import { toast } from 'sonner'

export interface ScanRun {
  id: string
  status: string
  kind?: string
  ranges: string[]
  /** Source the run covers (a Proxmox server's name, else its host). */
  label?: string | null
  devices_found: number
  started_at: string
  finished_at: string | null
  error: string | null
}

interface ScanHistoryModalProps {
  open: boolean
  onClose: () => void
  /** Getting Started tour: render these canned runs and skip the backend fetch. */
  demoRuns?: ScanRun[]
}

type KindFilter = 'all' | 'ip' | 'zigbee' | 'zwave' | 'proxmox' | 'unifi' | 'unraid'

/** Normalise a ScanRun.kind into one of the known display kinds. */
function runKind(kind: string | undefined): 'ip' | 'zigbee' | 'zwave' | 'proxmox' | 'unifi' | 'unraid' {
  return kind === 'zigbee' ? 'zigbee'
    : kind === 'zwave' ? 'zwave'
    : kind === 'proxmox' ? 'proxmox'
    : kind === 'unifi' ? 'unifi'
    : kind === 'unraid' ? 'unraid'
    : 'ip'
}

const KIND_META = {
  ip: { label: 'IP', color: '#a855f7' },
  zigbee: { label: 'Zigbee', color: '#00d4ff' },
  zwave: { label: 'Z-Wave', color: '#ff6e00' },
  proxmox: { label: 'Proxmox', color: '#e57000' },
  unifi: { label: 'UniFi', color: '#0559c9' },
  unraid: { label: 'Unraid', color: '#e22828' },
} as const
type StatusFilter = 'all' | 'running' | 'done' | 'error' | 'cancelled'

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'running', label: 'Running' },
  { key: 'done', label: 'Done' },
  { key: 'error', label: 'Error' },
  { key: 'cancelled', label: 'Cancelled' },
]

const KIND_FILTERS: { key: KindFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'ip', label: 'IP' },
  { key: 'zigbee', label: 'Zigbee' },
  { key: 'zwave', label: 'Z-Wave' },
  { key: 'proxmox', label: 'Proxmox' },
  { key: 'unifi', label: 'UniFi' },
  { key: 'unraid', label: 'Unraid' },
]

function statusColor(s: string): string {
  return s === 'done' ? '#39d353'
    : s === 'running' ? '#e3b341'
    : s === 'error' ? '#f85149'
    : s === 'cancelled' ? '#8b949e'
    : '#8b949e'
}

function parseUtc(ts: string): number {
  return new Date(ts.endsWith('Z') ? ts : ts + 'Z').getTime()
}

function runDurationMs(r: ScanRun, now: number): number {
  const start = parseUtc(r.started_at)
  const end = r.finished_at ? parseUtc(r.finished_at) : now
  return end - start
}

export function ScanHistoryModal({ open, onClose, demoRuns }: ScanHistoryModalProps) {
  const locale = useLocale()
  const t = historyLabelsMessages[locale]
  const [runs, setRuns] = useState<ScanRun[]>([])
  const [loading, setLoading] = useState(false)
  const [stopping, setStopping] = useState<string | null>(null)
  const [kindFilter, setKindFilter] = useState<KindFilter>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [now, setNow] = useState(() => Date.now())
  const prevRunsRef = useRef<ScanRun[]>([])

  const load = useCallback(async () => {
    // Tour/demo mode: show injected runs, never touch the backend.
    if (demoRuns) { setRuns(demoRuns); prevRunsRef.current = demoRuns; return }
    setLoading(true)
    try {
      const res = await scanApi.runs()
      const next: ScanRun[] = res.data
      const messages = historyLabelsMessages[getLocale()]

      // Surface transitions and refresh dependent UI
      for (const run of next) {
        const prev = prevRunsRef.current.find((r) => r.id === run.id)
        if (prev?.status === 'running' && run.status === 'error') {
          toast.error(messages.scanFailed(run.error ?? messages.unknownError))
        }
        if (prev?.status === 'running' && run.status === 'done') {
          if (run.kind === 'zigbee' || run.kind === 'zwave' || run.kind === 'proxmox' || run.kind === 'unifi' || run.kind === 'unraid') {
            const kindLabel = KIND_META[runKind(run.kind)].label
            const label = run.label ? `${kindLabel} (${run.label})` : kindLabel
            // A done run can still carry a non-fatal advisory (e.g. Proxmox
            // imported hosts but the token couldn't see any VMs/LXC).
            if (run.error) {
              toast.warning(messages.importWarning(label, run.error))
            } else {
              toast.success(messages.importDone(label, run.devices_found))
            }
          }
          useCanvasStore.getState().notifyScanDeviceFound()
        }
      }
      prevRunsRef.current = next
      setRuns(next)
    } catch {
      toast.error(historyLabelsMessages[getLocale()].loadFailed)
    } finally {
      setLoading(false)
    }
  }, [demoRuns])

  // Load when opened; reset prior-state tracker so we don't replay old transitions
  useEffect(() => {
    if (!open) return
    prevRunsRef.current = []
    load()
  }, [open, load])

  // Auto-refresh every 3s while any run is still running (only when open)
  useEffect(() => {
    if (!open) return
    const hasRunning = runs.some((r) => r.status === 'running')
    if (!hasRunning) return
    const id = setInterval(load, 3000)
    return () => clearInterval(id)
  }, [open, runs, load])

  // Tick the clock every second while a scan is running (for live elapsed duration)
  useEffect(() => {
    if (!open) return
    const hasRunning = runs.some((r) => r.status === 'running')
    if (!hasRunning) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [open, runs])

  const handleStop = async (runId: string) => {
    if (demoRuns) return // tour mode — no backend
    const messages = historyLabelsMessages[getLocale()]
    setStopping(runId)
    try {
      await scanApi.stop(runId)
      toast.success(messages.stopRequested)
    } catch {
      toast.error(messages.stopFailed)
    } finally {
      setStopping(null)
    }
  }

  const filtered = runs.filter((r) => {
    const k = runKind(r.kind)
    if (kindFilter !== 'all' && k !== kindFilter) return false
    if (statusFilter !== 'all' && r.status !== statusFilter) return false
    return true
  })

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent
        showCloseButton={false}
        className="!max-w-none w-[90vw] max-w-2xl h-[80vh] p-0 flex flex-col gap-0 bg-background border-border"
      >
        <DialogHeader className="px-4 py-3 border-b border-border shrink-0">
          <div className="flex items-center justify-between gap-3">
            <DialogTitle className="text-base font-semibold flex items-center gap-2">
              <Clock size={16} className="text-primary" />
              {t.scanHistory}
              <span className="text-muted-foreground font-normal text-xs">
                {t.count(filtered.length, runs.length)}
              </span>
            </DialogTitle>
            <div className="flex items-center gap-1">
              <button onClick={load} className="text-muted-foreground hover:text-foreground p-1.5 rounded transition-colors" title={t.refresh}>
                <RefreshCw size={14} className={loading ? 'animate-spin' : undefined} />
              </button>
              <DialogClose
                render={
                  <button
                    className="text-muted-foreground hover:text-foreground p-1.5 rounded transition-colors"
                    aria-label={t.close}
                  />
                }
              >
                <X size={14} />
              </DialogClose>
            </div>
          </div>
        </DialogHeader>

        {/* Filters */}
        <div className="px-4 py-2 border-b border-border bg-popover shrink-0 flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">{t.type}</span>
            {KIND_FILTERS.map((f) => (
              <FilterChip key={f.key} active={kindFilter === f.key} onClick={() => setKindFilter(f.key)}>
                {f.key === 'all' ? t.all : f.label}
              </FilterChip>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">{t.status}</span>
            {STATUS_FILTERS.map((f) => (
              <FilterChip key={f.key} active={statusFilter === f.key} onClick={() => setStatusFilter(f.key)}>
                {t.statusFilter[f.key]}
              </FilterChip>
            ))}
          </div>
        </div>

        {/* List */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
          {loading && runs.length === 0 && (
            <div className="flex justify-center py-10">
              <Loader2 size={18} className="animate-spin text-muted-foreground" />
            </div>
          )}
          {!loading && filtered.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
              <Inbox size={28} className="opacity-50" />
              <p className="text-sm">{runs.length === 0 ? t.noScansYet : t.noScansMatch}</p>
            </div>
          )}
          {filtered.map((r) => {
            const kind = runKind(r.kind)
            const meta = KIND_META[kind]
            const KindIcon = kind === 'zigbee' ? Network : kind === 'zwave' ? RadioTower : kind === 'proxmox' ? Server : kind === 'unifi' ? Wifi : kind === 'unraid' ? HardDrive : ScanLine
            return (
              <div key={r.id} className="rounded-lg border border-border bg-popover p-3">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: statusColor(r.status) }} />
                  <span className="font-mono text-sm text-foreground capitalize">{t.statusLabel(r.status)}</span>
                  {r.status === 'running' && <Loader2 size={12} className="animate-spin text-warning" />}
                  <span
                    className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded uppercase tracking-wider"
                    style={{ background: `${meta.color}22`, color: meta.color }}
                  >
                    <KindIcon size={10} />
                    {meta.label}
                  </span>
                  {r.label && (
                    <span className="text-xs font-mono text-foreground truncate" title={r.label}>
                      {r.label}
                    </span>
                  )}
                  <span className="ml-auto text-xs text-muted-foreground font-mono">
                    {t.found(r.devices_found)}
                  </span>
                  {r.status === 'running' && (
                    <Tooltip>
                      <TooltipTrigger>
                        <button
                          aria-label={t.stopScan}
                          onClick={() => handleStop(r.id)}
                          disabled={stopping === r.id}
                          className="p-1 text-destructive hover:bg-destructive/10 rounded transition-colors disabled:opacity-50"
                        >
                          {stopping === r.id
                            ? <Loader2 size={13} className="animate-spin" />
                            : <StopCircle size={13} />}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="left">{t.stopScan}</TooltipContent>
                    </Tooltip>
                  )}
                </div>

                {/* Meta grid */}
                <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                  <Meta label={t.started} value={new Date(parseUtc(r.started_at)).toLocaleString()} />
                  <Meta
                    label={t.finished}
                    value={r.finished_at ? new Date(parseUtc(r.finished_at)).toLocaleString() : '—'}
                  />
                  <Meta label={t.durationLabel} value={t.duration(runDurationMs(r, now))} mono />
                  <Meta label={t.devices} value={`${r.devices_found}`} mono />
                </div>

                {r.ranges.length > 0 && (
                  <div className="mt-2 text-[11px]">
                    <span className="text-muted-foreground">{t.ranges}</span>
                    <span className="text-muted-foreground font-mono break-all">{r.ranges.join(', ')}</span>
                  </div>
                )}

                {r.error && (
                  // A 'done' run with a message is a non-fatal advisory → amber,
                  // not the red used for a genuine failure.
                  <div
                    className={`mt-2 text-[11px] leading-tight whitespace-pre-wrap break-words rounded px-2 py-1.5 ${
                      r.status === 'done'
                        ? 'text-warning bg-warning/10'
                        : 'text-destructive bg-destructive/10'
                    }`}
                  >
                    {r.error}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`text-[11px] px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
        active
          ? 'bg-primary/10 border-primary/40 text-primary'
          : 'border-border text-muted-foreground hover:text-foreground hover:border-border'
      }`}
    >
      {children}
    </button>
  )
}

function Meta({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex flex-col">
      <span className="text-muted-foreground text-[10px] uppercase tracking-wider">{label}</span>
      <span className={`text-foreground ${mono ? 'font-mono' : ''}`}>{value}</span>
    </div>
  )
}
