import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('@/api/client', () => ({ api: { get: apiGet } }))

type DockerSources = typeof import('../dockerSources')

describe('local demo docker sources', () => {
  let sources: DockerSources

  beforeAll(async () => {
    // The demo flag is read at module load, so stub first and re-import.
    vi.stubEnv('VITE_STANDALONE', 'true')
    vi.stubEnv('MODE', 'homelable-m')
    vi.resetModules()
    sources = await import('../dockerSources')
  })

  afterAll(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('lists both simulated sources in the local demo build', async () => {
    expect(sources.dockerSourcesDemo).toBe(true)
    await expect(sources.listDockerSources()).resolves.toEqual(['demo', 'demo-edge'])
    expect(apiGet).not.toHaveBeenCalled()
  })

  it('loads both demo manifests without any network request', async () => {
    const demo = await sources.fetchDockerManifest('demo')
    const edge = await sources.fetchDockerManifest('demo-edge')

    expect(demo.source).toBe('demo')
    expect(demo.containers.map((item) => item.name)).toEqual(['监控面板', '日志归档'])
    expect(edge.source).toBe('demo-edge')
    expect(edge.containers).toHaveLength(2)
    expect(edge.containers.every((item) => !demo.containers.some((other) => other.id === item.id))).toBe(
      true,
    )
    expect(apiGet).not.toHaveBeenCalled()
  })

  it.each(['unknown', 'toString'])('rejects unknown source %s instead of using demo', async (source) => {
    await expect(sources.fetchDockerManifest(source)).rejects.toThrow('Unknown demo source')
    expect(apiGet).not.toHaveBeenCalled()
  })
})
