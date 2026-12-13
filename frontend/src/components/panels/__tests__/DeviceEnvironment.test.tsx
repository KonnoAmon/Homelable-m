/**
 * The detail panel's device-environment block: shared purpose/runtime facts are
 * editable and clearable, while the six display fields are a per-canvas choice
 * that never writes anywhere but this node's custom_colors.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { DeviceEnvironment } from '../DeviceEnvironment'
import { DetailPanel } from '../DetailPanel'
import * as canvasStore from '@/stores/canvasStore'
import { environmentMessages } from '@/i18n/environment'
import { environmentPanelMessages } from '@/i18n/environmentPanel'
import { propertiesMessages } from '@/i18n/properties'
import { useLocaleStore } from '@/lib/locale'
import type { NodeData, NodeProperty } from '@/types'

vi.mock('@/stores/canvasStore', async (importActual) => ({
  ...(await importActual<typeof canvasStore>()),
  useCanvasStore: vi.fn(),
}))

const PURPOSE_KEY = 'hm.environment.purpose'
const RUNTIME_KEY = 'hm.environment.runtime'

function makeData(overrides: Partial<NodeData> = {}): NodeData {
  return {
    label: 'backup-host',
    type: 'server',
    status: 'online',
    services: [],
    os: 'Debian 12',
    cpu_model: 'Xeon E5',
    cpu_count: 8,
    ram_gb: 32,
    disk_gb: 512,
    properties: [
      { key: PURPOSE_KEY, value: 'Backup', icon: null, visible: false },
      { key: RUNTIME_KEY, value: 'Docker', icon: 'docker', visible: false },
      { key: 'owner', value: 'ops', icon: null, visible: true },
    ],
    custom_colors: { background: '#101010', environment_fields: ['os', 'ram'] },
    ...overrides,
  }
}

function renderEnv(data: NodeData, onUpdate = vi.fn(), onSnapshot = vi.fn()) {
  render(<DeviceEnvironment data={data} onUpdate={onUpdate} onSnapshot={onSnapshot} />)
  return { onUpdate, onSnapshot }
}

function setupDetailPanel(data: NodeData) {
  const updateNode = vi.fn()
  const snapshotHistory = vi.fn()
  const state = {
    nodes: [{ id: 'n1', type: 'server', position: { x: 0, y: 0 }, data }],
    selectedNodeId: 'n1',
    selectedNodeIds: [],
    setSelectedNode: vi.fn(),
    deleteNode: vi.fn(),
    updateNode,
    snapshotHistory,
    createGroup: vi.fn(),
    ungroup: vi.fn(),
    removeFromGroup: vi.fn(),
    setNodeSize: vi.fn(),
    setNodePosition: vi.fn(),
    serviceStatuses: {},
  }
  vi.mocked(canvasStore.useCanvasStore).mockImplementation(
    ((sel?: (s: typeof state) => unknown) => (sel ? sel(state) : state)) as unknown as typeof canvasStore.useCanvasStore,
  )
  return { updateNode, snapshotHistory }
}

beforeEach(() => {
  useLocaleStore.setState({ locale: 'en' })
})

afterEach(() => {
  useLocaleStore.setState({ locale: 'en' })
})

describe('DeviceEnvironment', () => {
  it('shows existing purpose, runtime and device values', () => {
    renderEnv(makeData())
    const labels = environmentMessages.en.fields

    expect(screen.getByLabelText(labels.purpose)).toHaveValue('Backup')
    expect(screen.getByLabelText(labels.runtime)).toHaveValue('Docker')
    expect(screen.getByText('Debian 12')).toBeInTheDocument()
    expect(screen.getByText(/32\s*GB/)).toBeInTheDocument()
  })

  it('updates purpose as one history step while keeping the other facts', () => {
    const { onUpdate, onSnapshot } = renderEnv(makeData())
    const labels = environmentMessages.en.fields
    const input = screen.getByLabelText(labels.purpose)

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'Test' } })
    fireEvent.change(input, { target: { value: 'Testing' } })

    expect(onSnapshot).toHaveBeenCalledTimes(1)
    expect(onUpdate).toHaveBeenCalledTimes(2)

    const patch = onUpdate.mock.calls.at(-1)?.[0] as { properties: NodeProperty[] }
    const byKey = new Map(patch.properties.map((p) => [p.key, p]))
    expect(byKey.get(PURPOSE_KEY)?.value).toBe('Testing')
    expect(byKey.get(PURPOSE_KEY)?.visible).toBe(false)
    expect(byKey.get(RUNTIME_KEY)?.value).toBe('Docker')
    expect(byKey.get(RUNTIME_KEY)?.icon).toBe('docker')
    expect(byKey.get('owner')?.value).toBe('ops')
    expect(patch.properties.map((p) => p.key)).toEqual([PURPOSE_KEY, RUNTIME_KEY, 'owner'])
  })

  it('clears an existing value without touching the other reserved fact', () => {
    const { onUpdate } = renderEnv(makeData())
    const labels = environmentMessages.en.fields

    fireEvent.click(screen.getByRole('button', { name: environmentPanelMessages.en.clearValue(labels.purpose) }))

    const patch = onUpdate.mock.calls[0]?.[0] as { properties: NodeProperty[] }
    expect(patch.properties.some((p) => p.key === PURPOSE_KEY)).toBe(false)
    expect(patch.properties.find((p) => p.key === RUNTIME_KEY)?.value).toBe('Docker')
    expect(patch.properties.find((p) => p.key === 'owner')?.value).toBe('ops')
  })

  it('writes field visibility only to this node and keeps other styling', () => {
    const { onUpdate, onSnapshot } = renderEnv(makeData())
    const labels = environmentMessages.en.fields

    fireEvent.click(screen.getByLabelText(environmentPanelMessages.en.showField(labels.ram)))

    expect(onSnapshot).toHaveBeenCalledTimes(1)
    expect(onUpdate).toHaveBeenCalledWith({
      custom_colors: { background: '#101010', environment_fields: ['os'] },
    })
  })

  it('disables a display field that has no value', () => {
    renderEnv(makeData({
      disk_gb: undefined,
      custom_colors: { environment_fields: ['os'] },
    }))
    const labels = environmentMessages.en.fields

    expect(screen.getByLabelText(environmentPanelMessages.en.showField(labels.disk))).toBeDisabled()
    expect(screen.getByLabelText(environmentPanelMessages.en.showField(labels.os))).toBeEnabled()
  })

  it('uses the Chinese copy when the locale is Chinese', () => {
    useLocaleStore.setState({ locale: 'zh-CN' })
    renderEnv(makeData())

    expect(screen.getByText(environmentPanelMessages['zh-CN'].title)).toBeInTheDocument()
    expect(screen.getByText(environmentPanelMessages['zh-CN'].sharedHint)).toBeInTheDocument()
  })

  it('hides reserved facts from the property list and preserves them on edits', () => {
    const purpose: NodeProperty = { key: PURPOSE_KEY, value: 'Backup', icon: null, visible: false }
    const runtime: NodeProperty = { key: RUNTIME_KEY, value: 'Docker', icon: 'docker', visible: false }
    const owner: NodeProperty = { key: 'owner', value: 'ops', icon: null, visible: true }
    const { updateNode } = setupDetailPanel(makeData({ properties: [purpose, owner, runtime] }))

    render(<DetailPanel onEdit={vi.fn()} />)

    expect(screen.queryByText(PURPOSE_KEY)).toBeNull()
    expect(screen.queryByText(RUNTIME_KEY)).toBeNull()

    // Removing the one ordinary property must leave the two hidden facts alone.
    fireEvent.click(screen.getByTitle(propertiesMessages.en.removeProperty))
    const patch = updateNode.mock.calls[0]?.[1] as { properties: NodeProperty[] }
    expect(patch.properties).toEqual([purpose, runtime])
  })
})
