import { useState } from 'react'
import { Server, Box, Container } from 'lucide-react'
import { ImportModalShell } from '@/components/import/ImportModalShell'
import { AddToCanvasButton, DevicePickList, type DeviceGroup } from '@/components/import/DevicePickList'
import { ImportDestination, type ImportDestinationMode } from '@/components/import/ImportDestination'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { proxmoxApi, type ProxmoxConnection } from '@/api/client'
import { useConnectionTest } from '@/hooks/useConnectionTest'
import { useDevicePick } from '@/hooks/useDevicePick'
import { IMPORTER } from '@/utils/importers'
import { apiErrorDetail } from '@/utils/apiError'
import { getLocale, useLocale } from '@/lib/locale'
import { integrationsMessages } from '@/i18n/integrations'
import { proxmoxImportMessages } from '@/i18n/proxmoxImport'
import { toast } from 'sonner'
import type { ProxmoxNode, ProxmoxEdge, ProxmoxNodeType, ProxmoxCanvasMode } from './types'

interface ProxmoxImportModalProps {
  open: boolean
  onClose: () => void
  onAddToCanvas: (nodes: ProxmoxNode[], edges: ProxmoxEdge[], mode: ProxmoxCanvasMode) => void
  onInventoryImported?: () => void
}

const ACCENT = IMPORTER.proxmox.accent

interface ConnectionForm {
  host: string
  port: string
  token_id: string
  token_secret: string
  verify_tls: boolean
}

const DEFAULT_FORM: ConnectionForm = {
  host: '',
  port: '8006',
  token_id: '',
  token_secret: '',
  verify_tls: true,
}

const GROUP_META: readonly Omit<DeviceGroup<ProxmoxNodeType>, 'label'>[] = [
  { type: 'proxmox', icon: Server, color: '#e57000' },
  { type: 'vm', icon: Box, color: '#00d4ff' },
  { type: 'lxc', icon: Container, color: '#39d353' },
]

