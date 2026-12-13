import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import {
  DockerSourcePicker,
  type DockerSourcePickerProps,
} from '../DockerSourcePicker'
import { listDockerSources } from '@/api/dockerSources'
import { useLocaleStore } from '@/lib/locale'

vi.mock('@/api/dockerSources', () => ({
  listDockerSources: vi.fn(),
}))

const listSources = vi.mocked(listDockerSources)

function makeProps(overrides: Partial<DockerSourcePickerProps> = {}): DockerSourcePickerProps {
  return {
    source: '',
    onSourceChange: vi.fn(),
    onFetch: vi.fn(),
    fetching: false,
    status: 'idle',
    containerCount: 0,
    conflictCount: 0,
    boundSource: '',
    onUnbind: vi.fn(),
    rememberChecked: false,
    onRememberCheckedChange: vi.fn(),
    syncChecked: false,
    onSyncCheckedChange: vi.fn(),
    syncReady: false,
    demo: false,
    ...overrides,
  }
}

beforeEach(() => {
  useLocaleStore.getState().setLocale('zh-CN')
  listSources.mockReset()
})

afterEach(() => {
  cleanup()
  useLocaleStore.getState().setLocale('en')
})

describe('DockerSourcePicker', () => {
  it('explains how to configure sources when none are returned', async () => {
    listSources.mockResolvedValue([])
    render(<DockerSourcePicker {...makeProps({ demo: true })} />)

    expect(await screen.findByText('未配置只读 Docker 数据源。')).toBeInTheDocument()
    expect(screen.getByText(/DOCKER_SOURCES/)).toBeInTheDocument()
    expect(screen.getByText('本地演示')).toBeInTheDocument()
    expect(screen.getByText(/不会连接任何 Docker 宿主机/)).toBeInTheDocument()
  })

  it('reports a source list that cannot be loaded', async () => {
    listSources.mockRejectedValue(new Error('offline'))
    render(<DockerSourcePicker {...makeProps()} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('无法加载 Docker 数据源列表。')
  })

  it('only requests a manifest after an explicit fetch', async () => {
    listSources.mockResolvedValue(['lab', 'edge'])

    const selecting = makeProps()
    const { rerender } = render(<DockerSourcePicker {...selecting} />)
    const select = await screen.findByRole('combobox', { name: '只读 Docker 数据源' })
    expect(screen.getByRole('option', { name: '离线 JSON（默认）' })).toBeInTheDocument()
    fireEvent.change(select, { target: { value: 'lab' } })
    expect(selecting.onSourceChange).toHaveBeenCalledWith('lab')
    expect(selecting.onFetch).not.toHaveBeenCalled()

    const fetching = makeProps({ source: 'lab' })
    rerender(<DockerSourcePicker {...fetching} />)
    fireEvent.click(screen.getByRole('button', { name: '获取预览' }))
    expect(fetching.onFetch).toHaveBeenCalledOnce()
  })

  it('enables sync only after a clean preview and shows the fetched count', async () => {
    listSources.mockResolvedValue(['lab'])

    const idle = makeProps({ source: 'lab' })
    const { rerender } = render(<DockerSourcePicker {...idle} />)
    const idleCheckbox = await screen.findByLabelText('画布打开期间每 60 秒同步一次')
    expect(idleCheckbox).toBeDisabled()
    expect(screen.getByText('请先获取无冲突的预览，再启用同步。')).toBeInTheDocument()

    const ready = makeProps({
      source: 'lab',
      status: 'ok',
      containerCount: 2,
      syncReady: true,
    })
    rerender(<DockerSourcePicker {...ready} />)
    const checkbox = screen.getByLabelText('画布打开期间每 60 秒同步一次')
    expect(checkbox).toBeEnabled()
    fireEvent.click(checkbox)
    expect(ready.onSyncCheckedChange).toHaveBeenCalledWith(true)
    const remember = screen.getByLabelText('记住此宿主机的数据源')
    expect(remember).toBeEnabled()
    fireEvent.click(remember)
    expect(ready.onRememberCheckedChange).toHaveBeenCalledWith(true)
    expect(screen.getByText('已获取 2 个容器，预览如下。')).toBeInTheDocument()
    expect(screen.getByText('只合并新增和变更的容器，保留手工布局与撤销记录。')).toBeInTheDocument()
  })

  it('blocks sync and explains offline, empty and conflicting sources', async () => {
    listSources.mockResolvedValue(['lab'])

    const offline = makeProps({ source: 'lab', status: 'offline' })
    const { rerender } = render(<DockerSourcePicker {...offline} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('来源离线或返回了无法解析的数据')
    expect(screen.getByLabelText('画布打开期间每 60 秒同步一次')).toBeDisabled()

    const empty = makeProps({ source: 'lab', status: 'empty' })
    rerender(<DockerSourcePicker {...empty} />)
    expect(screen.getByRole('alert')).toHaveTextContent('来源未返回任何容器')

    const conflict = makeProps({ source: 'lab', status: 'conflict', conflictCount: 1 })
    rerender(<DockerSourcePicker {...conflict} />)
    expect(screen.getByRole('alert')).toHaveTextContent('有 1 个容器存在冲突')
    expect(screen.getByLabelText('画布打开期间每 60 秒同步一次')).toBeDisabled()
  })

  it('shows the remembered source and unbinds it explicitly', async () => {
    listSources.mockResolvedValue(['lab'])
    const binding = makeProps({
      source: 'lab',
      boundSource: 'lab',
      status: 'ok',
      syncReady: true,
    })
    render(<DockerSourcePicker {...binding} />)
    await screen.findByRole('combobox', { name: '只读 Docker 数据源' })

    expect(screen.getByText('已绑定来源：')).toBeInTheDocument()
    expect(screen.getByText('仅解除此宿主机的来源绑定，不会删除容器，也不会影响其他宿主机。')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '解除绑定' }))
    expect(binding.onUnbind).toHaveBeenCalledOnce()
  })

  it('flags a remembered source that is no longer configured', async () => {
    listSources.mockResolvedValue(['lab'])
    const binding = makeProps({ source: 'old', boundSource: 'old' })
    render(<DockerSourcePicker {...binding} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('不在服务器已配置的来源中')
    expect(screen.getByRole('option', { name: 'old（未配置）' })).toBeInTheDocument()
    expect(screen.getByLabelText('记住此宿主机的数据源')).toBeDisabled()
  })

  it('keeps the binding visible after switching back to offline JSON', async () => {
    listSources.mockResolvedValue(['lab'])
    const binding = makeProps({
      boundSource: 'lab',
      onSourceChange: vi.fn(),
    })
    render(<DockerSourcePicker {...binding} />)

    const select = await screen.findByRole('combobox', { name: '只读 Docker 数据源' })
    fireEvent.change(select, { target: { value: '' } })
    expect(binding.onSourceChange).toHaveBeenCalledWith('')
    expect(screen.getByText('已绑定来源：')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '解除绑定' })).toBeInTheDocument()
  })
})
