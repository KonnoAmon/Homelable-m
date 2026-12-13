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
const TARGET = { hostId: HOST_ID, source: 'lab' }

const web: ManifestItem = {
  id: 'c1',
  name: 'web',
  image: 'nginx:alpine',
  state: 'running',
  ports: ['8080:80/tcp'],
}

function manifest(
  containers: ManifestItem[] = [web],
  source = 'lab',
): ContainerManifest {
  return { source, containers }
}

function hostNode(): Node<NodeData> {
  return {
    id: HOST_ID,
    type: 'docker_host',
    position: { x: 100, y: 100 },
    width: 240,
    height: 140,
    data: { label: 'lab', type: 'docker_host', status: 'unknown', services: [] },
  }
}

interface Props {
  designId: string | null
  enabled: boolean
  paused: boolean
}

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

function start(result: { current: ReturnType<typeof useDockerSync> }) {
  act(() => result.current.start(TARGET))
}

function nodeCount(): number {
  return useCanvasStore.getState().nodes.length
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
    expect(result.current.target).toEqual(TARGET)
    expect(result.current.status).toBe('waiting')

    await advance(59_999)
    expect(fetchMock).not.toHaveBeenCalled()

    await advance(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith('lab', expect.any(AbortSignal))
    expect(result.current.status).toBe('ok')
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
    expect(result.current.status).toBe('ok')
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
    expect(result.current.target).toEqual(TARGET)

    rerender({ designId: 'design-1', enabled: true, paused: false })
    await advance(59_999)
    expect(fetchMock).not.toHaveBeenCalled()

    await advance(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(result.current.status).toBe('ok')
  })

  it('stops permanently when the canvas is left', async () => {
    const { result, rerender } = renderSync()

    start(result)
    rerender({ designId: 'design-1', enabled: false, paused: false })
    expect(result.current.target).toBeNull()

    await advance(120_000)
    expect(fetchMock).not.toHaveBeenCalled()

    act(() => result.current.start(TARGET))
    expect(result.current.target).toBeNull()
  })

  it('stops permanently when the design changes', async () => {
    const { result, rerender } = renderSync()

    start(result)
    rerender({ designId: 'design-2', enabled: true, paused: false })
    expect(result.current.target).toBeNull()

    await advance(120_000)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('stops permanently when the selected host is removed', async () => {
    const { result } = renderSync()

    start(result)
    act(() => useCanvasStore.getState().loadCanvas([], []))
    expect(result.current.target).toBeNull()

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

    act(() => result.current.stop())
    expect(result.current.target).toBeNull()
    expect(result.current.status).toBe('waiting')
    expect(signal?.aborted).toBe(true)

    await act(async () => {
      resolve(manifest())
    })
    expect(result.current.status).toBe('waiting')
    expect(nodeCount()).toBe(1)
  })

  it('reports offline without writing, then retries next round', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    const { result } = renderSync()

    start(result)
    await advance(60_000)
    expect(result.current.status).toBe('offline')
    expect(nodeCount()).toBe(1)

    fetchMock.mockResolvedValue(manifest())
    await advance(60_000)
    expect(result.current.status).toBe('ok')
    expect(nodeCount()).toBe(2)
  })

  it('reports an empty result without writing, then retries', async () => {
    fetchMock.mockResolvedValueOnce(manifest([]))
    const { result } = renderSync()

    start(result)
    await advance(60_000)
    expect(result.current.status).toBe('empty')
    expect(nodeCount()).toBe(1)

    fetchMock.mockResolvedValue(manifest())
    await advance(60_000)
    expect(result.current.status).toBe('ok')
    expect(nodeCount()).toBe(2)
  })

  it('reports a source mismatch and duplicate conflicts without writing', async () => {
    fetchMock.mockResolvedValueOnce(manifest([web], 'other'))
    const { result } = renderSync()

    start(result)
    await advance(60_000)
    expect(result.current.status).toBe('conflict')
    expect(nodeCount()).toBe(1)

    fetchMock.mockResolvedValueOnce(manifest([web, { ...web, id: 'c2' }]))
    await advance(60_000)
    expect(result.current.status).toBe('conflict')
    expect(nodeCount()).toBe(1)

    fetchMock.mockResolvedValue(manifest())
    await advance(60_000)
    expect(result.current.status).toBe('ok')
    expect(nodeCount()).toBe(2)
  })

  it('stops polling after unmount', async () => {
    const { result, unmount } = renderSync()

    start(result)
    unmount()
    await advance(120_000)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
