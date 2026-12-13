import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, fireEvent } from '@testing-library/react'
import { useLocaleStore } from '@/lib/locale'
import type { NodeData } from '@/types'
import { renderModal, selects, BASE } from './helpers'

vi.mock('@/components/ui/select', async () => (await import('./selectMock')).mockSelect())

describe('NodeModal — typeAndCheck', () => {
  beforeEach(() => {
    useLocaleStore.getState().setLocale('en')
  })

  afterEach(() => {
    useLocaleStore.getState().setLocale('en')
  })

  // ── Type selector ─────────────────────────────────────────────────────

  it('pre-fills type from initial', () => {
    renderModal({ initial: { ...BASE, type: 'router' } })
    expect(selects()[0].value).toBe('router')
  })

  it('changes type and submits it', () => {
    const { onSubmit } = renderModal({ initial: BASE })
    fireEvent.change(selects()[0], { target: { value: 'nas' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect((onSubmit.mock.calls[0][0] as Partial<NodeData>).type).toBe('nas')
  })

  it('offers Z-Wave node types and submits one', () => {
    const { onSubmit } = renderModal({ initial: BASE })
    fireEvent.change(selects()[0], { target: { value: 'zwave_enddevice' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect((onSubmit.mock.calls[0][0] as Partial<NodeData>).type).toBe('zwave_enddevice')
  })

  it('forces check_method to none when a Z-Wave type is selected', () => {
    const { onSubmit } = renderModal({ initial: { ...BASE, check_method: 'ping' } })
    fireEvent.change(selects()[0], { target: { value: 'zwave_coordinator' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect((onSubmit.mock.calls[0][0] as Partial<NodeData>).check_method).toBe('none')
  })

  // ── Check method ──────────────────────────────────────────────────────

  it('uses the recommended check, follows the primary IP and lets the user choose another address', () => {
    const { onSubmit } = renderModal({
      mode: 'edit',
      initial: {
        label: 'Lab storage', type: 'nas', ip: '192.0.2.4, 192.0.2.4; 192.0.2.8',
        services: [{ protocol: 'tcp', port: 5001, service_name: 'HTTPS' }],
      },
    })
    const target = screen.getByRole('textbox', { name: 'Check Target' })
    expect(selects()[1]).toHaveValue('auto')
    expect(screen.getByRole('option', { name: 'Auto (TCP)' })).toBeInTheDocument()
    expect(target).toHaveValue('192.0.2.4:5001')
    expect(selects()[2].options).toHaveLength(2)
    fireEvent.change(selects()[2], { target: { value: '192.0.2.8' } })
    expect(target).toHaveValue('192.0.2.8:5001')
    fireEvent.change(selects()[0], { target: { value: 'router' } })
    expect(target).toHaveValue('192.0.2.8')
    fireEvent.change(selects()[0], { target: { value: 'nas' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ check_method: 'tcp', check_target: '192.0.2.8:5001' })
  })

  it('restores a saved secondary IP and drops the TCP port when switching to Ping', () => {
    const { onSubmit } = renderModal({
      initial: {
        ...BASE, type: 'nas', ip: '192.0.2.4, 192.0.2.8',
        check_method: 'tcp', check_target: '192.0.2.8:5001',
        services: [{ protocol: 'tcp', port: 5001, service_name: 'HTTPS' }],
      },
    })
    fireEvent.change(selects()[1], { target: { value: 'ping' } })
    expect(screen.getByRole('textbox', { name: 'Check Target' })).toHaveValue('192.0.2.8')
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ check_method: 'ping', check_target: '192.0.2.8' })
  })

  it('keeps a custom target until automatic mode is selected again', () => {
    const { onSubmit } = renderModal({
      initial: { ...BASE, check_method: 'https', check_target: 'https://proxy.example/status' },
    })
    const target = screen.getByRole('textbox', { name: 'Check Target' })
    fireEvent.change(screen.getByPlaceholderText('192.168.1.x, 2001:db8::1'), { target: { value: '192.0.2.10' } })
    fireEvent.change(selects()[0], { target: { value: 'router' } })
    expect(target).toHaveValue('https://proxy.example/status')
    expect(selects()[1]).toHaveValue('https')
    fireEvent.change(selects()[1], { target: { value: 'auto' } })
    expect(target).toHaveValue('192.0.2.10')
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(onSubmit.mock.calls[0][0].check_method).toBe('ping')
    expect(onSubmit.mock.calls[0][0].check_target).toBeUndefined()
  })

  it('pre-fills check_method from initial', () => {
    renderModal({ initial: { ...BASE, check_method: 'http' } })
    expect(selects()[1].value).toBe('http')
  })

  it('changes check_method and submits it', () => {
    const { onSubmit } = renderModal({ initial: BASE })
    fireEvent.change(selects()[1], { target: { value: 'ssh' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect((onSubmit.mock.calls[0][0] as Partial<NodeData>).check_method).toBe('ssh')
  })

  // ── Zigbee nodes ──────────────────────────────────────────────────────

  const zigbeeTypes = ['zigbee_coordinator', 'zigbee_router', 'zigbee_enddevice'] as const

  it.each(zigbeeTypes)('hides Check Method for %s type', (type) => {
    renderModal({ initial: { ...BASE, type } })
    expect(screen.queryByText('Check Method')).toBeNull()
  })

  it.each(zigbeeTypes)('hides Check Target for %s type', (type) => {
    renderModal({ initial: { ...BASE, type } })
    expect(screen.queryByText('Check Target')).toBeNull()
  })

  it.each(zigbeeTypes)('submits check_method=none for %s type', (type) => {
    const { onSubmit } = renderModal({ initial: { ...BASE, type, label: 'Zigbee Node' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect((onSubmit.mock.calls[0][0] as Partial<NodeData>).check_method).toBe('none')
  })
})
