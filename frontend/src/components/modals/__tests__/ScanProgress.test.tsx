import { afterEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ScanRunProgress } from '@/api/client'
import { useLocaleStore } from '@/lib/locale'
import { ScanProgress } from '../ScanProgress'

const NOW = Date.UTC(2026, 11, 14, 10, 0, 10)

function progress(overrides: Partial<ScanRunProgress>): ScanRunProgress {
  return {
    stage: 'scanning',
    range_index: 1,
    range_count: 1,
    range: '192.168.1.0/24',
    completed: 0,
    total: 0,
    active: [],
    timed_out: [],
    host_timeout_seconds: 300,
    ...overrides,
  }
}

afterEach(() => {
  useLocaleStore.setState({ locale: 'en' })
})

describe('ScanProgress', () => {
  it('shows discovery without inventing a percentage', () => {
    render(
      <ScanProgress
        progress={progress({
          stage: 'discovery',
          range_index: 2,
          range_count: 4,
          range: '10.0.0.0/24',
          completed: 0,
          total: 0,
        })}
        kind="ip"
        now={NOW}
      />
    )

    expect(screen.getByText('Discovering hosts')).toBeDefined()
    expect(screen.getByText('Range 2 of 4')).toBeDefined()
    expect(screen.getByText('Total unknown')).toBeDefined()
    expect(screen.queryByText(/\d+%/)).toBeNull()
    expect(screen.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow')
  })

  it('shows range progress, processed hosts, active hosts and timeouts', () => {
    render(
      <ScanProgress
        progress={progress({
          range_index: 2,
          range_count: 3,
          range: '10.0.0.0/24',
          completed: 40,
          total: 254,
          active: [
            { ip: '10.0.0.12', label: 'nas', started_at: '2026-12-14T10:00:05Z' },
            { ip: '10.0.0.13', started_at: '2026-12-14T10:00:08' },
            { ip: '10.0.0.14', started_at: '2026-12-14T10:00:09+00:00' },
          ],
          timed_out: ['10.0.0.44', '10.0.0.45'],
          host_timeout_seconds: 300,
        })}
        kind="ip"
        now={NOW}
      />
    )

    expect(screen.getByText('Scanning hosts')).toBeDefined()
    expect(screen.getByText('Range 2 of 3')).toBeDefined()
    expect(screen.getByText('10.0.0.0/24')).toBeDefined()
    expect(screen.getByText('40 / 254 processed (incl. timed out)')).toBeDefined()
    expect(screen.getByText('16%')).toBeDefined()
    expect(screen.getByText('2 timed out')).toBeDefined()
    expect(screen.getByText('Host timeout 300s')).toBeDefined()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40')
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '254')

    expect(screen.getByText('Scanning 3 hosts')).toBeDefined()
    expect(screen.getByText('nas')).toBeDefined()
    expect(screen.getByText('5s')).toBeDefined()
    expect(screen.getByText('2s')).toBeDefined()
    expect(screen.getByText('1s')).toBeDefined()

    expect(screen.getByText('Timed out (2)')).toBeDefined()
    expect(screen.getByText('10.0.0.44, 10.0.0.45')).toBeDefined()
    expect(screen.getByText('Remaining checks are skipped after 300s per host.')).toBeDefined()
  })

  it('uses batch counts for a single-device deep scan', () => {
    render(
      <ScanProgress
        progress={progress({ completed: 3, total: 12, range_count: 1, range: '10.0.0.5/32' })}
        kind="device"
        now={NOW}
      />
    )

    expect(screen.getByText('Deep scanning device')).toBeDefined()
    expect(screen.getByText('Batch 3 / 12')).toBeDefined()
    expect(screen.queryByText('Range 1 of 1')).toBeNull()
  })

  it('makes skipped hosts and timed-out hosts visible when done', () => {
    render(
      <ScanProgress
        progress={progress({
          stage: 'done',
          completed: 250,
          total: 254,
          timed_out: ['10.0.0.44'],
          host_timeout_seconds: 120,
        })}
        kind="ip"
        now={NOW}
      />
    )

    expect(screen.getByText('Scan complete')).toBeDefined()
    expect(screen.getByText('Skipped: 4 hosts')).toBeDefined()
    expect(screen.getByText('Timed out / skipped (1)')).toBeDefined()
    expect(screen.getByText('These hosts reached the 120s limit. Completed results were kept.')).toBeDefined()
  })

  it('reports unprocessed hosts when a run is cancelled', () => {
    render(
      <ScanProgress
        progress={progress({ stage: 'cancelled', completed: 12, total: 254 })}
        kind="ip"
        now={NOW}
      />
    )

    expect(screen.getByText('Scan cancelled')).toBeDefined()
    expect(screen.getByText('Not processed: 242 hosts')).toBeDefined()
  })

  it('renders the Chinese labels', () => {
    useLocaleStore.setState({ locale: 'zh-CN' })
    render(
      <ScanProgress
        progress={progress({ completed: 40, total: 100, timed_out: ['10.0.0.44'] })}
        kind="ip"
        now={NOW}
      />
    )

    expect(screen.getByText('正在扫描设备')).toBeDefined()
    expect(screen.getByText('第 1 / 1 个网段')).toBeDefined()
    expect(screen.getByText('已处理 40 / 100（含超时）')).toBeDefined()
    expect(screen.getByText('1 台超时')).toBeDefined()
  })
})
