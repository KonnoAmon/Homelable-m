import { api } from '@/api/client'
import {
  parseContainerManifest,
  type ContainerManifest,
} from '@/utils/containerManifest'
import sample from '@/data/containers.example.json?raw'

/**
 * Self-hosted builds read the administrator-configured Docker sources through
 * the backend. The local `dev:demo` build has no backend, so it offers one
 * clearly-marked simulated source backed by the fictional sample file. An
 * ordinary standalone build (the upstream demo) has no source at all.
 */
const STANDALONE = import.meta.env.VITE_STANDALONE === 'true'
const LOCAL_DEMO = STANDALONE && import.meta.env.MODE === 'homelable-m'

export const dockerSourcesAvailable = !STANDALONE || LOCAL_DEMO
export const dockerSourcesDemo = LOCAL_DEMO

const DEMO_SOURCE = 'demo'

/**
 * A proxy that accepts the connection but never answers must not block the
 * caller forever. Both requests give a slow source one reasonable chance.
 */
const REQUEST_TIMEOUT_MS = 25_000

/** Source keys are opaque configuration names; the URL never reaches the UI. */
export async function listDockerSources(signal?: AbortSignal): Promise<string[]> {
  if (dockerSourcesDemo) return [DEMO_SOURCE]
  if (!dockerSourcesAvailable) return []
  const res = await api.get<{ sources: string[] }>('/docker/sources', {
    signal,
    timeout: REQUEST_TIMEOUT_MS,
  })
  return res.data.sources
}

/**
 * The response must still belong to the requested source. A proxy that serves
 * another host's manifest is a conflict, not this host's data.
 */
function assertSource(manifest: ContainerManifest, source: string): ContainerManifest {
  if (manifest.source !== source) {
    throw new Error('Docker manifest source does not match the request')
  }
  return manifest
}

export async function fetchDockerManifest(
  source: string,
  signal?: AbortSignal,
): Promise<ContainerManifest> {
  if (dockerSourcesDemo) {
    // Explicitly local, fictional data. It is never treated as a verified
    // remote source and never talks to the network.
    if (source !== DEMO_SOURCE) throw new Error('Unknown demo source')
    return assertSource(parseContainerManifest(sample), source)
  }

  if (!dockerSourcesAvailable) throw new Error('Docker sources are unavailable')

  const res = await api.get(`/docker/sources/${encodeURIComponent(source)}/manifest`, {
    signal,
    timeout: REQUEST_TIMEOUT_MS,
  })
  // Re-validate the backend's whitelisted output through the same parser as a
  // pasted file, so unknown fields or malformed rows are rejected here too.
  return assertSource(parseContainerManifest(JSON.stringify(res.data)), source)
}
