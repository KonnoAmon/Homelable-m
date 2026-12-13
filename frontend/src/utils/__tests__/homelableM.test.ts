import { describe, expect, it } from 'vitest'
import sample from '@/data/homelable-m.yaml?raw'
import { parseYamlToCanvas } from '../importYaml'
import { exportCanvasToYaml } from '../exportYaml'
import { createDesign, ensureSeed, loadCanvas, saveCanvas } from '../standaloneStorage'
import { getVisibleNodeIds, rewireEdgesForCollapse } from '../collapseFilter'

describe('Homelable-m offline inventory', () => {
  it('lays out the sample with real Dagre and preserves physical links and deployment facts', () => {
    const { nodes, edges } = parseYamlToCanvas(sample, [], [])
    const host = nodes.find((n) => n.data.type === 'docker_host')!
    const children = nodes.filter((n) => n.parentId === host.id)
    expect(host.data).toMatchObject({ container_mode: true, os: 'Ubuntu 24.04 LTS' })
    expect(children).toHaveLength(3)
    expect(new Set(children.map((n) => n.position.x)).size).toBe(3)
    for (const child of children) {
      expect(child.position.y).toBeGreaterThan(60)
      expect(child.position.x + child.width!).toBeLessThan(host.width!)
    }
    const links = rewireEdgesForCollapse(edges, nodes, getVisibleNodeIds(nodes))
    expect(links).toHaveLength(4)
    expect(edges).toHaveLength(7)
    const roundTrip = parseYamlToCanvas(exportCanvasToYaml(nodes, edges), [], [])
    expect(roundTrip.nodes.filter((n) => n.parentId)).toHaveLength(3)
    expect(roundTrip.edges).toHaveLength(7)
  })

  it('seeds only the first design and respects a deliberately cleared canvas', () => {
    const seed = () => parseYamlToCanvas(sample, [], [])
    const [first] = ensureSeed(seed)
    expect(loadCanvas(first.id)?.nodes).toHaveLength(8)
    saveCanvas(first.id, { nodes: [], edges: [] })
    const other = createDesign('Blank')
    ensureSeed(seed)
    expect(loadCanvas(first.id)?.nodes).toEqual([])
    expect(loadCanvas(other.id)).toBeNull()
  })

  it('appends a container after a saved manual move without shifting existing cards', () => {
    const { nodes, edges } = parseYamlToCanvas(sample, [], [])
    const host = nodes.find((n) => n.data.type === 'docker_host')!
    host.position = { x: -300, y: 480 }
    const child = nodes.find((n) => n.parentId === host.id)!
    child.position = { x: 12, y: 151 }
    saveCanvas('demo', { nodes, edges })
    const saved = loadCanvas('demo')!
    const merged = parseYamlToCanvas(`
- nodeType: docker_container
  label: 新服务
  parent: { label: 应用服务器, linkType: virtual }
`, saved.nodes, saved.edges)
    expect(merged.nodes.find((n) => n.id === host.id)?.position).toEqual(host.position)
    expect(merged.nodes.find((n) => n.id === child.id)?.position).toEqual(child.position)
    const added = merged.nodes.find((n) => n.data.label === '新服务')!
    expect(added.parentId).toBe(host.id)
    expect(added.position.y).toBeGreaterThan(child.position.y + 90)
    expect(parseYamlToCanvas(sample, merged.nodes, merged.edges).imported).toBe(0)
  })
})
