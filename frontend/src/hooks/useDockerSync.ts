import { useCallback, useEffect, useRef, useState } from 'react'
import type { Node } from '@xyflow/react'
import { fetchDockerManifest } from '@/api/dockerSources'
import { useCanvasStore } from '@/stores/canvasStore'
import type { NodeData } from '@/types'
import { mergeContainers } from '@/utils/mergeContainers'
import { previewContainers } from '@/utils/containerPreview'

export type DockerSyncTarget = { hostId: string; source: string }
export type DockerSyncStatus = 'waiting' | 'ok' | 'offline' | 'empty' | 'conflict'

export interface DockerSyncControl {
  target: DockerSyncTarget | null
  status: DockerSyncStatus
  start: (target: DockerSyncTarget) => void
  stop: () => void
}

/** The first poll is deliberately delayed: the confirm action already merged. */
const POLL_MS = 60_000

/** A target is only meaningful on the canvas session that started it. */
interface ActiveSession {
  target: DockerSyncTarget
  designId: string
}

function isDockerHost(node: Node<NodeData>): boolean {
  return (node.data.type ?? node.type) === 'docker_host'
}

/**
 * Keep one canvas session in step with one read-only Docker source.
 *
 * `start` opens a new session; `stop`, pausing, a design change or leaving the
 * canvas each invalidate the in-flight response. Responses are merged onto the
 * latest store state, so a poll never overwrites an edit made while the
 * request was in flight. A failed, empty, mismatched or conflicting response
 * writes nothing and is retried on the next round.
 */
export function useDockerSync(
  designId: string | null,
  enabled: boolean,
  paused: boolean,
): DockerSyncControl {
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null)
  const [status, setStatus] = useState<DockerSyncStatus>('waiting')
  const session = useRef(0)

  const stop = useCallback(() => {
    session.current += 1
    setActiveSession(null)
    setStatus('waiting')
  }, [])

  const start = useCallback(
    (next: DockerSyncTarget) => {
      if (!enabled || !designId) return
      session.current += 1
      setActiveSession({ target: next, designId })
      setStatus('waiting')
    },
    [enabled, designId],
  )

  // Leaving the canvas or switching designs ends the session permanently. The
  // session carries its design id, so stale state is cleared during render
  // instead of through an effect that would set state again.
  if (
    activeSession !== null &&
    (!enabled || !designId || activeSession.designId !== designId)
  ) {
    setActiveSession(null)
    setStatus('waiting')
  }

  // Removing the selected host is also a permanent stop.
  useEffect(() => {
    if (!activeSession) return
    const hostId = activeSession.target.hostId
    return useCanvasStore.subscribe((state) => {
      const host = state.nodes.some(
        (node) => node.id === hostId && isDockerHost(node),
      )
      if (!host) stop()
    })
  }, [activeSession, stop])

  useEffect(() => {
    if (!activeSession || paused) return

    const { target } = activeSession
    const run = ++session.current
    const active = () => session.current === run
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | null = null

    const schedule = () => {
      timer = setTimeout(() => {
        timer = null
        void poll()
      }, POLL_MS)
    }

    const poll = async () => {
      const state = useCanvasStore.getState()
      const host = state.nodes.some(
        (node) => node.id === target.hostId && isDockerHost(node),
      )
      if (!host) {
        if (active()) stop()
        return
      }

      try {
        const manifest = await fetchDockerManifest(target.source, controller.signal)
        if (!active()) return

        if (manifest.source !== target.source) {
          setStatus('conflict')
        } else if (manifest.containers.length === 0) {
          setStatus('empty')
        } else {
          const latest = useCanvasStore.getState()
          const rows = previewContainers(manifest, target.hostId, latest.nodes)
          if (rows.some((row) => row.kind === 'conflict')) {
            setStatus('conflict')
          } else {
            const result = mergeContainers(
              manifest,
              target.hostId,
              latest.nodes,
              latest.edges,
            )
            // No change means no new undo entry and no dirty canvas.
            if (result.added + result.updated > 0 && active()) {
              useCanvasStore.getState().applyLayout(result.nodes, result.edges)
            }
            if (active()) setStatus('ok')
          }
        }
      } catch {
        if (active()) setStatus('offline')
      }

      if (active()) schedule()
    }

    schedule()
    return () => {
      if (timer !== null) clearTimeout(timer)
      // Abort an in-flight poll as well as any response that resolves after
      // this session (pause, restart, stop, design change, unmount) ended.
      controller.abort()
      session.current += 1
    }
  }, [activeSession, paused, stop])

  return { target: activeSession?.target ?? null, status, start, stop }
}