export function ProxmoxImportModal({ open, onClose, onAddToCanvas, onInventoryImported }: ProxmoxImportModalProps) {
  const locale = useLocale()
  const t = integrationsMessages[locale].proxmox
  const units = proxmoxImportMessages[locale]
  const groups: DeviceGroup<ProxmoxNodeType>[] = GROUP_META.map((group) => ({
    ...group,
    label: t.deviceTypes[group.type],
  }))
  const [form, setForm] = useState<ConnectionForm>(DEFAULT_FORM)
  const connection = useConnectionTest(t.requestFailed)
  const [loading, setLoading] = useState(false)
  const pick = useDevicePick<ProxmoxNode, ProxmoxEdge>()
  const [importMode, setImportMode] = useState<ImportDestinationMode>('pending')
  // Opt-in: draw each host as a box holding its guests instead of laying them
  // out side by side and joining them with 'virtual' edges.
  const [canvasMode, setCanvasMode] = useState<ProxmoxCanvasMode>('linked')

  const updateField = (field: keyof ConnectionForm, value: string) =>
    setForm((f) => ({ ...f, [field]: value }))

  const buildPayload = (): ProxmoxConnection => ({
    host: form.host.trim(),
    port: Number(form.port) || 8006,
    token_id: form.token_id.trim() || undefined,
    token_secret: form.token_secret || undefined,
    verify_tls: form.verify_tls,
  })

  const handleTestConnection = async () => {
    if (!form.host.trim()) { toast.error(t.hostRequired); return }
    await connection.run(async () => (await proxmoxApi.testConnection(buildPayload())).data)
  }

  const handleFetchDevices = async () => {
    if (!form.host.trim()) { toast.error(t.hostRequired); return }
    setLoading(true)
    try {
      if (importMode === 'pending') {
        await proxmoxApi.importToPending(buildPayload())
        toast.success(integrationsMessages[getLocale()].proxmox.importStarted)
        onInventoryImported?.()
        handleClose()
      } else {
        const res = await proxmoxApi.importNetwork(buildPayload())
        pick.load(res.data.nodes, res.data.edges)
        const messages = integrationsMessages[getLocale()].proxmox
        if (res.data.device_count === 0) {
          toast.info(messages.noGuests)
        } else {
          toast.success(messages.foundDevices(res.data.device_count))
        }
      }
    } catch (err: unknown) {
      toast.error(apiErrorDetail(err, integrationsMessages[getLocale()].proxmox.fetchFailed))
    } finally {
      setLoading(false)
    }
  }

  const handleAddToCanvas = () => {
    const { nodes: selectedDevices, edges: selectedEdges } = pick.selection()
    onAddToCanvas(selectedDevices, selectedEdges, canvasMode)
    toast.success(integrationsMessages[getLocale()].proxmox.addedDevices(selectedDevices.length))
    onClose()
  }

  const handleClose = () => {
    pick.clear()
    connection.reset()
    setImportMode('pending')
    setCanvasMode('linked')
    onClose()
  }

  return (
    <ImportModalShell
      importer="proxmox"
      title={t.title}
      open={open}
      onClose={handleClose}
      connection={connection}
      onTest={handleTestConnection}
      action={{ label: importMode === 'pending' ? t.importToInventory : t.fetchGuests, icon: Server, onClick: handleFetchDevices }}
      busy={loading}
      options={
        <>
          <ImportDestination name="proxmox-import-mode" value={importMode} onChange={setImportMode} accent={ACCENT} />
          {importMode === 'canvas' && (
            <label className="flex items-start gap-2 rounded-md border border-border bg-background/60 px-3 py-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={canvasMode === 'container'}
                onChange={(e) => setCanvasMode(e.target.checked ? 'container' : 'linked')}
                className="w-3 h-3 mt-0.5 cursor-pointer shrink-0"
                style={{ accentColor: ACCENT }}
              />
              <span>
                <span className="block text-foreground">{t.nestGuests}</span>
                <span className="block text-[11px] text-muted-foreground">
                  {t.nestGuestsHint}
                </span>
              </span>
            </label>
          )}
        </>
      }
      hint={
        <>
          {t.tokenNoteBefore}
          <span className="font-mono">{t.tokenNoteRole}</span>
          {t.tokenNoteAfter}
        </>
      }
      results={
        <DevicePickList
          devices={pick.devices}
          checked={pick.checked}
          onToggle={pick.toggle}
          onToggleAll={pick.toggleAll}
          groups={groups}
          groupOf={(d) => d.type}
          accent={ACCENT}
          renderRow={(device) => (
            <>
              <div className="text-foreground font-medium truncate">{device.label}</div>
              {device.ip && (
                <div className="font-mono text-[10px] text-muted-foreground truncate">{device.ip}</div>
              )}
              <div className="text-[10px] text-muted-foreground truncate">
                {[
                  device.cpu_count ? units.vcpu(device.cpu_count) : null,
                  device.ram_gb ? units.ramGb(device.ram_gb) : null,
                  device.status,
                ].filter(Boolean).join(' · ')}
              </div>
            </>
          )}
        />
      }
      footer={pick.devices.length > 0 && (
        <AddToCanvasButton
          count={pick.checked.size}
          onClick={handleAddToCanvas}
          accent={ACCENT}
          onAccent={IMPORTER.proxmox.onAccent}
        />
      )}
    >
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <div className="col-span-2 space-y-1">
          <Label className="text-xs text-muted-foreground">{t.hostLabel}</Label>
          <Input
            value={form.host}
            onChange={(e) => updateField('host', e.target.value)}
            placeholder={t.hostPlaceholder}
            className="font-mono text-sm bg-background border-border"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{t.portLabel}</Label>
          <Input
            value={form.port}
            onChange={(e) => updateField('port', e.target.value)}
            placeholder="8006"
            type="number"
            className="font-mono text-sm bg-background border-border"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{t.tokenIdLabel}</Label>
          <Input
            value={form.token_id}
            onChange={(e) => updateField('token_id', e.target.value)}
            placeholder={t.tokenIdPlaceholder}
            className="font-mono text-sm bg-background border-border"
          />
        </div>
        <div className="col-span-2 space-y-1">
          <Label className="text-xs text-muted-foreground">{t.tokenSecretLabel}</Label>
          <Input
            value={form.token_secret}
            onChange={(e) => updateField('token_secret', e.target.value)}
            placeholder="••••••••-••••-••••-••••-••••••••••••"
            type="password"
            autoComplete="new-password"
            className="text-sm bg-background border-border"
          />
        </div>
        <div className="col-span-2 flex flex-wrap items-center gap-x-6 gap-y-2 pt-1">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={form.verify_tls}
              onChange={(e) => setForm((f) => ({ ...f, verify_tls: e.target.checked }))}
              className="w-3 h-3 cursor-pointer"
              style={{ accentColor: ACCENT }}
            />
            {t.verifyTls}
          </label>
        </div>
      </div>
    </ImportModalShell>
  )
}
