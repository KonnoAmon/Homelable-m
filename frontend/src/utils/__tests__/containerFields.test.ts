import { describe, expect, it } from 'vitest'
import type { NodeData, NodeProperty } from '@/types'
import type { ManifestItem } from '@/utils/containerManifest'
import { readContainerFields, writeContainerFields } from '../containerFields'

const item: ManifestItem = {
  id: 'a1',
  name: 'web',
  image: 'nginx:alpine',
  state: 'running',
  ports: ['8080:80/tcp', '443:443/tcp'],
  composeProject: 'lab',
  composeService: 'web',
}

function node(properties?: NodeProperty[]): NodeData {
  return { label: 'web', type: 'docker_container', status: 'online', properties }
}

function row(
  key: string,
  value: string,
  visible = true,
  icon: string | null = null,
): NodeProperty {
  return { key, value, visible, icon }
}

describe('writeContainerFields', () => {
  it('writes the eight reserved fields with only identity facts visible', () => {
    const written = writeContainerFields(node(), 'demo', item)

    expect(written.map((property) => property.key)).toEqual([
      'hm.docker.source',
      'hm.docker.id',
      'hm.docker.name',
      'hm.docker.image',
      'hm.docker.state',
      'hm.docker.ports',
      'hm.docker.composeProject',
      'hm.docker.composeService',
    ])
    expect(written.every((property) => property.icon === null)).toBe(true)
    expect(
      Object.fromEntries(
        written.map((property): [string, boolean] => [property.key, property.visible]),
      ),
    ).toEqual({
      'hm.docker.source': false,
      'hm.docker.id': false,
      'hm.docker.name': false,
      'hm.docker.image': true,
      'hm.docker.state': true,
      'hm.docker.ports': true,
      'hm.docker.composeProject': false,
      'hm.docker.composeService': false,
    })
    expect(written.find((property) => property.key === 'hm.docker.ports')?.value).toBe(
      '8080:80/tcp, 443:443/tcp',
    )
  })

  it('preserves unrelated rows, order, manual icons and visibility', () => {
    const original: NodeProperty[] = [
      row('Location', 'rack', true, 'MapPin'),
      row('hm.docker.image', 'old', false, 'Box'),
      row('hm.docker.ports', '80/tcp', true, 'Plug'),
      row('hm.docker.source', 'old-source', true, 'Database'),
      row('Notes', 'keep', false),
    ]
    const snapshot = original.map((property) => ({ ...property }))

    const written = writeContainerFields(node(original), 'demo', item)

    expect(original).toEqual(snapshot)
    expect(written.map((property) => property.key)).toEqual([
      'Location',
      'hm.docker.image',
      'hm.docker.ports',
      'hm.docker.source',
      'Notes',
      'hm.docker.id',
      'hm.docker.name',
      'hm.docker.state',
      'hm.docker.composeProject',
      'hm.docker.composeService',
    ])
    expect(written[0]).toBe(original[0])
    expect(written[4]).toBe(original[4])
    expect(written[1]).toMatchObject({
      value: 'nginx:alpine',
      icon: 'Box',
      visible: false,
    })
    expect(written[2]).toMatchObject({
      value: '8080:80/tcp, 443:443/tcp',
      icon: 'Plug',
      visible: true,
    })
    expect(written[3]).toMatchObject({
      value: 'demo',
      icon: 'Database',
      visible: true,
    })
  })

  it('clears missing compose data and empty ports readably', () => {
    const noCompose: ManifestItem = {
      id: 'a1',
      name: 'web',
      image: 'nginx:alpine',
      state: 'running',
      ports: [],
    }
    const written = writeContainerFields(
      node([
        row('hm.docker.composeProject', 'old-project'),
        row('hm.docker.composeService', 'old-service'),
      ]),
      'demo',
      noCompose,
    )

    expect(
      written.find((property) => property.key === 'hm.docker.composeProject')?.value,
    ).toBe('')
    expect(
      written.find((property) => property.key === 'hm.docker.composeService')?.value,
    ).toBe('')
    expect(written.find((property) => property.key === 'hm.docker.ports')?.value).toBe('')
    expect(readContainerFields({ ...node(written) })).toEqual({
      source: 'demo',
      id: 'a1',
      name: 'web',
      image: 'nginx:alpine',
      state: 'running',
      ports: [],
    })
  })
})

describe('readContainerFields', () => {
  it('reads reserved rows and ignores everything else', () => {
    const properties: NodeProperty[] = [
      row('Location', 'rack'),
      row('hm.docker.source', 'demo'),
      row('hm.docker.id', 'a1'),
      row('hm.docker.name', 'web'),
      row('hm.docker.image', 'nginx:alpine'),
      row('hm.docker.state', 'running'),
      row('hm.docker.ports', '8080:80/tcp, 443:443/tcp'),
      row('hm.docker.composeProject', 'lab'),
      row('hm.docker.composeService', 'web'),
    ]

    expect(readContainerFields(node(properties))).toEqual({
      source: 'demo',
      ...item,
    })
  })

  it('returns [] ports and no optional values when rows are absent or empty', () => {
    expect(readContainerFields(node())).toEqual({ ports: [] })
    expect(
      readContainerFields(
        node([
          row('hm.docker.source', ''),
          row('hm.docker.composeProject', '  '),
          row('hm.docker.ports', ''),
        ]),
      ),
    ).toEqual({ ports: [] })
  })

  it('round-trips a manifest item', () => {
    const written = writeContainerFields(node(), 'demo', item)
    expect(readContainerFields({ ...node(), properties: written })).toEqual({
      source: 'demo',
      ...item,
    })
  })
})
