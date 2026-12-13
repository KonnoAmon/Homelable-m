/**
 * Offline container manifests.
 *
 * The file is a deliberately small, redacted view of a Docker host: identity,
 * labels, image, runtime state, ports and optional Compose attribution. It is
 * not a Docker inspect document, so environment variables, mounts and secrets
 * are rejected as unknown fields rather than ignored.
 */

export interface ManifestItem {
  id: string
  name: string
  image: string
  state: string
  ports: string[]
  composeProject?: string
  composeService?: string
}

export interface ContainerManifest {
  source: string
  containers: ManifestItem[]
}

export type ManifestErrorCode = 'json' | 'shape' | 'fields' | 'item'

const ERROR_MESSAGES: Record<ManifestErrorCode, string> = {
  json: 'Invalid container manifest JSON.',
  shape: 'Invalid container manifest structure.',
  fields: 'Unknown field in container manifest.',
  item: 'Invalid container manifest entry.',
}

/**
 * A parse failure safe to surface through the UI: it carries a stable code and
 * an optional 1-based row, never the input text or a parser message.
 */
export class ManifestError extends Error {
  readonly code: ManifestErrorCode
  readonly row?: number

  constructor(code: ManifestErrorCode, row?: number) {
    super(ERROR_MESSAGES[code])
    this.name = 'ManifestError'
    this.code = code
    this.row = row
  }
}

const MANIFEST_FIELDS = new Set(['source', 'containers'])
const ITEM_FIELDS = new Set([
  'id',
  'name',
  'image',
  'state',
  'ports',
  'composeProject',
  'composeService',
])
const REQUIRED_STRINGS = ['id', 'name', 'image', 'state'] as const

type UnknownRecord = Record<string, unknown>

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasUnknownField(record: UnknownRecord, allowed: Set<string>): boolean {
  return Object.keys(record).some((key) => !allowed.has(key))
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

/** `undefined` means omitted, `null` means invalid. Empty arrays normalize to []. */
function readPorts(value: unknown): string[] | null {
  if (value === undefined) return []
  if (!Array.isArray(value)) return null
  const ports: string[] = []
  for (const port of value) {
    if (!isNonEmptyString(port) || port.includes(',')) return null
    ports.push(port.trim())
  }
  return ports
}

/** `undefined` means omitted, `null` means invalid. */
function readComposeField(value: unknown): string | undefined | null {
  if (value === undefined) return undefined
  return isNonEmptyString(value) ? value.trim() : null
}

function parseItem(raw: unknown, row: number): ManifestItem {
  if (!isRecord(raw)) throw new ManifestError('shape', row)
  if (hasUnknownField(raw, ITEM_FIELDS)) throw new ManifestError('fields', row)

  for (const field of REQUIRED_STRINGS) {
    if (!isNonEmptyString(raw[field])) throw new ManifestError('item', row)
  }

  const ports = readPorts(raw.ports)
  if (ports === null) throw new ManifestError('item', row)

  const composeProject = readComposeField(raw.composeProject)
  const composeService = readComposeField(raw.composeService)
  if (composeProject === null || composeService === null) {
    throw new ManifestError('item', row)
  }

  const item: ManifestItem = {
    id: (raw.id as string).trim(),
    name: (raw.name as string).trim(),
    image: (raw.image as string).trim(),
    state: (raw.state as string).trim(),
    ports,
  }
  if (composeProject !== undefined) item.composeProject = composeProject
  if (composeService !== undefined) item.composeService = composeService
  return item
}

/**
 * Parse a redacted container manifest. Errors never include input text, so the
 * caller can map `code` / `row` to a localized message without leaking content.
 */
export function parseContainerManifest(text: string): ContainerManifest {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new ManifestError('json')
  }

  if (!isRecord(raw) || !isNonEmptyString(raw.source) || !Array.isArray(raw.containers)) {
    throw new ManifestError('shape')
  }
  if (hasUnknownField(raw, MANIFEST_FIELDS)) throw new ManifestError('fields')

  const containers = raw.containers.map((item, index) => parseItem(item, index + 1))
  return { source: (raw.source as string).trim(), containers }
}
