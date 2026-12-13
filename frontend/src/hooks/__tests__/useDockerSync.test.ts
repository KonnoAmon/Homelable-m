import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import type { Node } from '@xyflow/react'
import type { NodeData } from '@/types'
import type { ContainerManifest, ManifestItem } from '@/utils/containerManifest'
import { useDockerSync } from '../useDockerSync'
import { useCanvasStore } from '@/stores/canvasStore'
import { fetchDockerManifest } from '@/api/dockerSources'

vi.mock('@/api/dockerSources', () => ({
  fetchDockerManifest: vi.fn(),
}))

const fetchMock = vi.mocked(fetchDockerManifest)
const HOST_ID = 'host-1'
const HOST_2_ID = 'host-2'
const TARGET = { hostId: HOST_ID, source: 'lab' }
const TARGET_2 = { hostId: HOST_2_ID, source: 'backup' }

const web: ManifestItem = {
  id: 'c1',
  name: 'web',
  image: 'nginx:alpine',
  state: 'running',
  ports: ['8080:80/tcp'],
}

const db: ManifestItem = {
  id: 'c2',
  name: 'db',
  image: 'postgres:16',
  state: 'running',
  ports: [],
}

function manifest(
  containers: ManifestItem[] = [web],
  source = 'lab',
): ContainerManifest {
  return { source, containers }
}

function hostNode(id = HOST_ID, source?: string): Node<NodeData> {
  return {
    id,
    type: 'docker_host',
    position: { x: 100, y: 100 },
    width: 240,
    height: 140,
    data: {
      label: id,
      type: 'docker_host',
      status: 'unknown',
      services: [],
      ...(source ? { custom_colors: { docker_source: source } } : {}),
    },
  }
}

/** Two hosts served by two independent source keys. */
function route(source: string): ContainerManifest {
  return source === 'lab' ? manifest([web], 'lab') : manifest([db], 'backup')
}

interface Props {
  designId: string | null
  enabled: boolean
  paused: boolean
}

type HookResult = { current: ReturnType<typeof useDockerSync> }

