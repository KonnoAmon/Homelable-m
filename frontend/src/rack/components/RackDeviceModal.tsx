/**
 * Add / edit a mounted device.
 *
 * The rack canvas has no right rail: everything about a mount is edited here,
 * the way `NodeModal` owns a network node. Opened from the sidebar (`+ Device`)
 * or by double-clicking a plate.
 *
 * Creating offers the two sources the product recognises: an entry that already
 * exists in the **Device Inventory**, or a brand new one created from this
 * canvas (which lands in the inventory too). Accessories — blanks, shelves,
 * cable managers — are rack-only and never touch the inventory.
 */
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { DeviceInventoryModal } from '@/components/modals/DeviceInventoryModal'
import type { InventoryEntry } from '@/components/modals/InventoryDeviceModal'
import { useRackStore } from '../store'
import { FaceplatePicker } from './FaceplatePicker'
import { PortListEditor } from './PortListEditor'
import { PortPositionEditor } from './PortPositionEditor'
import { LinkedDevicePanel } from './LinkedDevicePanel'
import { SectionHeader } from './SectionHeader'
import { DevicePickerModal } from './DevicePickerModal'
import { PlateColorFields, type PlateColors } from './PlateColorFields'
import { deviceTypeForFaceplate, getFaceplate } from '../faceplates'
import { findSlot } from '../layout'
import { homeRackMessages } from '@/i18n/homeRack'
import { initialMount, nearestMount, sizeLabel } from '../physical'
import { MountFields } from './MountFields'
import { canFollowNode, resolveDeviceStatus } from '../deviceStatus'
import { generateUUID } from '@/utils/uuid'
import { useLocale, type Locale } from '@/lib/locale'
import { rackEditMessages } from '@/i18n/rackEdit'
import { faceplateLabel } from '@/i18n/rackPorts'
import { nodeTypeLabel } from '@/i18n/nodeTypes'
import {
  RACK_COLUMNS,
  type InventoryDevice,
  type MountStatus,
  type Port,
  type PortVisibility,
} from '@/types'

const STANDALONE = import.meta.env.VITE_STANDALONE === 'true'

type Source = 'inventory' | 'new' | 'accessory'

const inputBase =
  'h-8 rounded-md border border-border bg-secondary px-2.5 text-sm text-foreground outline-none transition-colors hover:border-[#484f58] focus:border-primary'
const inputClass = `w-full ${inputBase}`
const fieldLabel = 'text-xs text-muted-foreground'

/**
 * One line for the inventory picker.
 *
 * Entries with no hostname are already labelled with their IP by the backend, so
 * appending it again printed "192.168.1.63 · 192.168.1.63". Show the IP only
 * when it adds something, and the type as the tiebreaker between look-alikes.
 */
function inventoryOption(item: InventoryDevice, locale: Locale): string {
  const parts = [item.label]
  if (item.ip && item.ip !== item.label) parts.push(item.ip)
  if (item.type) parts.push(locale === 'zh-CN' ? nodeTypeLabel(item.type, locale) : item.type)
  return parts.join(' · ')
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className={fieldLabel}>{label}</Label>
      {children}
    </div>
  )
}

export function RackDeviceModal() {
  const editor = useRackStore((s) => s.deviceEditor)
  const close = useRackStore((s) => s.closeDeviceEditor)
  if (!editor) return null
  // Remount per target so the form always re-seeds from the device it edits.
  return <DeviceForm key={editor.deviceId ?? 'new'} deviceId={editor.deviceId} onClose={close} />
}

