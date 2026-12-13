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
import { dockerSourceFor } from '@/utils/dockerBinding'
import { fetchDockerManifest, listDockerSources } from '@/api/dockerSources'

vi.mock('@/api/dockerSources', () => ({
  dockerSourcesAvailable: true,
  dockerSourcesDemo: false,
  listDockerSources: vi.fn(),
  fetchDockerManifest: vi.fn(),
}))

const listSources = vi.mocked(listDockerSources)
const fetchManifest = vi.mocked(fetchDockerManifest)

function host(id: string, ip: string, boundSource = ''): Node<NodeData> {
  return {
    id,
    type: 'docker_host',
    position: { x: 0, y: 0 },
    data: {
      label: 'lab',
      type: 'docker_host',
      status: 'unknown',
      services: [],
      ip,
      custom_colors: boundSource ? { docker_source: boundSource } : undefined,
    },
  }
}

function mount(): ReturnType<typeof vi.fn> {
  const onClose = vi.fn()
  render(<ContainerImportModal open onClose={onClose} />)
  return onClose
}

function syncControl(
  sessions: DockerSyncControl['sessions'] = [],
): DockerSyncControl {
  return { sessions, start: vi.fn(), stop: vi.fn() }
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
    const sync = syncControl([{ hostId: 'host-b', source: 'edge', status: 'ok' }])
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
    expect(sync.stop).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledOnce()

    const after = useCanvasStore.getState()
    expect(after.nodes).toBe(before.nodes)
    expect(after.edges).toBe(before.edges)
    expect(after.past).toBe(before.past)
  })

  it('keeps a running sync across a re-preview and restarts it for a changed binding', async () => {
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

    const sync = syncControl([{ hostId: 'host-a', source: 'lab', status: 'ok' }])
    render(<ContainerImportModal open onClose={vi.fn()} sync={sync} />)

    const source = await screen.findByRole('combobox', { name: '只读 Docker 数据源' })
    fireEvent.change(source, { target: { value: 'lab' } })
    fireEvent.click(screen.getByRole('button', { name: '获取预览' }))

    expect(await screen.findByText('清单中的容器与画布已完全一致。')).toBeInTheDocument()
    // Fetching again keeps the host and source that are already syncing on.
    expect(screen.getByLabelText('画布打开期间每 60 秒同步一次')).toBeChecked()

    fireEvent.click(screen.getByLabelText('记住此宿主机的数据源'))
    fireEvent.click(screen.getByRole('button', { name: '确认导入' }))

    // The hook ends the temporary session once its binding changes, so the
    // checked confirm has to start a fresh session for the new binding.
    expect(sync.start).toHaveBeenCalledOnce()
    expect(sync.start).toHaveBeenCalledWith({ hostId: 'host-a', source: 'lab' })
    expect(sync.stop).not.toHaveBeenCalled()

    const after = useCanvasStore.getState()
    const boundHost = after.nodes.find((node) => node.id === 'host-a')
    expect(boundHost && dockerSourceFor(boundHost.data)).toBe('lab')
    expect(after.nodes.filter((node) => node.type === 'docker_container')).toHaveLength(1)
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
    expect(sync.stop).not.toHaveBeenCalled()
  })

  it('preselects a remembered source without fetching or touching another host', async () => {
    listSources.mockResolvedValue(['lab', 'edge'])
    useCanvasStore.setState({
      nodes: [host('host-a', '10.0.0.1', 'edge'), host('host-b', '10.0.0.2')],
      edges: [],
      past: [],
      future: [],
      hasUnsavedChanges: false,
      factsBaseline: {},
    })
    const sync = syncControl([{ hostId: 'host-b', source: 'lab', status: 'ok' }])
    render(<ContainerImportModal open onClose={vi.fn()} sync={sync} />)

    fireEvent.change(screen.getByLabelText('Docker 宿主机'), { target: { value: 'host-a' } })
    const source = await screen.findByRole('combobox', { name: '只读 Docker 数据源' })

    expect(source).toHaveValue('edge')
    expect(screen.getByText('已绑定来源：')).toBeInTheDocument()
    expect(fetchManifest).not.toHaveBeenCalled()
    expect(sync.start).not.toHaveBeenCalled()
    expect(sync.stop).not.toHaveBeenCalled()
  })

  it('warns when the remembered source is no longer configured', async () => {
    listSources.mockResolvedValue(['lab'])
    useCanvasStore.setState({
      nodes: [host('host-a', '10.0.0.1', 'old')],
      edges: [],
      past: [],
      future: [],
      hasUnsavedChanges: false,
      factsBaseline: {},
    })
    render(<ContainerImportModal open onClose={vi.fn()} sync={syncControl()} />)

    expect(await screen.findByText(/不在服务器已配置的来源中/)).toBeInTheDocument()
    expect(screen.getByText('已绑定来源：')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'old（未配置）' })).toBeInTheDocument()
  })

  it('remembers a clean preview binding even when every container is unchanged', async () => {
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

    const sync = syncControl()
    render(<ContainerImportModal open onClose={vi.fn()} sync={sync} />)

    const source = await screen.findByRole('combobox', { name: '只读 Docker 数据源' })
    fireEvent.change(source, { target: { value: 'lab' } })
    fireEvent.click(screen.getByRole('button', { name: '获取预览' }))
    expect(await screen.findByText('清单中的容器与画布已完全一致。')).toBeInTheDocument()

    const remember = screen.getByLabelText('记住此宿主机的数据源')
    expect(remember).toBeEnabled()
    fireEvent.click(remember)
    fireEvent.click(screen.getByRole('button', { name: '确认导入' }))

    const after = useCanvasStore.getState()
    const boundHost = after.nodes.find((node) => node.id === 'host-a')
    expect(after.past).toHaveLength(1)
    expect(boundHost && dockerSourceFor(boundHost.data)).toBe('lab')
    expect(after.nodes.filter((node) => node.type === 'docker_container')).toHaveLength(1)
    expect(sync.start).not.toHaveBeenCalled()
    expect(sync.stop).not.toHaveBeenCalled()
  })

  it('does not add history when an already bound source is only remembered again', async () => {
    const sourceManifest = manifest('lab')
    const seeded = mergeContainers(
      sourceManifest,
      'host-a',
      [host('host-a', '10.0.0.1', 'lab')],
      [],
    )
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
    render(<ContainerImportModal open onClose={vi.fn()} sync={sync} />)

    await screen.findByRole('combobox', { name: '只读 Docker 数据源' })
    fireEvent.click(screen.getByRole('button', { name: '获取预览' }))
    expect(await screen.findByText('清单中的容器与画布已完全一致。')).toBeInTheDocument()

    // The source is already bound, so re-checking remember changes nothing and
    // must stay a no-op: no sync opt-in, no history entry.
    fireEvent.click(screen.getByLabelText('记住此宿主机的数据源'))
    fireEvent.click(screen.getByRole('button', { name: '确认导入' }))

    const after = useCanvasStore.getState()
    expect(after.nodes).toBe(before.nodes)
    expect(after.edges).toBe(before.edges)
    expect(after.past).toBe(before.past)
    expect(sync.start).not.toHaveBeenCalled()
    expect(sync.stop).not.toHaveBeenCalled()
  })

  it('keeps the binding when switching back to offline JSON', async () => {
    listSources.mockResolvedValue(['lab'])
    useCanvasStore.setState({
      nodes: [host('host-a', '10.0.0.1', 'lab')],
      edges: [],
      past: [],
      future: [],
      hasUnsavedChanges: false,
      factsBaseline: {},
    })
    render(<ContainerImportModal open onClose={vi.fn()} sync={syncControl()} />)

    const source = await screen.findByRole('combobox', { name: '只读 Docker 数据源' })
    expect(source).toHaveValue('lab')
    fireEvent.change(source, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: '载入示例' }))
    fireEvent.click(screen.getByRole('button', { name: '确认导入' }))

    const after = useCanvasStore.getState()
    const boundHost = after.nodes.find((node) => node.id === 'host-a')
    expect(boundHost && dockerSourceFor(boundHost.data)).toBe('lab')
    expect(after.nodes.filter((node) => node.type === 'docker_container')).toHaveLength(2)
  })

  it('does not replace a binding until the remembered preview is confirmed', async () => {
    listSources.mockResolvedValue(['lab', 'edge'])
    fetchManifest.mockResolvedValue(manifest('edge'))
    useCanvasStore.setState({
      nodes: [host('host-a', '10.0.0.1', 'lab')],
      edges: [],
      past: [],
      future: [],
      hasUnsavedChanges: false,
      factsBaseline: {},
    })
    render(<ContainerImportModal open onClose={vi.fn()} sync={syncControl()} />)

    const source = await screen.findByRole('combobox', { name: '只读 Docker 数据源' })
    expect(source).toHaveValue('lab')
    fireEvent.change(source, { target: { value: 'edge' } })
    fireEvent.click(screen.getByRole('button', { name: '获取预览' }))
    await screen.findByRole('region', { name: '预览' })

    const unchangedHost = useCanvasStore.getState().nodes.find((node) => node.id === 'host-a')
    expect(unchangedHost && dockerSourceFor(unchangedHost.data)).toBe('lab')

    fireEvent.click(screen.getByLabelText('记住此宿主机的数据源'))
    fireEvent.click(screen.getByRole('button', { name: '确认导入' }))

    const changedHost = useCanvasStore.getState().nodes.find((node) => node.id === 'host-a')
    expect(changedHost && dockerSourceFor(changedHost.data)).toBe('edge')
  })

  it('unbinds in one undoable step without deleting containers or stopping other hosts', async () => {
    const sourceManifest = manifest('lab')
    const seeded = mergeContainers(
      sourceManifest,
      'host-a',
      [host('host-a', '10.0.0.1', 'lab')],
      [],
    )
    useCanvasStore.setState({
      nodes: seeded.nodes,
      edges: seeded.edges,
      past: [],
      future: [],
      hasUnsavedChanges: false,
      factsBaseline: {},
    })
    listSources.mockResolvedValue(['lab', 'edge'])
    const sync = syncControl([
      { hostId: 'host-a', source: 'lab', status: 'ok' },
      { hostId: 'host-b', source: 'edge', status: 'waiting' },
    ])
    render(<ContainerImportModal open onClose={vi.fn()} sync={sync} />)
    await screen.findByRole('combobox', { name: '只读 Docker 数据源' })

    fireEvent.click(screen.getByRole('button', { name: '解除绑定' }))

    expect(sync.stop).toHaveBeenCalledOnce()
    expect(sync.stop).toHaveBeenCalledWith('host-a')
    const after = useCanvasStore.getState()
    const boundHost = after.nodes.find((node) => node.id === 'host-a')
    expect(boundHost && dockerSourceFor(boundHost.data)).toBe('')
    expect(after.nodes.filter((node) => node.type === 'docker_container')).toHaveLength(1)
    expect(after.past).toHaveLength(1)

    useCanvasStore.getState().undo()

    const undone = useCanvasStore.getState()
    const restored = undone.nodes.find((node) => node.id === 'host-a')
    expect(restored && dockerSourceFor(restored.data)).toBe('lab')
    expect(undone.nodes.filter((node) => node.type === 'docker_container')).toHaveLength(1)
  })
})
