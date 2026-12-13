import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Node } from '@xyflow/react'
import { fetchDockerManifest } from '@/api/dockerSources'
import { useCanvasStore } from '@/stores/canvasStore'
import type { NodeData } from '@/types'
import { dockerSourceFor } from '@/utils/dockerBinding'
import { mergeContainers } from '@/utils/mergeContainers'
import { previewContainers } from '@/utils/containerPreview'

export type DockerSyncTarget = { hostId: string; source: string }
export type DockerSyncStatus = 'waiting' | 'ok' | 'offline' | 'empty' | 'conflict'

export interface DockerSyncControl {
  sessions: Array<DockerSyncTarget & { status: DockerSyncStatus }>
  start: (target: DockerSyncTarget) => void
  /** Stop one host, or every host when no id is given. */
  stop: (hostId?: string) => void
}

/** The first poll is deliberately delayed: the confirm action already merged. */
const POLL_MS = 60_000

interface SyncSession extends DockerSyncTarget {
  /** A session is only meaningful on the canvas that started it. */
  designId: string
  /** Binding recorded at start; a later change ends only this session. */
  binding: string
  /** Bumped by every explicit start so that host's clock restarts. */
  run: number
  status: DockerSyncStatus
}

interface Poller {
  hostId: string
  source: string
  run: number
  controller: AbortController
  timer: ReturnType<typeof setTimeout> | null
  stopped: boolean
}

const NO_SESSIONS: SyncSession[] = []

function isDockerHost(node: Node<NodeData>): boolean {
  return (node.data.type ?? node.type) === 'docker_host'
}

/** Returns null when the host is gone, so a removed host ends its session. */
function hostBinding(nodes: Node<NodeData>[], hostId: string): string | null {
  const host = nodes.find((node) => node.id === hostId && isDockerHost(node))
  return host ? dockerSourceFor(host.data) : null
}

/**
 * Keep several canvas-local sessions in step with read-only Docker sources.
 *
 * Each host owns one independent poller and one status row, so restarting or
 * stopping one host never resets the others. Responses are merged onto the
 * latest store state, so a poll never overwrites an edit made while the
 * request was in flight. A failed, empty, mismatched or conflicting response
 * writes nothing and is retried on the next round for that host only.
 */
