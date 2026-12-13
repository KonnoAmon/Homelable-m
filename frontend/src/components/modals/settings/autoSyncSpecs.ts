/** What each importer's auto-sync persists from Settings, and how a manual
 *  Re-sync now reports. Connection config is env-only everywhere. */
import {
  proxmoxApi,
  unraidApi,
  zigbeeApi,
  zwaveApi,
  unifiApi,
  omadaApi,
  tailscaleApi,
  type UnifiImportModes,
  type OmadaImportModes,
} from '@/api/client'
import type { AutoSyncSpec } from './useAutoSync'
import { getLocale } from '@/lib/locale'
import { settingsMessages } from '@/i18n/upstreamSync'

function defineAutoSync<C extends { sync_enabled: boolean; sync_interval: number }, R, E extends object>(
  spec: AutoSyncSpec<C, R, E>,
): AutoSyncSpec<C, R, E> {
  return spec
}

// The background importers report in Scan History; the controllers answer at once.
export const PROXMOX_SYNC = defineAutoSync({
  key: 'proxmox', api: proxmoxApi, initial: {}, extra: () => ({}),
  synced: () => settingsMessages[getLocale()].proxmoxSyncStarted,
})

export const UNRAID_SYNC = defineAutoSync({
  key: 'unraid', api: unraidApi,
  initial: { include_offline: true },
  extra: (c) => ({ include_offline: c.include_offline }),
  synced: () => settingsMessages[getLocale()].unraidSyncStarted,
})

export const ZIGBEE_SYNC = defineAutoSync({
  key: 'zigbee', api: zigbeeApi,
  initial: { include_mesh_links: false },
  extra: (c) => ({ include_mesh_links: c.include_mesh_links }),
  synced: () => settingsMessages[getLocale()].zigbeeSyncStarted,
})

export const ZWAVE_SYNC = defineAutoSync({
  key: 'zwave', api: zwaveApi, initial: {}, extra: () => ({}),
  synced: () => settingsMessages[getLocale()].zwaveSyncStarted,
})

export const UNIFI_SYNC = defineAutoSync({
  key: 'unifi', api: unifiApi,
  initial: { modes: { infrastructure: true, known_clients: false, active_clients: false } as UnifiImportModes },
  extra: (c) => ({ modes: c.modes }),
  synced: (r) => settingsMessages[getLocale()].unifiSyncDone(r.infra_count, r.client_count),
})

export const OMADA_SYNC = defineAutoSync({
  key: 'omada', api: omadaApi,
  initial: { modes: { infrastructure: true, clients: false } as OmadaImportModes },
  extra: (c) => ({ modes: c.modes }),
  synced: (r) => settingsMessages[getLocale()].omadaSyncDone(r.infra_count, r.client_count),
})

export const TAILSCALE_SYNC = defineAutoSync({
  key: 'tailscale', api: tailscaleApi,
  // Tags are comma-separated in the input, a list on the wire.
  initial: { include_shared: false, tags: '' },
  extra: (c) => ({ include_shared: c.include_shared, tags: c.tags.join(', ') }),
  payload: (e) => ({ include_shared: e.include_shared, tags: e.tags.split(',').map((t) => t.trim()).filter(Boolean) }),
  synced: (r) => settingsMessages[getLocale()].tailscaleSyncDone(r.device_count, r.online_count),
})

/** The controller's inventories, described where the user ticks them. */
export const UNIFI_SOURCES: { key: keyof UnifiImportModes }[] = [
  { key: 'infrastructure' },
  { key: 'known_clients' },
  { key: 'active_clients' },
]

export const OMADA_SOURCES: { key: keyof OmadaImportModes }[] = [
  { key: 'infrastructure' },
  { key: 'clients' },
]
