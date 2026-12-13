import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import type { Node } from '@xyflow/react'
import { DeploymentNavigator } from '../DeploymentNavigator'
import { useLocaleStore } from '@/lib/locale'
import type { NodeData, NodeType } from '@/types'

function makeNode(
  id: string,
  type: NodeType,
  label: string,
  extra: Partial<NodeData> = {},
  parentId?: string,
): Node<NodeData> {
  return {
    id,
    type: 'default',
    position: { x: 0, y: 0 },
    data: { label, type, status: 'online', services: [], ...extra },
    ...(parentId ? { parentId } : {}),
  } as Node<NodeData>
}

function child(
  id: string,
  type: NodeType,
  label: string,
  parentId: string,
  extra: Partial<NodeData> = {},
): Node<NodeData> {
  return makeNode(id, type, label, { parent_id: parentId, ...extra }, parentId)
}

const nodes: Node<NodeData>[] = [
  makeNode('host', 'proxmox', 'alpha'),
  child('vm1', 'vm', 'web-vm', 'host', { ip: '10.0.0.2' }),
  child('ct1', 'docker_container', 'web', 'vm1', { ip: '10.0.0.5' }),
  child('ct2', 'lxc', 'db', 'host', { hostname: 'db-host' }),
  makeNode('router', 'router', 'edge', { ip: '192.168.1.1' }),
  makeNode('zone', 'groupRect', 'DMZ'),
]

function setup(overrides: {
  nodes?: Node<NodeData>[]
  layer?: 'all' | 'device' | 'vm' | 'container'
} = {}) {
  const onLayerChange = vi.fn()
  const onLocate = vi.fn()
  render(
    <DeploymentNavigator
      nodes={overrides.nodes ?? nodes}
      layer={overrides.layer ?? 'all'}
      onLayerChange={onLayerChange}
      onLocate={onLocate}
    />,
  )
  return { onLayerChange, onLocate }
}

function openTree() {
  fireEvent.click(screen.getByRole('button', { name: 'Deployment tree' }))
  return screen.getByTestId('deployment-tree')
}

beforeEach(() => useLocaleStore.setState({ locale: 'en' }))

afterEach(() => {
  cleanup()
  useLocaleStore.setState({ locale: 'en' })
})

describe('DeploymentNavigator', () => {
  it('offers every layer with its device count', () => {
    setup()
    expect(screen.getByRole('option', { name: 'All layers (5)' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Devices & hosts (2)' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Virtual machines (1)' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Containers (2)' })).toBeInTheDocument()
  })

  it('reports layer changes and keeps the controlled value', () => {
    const { onLayerChange } = setup({ layer: 'vm' })
    const select = screen.getByRole('combobox', { name: 'Deployment layers' }) as HTMLSelectElement
    expect(select.value).toBe('vm')
    fireEvent.change(select, { target: { value: 'container' } })
    expect(onLayerChange).toHaveBeenCalledWith('container')
  })

  it('opens a scrollable tree in parent-before-child order without furniture', () => {
    setup()
    const tree = openTree()

    expect(tree.className).toContain('max-h-[min(24rem,70vh)]')
    expect(screen.getByRole('tree', { name: 'Deployment tree' }).className).toContain('overflow-y-auto')

    const items = within(tree).getAllByRole('treeitem')
    expect(items.map((item) => item.getAttribute('aria-label'))).toEqual([
      'alpha',
      'alpha / web-vm',
      'alpha / web-vm / web',
      'alpha / db',
      'edge',
    ])
    expect(items.map((item) => item.getAttribute('aria-level'))).toEqual(['1', '2', '3', '2', '1'])
    expect(screen.getByText('Virtual Machine')).toBeInTheDocument()
    expect(screen.getByText('LXC Container')).toBeInTheDocument()
    expect(screen.queryByText('DMZ')).toBeNull()
  })

  it('locates a device and closes the tree', () => {
    const { onLocate } = setup()
    const tree = openTree()
    fireEvent.click(within(tree).getByRole('treeitem', { name: 'alpha / web-vm / web' }))
    expect(onLocate).toHaveBeenCalledWith('ct1')
    expect(screen.queryByTestId('deployment-tree')).toBeNull()
  })

  it('filters by IP, type and name while keeping ancestor context', () => {
    setup()
    const tree = openTree()
    const search = screen.getByPlaceholderText('Search name, type or IP…')

    fireEvent.change(search, { target: { value: '10.0.0.5' } })
    expect(
      within(tree).getAllByRole('treeitem').map((item) => item.getAttribute('aria-label')),
    ).toEqual(['alpha', 'alpha / web-vm', 'alpha / web-vm / web'])

    fireEvent.change(search, { target: { value: 'virtual machine' } })
    expect(
      within(tree).getAllByRole('treeitem').map((item) => item.getAttribute('aria-label')),
    ).toEqual(['alpha', 'alpha / web-vm'])

    fireEvent.change(search, { target: { value: 'edge' } })
    expect(within(tree).getAllByRole('treeitem')).toHaveLength(1)

    fireEvent.change(search, { target: { value: 'no-such-device' } })
    expect(within(tree).queryAllByRole('treeitem')).toHaveLength(0)
    expect(screen.getByText('No matching devices')).toBeInTheDocument()
  })

  it('closes on Escape', () => {
    setup()
    openTree()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('deployment-tree')).toBeNull()
  })

  it('shows an empty state when the canvas holds no device', () => {
    setup({ nodes: [makeNode('zone', 'groupRect', 'DMZ')] })
    expect(screen.getByRole('option', { name: 'All layers (0)' })).toBeInTheDocument()
    openTree()
    expect(screen.getByText('No devices on this canvas')).toBeInTheDocument()
  })

  it('separates same-named devices by their parent path', () => {
    const hosts: Node<NodeData>[] = [
      makeNode('hostA', 'proxmox', 'alpha'),
      child('webA', 'docker_container', 'web', 'hostA'),
      makeNode('hostB', 'proxmox', 'beta'),
      child('webB', 'docker_container', 'web', 'hostB'),
    ]
    const { onLocate } = setup({ nodes: hosts })
    const tree = openTree()
    const webB = within(tree).getByRole('treeitem', { name: 'beta / web' })
    expect(within(tree).getByRole('treeitem', { name: 'alpha / web' })).toBeInTheDocument()
    fireEvent.click(webB)
    expect(onLocate).toHaveBeenCalledWith('webB')
  })

  it('speaks Simplified Chinese while leaving device names untouched', () => {
    useLocaleStore.setState({ locale: 'zh-CN' })
    setup()

    expect(screen.getByRole('option', { name: '全部层级（5）' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: '虚拟机（1）' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '部署关系' }))

    expect(screen.getByPlaceholderText('搜索名称、类型或 IP…')).toBeInTheDocument()
    expect(screen.getByText('5 台设备')).toBeInTheDocument()
    expect(screen.getByText('虚拟机')).toBeInTheDocument()
    expect(screen.getByText('web-vm')).toBeInTheDocument()
    expect(screen.getByRole('treeitem', { name: 'alpha / web-vm' })).toBeInTheDocument()
  })
})