export function useDockerSync(
  designId: string | null,
  enabled: boolean,
  paused: boolean,
): DockerSyncControl {
  const [sessions, setSessions] = useState<SyncSession[]>([])
  const pollers = useRef(new Map<string, Poller>())

  const stopPoller = useCallback((hostId: string) => {
    const poller = pollers.current.get(hostId)
    if (!poller) return
    poller.stopped = true
    if (poller.timer !== null) clearTimeout(poller.timer)
    // Abort an in-flight request as well as any response that resolves after
    // this host's session ended.
    poller.controller.abort()
    pollers.current.delete(hostId)
  }, [])

  const stop = useCallback(
    (hostId?: string) => {
      if (hostId === undefined) {
        for (const id of [...pollers.current.keys()]) stopPoller(id)
        setSessions((prev) => (prev.length > 0 ? [] : prev))
        return
      }
      stopPoller(hostId)
      setSessions((prev) => {
        const next = prev.filter((session) => session.hostId !== hostId)
        return next.length === prev.length ? prev : next
      })
    },
    [stopPoller],
  )

  const setStatus = useCallback(
    (hostId: string, source: string, run: number, status: DockerSyncStatus) => {
      setSessions((prev) => {
        let changed = false
        const next = prev.map((session) => {
          if (
            session.hostId !== hostId ||
            session.source !== source ||
            session.run !== run ||
            session.status === status
          ) {
            return session
          }
          changed = true
          return { ...session, status }
        })
        return changed ? next : prev
      })
    },
    [],
  )

  const start = useCallback(
    (target: DockerSyncTarget) => {
      if (!enabled || !designId) return
      const binding = hostBinding(useCanvasStore.getState().nodes, target.hostId)
      if (binding === null) return
      setSessions((prev) => {
        const index = prev.findIndex((session) => session.hostId === target.hostId)
        const next: SyncSession = {
          hostId: target.hostId,
          source: target.source,
          designId,
          binding,
          run: (index === -1 ? 0 : prev[index].run) + 1,
          status: 'waiting',
        }
        if (index === -1) return [...prev, next]
        const copy = prev.slice()
        copy[index] = next
        return copy
      })
    },
    [enabled, designId],
  )

  // Leaving the canvas, disabling sync or switching designs invalidates every
  // session for the previous design. Clearing during render avoids an effect
  // that would itself set state.
  const stale = !enabled || !designId || sessions.some((s) => s.designId !== designId)
  if (stale && sessions.length > 0) setSessions([])
  const visibleSessions = stale ? NO_SESSIONS : sessions

  useEffect(() => {
    if (!enabled || !designId || paused) {
      for (const id of [...pollers.current.keys()]) stopPoller(id)
      return
    }

    const desired = new Map<string, SyncSession>()
    for (const session of visibleSessions) {
      if (session.designId === designId) desired.set(session.hostId, session)
    }

    // Retire pollers whose host stopped, switched source or restarted. Their
    // timers and in-flight requests are cleaned up individually.
    for (const [hostId, poller] of [...pollers.current.entries()]) {
      const wanted = desired.get(hostId)
      if (!wanted || wanted.source !== poller.source || wanted.run !== poller.run) {
        stopPoller(hostId)
      }
    }

    function schedule(poller: Poller) {
      poller.timer = setTimeout(() => {
        poller.timer = null
        void poll(poller)
      }, POLL_MS)
    }

    async function poll(poller: Poller) {
      const active = () =>
        !poller.stopped && pollers.current.get(poller.hostId) === poller

      const state = useCanvasStore.getState()
      const host = state.nodes.some(
        (node) => node.id === poller.hostId && isDockerHost(node),
      )
      if (!host) {
        if (active()) stop(poller.hostId)
        return
      }

      try {
        const manifest = await fetchDockerManifest(
          poller.source,
          poller.controller.signal,
        )
        if (!active()) return

        if (manifest.source !== poller.source) {
          setStatus(poller.hostId, poller.source, poller.run, 'conflict')
        } else if (manifest.containers.length === 0) {
          setStatus(poller.hostId, poller.source, poller.run, 'empty')
        } else {
          const latest = useCanvasStore.getState()
          const rows = previewContainers(manifest, poller.hostId, latest.nodes)
          if (rows.some((row) => row.kind === 'conflict')) {
            setStatus(poller.hostId, poller.source, poller.run, 'conflict')
          } else {
            const result = mergeContainers(
              manifest,
              poller.hostId,
              latest.nodes,
              latest.edges,
            )
            // No change means no new undo entry and no dirty canvas.
            if (result.added + result.updated > 0 && active()) {
              useCanvasStore.getState().applyLayout(result.nodes, result.edges)
            }
            if (active()) setStatus(poller.hostId, poller.source, poller.run, 'ok')
          }
        }
      } catch {
        if (active()) setStatus(poller.hostId, poller.source, poller.run, 'offline')
      }

      if (active()) schedule(poller)
    }

    for (const [hostId, session] of desired) {
      if (pollers.current.has(hostId)) continue
      const poller: Poller = {
        hostId,
        source: session.source,
        run: session.run,
        controller: new AbortController(),
        timer: null,
        stopped: false,
      }
      pollers.current.set(hostId, poller)
      schedule(poller)
    }
  }, [designId, enabled, paused, setStatus, stop, stopPoller, visibleSessions])

  // A binding may change under a running session (explicit unbind, rebind or
  // undo). Only that host ends; other hosts keep polling on their own clocks.
  // The binding recorded at start also covers temporary, unremembered syncs.
  useEffect(() => {
    if (visibleSessions.length === 0) return
    return useCanvasStore.subscribe((state) => {
      for (const session of visibleSessions) {
        const binding = hostBinding(state.nodes, session.hostId)
        if (binding === null || binding !== session.binding) stop(session.hostId)
      }
    })
  }, [stop, visibleSessions])

  // Unmount ends every session; nothing is deleted from the canvas.
  useEffect(() => {
    const activePollers = pollers.current
    return () => {
      for (const poller of activePollers.values()) {
        poller.stopped = true
        if (poller.timer !== null) clearTimeout(poller.timer)
        poller.controller.abort()
      }
      activePollers.clear()
    }
  }, [])

  const publicSessions = useMemo(
    () =>
      visibleSessions.map(({ hostId, source, status }) => ({
        hostId,
        source,
        status,
      })),
    [visibleSessions],
  )

  return { sessions: publicSessions, start, stop }
}