function DeviceForm({ deviceId, onClose }: { deviceId: string | null; onClose: () => void }) {
  const locale = useLocale()
  const m = rackEditMessages[locale]
  const home = homeRackMessages[locale]
  const selectedRack = useRackStore(s => s.selectedRackId ?? s.devices.find(d => d.id === s.selectedDeviceId)?.rackId)
  const device = useRackStore((s) => s.devices.find((d) => d.id === deviceId))
  const racks = useRackStore((s) => s.racks)
  const devices = useRackStore((s) => s.devices)
  const inventory = useRackStore((s) => s.inventory)
  const mountFromInventory = useRackStore((s) => s.mountFromInventory)
  const mountAccessory = useRackStore((s) => s.mountAccessory)
  const createInventoryDevice = useRackStore((s) => s.createInventoryDevice)
  const applyFaceplate = useRackStore((s) => s.applyFaceplate)
  const updateDevice = useRackStore((s) => s.updateDevice)
  const relinkDevice = useRackStore((s) => s.relinkDevice)
  const unmountDevice = useRackStore((s) => s.unmountDevice)
  const setPorts = useRackStore((s) => s.setPorts)

  const isEdit = !!device
  const unracked = useMemo(() => inventory.filter((i) => !i.racked), [inventory])

  const [source, setSource] = useState<Source>(unracked.length > 0 ? 'inventory' : 'new')
  // No preselection: the entry comes from the Device Inventory modal, which the
  // user opens and picks from explicitly.
  const [inventoryId, setInventoryId] = useState('')
  const [newIp, setNewIp] = useState('')
  const [rackId, setRackId] = useState(device?.rackId ?? racks.find(r => r.id === selectedRack)?.id ?? racks[0]?.id ?? '')
  const frame = racks.find(r => r.id === rackId)?.physical
  const [label, setLabel] = useState(device?.label ?? '')
  const [faceplateId, setFaceplateId] = useState(device?.faceplateId ?? (frame ? 'industrial-pc' : 'server-1u'))
  const [size, setSize] = useState(device?.physical)
  const physical = frame && (size ?? initialMount(faceplateId, frame))
  const slot = frame && physical ? nearestMount(frame, rackId, devices, physical, deviceId ?? undefined) : null
  const misplaced = physical && (!slot || slot.left !== physical.left || slot.bottom !== physical.bottom)
  const [uStart, setUStart] = useState(device?.uStart ?? 1)
  const [uHeight, setUHeight] = useState(device?.uHeight ?? getFaceplate(faceplateId).uHeight)
  const [colStart, setColStart] = useState(device?.colStart ?? 0)
  const [colSpan, setColSpan] = useState(device?.colSpan ?? getFaceplate(faceplateId).colSpan)
  const [status, setStatus] = useState<MountStatus>(device?.status ?? 'unknown')
  const [colors, setColors] = useState<PlateColors>({
    color: device?.color ?? null,
    textColor: device?.textColor ?? null,
    bayColor: device?.bayColor ?? null,
  })
  /** The store's optional fields: an unset colour is absent, never `null`. */
  const plateColors = {
    color: colors.color ?? undefined,
    textColor: colors.textColor ?? undefined,
    bayColor: colors.bayColor ?? undefined,
  }
  const [portVisibility, setPortVisibility] = useState<PortVisibility>(
    device?.portVisibility ?? 'auto',
  )
  const [ports, setLocalPorts] = useState<Port[]>(
    device?.ports ?? getFaceplate(faceplateId).ports.map((p) => ({ ...p, id: generateUUID() })),
  )
  /** Drag mode on the plate below the form. Off by default: most edits are text. */
  const [positioning, setPositioning] = useState(false)
  /** Highlighted port, shared between the list and the plate. */
  const [selectedPortId, setSelectedPortId] = useState<string | null>(null)
  const [plateChanged, setPlateChanged] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [inventoryPickerOpen, setInventoryPickerOpen] = useState(false)
  const [devicePickerOpen, setDevicePickerOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  // The inventory lives in the Device Inventory, which the user can edit from
  // elsewhere (or a scan can grow) — pull a fresh list when adding.
  const refreshInventory = useRackStore((s) => s.refreshInventory)
  useEffect(() => {
    if (!isEdit) void refreshInventory()
  }, [isEdit, refreshInventory])

  // That refetch can drop the preselected entry (racked from elsewhere, deleted),
  // leaving the select blank while the state still held the dead id.
  useEffect(() => {
    if (isEdit) return
    setInventoryId((current) =>
      current && !unracked.some((i) => i.id === current) ? '' : current,
    )
  }, [isEdit, unracked])

  /** Swapping the plate reseeds size and ports — the old ports belong to it. */
  function pickFaceplate(id: string) {
    const plate = getFaceplate(id)
    setFaceplateId(id)
    if (frame) {
      const next = { ...initialMount(id, frame), left: physical?.left ?? 0, bottom: physical?.bottom ?? 0 }
      setSize(device?.faceplateId === id ? device.physical :
        nearestMount(frame, rackId, devices, next, deviceId ?? undefined) ?? next)
    }
    setUHeight(plate.uHeight)
    setColSpan(plate.colSpan)
    setColStart((c) => Math.min(c, RACK_COLUMNS - plate.colSpan))
    // Coming back to the plate the device already wears is not a change: keep
    // its own ports, ids included. Reseeding them would hand `setPorts` a list
    // of unknown ids on save and take every cable on the device down with it.
    const reverted = device && id === device.faceplateId
    setLocalPorts(
      reverted ? device.ports : plate.ports.map((p) => ({ ...p, id: generateUUID() })),
    )
    setPlateChanged(!reverted)
  }

  /** Accessories and devices draw from disjoint halves of the catalog. */
  function pickSource(next: Source) {
    setSource(next)
    const wantAccessory = next === 'accessory'
    if ((getFaceplate(faceplateId).kind === 'accessory') !== wantAccessory) {
      pickFaceplate(frame
        ? (wantAccessory ? 'shelf-1u' : 'industrial-pc')
        : (wantAccessory ? 'blank-1u' : 'server-1u'))
    }
  }

  function applyInventoryItem(item: InventoryDevice) {
    setInventoryId(item.id)
    if (!label.trim() || label === inventory.find(i => i.id === inventoryId)?.label) setLabel(item.label)
    // Seed the entry's current colour, not `auto`: following the node's check
    // is the user's call, made in the Status select.
    setStatus(item.status)
    const homeTypes: Record<string, string> = {
      nas: 'nas-desktop-4', computer: 'industrial-pc', ups: 'ups-desktop', pdu: 'power-strip',
    }
    const model = frame && item.rackModel
    pickFaceplate(model?.faceplateId ?? (frame && homeTypes[item.type ?? '']) ?? item.suggestedFaceplateId)
    if (model) {
      setLocalPorts(model.ports.map(p => ({ ...p })))
      setColors({ color: model.color, textColor: model.textColor ?? null, bayColor: model.bayColor ?? null })
    }
  }

  /**
   * A device picked in the Device Inventory modal.
   *
   * That modal reads `pending_devices` directly, while the rack keeps its own
   * rackable-and-flagged copy — so a row can be visible there and absent here
   * (added since this form opened, or a kind no rack can hold). Refetch once
   * before refusing, and never mount a device twice in the same design.
   */
  async function handlePickFromInventory(picked: InventoryEntry) {
    let entry = inventory.find((i) => i.id === picked.id)
    if (!entry) {
      await refreshInventory()
      entry = useRackStore.getState().inventory.find((i) => i.id === picked.id)
    }
    if (!entry) {
      toast.error(m.cannotMount)
      return
    }
    if (entry.racked) {
      toast.error(m.alreadyMounted(entry.label))
      return
    }
    applyInventoryItem(entry)
    setInventoryPickerOpen(false)
  }

  /**
   * Repointing needs a mount to repoint: a device being created has none yet,
   * and an accessory stands for no hardware at all.
   */
  const canRelink = isEdit && (!!device?.deviceId ||
    (!!device?.physical && getFaceplate(device.faceplateId).kind === 'device'))

  /**
   * Another inventory entry, picked by hand.
   *
   * Applied straight away rather than on Save: the panel, the Status select and
   * the plate LED all read the link from the store, and the picker is an
   * explicit action of its own. It is persisted with the rest of the canvas on
   * the next save, like every other rack edit.
   */
  async function handleRelink(entry: InventoryDevice) {
    setDevicePickerOpen(false)
    if (!device) return
    if (await relinkDevice(device.id, entry.id)) {
      // The plate may have taken the entry's name; keep the open form in step.
      const next = useRackStore.getState().devices.find((d) => d.id === device.id)
      if (next) setLabel(next.label)
      toast.success(m.linkedTo(entry.label))
    } else {
      toast.error(m.alreadyMounted(entry.label))
    }
  }

  /**
   * The Device Inventory row behind this mount: the entry being picked while
   * adding, the one the mount was created from while editing.
   */
  const selectedEntry = inventory.find((i) => i.id === inventoryId)
  const mountEntry = isEdit ? inventory.find((i) => i.id === device?.deviceId) : selectedEntry

  // "Check device" needs a canvas node to read a check from — one the mount
  // already carries, or one the picked entry resolves to.
  const canCheck = (isEdit && !!device?.nodeId) || canFollowNode(mountEntry)

  // Losing that link (another entry picked, node deleted) must not leave the
  // form on a status nothing can resolve.
  useEffect(() => {
    if (!canCheck) setStatus((s) => (s === 'auto' ? 'unknown' : s))
  }, [canCheck])

  const geometry = { uStart, uHeight, colStart, colSpan, physical }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (misplaced) {
      toast.error(slot ? home.exact : home.noSpace)
      return
    }
    setBusy(true)
    try {
      const id = isEdit ? commitEdit() : await commitCreate()
      if (!id) return
      setPorts(id, ports)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  function commitEdit(): string | null {
    if (!device) return null
    // A plate the rack has no room for changes nothing — and the caller would
    // still write the new plate's ports onto the old faceplate, silently.
    if (plateChanged && faceplateId !== device.faceplateId) {
      if (!applyFaceplate(device.id, faceplateId)) {
        toast.error(m.noRoomFaceplate)
        return null
      }
    }
    const name = label.trim() || device.label
    if (!updateDevice(device.id, { ...geometry, label: name, status, ...plateColors, portVisibility })) {
      toast.error(m.noRoomSize)
      return null
    }
    return device.id
  }

  async function commitCreate(): Promise<string | null> {
    if (!rackId) {
      toast.error(m.addRackFirst)
      return null
    }
    const name = label.trim()

    if (source === 'accessory') {
      // Hand the mount the whole geometry: it snaps to the nearest slot that
      // fits, and patching it afterwards would drag the plate back off it.
      const id = mountAccessory(faceplateId, rackId, geometry)
      if (!id) return noRoom()
      updateDevice(id, { label: name || getFaceplate(faceplateId).label, ...plateColors, portVisibility })
      return id
    }

    let entryId = inventoryId
    if (source === 'new') {
      if (!name) {
        toast.error(m.nameDeviceFirst)
        return null
      }
      // `createInventoryDevice` POSTs straight to the Device Inventory, so a
      // mount that fails afterwards would leave a row behind — and a second one
      // on every retry. Check the rack has a slot before creating anything.
      const rack = racks.find((r) => r.id === rackId)
      if (!rack || !findSlot(rack, devices, geometry)) return noRoom()
      // Nothing discovered this device, so the plate is what says what it is —
      // otherwise the inventory row shows up with no type, no icon, no filter.
      const created = await createInventoryDevice({
        label: name,
        type: deviceTypeForFaceplate(faceplateId),
        ip: newIp.trim() || null,
      })
      if (!created) {
        toast.error(m.inventoryCreateFailed)
        return null
      }
      entryId = created.id
    }
    if (!entryId) {
      toast.error(m.pickDevice)
      return null
    }
    const id = mountFromInventory(entryId, rackId, { ...geometry, faceplateId })
    if (!id) return noRoom()
    // The mount takes its label and status from the inventory entry, and its
    // slot from `findSlot` — only patch what the form actually overrides.
    updateDevice(id, { status, ...plateColors, portVisibility, ...(name ? { label: name } : {}) })
    return id
  }

  function noRoom(): null {
    toast.error(m.noFreeSlot)
    return null
  }

  function handleUnmount() {
    if (!device) return
    unmountDevice(device.id)
    onClose()
  }

  const showInventoryPicker = !isEdit && source === 'inventory'
  /**
   * Rack furniture — a blank panel, a shelf, a cable manager. It stands for no
   * inventory row, so it carries no ports and gets no port UI at all.
   */
  const isAccessory = isEdit ? !canRelink : source === 'accessory'
  // The plate preview draws a colour, never the word `auto`.
  const previewStatus = resolveDeviceStatus(
    { status, deviceId: mountEntry?.id ?? null },
    inventory,
  )

  const plate = getFaceplate(faceplateId)

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      {/* Wide on purpose: the plate is drawn at rack proportions across the top,
          and it is where ports are placed, so it has to be big enough to aim at. */}
      <DialogContent className="border-border bg-popover text-foreground max-w-[calc(100%-2rem)] sm:max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="gap-0.5">
          <DialogTitle className="text-base font-semibold">
            {isEdit ? m.editDevice : m.addDevice}
          </DialogTitle>
          {/* What is being edited, at a glance: the plate and where it sits. */}
          <p className="text-xs text-muted-foreground">
            {faceplateLabel(plate, locale)} · {physical
              ? [physical.width, physical.depth, physical.height].every(Number.isFinite) && sizeLabel(physical)
              : <>{uHeight}U{isEdit && <span className="font-mono"> · U{uStart}</span>}</>}
          </p>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-1 flex flex-col gap-5">
          {!isEdit && (
            <Field label={m.source}>
              {/* A segmented control: three mutually exclusive starting points. */}
              <div className="flex gap-1 rounded-md border border-border bg-background p-1">
                {(
                  [
                    ['inventory', m.sourceInventory],
                    ['new', m.sourceNew],
                    ['accessory', m.sourceAccessory],
                  ] as [Source, string][]
                ).map(([value, text]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => pickSource(value)}
                    aria-pressed={source === value}
                    className={`flex-1 cursor-pointer rounded px-2 py-1.5 text-xs font-medium transition-colors ${
                      source === value
                        ? 'bg-primary/15 text-primary'
                        : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                    }`}
                  >
                    {text}
                  </button>
                ))}
              </div>
            </Field>
          )}

          {/* The plate leads, full width: it is the preview of every field below
              (colours, size, label) and the surface ports are placed on.
              Coordinates are unit fractions, so the blow-up never reaches the
              saved data. */}
          <section className="flex flex-col gap-2">
            <SectionHeader
              aside={
                <button
                  type="button"
                  aria-label={m.faceplate}
                  data-faceplate={faceplateId}
                  onClick={() => setPickerOpen(true)}
                  className="flex max-w-[65%] cursor-pointer items-center gap-1.5 rounded-md border border-border px-2 py-0.5 text-[11px] transition-colors hover:border-primary"
                >
                  {/* The current plate names itself; `Change` is what says the
                      name is a button and not a read-out. */}
                  <span className="truncate text-muted-foreground">
                    {faceplateLabel(plate, locale)}
                  </span>
                  <span className="shrink-0 text-primary">{m.change}</span>
                </button>
              }
            >
              {m.faceplate}
            </SectionHeader>
            <FaceplatePicker
              open={pickerOpen}
              value={faceplateId}
              frame={frame}
              kind={!isEdit && source === 'accessory' ? 'accessory' : undefined}
              onPick={pickFaceplate}
              onClose={() => setPickerOpen(false)}
            />
            {plateChanged && isEdit && (
              <p className="text-[11px] text-warning">{m.platePortReplaceWarning}</p>
            )}
            {/* A dot grid behind the plate, like the canvas it will hang on. */}
            <div
              className="flex flex-col items-center justify-center rounded-lg border border-border bg-background px-4 py-5"
              style={{
                backgroundImage: 'radial-gradient(rgba(139,148,158,0.18) 1px, transparent 1px)',
                backgroundSize: '14px 14px',
              }}
            >
              <PortPositionEditor
                faceplateId={faceplateId}
                label={label || faceplateLabel(plate, locale)}
                status={previewStatus}
                ports={ports}
                uHeight={uHeight}
                colSpan={colSpan}
                physical={physical}
                color={plateColors.color}
                textColor={plateColors.textColor}
                bayColor={plateColors.bayColor}
                interactive={positioning && !isAccessory}
                selectedPortId={selectedPortId}
                onSelect={setSelectedPortId}
                onChange={setLocalPorts}
              />
            </div>
          </section>

          {/* Left: what the device is and where it sits. Right: how it looks and
              its ports — the long list, kept beside the form rather than under it. */}
          <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            <div className="flex flex-col gap-5">
              {canRelink && !mountEntry && (
                <div className="flex flex-col gap-2">
                  <Button type="button" variant="outline" onClick={() => setDevicePickerOpen(true)}>
                    {home.link}
                  </Button>
                  {!STANDALONE && <p className="text-xs text-muted-foreground">{home.shared}</p>}
                </div>
              )}
              <LinkedDevicePanel
                entry={mountEntry}
                status={previewStatus}
                onLink={canRelink ? () => setDevicePickerOpen(true) : undefined}
              />

              <section className="flex flex-col gap-3">
                <SectionHeader>{m.information}</SectionHeader>
                {showInventoryPicker && STANDALONE && (
                  /* No backend, so no Device Inventory modal to open (it reads
                     `pending_devices` over REST) — standalone keeps the flat list. */
                  <Field label={m.inventoryEntry}>
                    <select
                      className={inputClass}
                      aria-label={m.inventoryEntry}
                      value={inventoryId}
                      onChange={(e) => {
                        const item = inventory.find((i) => i.id === e.target.value)
                        if (item) applyInventoryItem(item)
                        else setInventoryId('')
                      }}
                    >
                      <option value="">{m.selectDevicePlaceholder}</option>
                      {unracked.map((item) => (
                        <option key={item.id} value={item.id}>
                          {inventoryOption(item, locale)}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}

                {showInventoryPicker && !STANDALONE && (
                  <Field label={m.inventoryEntry}>
                    {/* Opens the real Device Inventory rather than a flat <select>:
                        the user gets its search, source/type filters and the tech
                        detail on each card to tell look-alike hosts apart. */}
                    <button
                      type="button"
                      aria-label={m.inventoryEntry}
                      data-device-id={inventoryId}
                      onClick={() => setInventoryPickerOpen(true)}
                      className="flex cursor-pointer flex-col items-start gap-0.5 rounded-md border border-border bg-secondary px-2.5 py-1.5 text-left transition-colors hover:border-primary"
                    >
                      <span className="text-sm">
                        {selectedEntry ? inventoryOption(selectedEntry, locale) : m.noDevicePicked}
                      </span>
                      <span className="text-[11px] text-primary">
                        {selectedEntry ? m.changeDevice : m.browseInventory}
                      </span>
                    </button>
                    {unracked.length === 0 && (
                      <p className="text-[11px] text-muted-foreground">{m.everythingRacked}</p>
                    )}
                    {/* Rendered inside this DialogContent on purpose: an open Base UI
                        dialog marks outside content inert, so a sibling overlay would
                        be unclickable. */}
                    <DeviceInventoryModal
                      open={inventoryPickerOpen}
                      onClose={() => setInventoryPickerOpen(false)}
                      onPick={(d) => void handlePickFromInventory(d)}
                      initialRackableOnly
                    />
                  </Field>
                )}

                {!isEdit && source === 'new' && (
                  <Field label={m.ipOptional}>
                    <input
                      className={`${inputClass} font-mono`}
                      aria-label={m.ip}
                      value={newIp}
                      onChange={(e) => setNewIp(e.target.value)}
                      placeholder="192.168.1.10"
                    />
                  </Field>
                )}

                {!isEdit && racks.length > 1 && (
                  <Field label={m.rack}>
                    <select
                      className={inputClass}
                      aria-label={m.rack}
                      value={rackId}
                      onChange={(e) => { setRackId(e.target.value); setSize(undefined) }}
                    >
                      {racks.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}

                <Field label={m.label}>
                  <input
                    className={inputClass}
                    aria-label={m.label}
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder={
                      source === 'accessory'
                        ? faceplateLabel(plate, locale)
                        : m.deviceNamePlaceholder
                    }
                  />
                </Field>

                <Field label={m.status}>
                  <select
                    className={inputClass}
                    aria-label={m.status}
                    value={status}
                    onChange={(e) => setStatus(e.target.value as MountStatus)}
                  >
                    {/* Only offered when there is a node to read: the rack runs no
                        check of its own. */}
                    {canCheck && <option value="auto">{m.statusAuto}</option>}
                    <option value="online">{m.statusOnline}</option>
                    <option value="offline">{m.statusOffline}</option>
                    <option value="unknown">{m.statusUnknown}</option>
                  </select>
                  {status === 'auto' && (
                    <p className="text-[11px] text-muted-foreground">{m.statusAutoHint}</p>
                  )}
                </Field>
              </section>

              <section className="flex flex-col gap-3">
                <SectionHeader>{m.placement}</SectionHeader>
                {physical && frame ? (
                  <MountFields frame={frame} value={physical} slot={slot} faceplate={plate.id} onChange={setSize} />
                ) : <div className="grid grid-cols-2 gap-3">
                  <Field label={m.uPosition}>
                    <input
                      type="number"
                      min={1}
                      className={`${inputClass} font-mono`}
                      aria-label={m.uPosition}
                      value={uStart}
                      onChange={(e) => setUStart(Number(e.target.value) || 1)}
                    />
                  </Field>
                  <Field label={m.heightU}>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      className={`${inputClass} font-mono`}
                      aria-label={m.heightU}
                      value={uHeight}
                      onChange={(e) => setUHeight(Number(e.target.value) || 1)}
                    />
                  </Field>
                  <Field label={m.column}>
                    <input
                      type="number"
                      min={0}
                      max={RACK_COLUMNS - 1}
                      className={`${inputClass} font-mono`}
                      aria-label={m.column}
                      value={colStart}
                      onChange={(e) => setColStart(Number(e.target.value) || 0)}
                    />
                  </Field>
                  <Field label={m.widthOf(RACK_COLUMNS)}>
                    <select
                      className={inputClass}
                      aria-label={m.width}
                      value={colSpan}
                      onChange={(e) => setColSpan(Number(e.target.value))}
                    >
                      <option value={RACK_COLUMNS}>{m.widthFull}</option>
                      <option value={RACK_COLUMNS / 2}>{m.widthHalf}</option>
                      <option value={RACK_COLUMNS / 3}>{m.widthThird}</option>
                      <option value={RACK_COLUMNS / 4}>{m.widthQuarter}</option>
                      <option value={RACK_COLUMNS / 6}>{m.widthSixth}</option>
                    </select>
                  </Field>
                </div>}
              </section>
            </div>

            <div className="flex flex-col gap-5">
              {/* Every colour the plate is drawn with, previewed live on the plate
                  above. Unset reads "Auto": the label keeps itself readable on
                  whatever panel colour is picked. */}
              <section className="flex flex-col gap-3">
                <SectionHeader>{m.appearance}</SectionHeader>
                <PlateColorFields
                  faceplateId={faceplateId}
                  value={colors}
                  onChange={(patch) => setColors((c) => ({ ...c, ...patch }))}
                />
              </section>

              {/* An accessory has no ports, so it gets no heading either — a
                  rule over an empty column reads as a missing section. */}
              {!isAccessory && (
                <section className="flex flex-col gap-3">
                  <SectionHeader>{m.ports}</SectionHeader>
                  <PortListEditor
                    ports={ports}
                    onChange={setLocalPorts}
                    positioning={positioning}
                    onPositioningChange={setPositioning}
                    selectedPortId={selectedPortId}
                    onSelect={setSelectedPortId}
                  />

                  {/* How the canvas draws these sockets — a display choice about
                      this mount, not a fact about the hardware, so it stays on
                      the mount and never reaches the inventory entry. */}
                  <Field label={m.showPortsOnCanvas}>
                    <select
                      className={`${inputClass} text-xs`}
                      aria-label={m.showPortsOnCanvas}
                      value={portVisibility}
                      onChange={(e) => setPortVisibility(e.target.value as PortVisibility)}
                    >
                      <option value="auto">{m.portVisibilityAuto}</option>
                      <option value="always">{m.portVisibilityAlways}</option>
                      <option value="hover">{m.portVisibilityHover}</option>
                    </select>
                  </Field>
                </section>
              )}

              {canRelink && devicePickerOpen && (
                /* Inside this DialogContent for the same reason as the inventory
                   picker: an open Base UI dialog makes outside content inert.
                   Mounted per opening, so the inventory is fetched fresh. */
                <DevicePickerModal
                  open={devicePickerOpen}
                  value={device?.deviceId}
                  onPick={handleRelink}
                  onClose={() => setDevicePickerOpen(false)}
                />
              )}
            </div>
          </div>

          {/* Rule between the form and its actions, so Save never reads as part
              of the last section. */}
          <div className="flex items-center gap-2 border-t border-border pt-4">
            {isEdit && (
              <Button
                type="button"
                variant="ghost"
                onClick={handleUnmount}
                className="cursor-pointer text-destructive hover:bg-[#f8514922] hover:text-destructive"
              >
                {device?.deviceId ? m.unmountKeepInventory : m.unmount}
              </Button>
            )}
            <div className="ml-auto flex gap-2">
              <Button type="button" variant="ghost" onClick={onClose} className="cursor-pointer">
                {m.cancel}
              </Button>
              <Button
                type="submit"
                disabled={busy || !!misplaced}
                className="cursor-pointer bg-primary px-5 text-primary-foreground hover:bg-[#00b8e0]"
              >
                {isEdit ? m.save : m.add}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
