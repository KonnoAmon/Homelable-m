import type { EnvironmentField, NodeData, NodeProperty } from '@/types'

/** Display order of the environment summary, also the accepted field set. */
export const environmentFields: readonly EnvironmentField[] = [
  'os',
  'cpu',
  'ram',
  'disk',
  'runtime',
  'purpose',
]

/**
 * Purpose and runtime are device facts, but they have no dedicated NodeData
 * field. They live in `properties` as hidden reserved entries so every canvas
 * showing the device reads the same value while its property list keeps them
 * out of view.
 */
const ENVIRONMENT_PROPERTY_KEYS: Record<'runtime' | 'purpose', string> = {
  runtime: 'hm.environment.runtime',
  purpose: 'hm.environment.purpose',
}

const ENVIRONMENT_FIELD_SET = new Set<string>(environmentFields)

function text(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return ''
  return value
}

function reservedValue(data: NodeData, field: 'runtime' | 'purpose'): string {
  const key = ENVIRONMENT_PROPERTY_KEYS[field]
  const match = data.properties?.find((property) => property.key === key && property.value.trim())
  return match?.value ?? ''
}

/**
 * The fact behind one environment field, in a locale-neutral form.
 *
 * CPU joins the model and core count with a middle dot (`8C` is cores, not a
 * localised unit), and storage always keeps the GB unit the YAML/inventory use.
 * An absent or blank fact returns `''` so callers can leave it out.
 */
export function environmentValue(data: NodeData, field: EnvironmentField): string {
  switch (field) {
    case 'os':
      return text(data.os)
    case 'cpu': {
      const model = text(data.cpu_model)
      const cores = typeof data.cpu_count === 'number'
        && Number.isFinite(data.cpu_count)
        && data.cpu_count > 0
        ? data.cpu_count
        : null
      if (model && cores !== null) return `${model} · ${cores}C`
      if (model) return model
      return cores !== null ? `${cores}C` : ''
    }
    case 'ram':
      return typeof data.ram_gb === 'number' && Number.isFinite(data.ram_gb) && data.ram_gb > 0
        ? `${data.ram_gb} GB`
        : ''
    case 'disk':
      return typeof data.disk_gb === 'number' && Number.isFinite(data.disk_gb) && data.disk_gb > 0
        ? `${data.disk_gb} GB`
        : ''
    case 'runtime':
    case 'purpose':
      return text(reservedValue(data, field))
  }
  return ''
}

/** Whether a property key is one of the two hidden environment facts. */
export function isEnvironmentProperty(key: string): boolean {
  return key === ENVIRONMENT_PROPERTY_KEYS.runtime || key === ENVIRONMENT_PROPERTY_KEYS.purpose
}

/**
 * Write the deployment purpose or runtime as a hidden property.
 *
 * Returns a new list: existing entries keep their position and icon, only the
 * matching reserved entry changes. A blank value removes that entry, and an
 * absent one appends the reserved entry at the end. Other properties are
 * copied untouched.
 */
export function setEnvironmentValue(
  data: NodeData,
  field: 'runtime' | 'purpose',
  value: string,
): NodeProperty[] {
  const key = ENVIRONMENT_PROPERTY_KEYS[field]
  const properties = data.properties ?? []
  const empty = !value.trim()
  if (empty) return properties.filter((property) => property.key !== key)

  let found = false
  const next = properties.map((property) => {
    if (property.key !== key) return property
    found = true
    return { ...property, value, visible: false }
  })
  if (!found) next.push({ key, value, icon: null, visible: false })
  return next
}

/**
 * The fields this node should draw, in the fixed summary order.
 *
 * Only known fields with a non-blank value survive. Duplicates collapse, and
 * an unset or malformed selection keeps the summary hidden.
 */
export function selectedEnvironmentFields(data: NodeData): EnvironmentField[] {
  const selected = data.custom_colors?.environment_fields
  if (!Array.isArray(selected)) return []
  return environmentFields.filter((field) => selected.includes(field) && environmentValue(data, field) !== '')
}

/** Runtime membership check for import sanitising, without accepting aliases. */
export function isEnvironmentField(value: unknown): value is EnvironmentField {
  return typeof value === 'string' && ENVIRONMENT_FIELD_SET.has(value)
}
