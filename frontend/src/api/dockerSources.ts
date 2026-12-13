import { api } from '@/api/client'
import {
  parseContainerManifest,
  type ContainerManifest,
} from '@/utils/containerManifest'
import sample from '@/data/containers.example.json?raw'
import edgeSample from '@/data/containers.edge.example.json?raw'

/**
 * Self-hosted builds read the administrator-configured Docker sources through
 * the backend. The local `dev:demo` build has no backend, so it offers two
 * clearly-marked simulated sources backed by fictional sample files. An
 * ordinary standalone build (the upstream demo) has no source at all.
 */
const STANDALONE = import.meta.env.VITE_STANDALONE === 'true'
const LOCAL_DEMO = STANDALONE && import.meta.env.MODE === 'homelable-m'

export const dockerSourcesAvailable = !STANDALONE || LOCAL_DEMO
export const dockerSourcesDemo = LOCAL_DEMO

/** Explicit allow-list: an unknown key is rejected, never remapped to `demo`. */
const DEMO_MANIFESTS = new Map<string, string>([
  ['demo', sample],
  ['demo-edge', edgeSample],
])

/**
 * A proxy that accepts the connection but never answers must not block the
 * caller forever. Both requests give a slow source one reasonable chance.
 */
const REQUEST_TIMEOUT_MS = 25_000

/** Source keys are opaque configuration names; the URL never reaches the UI. */
export async function listDockerSources(signal?: AbortSignal): Promise<string[]> {
  if (dockerSourcesDemo) return [...DEMO_MANIFESTS.keys()]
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
    const manifestText = DEMO_MANIFESTS.get(source)
    if (manifestText === undefined) throw new Error('Unknown demo source')
    return assertSource(parseContainerManifest(manifestText), source)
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