function renderSync(overrides: Partial<Props> = {}) {
  return renderHook(
    (props: Props) => useDockerSync(props.designId, props.enabled, props.paused),
    {
      initialProps: {
        designId: 'design-1',
        enabled: true,
        paused: false,
        ...overrides,
      } as Props,
    },
  )
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

function start(result: HookResult, target = TARGET) {
  act(() => result.current.start(target))
}

function stop(result: HookResult, hostId?: string) {
  act(() => result.current.stop(hostId))
}

function sessionOf(result: HookResult, hostId = HOST_ID) {
  return result.current.sessions.find((session) => session.hostId === hostId)
}

function statusOf(result: HookResult, hostId = HOST_ID) {
  return sessionOf(result, hostId)?.status
}

function callsFor(source: string): number {
  return fetchMock.mock.calls.filter(([key]) => key === source).length
}

function nodeCount(): number {
  return useCanvasStore.getState().nodes.length
}

function bindHost(hostId: string, source: string) {
  const { nodes, edges } = useCanvasStore.getState()
  const next = nodes.map((node) =>
    node.id === hostId
      ? {
          ...node,
          data: {
            ...node.data,
            custom_colors: { ...(node.data.custom_colors ?? {}), docker_source: source },
          },
        }
      : node,
  )
  act(() => useCanvasStore.getState().applyLayout(next, edges))
}

beforeEach(() => {
  vi.useFakeTimers()
  fetchMock.mockReset()
  useCanvasStore.getState().loadCanvas([hostNode()], [])
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useDockerSync', () => {
  it('waits 60s before the first poll, then merges the manifest', async () => {
    fetchMock.mockResolvedValue(manifest())
    const { result } = renderSync()

    start(result)
    expect(result.current.sessions).toEqual([{ ...TARGET, status: 'waiting' }])

    await advance(59_999)
    expect(fetchMock).not.toHaveBeenCalled()

    await advance(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith('lab', expect.any(AbortSignal))
    expect(statusOf(result)).toBe('ok')
    expect(nodeCount()).toBe(2)
    expect(useCanvasStore.getState().nodes.some((node) => node.data.label === 'web')).toBe(true)
  })

  it('polls again after 60s but adds no history when nothing changed', async () => {
    fetchMock.mockResolvedValue(manifest())
    const { result } = renderSync()

    start(result)
    await advance(60_000)
    const nodes = useCanvasStore.getState().nodes
    const history = useCanvasStore.getState().past

    await advance(60_000)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(statusOf(result)).toBe('ok')
    expect(useCanvasStore.getState().nodes).toBe(nodes)
    expect(useCanvasStore.getState().past).toHaveLength(history.length)
  })

  it('pauses without fetching and resumes on a fresh 60s delay', async () => {
    fetchMock.mockResolvedValue(manifest())
    const { result, rerender } = renderSync()

    start(result)
    rerender({ designId: 'design-1', enabled: true, paused: true })

    await advance(120_000)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(sessionOf(result)).toMatchObject({ ...TARGET, status: 'waiting' })

    rerender({ designId: 'design-1', enabled: true, paused: false })
    await advance(59_999)
    expect(fetchMock).not.toHaveBeenCalled()

    await advance(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(statusOf(result)).toBe('ok')
  })

  it('stops permanently when the canvas is left', async () => {
    const { result, rerender } = renderSync()

    start(result)
    rerender({ designId: 'design-1', enabled: false, paused: false })
    expect(result.current.sessions).toEqual([])

    await advance(120_000)
    expect(fetchMock).not.toHaveBeenCalled()

    start(result)
    expect(result.current.sessions).toEqual([])
  })

  it('stops permanently when the design changes', async () => {
    const { result, rerender } = renderSync()

    start(result)
    rerender({ designId: 'design-2', enabled: true, paused: false })
    expect(result.current.sessions).toEqual([])

    await advance(120_000)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('stops permanently when the selected host is removed', async () => {
    const { result } = renderSync()

    start(result)
    act(() => useCanvasStore.getState().loadCanvas([], []))
    expect(result.current.sessions).toEqual([])

    await advance(120_000)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('ignores a response that lands after stop and aborts the request', async () => {
    let resolve!: (value: ContainerManifest) => void
    fetchMock.mockReturnValue(
      new Promise<ContainerManifest>((done) => {
        resolve = done
      }),
    )
    const { result } = renderSync()

    start(result)
    await advance(60_000)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const signal = fetchMock.mock.calls[0][1]

    stop(result)
    expect(result.current.sessions).toEqual([])
    expect(signal?.aborted).toBe(true)

    await act(async () => {
      resolve(manifest())
    })
    expect(result.current.sessions).toEqual([])
    expect(nodeCount()).toBe(1)
  })

  it('reports offline without writing, then retries next round', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    const { result } = renderSync()

    start(result)
    await advance(60_000)
    expect(statusOf(result)).toBe('offline')
    expect(nodeCount()).toBe(1)

    fetchMock.mockResolvedValue(manifest())
    await advance(60_000)
    expect(statusOf(result)).toBe('ok')
    expect(nodeCount()).toBe(2)
  })

  it('reports an empty result without writing, then retries', async () => {
    fetchMock.mockResolvedValueOnce(manifest([]))
    const { result } = renderSync()

    start(result)
    await advance(60_000)
    expect(statusOf(result)).toBe('empty')
    expect(nodeCount()).toBe(1)

    fetchMock.mockResolvedValue(manifest())
    await advance(60_000)
    expect(statusOf(result)).toBe('ok')
    expect(nodeCount()).toBe(2)
  })

  it('reports a source mismatch and duplicate conflicts without writing', async () => {
    fetchMock.mockResolvedValueOnce(manifest([web], 'other'))
    const { result } = renderSync()

    start(result)
    await advance(60_000)
    expect(statusOf(result)).toBe('conflict')
    expect(nodeCount()).toBe(1)

    fetchMock.mockResolvedValueOnce(manifest([web, { ...web, id: 'c2' }]))
    await advance(60_000)
    expect(statusOf(result)).toBe('conflict')
    expect(nodeCount()).toBe(1)

    fetchMock.mockResolvedValue(manifest())
    await advance(60_000)
    expect(statusOf(result)).toBe('ok')
    expect(nodeCount()).toBe(2)
  })

  it('stops polling after unmount', async () => {
    const { result, unmount } = renderSync()

    start(result)
    unmount()
    await advance(120_000)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('syncs two hosts on independent clocks and keeps one running after the other stops', async () => {
    useCanvasStore.getState().loadCanvas([hostNode(), hostNode(HOST_2_ID)], [])
    fetchMock.mockImplementation((source) => Promise.resolve(route(source)))
    const { result } = renderSync()

    start(result, TARGET)
    start(result, TARGET_2)

    await advance(60_000)
    expect(callsFor('lab')).toBe(1)
    expect(callsFor('backup')).toBe(1)
    expect(statusOf(result, HOST_ID)).toBe('ok')
    expect(statusOf(result, HOST_2_ID)).toBe('ok')
    expect(nodeCount()).toBe(4)

    stop(result, HOST_ID)
    expect(result.current.sessions.map((session) => session.hostId)).toEqual([HOST_2_ID])

    await advance(60_000)
    expect(callsFor('lab')).toBe(1)
    expect(callsFor('backup')).toBe(2)
    expect(statusOf(result, HOST_2_ID)).toBe('ok')
    expect(nodeCount()).toBe(4)

    stop(result)
    await advance(60_000)
    expect(callsFor('backup')).toBe(2)
    expect(result.current.sessions).toEqual([])
  })

  it('keeps the other host successful while one host is offline', async () => {
    useCanvasStore.getState().loadCanvas([hostNode(), hostNode(HOST_2_ID)], [])
    fetchMock.mockImplementation((source) =>
      source === 'lab'
        ? Promise.reject(new Error('offline'))
        : Promise.resolve(manifest([db], 'backup')),
    )
    const { result } = renderSync()

    start(result, TARGET)
    start(result, TARGET_2)

    await advance(60_000)
    expect(statusOf(result, HOST_ID)).toBe('offline')
    expect(statusOf(result, HOST_2_ID)).toBe('ok')
    expect(nodeCount()).toBe(3)

    fetchMock.mockImplementation((source) => Promise.resolve(route(source)))
    await advance(60_000)
    expect(statusOf(result, HOST_ID)).toBe('ok')
    expect(statusOf(result, HOST_2_ID)).toBe('ok')
    expect(nodeCount()).toBe(4)
  })

  it('ends only the rebound host and ignores its late response', async () => {
    useCanvasStore.getState().loadCanvas([hostNode(), hostNode(HOST_2_ID)], [])
    let resolveLab!: (value: ContainerManifest) => void
    fetchMock.mockImplementation((source) =>
      source === 'lab'
        ? new Promise<ContainerManifest>((done) => {
            resolveLab = done
          })
        : Promise.resolve(manifest([db], 'backup')),
    )
    const { result } = renderSync()

    start(result, TARGET)
    start(result, TARGET_2)
    await advance(60_000)
    expect(statusOf(result, HOST_2_ID)).toBe('ok')
    const labSignal = fetchMock.mock.calls.find(([source]) => source === 'lab')?.[1]

    bindHost(HOST_ID, 'other')
    expect(result.current.sessions.map((session) => session.hostId)).toEqual([HOST_2_ID])
    expect(labSignal?.aborted).toBe(true)

    await act(async () => {
      resolveLab(manifest())
    })
    expect(nodeCount()).toBe(3)
    expect(useCanvasStore.getState().nodes.some((node) => node.data.label === 'web')).toBe(false)

    await advance(60_000)
    expect(callsFor('lab')).toBe(1)
    expect(callsFor('backup')).toBe(2)
    expect(statusOf(result, HOST_2_ID)).toBe('ok')
  })

  it('restarts one host on a new source without letting the old response land', async () => {
    let resolveOld!: (value: ContainerManifest) => void
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<ContainerManifest>((done) => {
          resolveOld = done
        }),
    )
    fetchMock.mockResolvedValue(manifest([], 'demo'))
    const { result } = renderSync()

    start(result, TARGET)
    await advance(60_000)
    const oldSignal = fetchMock.mock.calls[0][1]

    start(result, { hostId: HOST_ID, source: 'demo' })
    expect(sessionOf(result)).toMatchObject({ hostId: HOST_ID, source: 'demo', status: 'waiting' })
    expect(oldSignal?.aborted).toBe(true)

    await act(async () => {
      resolveOld(manifest([web], 'lab'))
    })
    expect(nodeCount()).toBe(1)

    await advance(60_000)
    expect(callsFor('demo')).toBe(1)
    expect(statusOf(result)).toBe('empty')
    expect(nodeCount()).toBe(1)
  })
})
