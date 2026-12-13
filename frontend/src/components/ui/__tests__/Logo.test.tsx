import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Logo } from '../Logo'

describe('Logo', () => {
  it('renders the Homelable-m mark (M stroke joining four network nodes), not a placeholder icon', () => {
    render(<Logo />)
    const svg = screen.getByTestId('logo-mark')
    // Original M-shaped network, shared with public/favicon.svg.
    expect(screen.getByTestId('logo-m').getAttribute('d'))
      .toBe('M14 48 L24 20 L32 35 L40 20 L50 48')
    // Four network nodes, a connector ring, and the two background circles.
    expect(svg.querySelectorAll('circle[data-node]').length).toBe(4)
    expect(svg.querySelectorAll('circle').length).toBe(7)
  })

  it('renders the Homelable-m wordmark with the two-tone brand treatment', () => {
    render(<Logo showText />)
    expect(screen.getByTestId('logo-wordmark')).toHaveTextContent('Homelable-m')
    expect(screen.getByText('Homelable').style.color).toBe('var(--foreground, #e6edf3)')
    expect(screen.getByText('-m').style.color).toBe('var(--primary, #00d4ff)')
  })

  it('hides the wordmark when showText is false', () => {
    render(<Logo showText={false} />)
    expect(screen.queryByTestId('logo-wordmark')).toBeNull()
    expect(screen.getByTestId('logo-mark')).toBeInTheDocument()
  })

  it('scales the svg to the requested size', () => {
    render(<Logo size={64} />)
    const svg = screen.getByTestId('logo-mark')
    expect(svg.getAttribute('width')).toBe('64')
    expect(svg.getAttribute('height')).toBe('64')
  })

  it('generates unique gradient ids per instance — two logos can coexist', () => {
    // Sidebar and Toolbar both render a Logo at the same time; duplicate SVG
    // defs ids would make one instance reference the other's gradient.
    render(<><Logo /><Logo /></>)
    const [first, second] = screen.getAllByTestId('logo-mark')
    const idOf = (svg: HTMLElement) => svg.querySelector('radialGradient')!.getAttribute('id')
    expect(idOf(first)).not.toBe(idOf(second))

    // Each instance must point at its own gradient
    const gradientRef = (svg: HTMLElement) =>
      svg.querySelectorAll('circle')[1].getAttribute('fill')
    expect(gradientRef(first)).toBe(`url(#${idOf(first)!})`)
    expect(gradientRef(second)).toBe(`url(#${idOf(second)!})`)
  })

  it('marks the svg aria-hidden — the adjacent wordmark carries the name', () => {
    render(<Logo />)
    expect(screen.getByTestId('logo-mark')).toHaveAttribute('aria-hidden', 'true')
  })

  it('forwards className to the wrapper', () => {
    const { container } = render(<Logo className="my-class" />)
    expect(container.firstElementChild).toHaveClass('my-class')
  })
})
