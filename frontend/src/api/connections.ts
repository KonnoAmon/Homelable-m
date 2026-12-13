import { api } from '@/api/client'
import type { ImporterKey } from '@/utils/importers'

/** Git plus every importer's connection, as `/settings/connections/{kind}` names them. */
export type ConnectionKind = 'git' | ImporterKey

/**
 * One source's connection as the server reports it.
 *
 * `values` holds the public fields only; `secrets` names the credentials already
 * stored, never their contents. `overridden` is true when the saved connection
 * differs from the deployment defaults (the server `.env`).
 */
export interface ConnectionState {
  kind: ConnectionKind
  configured: boolean
  overridden: boolean
  values: Record<string, unknown>
  secrets: string[]
}

const PATH = '/settings/connections'

/**
 * Read and edit one source's connection. A save applies to the running server
 * immediately and is persisted; it never starts a sync or a Git push.
 */
export const connectionApi = {
  get: async (kind: ConnectionKind): Promise<ConnectionState> => {
    const res = await api.get<ConnectionState>(`${PATH}/${kind}`)
    return res.data
  },
  save: async (kind: ConnectionKind, values: Record<string, unknown>): Promise<ConnectionState> => {
    const res = await api.put<ConnectionState>(`${PATH}/${kind}`, { values })
    return res.data
  },
  /**
   * Delete the saved connection (`restore` false, which also stops its
   * auto-sync) or go back to the deployment defaults (`restore` true).
   */
  clear: async (kind: ConnectionKind, restore: boolean): Promise<ConnectionState> => {
    const res = await api.delete<ConnectionState>(
      `${PATH}/${kind}`,
      restore ? { params: { restore: true } } : undefined,
    )
    return res.data
  },
}
