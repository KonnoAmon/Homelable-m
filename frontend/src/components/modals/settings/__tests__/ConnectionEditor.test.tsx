import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import type { ConnectionState } from '@/api/connections'
import { ConnectionEditor } from '../ConnectionEditor'

vi.mock('sonner', async () => (await import('@/test/mocks')).mockSonner())

// The field rendering belongs to ConnectionFields; these tests cover the shell
// (load on open, save, confirmations, errors and cleanup).
vi.mock('../ConnectionFields', () => ({
  ConnectionFields: ({
    state,
    values,
    onChange,
  }: {
    state: ConnectionState
    values: Record<string, unknown>
    onChange: (key: string, value: unknown) => void
  }) => (
    <div>
      <output data-testid="values">{JSON.stringify(values)}</output>
      <span data-testid="secrets">{state.secrets.join(',')}</span>
      <button type="button" onClick={() => onChange('proxmox_host', 'pve2.local')}>
        change host
      </button>
    </div>
  ),
}))

vi.mock('@/api/connections', () => ({
  connectionApi: {
    get: vi.fn(),
    save: vi.fn(),
    clear: vi.fn(),
  },
}))

import { connectionApi } from '@/api/connections'
import { toast } from 'sonner'

const STATE: ConnectionState = {
  kind: 'proxmox',
  configured: false,
  overridden: false,
  values: {
    proxmox_host: 'pve.local',
    proxmox_port: 8006,
    proxmox_verify_tls: true,
  },
  secrets: ['proxmox_token_secret'],
}

function setup(configured = false) {
  const onApplied = vi.fn(async () => {})
  render(<ConnectionEditor kind="proxmox" configured={configured} onApplied={onApplied} />)
  return { onApplied }
}

function trigger(configured = false) {
  return screen.getByRole('button', {
    name: configured ? 'Edit Proxmox VE connection' : 'Configure Proxmox VE connection',
  })
}

async function open(configured = false) {
  fireEvent.click(trigger(configured))
  await screen.findByTestId('values')
}

function shownValues(): Record<string, unknown> {
  return JSON.parse(screen.getByTestId('values').textContent ?? '{}') as Record<string, unknown>
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(connectionApi.get).mockResolvedValue({
    ...STATE,
    values: { ...STATE.values },
    secrets: [...STATE.secrets],
  })
  vi.mocked(connectionApi.save).mockResolvedValue({ ...STATE, configured: true, overridden: true })
  vi.mocked(connectionApi.clear).mockResolvedValue({
    ...STATE,
    configured: false,
    overridden: false,
    values: {},
    secrets: [],
  })
})

describe('ConnectionEditor', () => {
  it('does not read the server until it is opened', () => {
    setup()
    expect(connectionApi.get).not.toHaveBeenCalled()
    expect(trigger()).toHaveTextContent('Configure connection')
  })

  it('says Edit when the source already has a connection', () => {
    setup(true)
    expect(trigger(true)).toHaveTextContent('Edit connection')
  })

  it('loads public values and reports stored secrets by name only', async () => {
    setup()
    await open()

    expect(screen.getByText('Configure Proxmox connection')).toBeInTheDocument()
    expect(shownValues()).toEqual(STATE.values)
    expect(screen.getByTestId('secrets')).toHaveTextContent('proxmox_token_secret')
    expect(screen.queryByText(/pve-secret/)).toBeNull()
    expect(connectionApi.get).toHaveBeenCalledWith('proxmox')
  })

  it('saves the edited values, refreshes the caller and closes', async () => {
    const { onApplied } = setup()
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'change host' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save connection' }))

    await waitFor(() => {
      expect(connectionApi.save).toHaveBeenCalledWith('proxmox', {
        ...STATE.values,
        proxmox_host: 'pve2.local',
      })
    })
    await waitFor(() => expect(onApplied).toHaveBeenCalledTimes(1))
    expect(toast.success).toHaveBeenCalledWith('Proxmox connection saved')
  })

  it('keeps the dialog open and explains a stable error code', async () => {
    vi.mocked(connectionApi.save).mockRejectedValueOnce({
      response: { data: { detail: 'credentials_required' } },
    })
    const { onApplied } = setup()
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Save connection' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A credential is required for the new target.',
    )
    expect(screen.getByTestId('values')).toBeInTheDocument()
    expect(onApplied).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('never shows an unknown server detail', async () => {
    vi.mocked(connectionApi.save).mockRejectedValueOnce({
      response: { data: { detail: 'token=supersecret' } },
    })
    setup()
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Save connection' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The connection request failed.')
    expect(screen.queryByText(/supersecret/)).toBeNull()
  })

  it('cancels without saving and starts fresh on the next open', async () => {
    setup()
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'change host' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(connectionApi.save).not.toHaveBeenCalled()

    await open()
    expect(connectionApi.get).toHaveBeenCalledTimes(2)
    expect(shownValues().proxmox_host).toBe('pve.local')
  })

  it('asks before deleting a connection, then stops its auto-sync', async () => {
    vi.mocked(connectionApi.get).mockResolvedValue({ ...STATE, configured: true })
    const { onApplied } = setup(true)
    await open(true)
    fireEvent.click(screen.getByRole('button', { name: 'Delete connection' }))

    expect(connectionApi.clear).not.toHaveBeenCalled()
    expect(screen.getByText(/Auto-sync for this source stops/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Delete connection' }))
    await waitFor(() => expect(connectionApi.clear).toHaveBeenCalledWith('proxmox', false))
    await waitFor(() => expect(onApplied).toHaveBeenCalledTimes(1))
    expect(toast.success).toHaveBeenCalledWith('Proxmox connection deleted; auto-sync stopped')
  })

  it('asks before restoring the deployment defaults', async () => {
    vi.mocked(connectionApi.get).mockResolvedValue({
      ...STATE,
      configured: true,
      overridden: true,
    })
    const { onApplied } = setup(true)
    await open(true)

    fireEvent.click(screen.getByRole('button', { name: 'Restore default' }))
    expect(connectionApi.clear).not.toHaveBeenCalled()
    expect(screen.getByText(/Saved overrides are removed/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Restore default' }))
    await waitFor(() => expect(connectionApi.clear).toHaveBeenCalledWith('proxmox', true))
    await waitFor(() => expect(onApplied).toHaveBeenCalledTimes(1))
    expect(toast.success).toHaveBeenCalledWith('Proxmox connection restored to deployment defaults')
  })

  it('shows why loading failed and retries', async () => {
    vi.mocked(connectionApi.get).mockRejectedValueOnce({
      response: { data: { detail: 'unknown_provider' } },
    })
    setup()
    fireEvent.click(trigger())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This connection type is not supported by the server.',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByTestId('values')
    expect(connectionApi.get).toHaveBeenCalledTimes(2)
  })

  it('ignores a load that lands after closing', async () => {
    let resolveFirst!: (value: ConnectionState) => void
    vi.mocked(connectionApi.get).mockReturnValueOnce(
      new Promise<ConnectionState>((resolve) => { resolveFirst = resolve }),
    )
    setup()
    fireEvent.click(trigger())
    await screen.findByText('Loading connection…')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    resolveFirst({ ...STATE, values: { proxmox_host: 'stale.local' } })
    await open()
    expect(shownValues().proxmox_host).toBe('pve.local')
    expect(connectionApi.get).toHaveBeenCalledTimes(2)
  })
})
