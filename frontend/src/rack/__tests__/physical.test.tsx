import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { useRackStore } from '../store'
import { deviceBox, interiorLeft, INTERIOR_TOP_PX, portPosition } from '../layout'
import { HOME_FRAME, initialMount, nearestMount, usable, validRack } from '../physical'
import { HomeRackButton } from '../components/HomeRackButton'
import { RackDeviceModal } from '../components/RackDeviceModal'
import { fromRack, fromRackDevice, toRack, toRackDevice } from '@/utils/rackSerializer'

const store = () => useRackStore.getState()
beforeEach(() => store().reset())

describe('open frames', () => {
  it('distinguishes a measured opening from exterior dimensions and survives API serialization', () => {
    const frame = { ...HOME_FRAME, usableWidth: 450, usableHeight: 470, usableDepth: 270 }
    expect(validRack({ ...frame, usableDepth: 301 })).toBe(false)
    const id = store().addRack({ physical: frame })
    const rack = store().racks[0]
    const shelf = store().mountAccessory('shelf-1u', id, {})
    expect(shelf).toBeTruthy()
    const mount = store().devices[0]
    expect(mount.physical).toMatchObject({ width: 450, depth: 270 })
    expect(fromRack(rack).physical).toMatchObject({ width: 509, usable_width: 450 })
    expect(toRack({ ...fromRack(rack), design_id: 'a' }).physical).toEqual(frame)
    expect(toRackDevice({ ...fromRackDevice(mount), design_id: 'a' }).physical).toEqual(mount.physical)
    expect(store().updateRack(id, { physical: { ...frame, usableWidth: 449 } })).toBe(false)
    expect(store().updateRack(id, { physical: undefined })).toBe(false)
    expect(store().racks[0]).toEqual(rack)
  })

  it('fits side by side on exact edges and rejects an extra mm, including depth', () => {
    const frame = { ...HOME_FRAME, usableWidth: 485, usableHeight: 166, usableDepth: 223 }
    const id = store().addRack({ physical: frame })
    const ups = initialMount('apc-bk650m2-ch', frame)
    store().mountAccessory('apc-bk650m2-ch', id, { physical: ups })
    const nas = initialMount('nas-desktop-4', frame)
    const find = (size = nas) => nearestMount(frame, id, store().devices, size)
    expect(find()).toEqual({ ...nas, left: 286 })
    expect(find({ ...nas, width: 200 })).toBeNull()
    expect(find({ ...nas, height: 167 })).toBeNull()
    expect(find({ ...nas, depth: 224 })).toBeNull()
    expect(store().updateDevice(store().devices[0].id, { physical: { ...ups, left: -1 } })).toBe(false)
  })

  it('keeps the sample local and draws ports at the measured offsets', () => {
    render(<HomeRackButton example />)
    fireEvent.click(screen.getByText('Home rack example'))
    const { devices, racks, inventory } = store()
    expect(devices).toHaveLength(6)
    expect(inventory).toEqual([])
    expect(devices.every(d => d.deviceId === null)).toBe(true)
    const rack = racks[0]
    const box = devices.find(d => d.faceplateId === 'industrial-pc')!
    const rect = deviceBox(rack, box)
    expect(rect).toEqual({ x: interiorLeft(rack) + 252, y: INTERIOR_TOP_PX + 512 - 167 - 52, width: 160, height: 52 })
    expect(portPosition(rack, box, box.ports[0]).x)
      .toBeCloseTo(rack.position.x + rect.x + box.ports[0].x * rect.width)
    const vertical = store().mountAccessory('power-strip-vertical', rack.id, {})
    expect(store().devices.find(d => d.id === vertical)?.physical?.left).toBe(445)
    expect(store().moveDevice(box.id, store().addRack(), { uStart: 1, uHeight: 1, colStart: 0, colSpan: 12 })).toBe(false)
    expect(usable(rack.physical!)).toEqual(HOME_FRAME)
  })

  it('links an unassigned template to a single inventory row without moving it', async () => {
    store().loadDemo()
    const item = store().inventory[0]
    store().removeRack('rack-main')
    const id = store().addRack({ physical: HOME_FRAME })
    const first = store().mountAccessory('industrial-pc', id, {})!
    const second = store().mountAccessory('industrial-pc', id, {})!
    const before = store().devices[0].physical
    const count = store().inventory.length
    expect(await store().relinkDevice(first, item.id)).toBe(true)
    expect(await store().relinkDevice(second, item.id)).toBe(false)
    expect(store().inventory).toHaveLength(count)
    expect(store().devices[0]).toMatchObject({ deviceId: item.id, physical: before })
  })

  it('edits the UPS orientation and blocks invalid depths before saving', () => {
    const id = store().addRack({ physical: HOME_FRAME })
    const mount = store().mountAccessory('apc-bk650m2-ch', id, {})
    store().openDeviceEditor(mount)
    render(<RackDeviceModal />)
    fireEvent.click(screen.getByText('Swap width and depth'))
    expect(screen.getByText('14 mm depth remaining')).toBeInTheDocument()
    const depth = screen.getByLabelText('Depth')
    fireEvent.change(depth, { target: { value: '301' } })
    const save = screen.getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled()
    fireEvent.change(depth, { target: { value: '286' } })
    fireEvent.click(save)
    expect(store().devices[0].physical).toMatchObject({ width: 171, depth: 286, height: 105 })
  })
})
