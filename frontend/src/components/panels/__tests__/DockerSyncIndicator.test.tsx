/**
 * The canvas-local Docker sync indicator: every syncing host keeps its own
 * source, status and stop control, while a multi-host panel can stop all.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { DockerSyncIndicator } from '../DockerSyncIndicator'
import { useCanvasStore } from '@/stores/canvasStore'
import { useLocaleStore } from '@/lib/locale'
import type { DockerSyncControl } from '@/hooks/useDockerSync'

vi.mock('@/stores/canvasStore')
vi.mock('@/api/dockerSources', () => ({ dockerSourcesDemo: true }))

const state = {
  nodes: [
    { id: 'h1', data: { label: 'alpha' } },
    { id: 'h2', data: { label: 'beta' } },
  ],
}

function makeSync(sessions: DockerSyncControl['sessions']) {
  const stop = vi.fn()
  const sync: DockerSyncControl = { sessions, start: vi.fn(), stop }
  return { sync, stop }
}

beforeEach(() => {
  vi.mocked(useCanvasStore).mockImplementation(
    ((sel?: (s: typeof state) => unknown) =>
      sel ? sel(state) : state) as unknown as typeof useCanvasStore,
  )
  useLocaleStore.setState({ locale: 'en' })
})

afterEach(() => {
  cleanup()
  useLocaleStore.setState({ locale: 'en' })
})

describe('DockerSyncIndicator', () => {
  it('renders nothing while no host is syncing', () => {
    const { sync } = makeSync([])
    const { container } = render(<DockerSyncIndicator sync={sync} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('lists each active host with its source and status', () => {
    const { sync, stop } = makeSync([
      { hostId: 'h1', source: 'demo', status: 'ok' },
      { hostId: 'h2', source: 'backup', status: 'offline' },
    ])
    render(<DockerSyncIndicator sync={sync} />)

    expect(screen.getByText('alpha')).toBeInTheDocument()
    expect(screen.getByText('beta')).toBeInTheDocument()
    expect(screen.getByText('Source: demo')).toBeInTheDocument()
    expect(screen.getByText('Source: backup')).toBeInTheDocument()
    expect(screen.getByText('Synced')).toBeInTheDocument()
    expect(screen.getByText('Source offline — will retry')).toBeInTheDocument()
    expect(screen.getByText('Demo')).toBeInTheDocument()

    const list = screen.getByRole('list', { name: 'Active hosts' })
    expect(list.className).toContain('overflow-y-auto')

    fireEvent.click(screen.getByRole('button', { name: 'Stop sync for alpha' }))
    expect(stop).toHaveBeenCalledWith('h1')
  })

  it('stops only the multi-host panel on request', () => {
    const single = makeSync([{ hostId: 'h1', source: 'demo', status: 'waiting' }])
    const first = render(<DockerSyncIndicator sync={single.sync} />)
    expect(screen.queryByRole('button', { name: 'Stop all syncs' })).not.toBeInTheDocument()
    first.unmount()

    const multi = makeSync([
      { hostId: 'h1', source: 'demo', status: 'ok' },
      { hostId: 'h2', source: 'backup', status: 'empty' },
    ])
    render(<DockerSyncIndicator sync={multi.sync} />)
    fireEvent.click(screen.getByRole('button', { name: 'Stop all syncs' }))
    expect(multi.stop).toHaveBeenCalledWith()
    expect(single.stop).not.toHaveBeenCalled()
  })

  it('speaks Simplified Chinese without translating the source key', () => {
    useLocaleStore.setState({ locale: 'zh-CN' })
    const { sync } = makeSync([{ hostId: 'h1', source: 'demo', status: 'ok' }])
    render(<DockerSyncIndicator sync={sync} />)

    expect(screen.getByRole('group', { name: 'Docker 同步状态' })).toBeInTheDocument()
    expect(screen.getByText('来源：demo')).toBeInTheDocument()
    expect(screen.getByText('已同步')).toBeInTheDocument()
    expect(screen.getByText('演示')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '停止 alpha 的同步' })).toBeInTheDocument()
  })
})
