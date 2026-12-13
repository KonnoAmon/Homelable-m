import { useState } from 'react'
import { RadioTower, Share2, Cpu } from 'lucide-react'
import { ImportModalShell } from '@/components/import/ImportModalShell'
import { ImportDestination, type ImportDestinationMode } from '@/components/import/ImportDestination'
import { AddToCanvasButton, DevicePickList, type DeviceGroup } from '@/components/import/DevicePickList'
import { MqttConnectionFields } from '@/components/import/MqttConnectionFields'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { zwaveApi } from '@/api/client'
import { useConnectionTest } from '@/hooks/useConnectionTest'
import { useDevicePick } from '@/hooks/useDevicePick'
import { IMPORTER } from '@/utils/importers'
import { DEFAULT_MQTT, mqttPayload, type MqttConnection } from '@/utils/mqttConnection'
import { apiErrorDetail } from '@/utils/apiError'
import { toast } from 'sonner'
import { useLocale } from '@/lib/locale'
import { getIotImportsMessages, iotImportsMessages } from '@/i18n/iotImports'
import type { ZwaveNode, ZwaveEdge } from './types'

interface ZwaveImportModalProps {
  open: boolean
  onClose: () => void
  onAddToCanvas: (nodes: ZwaveNode[], edges: ZwaveEdge[]) => void
  onInventoryImported?: (
    coordinator?: { id: string; label: string; ieee_address: string } | null,
  ) => void
}

const ACCENT = IMPORTER.zwave.accent

/** Z-Wave JS UI's MQTT settings: the topic prefix and the gateway name. */
interface GatewayForm {
  prefix: string
  gateway_name: string
}

const DEFAULT_GATEWAY: GatewayForm = {
  prefix: 'zwave',
  gateway_name: 'zwavejs2mqtt',
}

export function ZwaveImportModal({ open, onClose, onAddToCanvas, onInventoryImported }: ZwaveImportModalProps) {
  const m = iotImportsMessages[useLocale()]
  const [mqtt, setMqtt] = useState<MqttConnection>(DEFAULT_MQTT)
  const [gateway, setGateway] = useState<GatewayForm>(DEFAULT_GATEWAY)
  const connection = useConnectionTest(m.requestFailed)
  const [loading, setLoading] = useState(false)
  const pick = useDevicePick<ZwaveNode, ZwaveEdge>()
  const [importMode, setImportMode] = useState<ImportDestinationMode>('pending')

  const groups: readonly DeviceGroup<ZwaveNode['type']>[] = [
    { type: 'zwave_coordinator', label: m.typeController, icon: RadioTower, color: '#ff6e00' },
    { type: 'zwave_router', label: m.typeRouter, icon: Share2, color: '#39d353' },
    { type: 'zwave_enddevice', label: m.typeEndDevice, icon: Cpu, color: '#e3b341' },
  ]

  const buildPayload = () => ({
    ...mqttPayload(mqtt),
    prefix: gateway.prefix.trim() || 'zwave',
    gateway_name: gateway.gateway_name.trim() || 'zwavejs2mqtt',
  })

  const handleTestConnection = async () => {
    if (!mqtt.host.trim()) { toast.error(m.enterBrokerHost); return }
    await connection.run(async () => (await zwaveApi.testConnection(mqttPayload(mqtt))).data)
  }

  const handleFetchDevices = async () => {
    if (!mqtt.host.trim()) { toast.error(m.enterBrokerHost); return }
    setLoading(true)
    try {
      if (importMode === 'pending') {
        await zwaveApi.importToPending(buildPayload())
        toast.success(getIotImportsMessages().zwaveImportStarted)
        onInventoryImported?.(null)
        handleClose()
      } else {
        const res = await zwaveApi.importNetwork(buildPayload())
        pick.load(res.data.nodes, res.data.edges)
        const t = getIotImportsMessages()
        if (res.data.device_count === 0) {
          toast.info(t.zwaveNoDevices)
        } else {
          toast.success(t.foundDevices(res.data.device_count))
        }
      }
    } catch (err: unknown) {
      toast.error(apiErrorDetail(err, getIotImportsMessages().zwaveFetchFailed))
    } finally {
      setLoading(false)
    }
  }

  const handleAddToCanvas = () => {
    const { nodes: selectedDevices, edges: selectedEdges } = pick.selection()
    onAddToCanvas(selectedDevices, selectedEdges)
    toast.success(getIotImportsMessages().addedToCanvas(selectedDevices.length))
    onClose()
  }

  const handleClose = () => {
    pick.clear()
    connection.reset()
    setImportMode('pending')
    onClose()
  }

  return (
    <ImportModalShell
      importer="zwave"
      title={m.zwaveTitle}
      open={open}
      onClose={handleClose}
      connection={connection}
      onTest={handleTestConnection}
      action={{ label: importMode === 'pending' ? m.importToInventory : m.fetchDevices, icon: RadioTower, onClick: handleFetchDevices }}
      busy={loading}
      options={
        <>
          <ImportDestination name="zwave-import-mode" value={importMode} onChange={setImportMode} accent={ACCENT} />
        </>
      }
      hint={
        <>
          {m.gatewayHint}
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
              <div className="text-foreground font-medium truncate">{device.friendly_name}</div>
              <div className="font-mono text-[10px] text-muted-foreground truncate">{device.ieee_address}</div>
              {(device.model || device.vendor) && (
                <div className="text-[10px] text-muted-foreground truncate">
                  {[device.vendor, device.model].filter(Boolean).join(' · ')}
                </div>
              )}
            </>
          )}
        />
      }
      footer={pick.devices.length > 0 && (
        <AddToCanvasButton
          count={pick.checked.size}
          onClick={handleAddToCanvas}
          accent={ACCENT}
          onAccent={IMPORTER.zwave.onAccent}
        />
      )}
    >
      <MqttConnectionFields value={mqtt} onChange={setMqtt} accent={ACCENT}>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{m.mqttPrefix}</Label>
          <Input
            value={gateway.prefix}
            onChange={(e) => setGateway((g) => ({ ...g, prefix: e.target.value }))}
            placeholder="zwave"
            className="font-mono text-sm bg-background border-border"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{m.gatewayName}</Label>
          <Input
            value={gateway.gateway_name}
            onChange={(e) => setGateway((g) => ({ ...g, gateway_name: e.target.value }))}
            placeholder="zwavejs2mqtt"
            className="font-mono text-sm bg-background border-border"
          />
        </div>
      </MqttConnectionFields>
    </ImportModalShell>
  )
}
