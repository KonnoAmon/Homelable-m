import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ScanDeviceDetail, ScanRunProgress } from '@/api/client'
import { useLocaleStore } from '@/lib/locale'
import { ScanDeviceDetails } from '../ScanDeviceDetails'

vi.mock('@/api/client', () => ({
  scanApi: { run: vi.fn() },
}))

import { scanApi } from '@/api/client'

const LONG_NAME = 'a-very-long-device-name-that-must-stay-fully-readable'

const DETAILS: ScanDeviceDetail[] = [
  {
    range: '10.0.0.0/24',
    ip: '10.0.0.10',
    label: 'node-b',
    status: 'done',
    duration_ms: 1500,
  },
  {
    range: '10.0.0.0/24',
    ip: '10.0.0.2',
    label: null,
    status: 'timeout',
    duration_ms: 500,
  },
  {
    range: '10.0.1.0/24',
    ip: '10.0.1.20',
    label: LONG_NAME,
    status: 'failed',
    duration_ms: null,
  },
]

function progress(overrides: Partial<ScanRunProgress> = {}): ScanRunProgress {
  return {
    stage: 'done',
    range_index: 1,
    range_count: 1,
    range: '10.0.0.0/24',
    completed: 3,
    total: 3,
    active: [],
    timed_out: [],
    host_timeout_seconds: 300,
    detail_count: DETAILS.length,
    detail_source: 'logs',
    details: DETAILS,
    ...overrides,
  }
}

function mockDetails(overrides: Partial<ScanRunProgress> = {}) {
  vi.mocked(scanApi.run).mockResolvedValue({ data: { progress: progress(overrides) } } as never)
}

beforeEach(() => {
  vi.mocked(scanApi.run).mockReset()
})

afterEach(() => {
  useLocaleStore.setState({ locale: 'en' })
})

describe('ScanDeviceDetails', () => {
  it('stays collapsed and does not fetch until the user expands it', () => {
    render(<ScanDeviceDetails runId="run-1" detailCount={3} stage="done" running={false} />)

    const toggle = screen.getByRole('button', { name: 'Show device details (3)' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(scanApi.run).not.toHaveBeenCalled()
    expect(screen.queryByText('node-b')).toBeNull()
  })

  it('groups by range, sorts IPs numerically and marks special results', async () => {
    mockDetails()
    render(<ScanDeviceDetails runId="run-1" detailCount={3} stage="done" running={false} />)

    fireEvent.click(screen.getByRole('button', { name: 'Show device details (3)' }))

    expect(await screen.findByText('node-b')).toBeDefined()
    expect(screen.getByRole('button', { name: 'Hide device details (3)' }))
      .toHaveAttribute('aria-expanded', 'true')

    // Logs-derived runs explain that names are borrowed and timings estimated.
    expect(screen.getByText(/Restored from this run's logs/)).toBeDefined()
    expect(screen.getByText('2 records')).toBeDefined()
    expect(screen.getByText('1 record')).toBeDefined()

    const rows = screen.getAllByRole('listitem')
    expect(rows[0].textContent).toContain('10.0.0.2')
    expect(rows[0].textContent).toContain('Unnamed')
    expect(rows[1].textContent).toContain('10.0.0.10')
    expect(rows[2].textContent).toContain('10.0.1.20')

    expect(screen.getByText('Done')).toBeDefined()
    expect(screen.getByText('Timed out')).toBeDefined()
    expect(screen.getByText('Failed')).toBeDefined()
    expect(screen.getByText('<1s')).toBeDefined()
    expect(screen.getByTitle(LONG_NAME)).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Hide device details (3)' }))
    expect(screen.queryByText('node-b')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show device details (3)' }))
    expect(screen.getByText('node-b')).toBeDefined()
    expect(scanApi.run).toHaveBeenCalledTimes(1)
  })

  it('offers a retry after a failed detail fetch', async () => {
    vi.mocked(scanApi.run)
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ data: { progress: progress() } } as never)
    render(<ScanDeviceDetails runId="run-1" detailCount={3} stage="done" running={false} />)

    fireEvent.click(screen.getByRole('button', { name: 'Show device details (3)' }))
    expect(await screen.findByText('Failed to load device details')).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('node-b')).toBeDefined()
    expect(scanApi.run).toHaveBeenCalledTimes(2)
  })

  it('stays expanded and only refetches when the count or stage changes', async () => {
    mockDetails()
    const { rerender } = render(
      <ScanDeviceDetails runId="run-1" detailCount={3} stage="scanning" running />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Show device details (3)' }))
    await waitFor(() => expect(scanApi.run).toHaveBeenCalledTimes(1))

    // A list poll with unchanged progress must not fetch again or collapse.
    rerender(<ScanDeviceDetails runId="run-1" detailCount={3} stage="scanning" running />)
    await waitFor(() => expect(scanApi.run).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('button', { name: 'Hide device details (3)' }))
      .toHaveAttribute('aria-expanded', 'true')

    rerender(<ScanDeviceDetails runId="run-1" detailCount={4} stage="scanning" running />)
    await waitFor(() => expect(scanApi.run).toHaveBeenCalledTimes(2))
  })

  it('never requests the backend in demo mode', async () => {
    render(
      <ScanDeviceDetails
        runId="run-1"
        detailCount={3}
        stage="done"
        running={false}
        demo
        initialDetails={DETAILS}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Show device details (3)' }))
    expect(await screen.findByText('node-b')).toBeDefined()
    expect(scanApi.run).not.toHaveBeenCalled()
  })

  it('renders the Chinese labels', async () => {
    useLocaleStore.setState({ locale: 'zh-CN' })
    mockDetails()
    render(<ScanDeviceDetails runId="run-1" detailCount={3} stage="done" running={false} />)

    fireEvent.click(screen.getByRole('button', { name: '展开设备明细（3）' }))
    expect(await screen.findByText('未命名')).toBeDefined()
    expect(screen.getByText('根据本次运行日志还原，设备名取自清单，耗时为估算。')).toBeDefined()
    expect(screen.getByText('<1 秒')).toBeDefined()
    expect(screen.getByText('超时')).toBeDefined()
    expect(screen.getByText('2 条记录')).toBeDefined()
  })
})
