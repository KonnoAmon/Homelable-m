import type { NodeData, NodeProperty } from '@/types'
import type { ManifestItem } from './containerManifest'

/**
 * Docker container identity lives on the node's existing properties under
 * stable, reserved keys. The prefix keeps these rows apart from user-edited
 * properties and gives imports a durable way to recognise the same workload.
 */
const PREFIX = 'hm.docker.'

type ContainerField =
  | 'source'
  | 'id'
  | 'name'
  | 'image'
  | 'state'
  | 'ports'
  | 'composeProject'
  | 'composeService'

/** Source first, then the fields that identify the workload. */
const FIELD_ORDER: ContainerField[] = [
  'source',
  'id',
  'name',
  'image',
  'state',
  'ports',
  'composeProject',
  'composeService',
]

/** Only the facts worth putting on the canvas card start visible. */
const DEFAULT_VISIBLE: Record<ContainerField, boolean> = {
  source: false,
  id: false,
  name: false,
  image: true,
  state: true,
  ports: true,
  composeProject: false,
  composeService: false,
}

const propertyKey = (field: ContainerField): string => `${PREFIX}${field}`

const KEY_TO_FIELD = new Map<string, ContainerField>(
  FIELD_ORDER.map((field): [string, ContainerField] => [propertyKey(field), field]),
)

const fieldOf = (key: string): ContainerField | undefined => KEY_TO_FIELD.get(key)

/** Ports round-trip as one display row, separated exactly by ", ". */
const parsePorts = (value: string): string[] =>
  value
    .split(',')
    .map((port) => port.trim())
    .filter((port) => port.length > 0)

const nonEmpty = (value: string | undefined): string | undefined =>
  value !== undefined && value.trim().length > 0 ? value : undefined

/**
 * Read the managed container fields from a node without changing it.
 * Empty optional values are omitted, and a missing ports row reads as [].
 */
export function readContainerFields(
  data: NodeData,
): Partial<ManifestItem> & { source?: string } {
  const stored = new Map<string, string>()
  for (const property of data.properties ?? []) {
    if (fieldOf(property.key) && !stored.has(property.key)) {
      stored.set(property.key, property.value)
    }
  }

  const read = (field: ContainerField): string | undefined =>
    nonEmpty(stored.get(propertyKey(field)))

  const fields: Partial<ManifestItem> & { source?: string } = {
    ports: parsePorts(stored.get(propertyKey('ports')) ?? ''),
  }

  const source = read('source')
  if (source !== undefined) fields.source = source

  const id = read('id')
  if (id !== undefined) fields.id = id

  const name = read('name')
  if (name !== undefined) fields.name = name

  const image = read('image')
  if (image !== undefined) fields.image = image

  const state = read('state')
  if (state !== undefined) fields.state = state

  const composeProject = read('composeProject')
  if (composeProject !== undefined) fields.composeProject = composeProject

  const composeService = read('composeService')
  if (composeService !== undefined) fields.composeService = composeService

  return fields
}

/**
 * Return a new properties array with only the eight managed rows updated.
 * Other rows, their order, and any icon/visibility set by hand are preserved.
 * Missing compose data clears an old value with an empty string.
 */
export function writeContainerFields(
  data: NodeData,
  source: string,
  item: ManifestItem,
): NodeProperty[] {
  const values: Record<ContainerField, string> = {
    source,
    id: item.id,
    name: item.name,
    image: item.image,
    state: item.state,
    ports: item.ports.join(', '),
    composeProject: item.composeProject ?? '',
    composeService: item.composeService ?? '',
  }

  const next = (data.properties ?? []).map((property) => {
    const field = fieldOf(property.key)
    return field ? { ...property, value: values[field] } : property
  })

  const present = new Set(next.map((property) => property.key))
  for (const field of FIELD_ORDER) {
    const key = propertyKey(field)
    if (present.has(key)) continue
    next.push({
      key,
      value: values[field],
      icon: null,
      visible: DEFAULT_VISIBLE[field],
    })
  }

  return next
}
