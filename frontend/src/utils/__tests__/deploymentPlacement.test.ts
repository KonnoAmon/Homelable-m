import { describe, expect, it } from 'vitest'
import type { Node } from '@xyflow/react'
import type { NodeData } from '@/types'
import { placeDockerChildren } from '../importDockerHosts'
import { CONTAINER_LAYOUT as grid } from '../proxmoxContainerLayout'

function device(
  id: string,
  type: NodeData['type'],
  parentId?: string,
): Node<NodeData> {
  return {
    id,
    type,
    position: { x: 0, y: 0 },
    ...(parentId ? { parentId, extent: 'parent' as const } : {}),
    data: {
      label: id,
      type,
      status: 'unknown',
      services: [],
      ...(parentId ? { parent_id: parentId } : {}),
    },
  }
}

describe('placeDockerChildren', () => {
  it('sizes Proxmox → VM → container from the leaves out', () => {
    const app = device('app', 'docker_container', 'guest')
    const guest = device('guest', 'vm', 'pve')
    const pve = device('pve', 'proxmox')

    // Deliberately children-first: the result must still lead with the parent.
    const result = placeDockerChildren([], [app, guest, pve])
    const placed = new Map(result.map((node) => [node.id, node]))
    const placedPve = placed.get('pve')!
    const placedGuest = placed.get('guest')!
    const placedApp = placed.get('app')!

    expect(result.map((node) => node.id)).toEqual(['pve', 'guest', 'app'])
    expect(placedPve.data.container_mode).toBe(true)
    expect(placedGuest.data.container_mode).toBe(true)
    expect(placedApp.data.container_mode).toBeUndefined()

    // Each card starts inside its parent, below the header/property area.
    expect(placedGuest.position.x).toBeGreaterThan(0)
    expect(placedGuest.position.y).toBeGreaterThan(0)
    expect(placedGuest.position.x + placedGuest.width!).toBeLessThanOrEqual(placedPve.width!)
    expect(placedGuest.position.y).toBeLessThan(placedPve.height!)

    expect(placedApp.position.x).toBeGreaterThan(0)
    expect(placedApp.position.y).toBeGreaterThan(0)
    expect(placedApp.position.x + placedApp.width!).toBeLessThanOrEqual(placedGuest.width!)
    expect(placedApp.position.y).toBeLessThan(placedGuest.height!)
  })

  it('nests a VM branch inside a Docker host', () => {
    const host = device('host', 'docker_host')
    const guest = device('guest', 'vm', 'host')
    const app = device('app', 'docker_container', 'guest')

    const placed = new Map(
      placeDockerChildren([], [host, guest, app]).map((node) => [node.id, node]),
    )
    const placedHost = placed.get('host')!
    const placedGuest = placed.get('guest')!
    const placedApp = placed.get('app')!

    expect(placedHost.data.container_mode).toBe(true)
    expect(placedGuest.data.container_mode).toBe(true)
    expect(placedGuest.position.y).toBeGreaterThan(0)
    expect(placedGuest.position.y + placedGuest.height!).toBeLessThanOrEqual(placedHost.height!)
    expect(placedApp.position.x).toBeGreaterThan(0)
    expect(placedApp.position.y).toBeGreaterThan(0)
    expect(placedApp.position.x + placedApp.width!).toBeLessThanOrEqual(placedGuest.width!)
  })

  it('keeps four Docker siblings in the existing three-column grid', () => {
    const containers = [1, 2, 3, 4].map((n) => device(`c${n}`, 'docker_container', 'host'))
    const result = placeDockerChildren([], [device('host', 'docker_host'), ...containers])
    const placed = new Map(result.map((node) => [node.id, node]))
    const [c1, c2, c3, c4] = ['c1', 'c2', 'c3', 'c4'].map((id) => placed.get(id)!)

    expect(placed.get('host')!.data.container_mode).toBe(true)
    expect(c1.position.y).toBe(c2.position.y)
    expect(c2.position.y).toBe(c3.position.y)
    expect(c4.position.y).toBeGreaterThan(c1.position.y)
    expect(c4.position.x).toBe(c1.position.x)
    expect(c1.position.x).toBe(grid.padX)
  })

  it('grows a saved host below its existing children without moving them', () => {
    const pve = device('pve', 'proxmox')
    const guest = {
      ...device('guest', 'vm', 'pve'),
      position: { x: grid.padX, y: grid.gapY + grid.childHeight },
      width: grid.minHostWidth,
      height: grid.minHostHeight,
      data: {
        ...device('guest', 'vm', 'pve').data,
        container_mode: true,
      },
    }
    const lxc = device('lxc', 'lxc', 'pve')
    const app = device('app', 'docker_container', 'lxc')

    const result = placeDockerChildren([pve, guest], [lxc, app])
    const placed = new Map(result.map((node) => [node.id, node]))
    const placedPve = placed.get('pve')!
    const placedGuest = placed.get('guest')!
    const placedLxc = placed.get('lxc')!
    const placedApp = placed.get('app')!

    expect(placedGuest.position).toEqual(guest.position)
    expect(placedPve.position).toEqual(pve.position)
    expect(placedPve.height!).toBeGreaterThan(guest.position.y + guest.height!)
    expect(placedLxc.position.y).toBeGreaterThanOrEqual(guest.position.y + guest.height!)
    expect(placedLxc.data.container_mode).toBe(true)
    expect(placedApp.position.x).toBeGreaterThan(0)
    expect(placedApp.position.y).toBeGreaterThan(0)
    expect(placedApp.position.x + placedApp.width!).toBeLessThanOrEqual(placedLxc.width!)
    expect(result.map((node) => node.id)).toEqual(['pve', 'guest', 'lxc', 'app'])
  })

  it('does not recurse forever on a parent cycle', () => {
    const a = device('a', 'vm', 'b')
    const b = device('b', 'vm', 'a')

    const result = placeDockerChildren([], [a, b])

    expect(result.map((node) => node.id).sort()).toEqual(['a', 'b'])
  })
})
