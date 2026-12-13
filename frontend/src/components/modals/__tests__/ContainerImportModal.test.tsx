import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react'
import type { Node } from '@xyflow/react'
import { ContainerImportModal } from '../ContainerImportModal'
import { useCanvasStore } from '@/stores/canvasStore'
import { useLocaleStore } from '@/lib/locale'
import type { NodeData } from '@/types'
import type { DockerSyncControl } from '@/hooks/useDockerSync'
import type { ContainerManifest } from '@/utils/containerManifest'
import { mergeContainers } from '@/utils/mergeContainers'
import { fetchDockerManifest, listDockerSources } from '@/api/dockerSources'

vi.mock('@/api/dockerSources', () => ({
  dockerSourcesAvailable: true,
  dockerSourcesDemo: false,
  listDockerSources: vi.fn(),
  fetchDockerManifest: vi.fn(),
}))

const listSources = vi.mocked(listDockerSources)
const fetchManifest = vi.mocked(fetchDockerManifest)

function host(id: string, ip: string): Node<NodeData> {
  return {
    id,
    type: 'docker_host',
    position: { x: 0, y: 0 },
    data: { label: 'lab', type: 'docker_host', status: 'unknown', services: [], ip },
  }
}

function mount(): ReturnType<typeof vi.fn> {
  const onClose = vi.fn()
  render(<ContainerImportModal open onClose={onClose} />)
  return onClose
}

