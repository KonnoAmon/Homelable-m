import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { ImportSourceModal, type ImportSourceKey } from '../ImportSourceModal'
import { useLocaleStore } from '@/lib/locale'

afterEach(() => {
  cleanup()
  useLocaleStore.getState().setLocale('en')
})

function setup(overrides: Partial<{ open: boolean; onClose: () => void; onPick: (s: ImportSourceKey) => void }> = {}) {
  const props = {
    open: true,
    onClose: vi.fn(),
    onPick: vi.fn(),
    ...overrides,
  }
  render(<ImportSourceModal {...props} />)
  return props
}

describe('ImportSourceModal', () => {
  it('renders nothing when closed', () => {
    setup({ open: false })
    expect(screen.queryByText('Import from…')).not.toBeInTheDocument()
  })

  it('lists every import source', () => {
    setup()
    for (const label of ['Zigbee2MQTT', 'Z-Wave JS', 'Proxmox VE', 'Unraid', 'UniFi', 'Omada', 'Tailscale']) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
  })

  it('shows the expected duration and the data each source brings in', () => {
    setup()
    // The tile promises a rough wall-clock and the record kinds — that is what
    // makes the picker a choice rather than four unlabelled doors.
    // Proxmox and Omada both take about ten seconds.
    expect(screen.getAllByText('~10 s')).toHaveLength(2)
    // A mesh walk is not a fixed cost, so the tile says what the range tracks.
    expect(screen.getAllByText('30 s – a few min')).toHaveLength(2)
    expect(screen.getAllByText('· with the mesh size')).toHaveLength(2)
    expect(screen.getByText('Mesh links')).toBeInTheDocument()
    expect(screen.getByText('LXC')).toBeInTheDocument()
    // Both controller imports bring in the same kinds of gear.
    expect(screen.getAllByText('APs')).toHaveLength(2)
  })

  it.each([
    ['Zigbee2MQTT', 'zigbee'],
    ['Z-Wave JS', 'zwave'],
    ['Proxmox VE', 'proxmox'],
    ['UniFi', 'unifi'],
    ['Omada', 'omada'],
    ['Tailscale', 'tailscale'],
  ])('reports %s as the picked source', (label, key) => {
    const { onPick } = setup()
    fireEvent.click(screen.getByLabelText(`Import from ${label}`))
    expect(onPick).toHaveBeenCalledExactlyOnceWith(key)
  })

  it('returns stable keys from the Chinese Omada and Tailscale entries', () => {
    useLocaleStore.getState().setLocale('zh-CN')
    const { onPick } = setup()

    fireEvent.click(screen.getByRole('button', { name: '从 Omada 导入' }))
    fireEvent.click(screen.getByRole('button', { name: '从 Tailscale 导入' }))

    expect(onPick).toHaveBeenNthCalledWith(1, 'omada')
    expect(onPick).toHaveBeenNthCalledWith(2, 'tailscale')
  })

  it('carries the walkthrough anchor on the Zigbee tile', () => {
    setup()
    // The tour steps into the picker and then spotlights Zigbee inside it.
    expect(document.querySelector('[data-tour="import-zigbee"]')).toBeInTheDocument()
  })

  it('falls back to a lucide glyph when the brand logo fails to load', () => {
    setup()
    const tile = screen.getByLabelText('Import from UniFi')
    const img = tile.querySelector('img')!
    expect(img.nextElementSibling).toHaveAttribute('hidden')
    fireEvent.error(img)
    expect(img.style.display).toBe('none')
    expect(img.nextElementSibling).not.toHaveAttribute('hidden')
  })
})
