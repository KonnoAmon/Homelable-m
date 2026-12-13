import { describe, expect, it } from 'vitest'
import {
  ManifestError,
  parseContainerManifest,
  type ManifestErrorCode,
} from '@/utils/containerManifest'
import sampleText from '@/data/containers.example.json?raw'

function parseFailure(text: string): ManifestError {
  try {
    parseContainerManifest(text)
  } catch (error) {
    expect(error).toBeInstanceOf(ManifestError)
    return error as ManifestError
  }
  throw new Error('Expected parseContainerManifest to throw')
}

function expectFailure(text: string, code: ManifestErrorCode, row?: number) {
  const error = parseFailure(text)
  expect(error.code).toBe(code)
  expect(error.row).toBe(row)
}

const item = {
  id: 'a1',
  name: 'web',
  image: 'nginx:alpine',
  state: 'running',
  ports: ['8080:80/tcp'],
  composeProject: 'lab',
  composeService: 'web',
}

describe('parseContainerManifest', () => {
  it('parses a complete container and keeps field values unchanged', () => {
    const manifest = parseContainerManifest(JSON.stringify({ source: 'demo', containers: [item] }))
    expect(manifest).toEqual({ source: 'demo', containers: [item] })
  })

  it('normalizes surrounding whitespace in every field', () => {
    const padded = {
      ...item,
      id: ' a1 ',
      name: '\tweb ',
      image: ' nginx:alpine\n',
      state: ' running ',
      ports: [' 8080:80/tcp ', '443:443/tcp'],
      composeProject: ' lab',
      composeService: 'web ',
    }
    const manifest = parseContainerManifest(
      JSON.stringify({ source: ' demo ', containers: [padded] }),
    )
    expect(manifest).toEqual({
      source: 'demo',
      containers: [{ ...item, ports: ['8080:80/tcp', '443:443/tcp'] }],
    })
  })

  it('normalizes omitted and empty ports to an empty array', () => {
    const withoutPorts = { id: 'a1', name: 'web', image: 'nginx', state: 'running' }
    const withEmptyPorts = { ...withoutPorts, ports: [] }
    expect(
      parseContainerManifest(JSON.stringify({ source: 'demo', containers: [withoutPorts, withEmptyPorts] }))
        .containers.map((entry) => entry.ports),
    ).toEqual([[], []])
  })

  it('accepts an empty container list', () => {
    expect(parseContainerManifest('{"source":"demo","containers":[]}')).toEqual({
      source: 'demo',
      containers: [],
    })
  })

  it('rejects invalid JSON without exposing its content', () => {
    const error = parseFailure('{"source":"demo","containers":[')
    expect(error.code).toBe('json')
    expect(error.row).toBeUndefined()
    expect(error.message).not.toContain('demo')
  })

  it('rejects an invalid top-level shape', () => {
    expectFailure('[]', 'shape')
    expectFailure('{"source":"demo","containers":{}}', 'shape')
    expectFailure('{"source":"","containers":[]}', 'shape')
  })

  it('rejects unknown fields at the document and row level', () => {
    expectFailure(JSON.stringify({ source: 'demo', containers: [], env: 'SECRET=1' }), 'fields')
    expectFailure(
      JSON.stringify({ source: 'demo', containers: [{ ...item, env: 'SECRET=1' }] }),
      'fields',
      1,
    )
  })

  it('rejects missing or blank required strings', () => {
    expectFailure(JSON.stringify({ source: 'demo', containers: [{ ...item, id: ' ' }] }), 'item', 1)
    expectFailure(
      JSON.stringify({ source: 'demo', containers: [{ ...item, name: undefined }] }),
      'item',
      1,
    )
  })

  it('rejects malformed ports', () => {
    expectFailure(
      JSON.stringify({ source: 'demo', containers: [{ ...item, ports: '8080:80/tcp' }] }),
      'item',
      1,
    )
    expectFailure(
      JSON.stringify({ source: 'demo', containers: [{ ...item, ports: ['8080:80/tcp', ' '] }] }),
      'item',
      1,
    )
    expectFailure(
      JSON.stringify({ source: 'demo', containers: [{ ...item, ports: ['8080:80/tcp,443:443/tcp'] }] }),
      'item',
      1,
    )
  })

  it('rejects invalid optional Compose values', () => {
    expectFailure(
      JSON.stringify({ source: 'demo', containers: [{ ...item, composeProject: '' }] }),
      'item',
      1,
    )
    expectFailure(
      JSON.stringify({ source: 'demo', containers: [{ ...item, composeService: 3 }] }),
      'item',
      1,
    )
  })

  it('reports the 1-based row of an invalid entry', () => {
    expectFailure(
      JSON.stringify({ source: 'demo', containers: [item, { ...item, id: 'b2', state: null }] }),
      'item',
      2,
    )
  })

  it('does not echo rejected content in the error', () => {
    const error = parseFailure(
      JSON.stringify({ source: 'demo', containers: [{ ...item, token: 'super-secret' }] }),
    )
    expect(error.message).not.toContain('super-secret')
  })
})

describe('containers.example.json', () => {
  it('is a valid manifest with two new, fully described containers', () => {
    const manifest = parseContainerManifest(sampleText)
    expect(manifest.source).toBeTruthy()
    expect(manifest.containers).toHaveLength(2)

    const existingLabels = ['Web 入口', '业务数据库', '缓存']
    for (const entry of manifest.containers) {
      expect(existingLabels).not.toContain(entry.name)
      expect(entry.ports.length).toBeGreaterThan(0)
      expect(entry.composeProject).toBeTruthy()
      expect(entry.composeService).toBeTruthy()
    }
    expect(new Set(manifest.containers.map((entry) => entry.state)).size).toBe(2)
  })
})
