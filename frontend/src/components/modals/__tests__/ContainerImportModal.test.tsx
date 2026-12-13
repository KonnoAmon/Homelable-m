import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import type { Node } from '@xyflow/react'
import { ContainerImportModal } from '../ContainerImportModal'
import { useCanvasStore } from '@/stores/canvasStore'
import { useLocaleStore } from '@/lib/locale'
import type { NodeData } from '@/types'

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

beforeEach(() => useLocaleStore.getState().setLocale('zh-CN'))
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
})
