/**
 * Device-environment editor for the detail panel.
 *
 * A node draws one device from the shared inventory: OS, CPU, RAM, disk,
 * runtime and deployment purpose. Purpose and runtime are editable device
 * facts kept as hidden reserved properties; the six display fields are a
 * per-node choice stored on this node's `custom_colors`, so the same device
 * can show different lines on another canvas without changing the device.
 *
 * The component is controlled: it receives the node data and reports edits up
 * so the panel can persist them through the canvas store.
 */
import { useRef } from 'react'
import { X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { useLocale } from '@/lib/locale'
import { environmentMessages } from '@/i18n/environment'
import { environmentPanelMessages } from '@/i18n/environmentPanel'
import {
  environmentFields,
  environmentValue,
  selectedEnvironmentFields,
  setEnvironmentValue,
} from '@/utils/deviceEnvironment'
import type { EnvironmentField, NodeData } from '@/types'

type EditableEnvironmentField = 'purpose' | 'runtime'

interface DeviceEnvironmentProps {
  data: NodeData
  /** One history snapshot per edit gesture, so typing is a single undo step. */
  onSnapshot: () => void
  /** Applies a partial data patch through the canvas store. */
  onUpdate: (patch: Partial<NodeData>) => void
}

export function DeviceEnvironment({ data, onSnapshot, onUpdate }: DeviceEnvironmentProps) {
  const locale = useLocale()
  const m = environmentPanelMessages[locale]
  const labels = environmentMessages[locale].fields
  const selected = selectedEnvironmentFields(data)

  // Reset on every focus: the first change of that focus session snapshots
  // history, later keystrokes in the same session do not.
  const snappedRef = useRef(false)
  const beginEdit = () => { snappedRef.current = false }
  const snapshotForTyping = () => {
    if (snappedRef.current) return
    onSnapshot()
    snappedRef.current = true
  }

  const changeValue = (field: EditableEnvironmentField, value: string) => {
    if (environmentValue(data, field) === value) return
    snapshotForTyping()
    onUpdate({ properties: setEnvironmentValue(data, field, value) })
  }

  const clearValue = (field: EditableEnvironmentField) => {
    if (!environmentValue(data, field)) return
    onSnapshot()
    snappedRef.current = true
    onUpdate({ properties: setEnvironmentValue(data, field, '') })
  }

  // Visibility is per node, so only this node's custom_colors is rewritten.
  // Keep the six fields in their canonical order and leave any other canvas
  // styling untouched.
  const toggleField = (field: EnvironmentField) => {
    const next = new Set(selected)
    if (next.has(field)) next.delete(field)
    else next.add(field)
    onSnapshot()
    onUpdate({
      custom_colors: {
        ...data.custom_colors,
        environment_fields: environmentFields.filter((f) => next.has(f)),
      },
    })
  }

  return (
    <div className="px-4 py-3 border-t border-border">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-muted-foreground">{m.title}</span>
      </div>
      <p className="mt-1 text-[10px] leading-snug text-muted-foreground/70">{m.sharedHint}</p>

      <div className="mt-2 flex flex-col gap-1.5">
        {(['purpose', 'runtime'] as const).map((field) => {
          const value = environmentValue(data, field)
          return (
            <div key={field} className="flex items-center gap-1.5">
              <label
                htmlFor={`env-${field}`}
                title={labels[field]}
                className="w-14 shrink-0 truncate text-[10px] text-muted-foreground"
              >
                {labels[field]}
              </label>
              <div className="relative min-w-0 flex-1">
                <Input
                  id={`env-${field}`}
                  value={value}
                  placeholder={field === 'purpose' ? m.purposePlaceholder : m.runtimePlaceholder}
                  onFocus={beginEdit}
                  onChange={(e) => changeValue(field, e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
                  className={`h-7 text-xs md:text-xs ${value ? 'pr-6' : ''}`}
                />
                {value && (
                  <button
                    type="button"
                    aria-label={m.clearValue(labels[field])}
                    title={m.clearValue(labels[field])}
                    onClick={() => clearValue(field)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    <X size={10} />
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <p className="mt-2 text-[10px] leading-snug text-muted-foreground/70">{m.editHint}</p>
      <div className="mt-1.5 flex flex-col gap-0.5">
        {environmentFields.map((field) => {
          const value = environmentValue(data, field)
          const checked = selected.includes(field)
          // Nothing to show and nothing selected yet: leave the choice disabled.
          const disabled = !value && !checked
          return (
            <label
              key={field}
              title={value || undefined}
              className={`flex min-w-0 items-center gap-1.5 text-[10px] ${disabled ? 'opacity-40' : 'cursor-pointer'}`}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={() => toggleField(field)}
                aria-label={m.showField(labels[field])}
                className="h-3 w-3 shrink-0 accent-primary"
              />
              <span className="min-w-0 truncate text-foreground/80">{labels[field]}</span>
              <span
                className={`ml-auto truncate text-right ${value ? 'text-muted-foreground' : 'text-muted-foreground/40'}`}
                title={value || undefined}
              >
                {value || m.emptyValue}
              </span>
            </label>
          )
        })}
      </div>
    </div>
  )
}
