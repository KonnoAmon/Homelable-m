import { useEffect, useRef, useState } from 'react'
import { Network, Router, Cpu } from 'lucide-react'
import { ImportModalShell } from '@/components/import/ImportModalShell'
import { ImportDestination, type ImportDestinationMode } from '@/components/import/ImportDestination'
import { AddToCanvasButton, DevicePickList, type DeviceGroup } from '@/components/import/DevicePickList'
import { MqttConnectionFields } from '@/components/import/MqttConnectionFields'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { zigbeeApi } from '@/api/client'
import { pollImportJob, PollAbortedError } from '@/utils/importJobPoll'
import { useConnectionTest } from '@/hooks/useConnectionTest'
import { useDevicePick } from '@/hooks/useDevicePick'
import { IMPORTER } from '@/utils/importers'
import { DEFAULT_MQTT, mqttPayload, type MqttConnection } from '@/utils/mqttConnection'
import { apiErrorDetail } from '@/utils/apiError'
import { toast } from 'sonner'
import { useLocale } from '@/lib/locale'
import { getIotImportsMessages, iotImportsMessages } from '@/i18n/iotImports'
import type { ZigbeeNode, ZigbeeEdge } from './types'

const ACCENT = IMPORTER.zigbee.accent

interface ZigbeeImportModalProps {
  open: boolean
  onClose: () => void
  onAddToCanvas: (nodes: ZigbeeNode[], edges: ZigbeeEdge[]) => void
  onInventoryImported?: (
    coordinator?: { id: string; label: string; ieee_address: string } | null,
  ) => void
}

export function ZigbeeImportModal({ open, onClose, onAddToCanvas, onInventoryImported }: ZigbeeImportModalProps) {
  const m = iotImportsMessages[useLocale()]
  const [mqtt, setMqtt] = useState<MqttConnection>(DEFAULT_MQTT)
  const [baseTopic, setBaseTopic] = useState('zigbee2mqtt')
  const [includeMeshLinks, setIncludeMeshLinks] = useState(false)
  const connection = useConnectionTest(m.requestFailed)
  const [loading, setLoading] = useState(false)
  const pick = useDevicePick<ZigbeeNode, ZigbeeEdge>()
  const [importMode, setImportMode] = useState<ImportDestinationMode>('pending')
  // Aborts the canvas-import poll loop when the modal closes or unmounts.
  const pollAbort = useRef<AbortController | null>(null)

  const groups: readonly DeviceGroup<ZigbeeNode['type']>[] = [
    { type: 'zigbee_coordinator', label: m.typeCoordinator, icon: Network, color: '#00d4ff' },
    { type: 'zigbee_router', label: m.typeRouter, icon: Router, color: '#39d353' },
    { type: 'zigbee_enddevice', label: m.typeEndDevice, icon: Cpu, color: '#e3b341' },
  ]

  useEffect(() => () => pollAbort.current?.abort(), [])

  const buildPayload = () => ({
    ...mqttPayload(mqtt),
    base_topic: baseTopic.trim() || 'zigbee2mqtt',
    include_mesh_links: includeMeshLinks,
  })

  const handleTestConnection = async () => {
    if (!mqtt.host.trim()) { toast.error(m.enterBrokerHost); return }
    await connection.run(async () => (await zigbeeApi.testConnection(mqttPayload(mqtt))).data)
  }

  const handleFetchDevices = async () => {
    if (!mqtt.host.trim()) { toast.error(m.enterBrokerHost); return }
    setLoading(true)
    try {
      if (importMode === 'pending') {
        await zigbeeApi.importToPending(buildPayload())
        toast.success(getIotImportsMessages().zigbeeImportStarted)
        onInventoryImported?.(null)
        handleClose()
      } else {
        // The backend fetches the network map in the background and we poll for
        // it — a large mesh takes minutes, which no reverse proxy will hold open.
        pollAbort.current?.abort()
        const controller = new AbortController()
        pollAbort.current = controller
        const start = await zigbeeApi.importNetwork(buildPayload())
        const result = await pollImportJob(
          async () => (await zigbeeApi.getImportJob(start.data.job_id)).data,
          { signal: controller.signal },
        )
        pick.load(result.nodes, result.edges)
        const t = getIotImportsMessages()
        if (result.device_count === 0) {
          toast.info(t.zigbeeNoDevices)
        } else {
          toast.success(t.foundDevices(result.device_count))
        }
      }
    } catch (err: unknown) {
      if (err instanceof PollAbortedError) return
      toast.error(apiErrorDetail(err, getIotImportsMessages().zigbeeFetchFailed))
    } finally {
      setLoading(false)
    }
  }

  const handleAddToCanvas = () => {
    const { nodes: selectedDevices, edges: selectedEdges } = pick.selection()
    onAddToCanvas(selectedDevices, selectedEdges)
    toast.success(m.addedToCanvas(selectedDevices.length))
    onClose()
  }

  const handleClose = () => {
    pollAbort.current?.abort()
    pollAbort.current = null
    pick.clear()
    connection.reset()
    setImportMode('pending')
    onClose()
  }

  return (
    <ImportModalShell
      importer="zigbee"
      title={m.zigbeeTitle}
      open={open}
      onClose={handleClose}
      connection={connection}
      onTest={handleTestConnection}
      action={{ label: importMode === 'pending' ? m.importToInventory : m.fetchDevices, icon: Network, onClick: handleFetchDevices }}
      busy={loading}
      options={
        <>
          <ImportDestination name="zigbee-import-mode" value={importMode} onChange={setImportMode} accent={ACCENT} />
        </>
      }
      hint={m.fetchHint}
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
              <div className="text-foreground font-medium truncate">{device.friendly_name}</div>
              <div className="font-mono text-[10px] text-muted-foreground truncate">{device.ieee_address}</div>
              {(device.model || device.vendor) && (
                <div className="text-[10px] text-muted-foreground truncate">
                  {[device.vendor, device.model].filter(Boolean).join(' · ')}
                </div>
              )}
            </>
          )}
          renderTrailing={(device) => device.lqi != null && (
            <span
              className="text-[9px] font-mono px-1 py-0.5 rounded border shrink-0"
              style={{ color: '#8b949e', borderColor: '#8b949e40' }}
            >
              LQI {device.lqi}
            </span>
          )}
        />
      }
      footer={pick.devices.length > 0 && (
        <AddToCanvasButton
          count={pick.checked.size}
          onClick={handleAddToCanvas}
          accent={ACCENT}
          onAccent={IMPORTER.zigbee.onAccent}
        />
      )}
    >
      <MqttConnectionFields
        value={mqtt}
        onChange={setMqtt}
        accent={ACCENT}
        options={
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={includeMeshLinks}
              onChange={(e) => setIncludeMeshLinks(e.target.checked)}
              className="w-3 h-3 accent-[#a855f7] cursor-pointer"
            />
            {m.importMeshLinks}
            <span className="text-muted-foreground/50">{m.meshLinksHint}</span>
          </label>
        }
      >
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{m.baseTopic}</Label>
          <Input
            value={baseTopic}
            onChange={(e) => setBaseTopic(e.target.value)}
            placeholder="zigbee2mqtt"
            className="font-mono text-sm bg-background border-border"
          />
        </div>
      </MqttConnectionFields>
    </ImportModalShell>
  )
}
