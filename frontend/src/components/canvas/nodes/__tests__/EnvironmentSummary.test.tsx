import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ReactFlowProvider, type Node, type NodeProps } from '@xyflow/react'
import { Server } from 'lucide-react'
import { EnvironmentSummary } from '../EnvironmentSummary'
import { BaseNode } from '../BaseNode'
import { ProxmoxGroupNode } from '../ProxmoxGroupNode'
import { useLocaleStore } from '@/lib/locale'
import { environmentMessages } from '@/i18n/environment'
import type { EnvironmentField, NodeData } from '@/types'

function makeData(overrides: Partial<NodeData> = {}): NodeData {
  return {
    label: 'srv-01',
    type: 'server',
    status: 'online',
    services: [],
    ...overrides,
  }
}

function renderBase(data: NodeData) {
  const props = {
    id: 'n1',
    data,
    selected: false,
    type: data.type,
    zIndex: 0,
    isConnectable: true,
    dragging: false,
    positionAbsoluteX: 0,
    positionAbsoluteY: 0,
  } as unknown as React.ComponentProps<typeof BaseNode>
  return render(
    <ReactFlowProvider>
      <BaseNode {...props} icon={Server} />
    </ReactFlowProvider>,
  )
}

function renderProxmox(data: NodeData) {
  const props = {
    id: 'p1',
    data,
    selected: false,
    type: 'proxmox',
    zIndex: 0,
    isConnectable: true,
    dragging: false,
    positionAbsoluteX: 0,
    positionAbsoluteY: 0,
    width: 300,
    height: 200,
  } as unknown as NodeProps<Node<NodeData>>
  return render(
    <ReactFlowProvider>
      <ProxmoxGroupNode {...props} />
    </ReactFlowProvider>,
  )
}

beforeEach(() => {
  useLocaleStore.setState({ locale: 'en' })
})

describe('EnvironmentSummary', () => {
  it('renders selected facts in one localised summary with the full value in its title', () => {
    const data = makeData({
      os: 'Debian 12',
      ram_gb: 32,
      custom_colors: { environment_fields: ['os', 'ram'] },
    })
    render(<EnvironmentSummary data={data} color="#8b949e" />)

    const summary = screen.getByTestId('environment-summary')
    expect(summary.getAttribute('title')).toBe(
      `${environmentMessages.en.title}: ${environmentMessages.en.fields.os}: Debian 12 · ` +
      `${environmentMessages.en.fields.ram}: 32 GB`,
    )
    expect(summary.textContent).toContain('Debian 12')
    expect(summary.textContent).toContain('32 GB')
  })

  it('renders nothing when fields are unset, unselected or have no value', () => {
    const { container, rerender } = render(
      <EnvironmentSummary data={makeData({ os: 'Debian 12' })} color="#8b949e" />,
    )
    expect(container.firstChild).toBeNull()

    rerender(
      <EnvironmentSummary
        data={makeData({ custom_colors: { environment_fields: ['ram'] } })}
        color="#8b949e"
      />,
    )
    expect(container.firstChild).toBeNull()
  })

  it('ignores unknown and duplicate selections', () => {
    const data = makeData({
      os: 'Debian 12',
      custom_colors: { environment_fields: ['os', 'os', 'unknown' as EnvironmentField] },
    })
    render(<EnvironmentSummary data={data} color="#8b949e" />)

    const title = screen.getByTestId('environment-summary').getAttribute('title') ?? ''
    expect(title.match(/OS:/g)).toHaveLength(1)
  })

  it('uses the current locale for its title and field labels', () => {
    useLocaleStore.setState({ locale: 'zh-CN' })
    const data = makeData({
      os: 'Debian 12',
      custom_colors: { environment_fields: ['os'] },
    })
    render(<EnvironmentSummary data={data} color="#8b949e" />)

    const title = screen.getByTestId('environment-summary').getAttribute('title') ?? ''
    expect(title).toBe(`${environmentMessages['zh-CN'].title}: ${environmentMessages['zh-CN'].fields.os}: Debian 12`)
  })
})

describe('node cards — environment rows', () => {
  it('shows the summary on BaseNode but never exposes reserved property keys', () => {
    const data = makeData({
      os: 'Debian 12',
      properties: [
        { key: 'hm.environment.purpose', value: 'Backup', icon: null, visible: true },
      ],
      custom_colors: { environment_fields: ['os', 'purpose'] },
    })
    renderBase(data)

    expect(screen.getByTestId('environment-summary').getAttribute('title')).toContain('Purpose: Backup')
    expect(screen.queryByText('hm.environment.purpose')).toBeNull()
  })

  it('shows the summary in a Proxmox container and keeps reserved properties out of its list', () => {
    const data = makeData({
      type: 'proxmox',
      container_mode: true,
      os: 'Proxmox VE 8',
      properties: [
        { key: 'hm.environment.runtime', value: 'Docker', icon: null, visible: true },
        { key: 'Cluster', value: 'pve', icon: null, visible: true },
      ],
      custom_colors: { environment_fields: ['os', 'runtime'] },
    })
    renderProxmox(data)

    expect(screen.getByTestId('environment-summary').getAttribute('title')).toContain('Runtime: Docker')
    expect(screen.queryByText('hm.environment.runtime')).toBeNull()
    expect(screen.getByText('Cluster')).toBeDefined()
  })

  it('does not repeat hardware already drawn by the legacy fallback', () => {
    const data = makeData({
      os: 'Debian 12',
      cpu_model: 'Xeon E5',
      cpu_count: 8,
      show_hardware: true,
      custom_colors: { environment_fields: ['os', 'cpu'] },
    })
    renderBase(data)

    const summary = screen.getByTestId('environment-summary')
    expect(summary.getAttribute('title')).toContain('Xeon E5')
    expect(screen.getAllByText(/Xeon E5/)).toHaveLength(1)
  })
})
