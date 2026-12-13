import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { AlertTriangle, FileJson, Loader2, Server, Sparkles, Upload } from 'lucide-react'
import type { Node } from '@xyflow/react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, type Locale } from '@/lib/locale'
import { containerImportMessages } from '@/i18n/containers'
import { containerPropertyValueLabel } from '@/i18n/containerProperties'
import { useCanvasStore } from '@/stores/canvasStore'
import type { NodeData } from '@/types'
import {
  ManifestError,
  parseContainerManifest,
  type ContainerManifest,
  type ManifestItem,
} from '@/utils/containerManifest'
import { previewContainers, type PreviewRow } from '@/utils/containerPreview'
import { readContainerFields } from '@/utils/containerFields'
import { mergeContainers } from '@/utils/mergeContainers'
import { dockerSourceFor, withDockerSource } from '@/utils/dockerBinding'
import { DockerSourcePicker, type DockerSourceStatus } from './DockerSourcePicker'
import { dockerSourcePickerMessages } from '@/i18n/dockerSourcePicker'
import { dockerSourcesAvailable, dockerSourcesDemo, fetchDockerManifest } from '@/api/dockerSources'
import type { DockerSyncControl } from '@/hooks/useDockerSync'
import sample from '@/data/containers.example.json?raw'
import { toast } from 'sonner'

interface ContainerImportModalProps {
  open: boolean
  onClose: () => void
  /** Present only where read-only Docker sources are wired up. */
  sync?: DockerSyncControl
}

type Copy = (typeof containerImportMessages)['en']
type ChangeField = keyof Copy['fields']

interface FieldChange {
  key: ChangeField
  before: string
  after: string
}

const GROUP_ORDER: PreviewRow['kind'][] = ['add', 'update', 'conflict', 'same']

/** Only the badge colour changes; every meaning is also written in words. */
const KIND_STYLES: Record<PreviewRow['kind'], string> = {
  add: 'border-primary/40 bg-primary/10 text-primary',
  update: 'border-foreground/30 bg-foreground/10 text-foreground',
  same: 'border-border bg-secondary text-muted-foreground',
  conflict: 'border-destructive/40 bg-destructive/10 text-destructive',
}

function isDockerHost(node: Node<NodeData>): boolean {
  return (node.data.type ?? node.type) === 'docker_host'
}

function hostName(host: Node<NodeData>): string {
  return host.data.label?.trim() || host.id
}

function hostDetail(host: Node<NodeData>): string {
  return host.data.ip || host.data.hostname || host.id
}

function hostOptionText(host: Node<NodeData>, t: Copy): string {
  return t.hostOption(hostName(host), hostDetail(host))
}

function portsText(ports: string[], empty: string): string {
  return ports.length ? ports.join(', ') : empty
}

function describeManifestError(error: unknown, t: Copy): string {
  if (!(error instanceof ManifestError)) return t.errors.unknown
  const message = t.errors[error.code]
  return typeof error.row === 'number' && error.row > 0
    ? t.errors.row(message, error.row)
    : message
}

/** Show only the managed values that actually differ, old → new. */
function fieldChanges(
  existing: Partial<ManifestItem>,
  item: ManifestItem,
  t: Copy,
): FieldChange[] {
  const changes: FieldChange[] = []
  const push = (key: ChangeField, before: string | undefined, after: string | undefined) => {
    const oldValue = before ?? ''
    const newValue = after ?? ''
    if (oldValue === newValue) return
    changes.push({
      key,
      before: oldValue || t.none,
      after: newValue || t.none,
    })
  }

  push('name', existing.name, item.name)
  push('image', existing.image, item.image)
  push('state', existing.state, item.state)
  push('composeProject', existing.composeProject, item.composeProject)
  push('composeService', existing.composeService, item.composeService)

  const oldPorts = (existing.ports ?? []).join(', ')
  const newPorts = item.ports.join(', ')
  if (oldPorts !== newPorts) {
    changes.push({
      key: 'ports',
      before: oldPorts || t.none,
      after: newPorts || t.none,
    })
  }

  return changes
}