function syncControl(): DockerSyncControl {
  return { target: null, status: 'waiting', start: vi.fn(), stop: vi.fn() }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const web = {
  id: 'c1',
  name: 'web',
  image: 'nginx:1.27',
  state: 'running',
  ports: ['8080:80/tcp'],
}

function manifest(source: string): ContainerManifest {
  return { source, containers: [web] }
}

beforeEach(() => {
  useLocaleStore.getState().setLocale('zh-CN')
  listSources.mockReset()
  fetchManifest.mockReset()
})
afterEach(() => {
  cleanup()
  useLocaleStore.getState().setLocale('en')
})

describe('ContainerImportModal', () => {
  it('loads the sample without touching the canvas when cancelled', () => {
    const nodes = [host('host-a', '10.0.0.1')]
    const edges = [
      { id: 'e1', source: 'host-a', target: 'host-a', data: { type: 'ethernet' as const } },
    ]
    useCanvasStore.setState({
      nodes,
      edges,
      past: [{ nodes, edges }],
      future: [{ nodes, edges }],
      hasUnsavedChanges: false,
      factsBaseline: { 'host-a': { label: 'lab' } },
    })
    const before = useCanvasStore.getState()
    const onClose = mount()

    fireEvent.click(screen.getByRole('button', { name: '载入示例' }))
    expect(screen.getByText('预览')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '取消' }))

    const after = useCanvasStore.getState()
    expect(onClose).toHaveBeenCalledOnce()
    expect(after.nodes).toBe(before.nodes)
    expect(after.edges).toBe(before.edges)
    expect(after.past).toBe(before.past)
    expect(after.future).toBe(before.future)
    expect(after.hasUnsavedChanges).toBe(before.hasUnsavedChanges)
    expect(after.factsBaseline).toBe(before.factsBaseline)
  })

  it('requires a host, then imports one history entry into the chosen host only', () => {
    useCanvasStore.setState({
      nodes: [host('host-a', '10.0.0.1'), host('host-b', '10.0.0.2')],
      edges: [],
      past: [],
      future: [],
      hasUnsavedChanges: false,
      factsBaseline: {},
    })
    const onClose = mount()

    fireEvent.click(screen.getByRole('button', { name: '载入示例' }))
    const confirm = screen.getByRole('button', { name: '确认导入' })
    expect(confirm).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Docker 宿主机'), { target: { value: 'host-a' } })
    expect(confirm).toBeEnabled()
    fireEvent.click(confirm)

    const after = useCanvasStore.getState()
    const containers = after.nodes.filter((node) => node.type === 'docker_container')
    expect(onClose).toHaveBeenCalledOnce()
    expect(after.past).toHaveLength(1)
    expect(containers).toHaveLength(2)
    expect(containers.every((node) => node.parentId === 'host-a')).toBe(true)
  })

  it('starts sync after an explicit no-change preview without adding history', async () => {
    const sourceManifest = manifest('lab')
    const seeded = mergeContainers(sourceManifest, 'host-a', [host('host-a', '10.0.0.1')], [])
    useCanvasStore.setState({
      nodes: seeded.nodes,
      edges: seeded.edges,
      past: [],
      future: [],
      hasUnsavedChanges: false,
      factsBaseline: {},
    })
    listSources.mockResolvedValue(['lab'])
    fetchManifest.mockResolvedValue(sourceManifest)

    const before = useCanvasStore.getState()
    const sync = syncControl()
    const onClose = vi.fn()
    render(<ContainerImportModal open onClose={onClose} sync={sync} />)

    const source = await screen.findByRole('combobox', { name: '只读 Docker 数据源' })
    fireEvent.change(source, { target: { value: 'lab' } })
    fireEvent.click(screen.getByRole('button', { name: '获取预览' }))

    expect(await screen.findByText('清单中的容器与画布已完全一致。')).toBeInTheDocument()
    const confirm = screen.getByRole('button', { name: '确认导入' })
    expect(confirm).toBeDisabled()

    fireEvent.click(screen.getByLabelText('画布打开期间每 60 秒同步一次'))
    expect(confirm).toBeEnabled()
    fireEvent.click(confirm)

    expect(sync.start).toHaveBeenCalledOnce()
    expect(sync.start).toHaveBeenCalledWith({ hostId: 'host-a', source: 'lab' })
    expect(onClose).toHaveBeenCalledOnce()

    const after = useCanvasStore.getState()
    expect(after.nodes).toBe(before.nodes)
    expect(after.edges).toBe(before.edges)
    expect(after.past).toBe(before.past)
  })

  it('ignores a manifest response after the host or source changes', async () => {
    listSources.mockResolvedValue(['lab', 'edge'])
    const stale = deferred<ContainerManifest>()
    const late = deferred<ContainerManifest>()
    fetchManifest.mockReturnValueOnce(stale.promise).mockReturnValueOnce(late.promise)

    useCanvasStore.setState({
      nodes: [host('host-a', '10.0.0.1'), host('host-b', '10.0.0.2')],
      edges: [],
      past: [],
      future: [],
      hasUnsavedChanges: false,
      factsBaseline: {},
    })
    const sync = syncControl()
    render(<ContainerImportModal open onClose={vi.fn()} sync={sync} />)

    fireEvent.change(screen.getByLabelText('Docker 宿主机'), { target: { value: 'host-a' } })
    const source = await screen.findByRole('combobox', { name: '只读 Docker 数据源' })
    fireEvent.change(source, { target: { value: 'lab' } })
    fireEvent.click(screen.getByRole('button', { name: '获取预览' }))
    await waitFor(() => expect(fetchManifest).toHaveBeenCalledTimes(1))

    // Switching the host invalidates the lab request.
    fireEvent.change(screen.getByLabelText('Docker 宿主机'), { target: { value: 'host-b' } })
    fireEvent.change(source, { target: { value: 'edge' } })
    fireEvent.click(screen.getByRole('button', { name: '获取预览' }))
    await waitFor(() => expect(fetchManifest).toHaveBeenCalledTimes(2))

    // Switching the source again invalidates the edge request too.
    fireEvent.change(source, { target: { value: 'lab' } })

    await act(async () => {
      stale.resolve(manifest('lab'))
      late.resolve(manifest('edge'))
      await Promise.all([stale.promise, late.promise])
    })

    expect(screen.queryByRole('region', { name: '预览' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '确认导入' })).toBeDisabled()
    expect(screen.getByLabelText('画布打开期间每 60 秒同步一次')).toBeDisabled()
    expect(sync.start).not.toHaveBeenCalled()
  })
})