export function ContainerImportModal({ open, onClose, sync }: ContainerImportModalProps) {
  const locale = useLocale()
  const t = containerImportMessages[locale]
  const sourceT = dockerSourcePickerMessages[locale]
  const nodes = useCanvasStore((state) => state.nodes)
  const edges = useCanvasStore((state) => state.edges)
  const applyLayout = useCanvasStore((state) => state.applyLayout)

  const hosts = useMemo(() => nodes.filter(isDockerHost), [nodes])
  const isActiveTarget = (targetHostId: string, targetSource: string) =>
    !!targetSource &&
    !!sync?.sessions.some(
      (session) => session.hostId === targetHostId && session.source === targetSource,
    )
  // The parent mounts this modal only while it is open. A single host can be
  // selected up front; several hosts stay an explicit choice so the import
  // never guesses the target. A remembered binding only preselects the source;
  // it never fetches or starts sync on its own.
  const [hostId, setHostId] = useState(() => (hosts.length === 1 ? hosts[0].id : ''))
  const [text, setText] = useState('')
  const [reading, setReading] = useState(false)
  const [fileError, setFileError] = useState(false)
  const [importing, setImporting] = useState(false)
  // Read-only source mode is separate from the editable JSON. A source is
  // never treated as verified data until the user explicitly fetches it.
  const [source, setSource] = useState(() =>
    hosts.length === 1 ? dockerSourceFor(hosts[0].data) : '',
  )
  const [sourceManifest, setSourceManifest] = useState<ContainerManifest | null>(null)
  const [sourceFetching, setSourceFetching] = useState(false)
  const [sourceError, setSourceError] = useState(false)
  const [rememberChecked, setRememberChecked] = useState(false)
  const [syncChecked, setSyncChecked] = useState(() => {
    if (hosts.length !== 1) return false
    const initialSource = dockerSourceFor(hosts[0].data)
    return !!sync?.sessions.some(
      (session) =>
        session.hostId === hosts[0].id && session.source === initialSource,
    )
  })
  const fileRequest = useRef(0)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const sourceRequest = useRef(0)
  const sourceAbort = useRef<AbortController | null>(null)

  const selectedHost = hosts.find((host) => host.id === hostId)
  const boundSource = selectedHost ? dockerSourceFor(selectedHost.data) : ''
  const sourceMode = dockerSourcesAvailable && !!sync && source !== ''
  const nodeById = useMemo(() => {
    const map = new Map<string, Node<NodeData>>()
    for (const node of nodes) map.set(node.id, node)
    return map
  }, [nodes])

  useEffect(() => {
    return () => {
      // Ignore a FileReader or source response that lands after unmount.
      fileRequest.current += 1
      sourceRequest.current += 1
      sourceAbort.current?.abort()
    }
  }, [])

  const parsed = useMemo<{ manifest: ContainerManifest | null; error: string | null }>(() => {
    if (!text.trim()) return { manifest: null, error: null }
    try {
      return { manifest: parseContainerManifest(text), error: null }
    } catch (error) {
      return { manifest: null, error: describeManifestError(error, t) }
    }
  }, [text, t])

  const activeManifest = sourceMode ? sourceManifest : parsed.manifest

  const preview = useMemo(() => {
    if (!activeManifest || !selectedHost) return []
    return previewContainers(activeManifest, selectedHost.id, nodes)
  }, [activeManifest, selectedHost, nodes])

  const groups = useMemo(() => {
    const next: Record<PreviewRow['kind'], PreviewRow[]> = {
      add: [],
      update: [],
      same: [],
      conflict: [],
    }
    for (const row of preview) next[row.kind].push(row)
    return next
  }, [preview])

  const containerCount = activeManifest?.containers.length ?? 0
  const changes = groups.add.length + groups.update.length
  const conflicts = groups.conflict.length
  let sourceStatus: DockerSourceStatus = 'idle'
  if (sourceError) {
    sourceStatus = 'offline'
  } else if (sourceManifest) {
    if (sourceManifest.containers.length === 0) sourceStatus = 'empty'
    else if (conflicts > 0) sourceStatus = 'conflict'
    else sourceStatus = 'ok'
  }
  const sourceSyncReady = sourceStatus === 'ok' && !!selectedHost && !sourceFetching
  const canConfirm = sourceMode
    ? !!selectedHost &&
      !!sourceManifest &&
      containerCount > 0 &&
      conflicts === 0 &&
      !sourceError &&
      !sourceFetching &&
      !importing &&
      (syncChecked || rememberChecked || changes > 0)
    : !!selectedHost &&
      !!parsed.manifest &&
      containerCount > 0 &&
      changes > 0 &&
      conflicts === 0 &&
      !reading &&
      !fileError &&
      !importing

  const resetSourcePreview = () => {
    // Any in-flight response now belongs to a host or source we left behind.
    sourceRequest.current += 1
    sourceAbort.current?.abort()
    sourceAbort.current = null
    setSourceManifest(null)
    setSourceError(false)
    setSourceFetching(false)
  }

  const handleHostChange = (nextHostId: string) => {
    if (nextHostId === hostId) return
    resetSourcePreview()
    const nextHost = hosts.find((host) => host.id === nextHostId)
    const nextSource = nextHost ? dockerSourceFor(nextHost.data) : ''
    setHostId(nextHostId)
    // Selecting a host only preselects its binding. The user still has to ask
    // for a preview and opt in; no request or sync session starts here.
    setSource(nextSource)
    setRememberChecked(false)
    setSyncChecked(isActiveTarget(nextHostId, nextSource))
  }

  const handleSourceChange = (nextSource: string) => {
    if (nextSource === source) return
    resetSourcePreview()
    setSource(nextSource)
    setRememberChecked(false)
    setSyncChecked(isActiveTarget(hostId, nextSource))
  }

  const handleFetchSource = async () => {
    if (!source) return
    const request = ++sourceRequest.current
    sourceAbort.current?.abort()
    const controller = new AbortController()
    sourceAbort.current = controller
    setSourceFetching(true)
    setSourceError(false)
    setSourceManifest(null)
    setRememberChecked(false)
    // A re-preview keeps a session already running for this host and source.
    // A different host or source still defaults to off until the user opts in.
    setSyncChecked(isActiveTarget(hostId, source))
    try {
      const manifest = await fetchDockerManifest(source, controller.signal)
      if (request !== sourceRequest.current) return
      // A mismatched source tag would let a preview write under the wrong key.
      if (manifest.source !== source) {
        setSourceError(true)
        return
      }
      setSourceManifest(manifest)
    } catch {
      if (request !== sourceRequest.current) return
      setSourceError(true)
    } finally {
      if (request === sourceRequest.current) setSourceFetching(false)
    }
  }

  const cancelPendingRead = () => {
    fileRequest.current += 1
    setReading(false)
  }

  const handleTextChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    cancelPendingRead()
    setFileError(false)
    setText(event.target.value)
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const request = ++fileRequest.current
    setReading(true)
    setFileError(false)

    const reader = new FileReader()
    reader.onload = (loadEvent) => {
      if (request !== fileRequest.current) return
      const content = loadEvent.target?.result
      if (typeof content === 'string') {
        setText(content)
        setFileError(false)
      } else {
        setFileError(true)
      }
      setReading(false)
    }
    reader.onerror = () => {
      if (request !== fileRequest.current) return
      setFileError(true)
      setReading(false)
    }
    reader.readAsText(file)
  }

  const handleLoadSample = () => {
    cancelPendingRead()
    setFileError(false)
    setText(sample)
  }

  const handleConfirm = () => {
    if (!selectedHost || !activeManifest || !canConfirm) return
    setImporting(true)
    try {
      const result = mergeContainers(activeManifest, selectedHost.id, nodes, edges)
      const previousBinding = dockerSourceFor(selectedHost.data)
      const writesBinding =
        sourceMode && rememberChecked && !!sourceManifest && !sourceError
      // The binding and the container merge share one history entry, so one
      // undo reverts both and a no-change preview still writes nothing.
      const nextNodes = writesBinding
        ? withDockerSource(result.nodes, selectedHost.id, source)
        : result.nodes
      const layoutChanged = nextNodes !== nodes || result.edges !== edges
      if (layoutChanged) applyLayout(nextNodes, result.edges)
      if (result.added + result.updated > 0) {
        toast.success(t.imported(result.added, result.updated))
      } else if (writesBinding && previousBinding !== source) {
        toast.success(sourceT.bindingSaved(source))
      }
      if (sourceMode && sourceManifest) {
        const target = { hostId: selectedHost.id, source }
        const activeTarget = sync?.sessions.find(
          (session) => session.hostId === selectedHost.id,
        )
        // Remembering a different source changes the binding the temporary
        // session was started with, so the hook ends that session. A checked
        // confirm then starts again for the new binding instead of skipping.
        const bindingChanged = writesBinding && previousBinding !== source
        if (syncChecked) {
          // Leave an already running matching session untouched.
          if (bindingChanged || !activeTarget || activeTarget.source !== source) {
            sync?.start(target)
          }
        } else if (activeTarget?.source === source) {
          // Only this host is stopped; other hosts keep their own sessions.
          sync?.stop(selectedHost.id)
        }
      }
      onClose()
    } catch {
      toast.error(t.importFailed)
      setImporting(false)
    }
  }

  const handleUnbind = () => {
    if (!selectedHost) return
    const nextNodes = withDockerSource(nodes, selectedHost.id, '')
    if (nextNodes === nodes) return
    // Removing a binding never removes containers. It stops only this host's
    // active target, and the pending canvas change can be undone as one step.
    sync?.stop(selectedHost.id)
    applyLayout(nextNodes, edges)
    setRememberChecked(false)
    setSyncChecked(false)
    toast.success(sourceT.bindingRemoved)
  }

  const previewSection =
    activeManifest && selectedHost ? (
      <section className="space-y-3" aria-label={t.preview}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{t.preview}</span>
          {activeManifest.source && (
            <span>
              {t.source}:{' '}
              <span className="font-mono text-foreground">{activeManifest.source}</span>
            </span>
          )}
          <span>
            {t.summary(
              groups.add.length,
              groups.update.length,
              groups.same.length,
              groups.conflict.length,
            )}
          </span>
        </div>

        {GROUP_ORDER.map((kind) => {
          const rows = groups[kind]
          if (rows.length === 0) return null
          const label = `${t.kinds[kind]} (${rows.length})`
          return (
            <section key={kind} className="space-y-1.5" aria-label={label}>
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-medium text-foreground">{t.kinds[kind]}</h3>
                <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  {rows.length}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {rows.map((row, index) => (
                  <PreviewCard
                    key={`${row.item.id}-${row.reason}-${index}`}
                    row={row}
                    node={row.nodeId ? nodeById.get(row.nodeId) : undefined}
                    t={t}
                    locale={locale}
                  />
                ))}
              </div>
            </section>
          )
        })}

        {conflicts > 0 ? (
          <p className="flex items-start gap-1.5 text-[11px] text-destructive">
            <AlertTriangle size={12} className="mt-0.5 shrink-0" />
            {t.conflictHint}
          </p>
        ) : changes === 0 ? (
          <p className="text-[11px] text-muted-foreground">{t.noChangesHint}</p>
        ) : null}
      </section>
    ) : null

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent
        className="bg-popover border-border max-h-[90vh] flex flex-col overflow-hidden"
        style={{ maxWidth: 'min(960px, calc(100vw - 2rem))' }}
      >
        <DialogHeader>
          <DialogTitle className="text-foreground">{t.title}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto min-h-0 space-y-4 py-1 pr-1">
          <div className="space-y-1.5">
            <Label htmlFor="container-import-host" className="text-xs text-muted-foreground">
              {t.host}
            </Label>
            {hosts.length === 0 ? (
              <div className="flex items-start gap-2 rounded-md border border-border bg-secondary px-3 py-2 text-xs text-muted-foreground">
                <Server size={14} className="mt-0.5 shrink-0" />
                <div>
                  <div className="font-medium text-foreground">{t.hostMissing}</div>
                  <div>{t.hostMissingHint}</div>
                </div>
              </div>
            ) : (
              <select
                id="container-import-host"
                value={selectedHost?.id ?? ''}
                onChange={(event) => handleHostChange(event.target.value)}
                aria-label={t.host}
                className="h-8 w-full rounded-lg border border-border bg-background px-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
              >
                <option value="">{t.hostPlaceholder}</option>
                {hosts.map((host) => (
                  <option key={host.id} value={host.id}>
                    {hostOptionText(host, t)}
                  </option>
                ))}
              </select>
            )}
          </div>

          {sync && dockerSourcesAvailable && (
            <DockerSourcePicker
              source={source}
              onSourceChange={handleSourceChange}
              onFetch={() => void handleFetchSource()}
              fetching={sourceFetching}
              status={sourceStatus}
              containerCount={containerCount}
              conflictCount={conflicts}
              boundSource={boundSource}
              onUnbind={handleUnbind}
              rememberChecked={rememberChecked}
              onRememberCheckedChange={setRememberChecked}
              syncChecked={syncChecked}
              onSyncCheckedChange={setSyncChecked}
              syncReady={sourceSyncReady}
              demo={dockerSourcesDemo}
              disabled={importing}
            />
          )}

          {!sourceMode && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="container-import-json" className="text-xs text-muted-foreground">
                  {t.pasteLabel}
                </Label>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={handleFileChange}
                    aria-label={t.chooseFile}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={13} /> {t.chooseFile}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs"
                    onClick={handleLoadSample}
                  >
                    <Sparkles size={13} /> {t.loadSample}
                  </Button>
                </div>
              </div>
              <Textarea
                id="container-import-json"
                value={text}
                onChange={handleTextChange}
                rows={5}
                spellCheck={false}
                aria-label={t.pasteLabel}
                aria-invalid={parsed.error || fileError ? true : undefined}
                placeholder={t.pastePlaceholder}
                className="min-h-[110px] resize-y border-border bg-background font-mono text-xs"
              />
              {reading && (
                <p
                  role="status"
                  className="flex items-center gap-1.5 text-[11px] text-muted-foreground"
                >
                  <Loader2 size={11} className="animate-spin" /> {t.reading}
                </p>
              )}
              {fileError && (
                <p role="alert" className="text-[11px] text-destructive">
                  {t.fileReadError}
                </p>
              )}
            </div>
          )}

          {sourceMode ? (
            sourceManifest && sourceManifest.containers.length > 0 ? (
              hosts.length === 0 ? (
                <p role="status" className="text-xs text-muted-foreground">
                  {t.hostMissing}
                </p>
              ) : !selectedHost ? (
                <p role="status" className="text-xs text-muted-foreground">
                  {t.hostRequired}
                </p>
              ) : (
                previewSection
              )
            ) : null
          ) : parsed.error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <span>{parsed.error}</span>
            </div>
          ) : !text.trim() ? (
            <p
              role="status"
              className="rounded-md border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground"
            >
              {t.noText}
            </p>
          ) : !parsed.manifest ? null : parsed.manifest.containers.length === 0 ? (
            <p
              role="status"
              className="flex items-center justify-center gap-1.5 rounded-md border border-dashed border-border px-3 py-6 text-xs text-muted-foreground"
            >
              <FileJson size={13} /> {t.emptyManifest}
            </p>
          ) : hosts.length === 0 ? (
            <p role="status" className="text-xs text-muted-foreground">
              {t.hostMissing}
            </p>
          ) : !selectedHost ? (
            <p role="status" className="text-xs text-muted-foreground">
              {t.hostRequired}
            </p>
          ) : (
            previewSection
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!canConfirm}
            style={{ background: '#00d4ff', color: '#0d1117' }}
          >
            {importing ? t.importing : t.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PreviewCard({
  row,
  node,
  t,
  locale,
}: {
  row: PreviewRow
  node?: Node<NodeData>
  t: Copy
  locale: Locale
}) {
  const changes = node ? fieldChanges(readContainerFields(node.data), row.item, t) : []
  const stateLabel = (value: string) =>
    containerPropertyValueLabel('hm.docker.state', value, locale)
  const changeValue = (change: FieldChange, value: string) =>
    change.key === 'state' ? stateLabel(value) : value

  return (
    <article
      className={`rounded-md border p-2.5 ${
        row.kind === 'conflict'
          ? 'border-destructive/40 bg-destructive/5'
          : 'border-border bg-popover'
      }`}
    >
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
        <span
          className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
            KIND_STYLES[row.kind]
          }`}
        >
          {t.kinds[row.kind]}
        </span>
        <span
          className="max-w-[16rem] truncate font-mono text-[10px] text-muted-foreground"
          title={row.item.id}
        >
          {row.item.id}
        </span>
        {row.kind === 'conflict' && (
          <span className="text-[10px] text-muted-foreground">{t.reasons[row.reason]}</span>
        )}
      </div>

      <div className="truncate text-sm font-medium text-foreground" title={row.item.name}>
        {row.item.name}
      </div>

      <dl className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-[11px]">
        <dt className="text-muted-foreground">{t.fields.image}</dt>
        <dd className="break-all font-mono text-foreground">{row.item.image}</dd>
        <dt className="text-muted-foreground">{t.fields.state}</dt>
        <dd className="text-foreground">{stateLabel(row.item.state)}</dd>
        <dt className="text-muted-foreground">{t.fields.ports}</dt>
        <dd className="break-all font-mono text-foreground">
          {portsText(row.item.ports, t.none)}
        </dd>
      </dl>

      {changes.length > 0 && (
        <div className="mt-2 space-y-0.5 border-t border-border/60 pt-1.5">
          <div className="text-[10px] font-medium text-muted-foreground">{t.existing}</div>
          {changes.map((change) => (
            <p
              key={change.key}
              className="break-words font-mono text-[10px] text-muted-foreground"
            >
              {t.changedFrom(
                t.fields[change.key],
                changeValue(change, change.before),
                changeValue(change, change.after),
              )}
            </p>
          ))}
        </div>
      )}
    </article>
  )
}
