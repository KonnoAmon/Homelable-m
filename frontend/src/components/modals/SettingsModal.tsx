import { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { settingsApi } from '@/api/client'
import { useCanvasStore } from '@/stores/canvasStore'
import { useWalkthroughStore } from '@/stores/walkthroughStore'
import { toast } from 'sonner'
import { GitSyncSettings } from './GitSyncSettings'
import { AutoSyncSection, SyncOption } from './settings/AutoSyncSection'
import { useAutoSync } from './settings/useAutoSync'
import {
  PROXMOX_SYNC, UNRAID_SYNC, ZIGBEE_SYNC, ZWAVE_SYNC, UNIFI_SYNC, OMADA_SYNC, TAILSCALE_SYNC,
  UNIFI_SOURCES, OMADA_SOURCES,
} from './settings/autoSyncSpecs'
import { IMPORTER } from '@/utils/importers'
import {
  type AlignmentSettings,
  readAlignmentSettings,
  writeAlignmentSettings,
  subscribeAlignmentSettings,
} from '@/utils/alignmentSettings'
import {
  type AutosaveSettings,
  readAutosaveSettings,
  writeAutosaveSettings,
  subscribeAutosaveSettings,
} from '@/utils/autosaveSettings'
import {
  type HoverHighlightSettings,
  readHoverHighlightSettings,
  writeHoverHighlightSettings,
  subscribeHoverHighlightSettings,
} from '@/utils/hoverHighlightSettings'
import { useLocale } from '@/lib/locale'
import { settingsMessages } from '@/i18n/upstreamSync'

const STANDALONE = import.meta.env.VITE_STANDALONE === 'true'

interface SettingsModalProps {
  open: boolean
  onClose: () => void
}

/** Which of a controller's inventories to pull; at least one, or nothing syncs. */
function SourcePicker<K extends string>({
  sources, modes, onChange, ariaLabel, accent,
}: {
  sources: { key: K; label: string; hint: string }[]
  modes: Record<K, boolean>
  onChange: (key: K, value: boolean) => void
  ariaLabel: (label: string) => string
  accent: string
}) {
  const locale = useLocale()
  const t = settingsMessages[locale]
  return (
    <div className="space-y-1.5 pt-1">
      <span className="text-xs text-muted-foreground">{t.importFrom}</span>
      {sources.map((src) => (
        <SyncOption
          key={src.key}
          label={src.label}
          hint={src.hint}
          checked={modes[src.key]}
          onChange={(v) => onChange(src.key, v)}
          ariaLabel={ariaLabel(src.label)}
          accent={accent}
        />
      ))}
      {!sources.some((s) => modes[s.key]) && (
        <p className="text-[10px] text-warning leading-tight">
          {t.selectAtLeastOneSource}
        </p>
      )}
    </div>
  )
}

export function SettingsModal({ open, onClose }: SettingsModalProps) {
  const locale = useLocale()
  const t = settingsMessages[locale]
  const unifiSources = UNIFI_SOURCES.map(({ key }) => ({ key, ...t.unifiSources[key] }))
  const omadaSources = OMADA_SOURCES.map(({ key }) => ({ key, ...t.omadaSources[key] }))
  const [interval, setIntervalValue] = useState(60)
  const [serviceCheckEnabled, setServiceCheckEnabled] = useState(false)
  const [serviceInterval, setServiceInterval] = useState(300)
  // STATUS_CHECKER_ENABLED=false on the server: no check job runs, so the
  // controls below would change nothing until it is switched back on.
  const [checkerEnabled, setCheckerEnabled] = useState(true)
  const [saving, setSaving] = useState(false)
  const pm = useAutoSync(open, PROXMOX_SYNC)
  const ur = useAutoSync(open, UNRAID_SYNC)
  const zb = useAutoSync(open, ZIGBEE_SYNC)
  const zw = useAutoSync(open, ZWAVE_SYNC)
  const un = useAutoSync(open, UNIFI_SYNC)
  const om = useAutoSync(open, OMADA_SYNC)
  const ts = useAutoSync(open, TAILSCALE_SYNC)
  const [alignment, setAlignment] = useState<AlignmentSettings>(readAlignmentSettings)
  const [autosave, setAutosave] = useState<AutosaveSettings>(readAutosaveSettings)
  const [hoverHighlight, setHoverHighlight] = useState<HoverHighlightSettings>(readHoverHighlightSettings)
  const anyUnifiSource = Object.values(un.extra.modes).some(Boolean)
  // Saving with every source unticked 422s on the backend, aborting the save
  // after the other configs already persisted — refuse it up front instead.
  const unifiBlocksSave = !STANDALONE && un.config !== null && !anyUnifiSource
  const anyOmadaSource = Object.values(om.extra.modes).some(Boolean)
  const omadaBlocksSave = !STANDALONE && om.config !== null && !anyOmadaSource
  const hideIp = useCanvasStore((s) => s.hideIp)
  const setHideIp = useCanvasStore((s) => s.setHideIp)

  useEffect(() => {
    if (!open || STANDALONE) return
    settingsApi.get()
      .then((res) => {
        setIntervalValue(res.data.interval_seconds)
        setServiceCheckEnabled(res.data.service_check_enabled)
        setServiceInterval(res.data.service_check_interval)
        setCheckerEnabled(res.data.status_checker_enabled !== false)
      })
      .catch(() => {/* use default */})
  }, [open])

  useEffect(() => subscribeAlignmentSettings(setAlignment), [])
  useEffect(() => subscribeAutosaveSettings(setAutosave), [])
  useEffect(() => subscribeHoverHighlightSettings(setHoverHighlight), [])

  const updateAlignment = (patch: Partial<AlignmentSettings>) => {
    const next = { ...alignment, ...patch }
    setAlignment(next)
    writeAlignmentSettings(next)
  }

  const updateHoverHighlight = (patch: Partial<HoverHighlightSettings>) => {
    const next = { ...hoverHighlight, ...patch }
    setHoverHighlight(next)
    writeHoverHighlightSettings(next)
  }

  const updateAutosave = (patch: Partial<AutosaveSettings>) => {
    const next = { ...autosave, ...patch }
    setAutosave(next)
    writeAutosaveSettings(next)
  }

  const handleSave = async () => {
    // Canvas prefs (alignment, hide-IP) persist on change; only the backend
    // status-check interval needs an API round-trip.
    if (STANDALONE) {
      onClose()
      return
    }
    setSaving(true)
    try {
      await settingsApi.save({
        interval_seconds: interval,
        service_check_enabled: serviceCheckEnabled,
        service_check_interval: serviceInterval,
      })
      // In turn: one failing stops the rest, and the toast reports it.
      for (const sync of [pm, ur, zb, zw, un, om, ts]) await sync.save()
      toast.success(t.settingsSaved)
      onClose()
    } catch {
      toast.error(t.failedToSaveSettings)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="bg-popover border-border max-w-[calc(100%-2rem)] sm:max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-foreground">{t.settingsTitle}</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5 py-2">
          {/* Left column */}
          <div className="space-y-5">
          {/* Status checker */}
          {!STANDALONE && (
          <div className="space-y-1.5">
            <label className="text-xs text-muted-foreground">{t.statusCheckInterval}</label>
            {!checkerEnabled && (
              <p className="text-[10px] text-warning leading-tight">
                {t.statusCheckerDisabled}
              </p>
            )}
            <div className={checkerEnabled ? 'flex items-center gap-2' : 'flex items-center gap-2 opacity-50'}>
              <input
                type="number"
                min={10}
                max={3600}
                disabled={!checkerEnabled}
                aria-label={t.statusCheckIntervalAria}
                value={interval}
                onChange={(e) => { const v = Number(e.target.value); if (!isNaN(v)) setIntervalValue(v) }}
                className="w-24 px-2 py-1 rounded-md text-xs font-mono bg-background border border-border text-foreground focus:outline-none focus:border-primary"
              />
              <span className="text-xs text-muted-foreground">{t.seconds}</span>
            </div>
            <p className="text-[10px] text-muted-foreground leading-tight">
              {t.statusCheckHint}
            </p>

            <label className="flex items-center justify-between gap-2 cursor-pointer pt-2">
              <span className="text-xs text-foreground">{t.checkServicesIndividually}</span>
              <input
                type="checkbox"
                checked={serviceCheckEnabled}
                disabled={!checkerEnabled}
                onChange={(e) => setServiceCheckEnabled(e.target.checked)}
                className="cursor-pointer accent-primary"
                aria-label={t.togglePerServiceChecks}
              />
            </label>

            <div className={serviceCheckEnabled && checkerEnabled ? 'space-y-1.5' : 'space-y-1.5 opacity-50 pointer-events-none'}>
              <label className="text-xs text-muted-foreground">{t.serviceCheckInterval}</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={30}
                  max={3600}
                  disabled={!checkerEnabled}
                  value={serviceInterval}
                  onChange={(e) => { const v = Number(e.target.value); if (!isNaN(v)) setServiceInterval(v) }}
                  className="w-24 px-2 py-1 rounded-md text-xs font-mono bg-background border border-border text-foreground focus:outline-none focus:border-primary"
                  aria-label={t.serviceCheckIntervalAria}
                />
                <span className="text-xs text-muted-foreground">{t.seconds}</span>
              </div>
              <p className="text-[10px] text-muted-foreground leading-tight">
                {t.serviceCheckHint}
              </p>
            </div>
          </div>
          )}

          {/* Canvas */}
          <div className="pt-3 border-t border-border space-y-3">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t.canvas}</span>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs text-foreground">{t.snapToNodes}</span>
              <input
                type="checkbox"
                checked={alignment.enabled}
                onChange={(e) => updateAlignment({ enabled: e.target.checked })}
                className="cursor-pointer accent-primary"
                aria-label={t.toggleAlignmentGuides}
              />
            </label>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs text-foreground">{t.hideIpAddresses}</span>
              <input
                type="checkbox"
                checked={hideIp}
                onChange={(e) => setHideIp(e.target.checked)}
                className="cursor-pointer accent-primary"
                aria-label={t.toggleIpMasking}
              />
            </label>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs text-foreground">{t.highlightLinksOnHover}</span>
              <input
                type="checkbox"
                checked={hoverHighlight.enabled}
                onChange={(e) => updateHoverHighlight({ enabled: e.target.checked })}
                className="cursor-pointer accent-primary"
                aria-label={t.toggleHoverHighlight}
              />
            </label>

            <div className={alignment.enabled ? 'space-y-1.5' : 'space-y-1.5 opacity-50 pointer-events-none'}>
              <label className="text-xs text-muted-foreground">{t.snapDistance}</label>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={2}
                  max={16}
                  step={1}
                  value={alignment.threshold}
                  onChange={(e) => updateAlignment({ threshold: Number(e.target.value) })}
                  className="flex-1 cursor-pointer accent-primary"
                  aria-label={t.alignmentSnapThreshold}
                />
                <span className="font-mono text-[11px] text-foreground w-8 text-right">{alignment.threshold}px</span>
              </div>
              <p className="text-[10px] text-muted-foreground leading-tight">
                {t.snapDistanceHint}
              </p>
            </div>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs text-foreground">{t.autosaveCanvas}</span>
              <input
                type="checkbox"
                checked={autosave.enabled}
                onChange={(e) => updateAutosave({ enabled: e.target.checked })}
                className="cursor-pointer accent-primary"
                aria-label={t.toggleAutosave}
              />
            </label>

            <div className={autosave.enabled ? 'space-y-1.5' : 'space-y-1.5 opacity-50 pointer-events-none'}>
              <label className="text-xs text-muted-foreground">{t.saveAfter}</label>
              <div className="flex items-center gap-2">
                <select
                  value={autosave.delay}
                  onChange={(e) => updateAutosave({ delay: Number(e.target.value) })}
                  disabled={!autosave.enabled}
                  className="px-2 py-1 rounded-md text-xs bg-background border border-border text-foreground focus:outline-none focus:border-primary"
                  aria-label={t.autosaveDelay}
                >
                  <option value={3}>{t.secondsShort(3)}</option>
                  <option value={5}>{t.secondsShort(5)}</option>
                  <option value={10}>{t.secondsShort(10)}</option>
                  <option value={30}>{t.secondsShort(30)}</option>
                  <option value={60}>{t.secondsShort(60)}</option>
                </select>
                <span className="text-xs text-muted-foreground">{t.ofInactivity}</span>
              </div>
              <p className="text-[10px] text-muted-foreground leading-tight">
                {t.autosaveHint}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-foreground">{t.gettingStartedTour}</span>
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => { useWalkthroughStore.getState().start(); onClose() }}
              >
                {t.restartWalkthrough}
              </Button>
            </div>
          </div>
          </div>

          {/* Right column */}
          <div className="space-y-5">
          {/* Git sync — reads GIT_SYNC_* and runs a push; nothing to save. */}
          {!STANDALONE && <GitSyncSettings />}

          {/* Importer auto-sync. Each renders once its config has loaded. */}
          <AutoSyncSection
            importer="zigbee"
            sync={zb}
            ready={zb.config?.host_configured ?? false}
            missing={<>{t.noMqttHostPrefix}<span className="font-mono">ZIGBEE_MQTT_HOST</span>{t.noMqttHostSuffix}</>}
            description={t.zigbeeDescription}
          >
            <SyncOption
              label={t.zigbeeMeshLinks}
              hint={t.zigbeeMeshLinksHint}
              checked={zb.extra.include_mesh_links}
              onChange={(v) => zb.setExtra((e) => ({ ...e, include_mesh_links: v }))}
              ariaLabel={t.zigbeeMeshLinksAria}
              accent={IMPORTER.zigbee.accent}
            />
          </AutoSyncSection>

          <AutoSyncSection
            importer="zwave"
            sync={zw}
            ready={zw.config?.host_configured ?? false}
            missing={<>{t.noMqttHostPrefix}<span className="font-mono">ZWAVE_MQTT_HOST</span>{t.noMqttHostSuffix}</>}
            description={t.zwaveDescription}
          />

          <AutoSyncSection
            importer="proxmox"
            sync={pm}
            ready={pm.config?.token_configured ?? false}
            missing={<>
              {t.proxmoxNoTokenPrefix}<span className="font-mono">PROXMOX_TOKEN_ID</span>{t.proxmoxNoTokenAnd}
              <span className="font-mono">PROXMOX_TOKEN_SECRET</span>{t.proxmoxNoTokenOr}
              <span className="font-mono">PROXMOX_ENDPOINTS</span>{t.proxmoxNoTokenSuffix}
            </>}
            description={t.proxmoxDescription}
            syncNote={t.proxmoxReSyncHint}
            syncBlocked={pm.config && !pm.config.host && (pm.config.endpoints ?? []).length === 0 ? (
              <p className="text-[10px] text-warning leading-tight pt-1">
                {t.proxmoxSetHostPrefix}<span className="font-mono">PROXMOX_HOST</span>{t.proxmoxSetHostSuffix}
              </p>
            ) : undefined}
          >
            {(pm.config?.endpoints ?? []).length > 0 && (
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground">{t.serversSynced}</span>
                <ul className="space-y-0.5" aria-label={t.proxmoxServersSyncedAria}>
                  {(pm.config?.endpoints ?? []).map((ep) => (
                    <li key={`${ep.host}:${ep.port}`} className="flex items-center gap-2 text-xs">
                      {ep.name && <span className="text-foreground">{ep.name}</span>}
                      <span className="font-mono text-muted-foreground">{ep.host}:{ep.port}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-[10px] text-muted-foreground leading-tight">
                  {t.proxmoxServersFromPrefix}<span className="font-mono">PROXMOX_HOST</span>{t.proxmoxServersFromAnd}
                  <span className="font-mono">PROXMOX_ENDPOINTS</span>{t.proxmoxServersFromSuffix}
                </p>
              </div>
            )}
          </AutoSyncSection>

          <AutoSyncSection
            importer="unraid"
            sync={ur}
            ready={Boolean(ur.config?.api_key_configured && ur.config.host)}
            missing={<>
              {t.unraidNoServerPrefix}<span className="font-mono">UNRAID_HOST</span>{t.unraidNoServerAnd}
              <span className="font-mono">UNRAID_API_KEY</span>{t.unraidNoServerSuffix}
            </>}
            toggleLabel={t.unraidAutoSyncInventory}
            description={t.unraidDescription}
          >
            <SyncOption
              label={t.includeStopped}
              checked={ur.extra.include_offline}
              onChange={(v) => ur.setExtra((e) => ({ ...e, include_offline: v }))}
              ariaLabel={t.includeStoppedAria}
              accent={IMPORTER.unraid.accent}
            />
          </AutoSyncSection>

          <AutoSyncSection
            importer="unifi"
            sync={un}
            ready={un.config?.credentials_configured ?? false}
            missing={<>
              {t.unifiNoCredsPrefix}<span className="font-mono">UNIFI_API_KEY</span>{t.unifiNoCredsOr}
              <span className="font-mono">UNIFI_USER</span>{t.unifiNoCredsAnd}
              <span className="font-mono">UNIFI_PASS</span>{t.unifiNoCredsSuffix}
            </>}
            syncDisabled={!anyUnifiSource}
            syncBlocked={un.config && !un.config.host ? (
              <p className="text-[10px] text-warning leading-tight pt-1">
                {t.unifiSetHostPrefix}<span className="font-mono">UNIFI_HOST</span>{t.unifiSetHostSuffix}
              </p>
            ) : undefined}
          >
            <SourcePicker
              sources={unifiSources}
              modes={un.extra.modes}
              onChange={(key, v) => un.setExtra((e) => ({ modes: { ...e.modes, [key]: v } }))}
              ariaLabel={t.importSourceAria}
              accent={IMPORTER.unifi.accent}
            />
          </AutoSyncSection>

          <AutoSyncSection
            importer="omada"
            sync={om}
            ready={Boolean(om.config?.credentials_configured && om.config.url)}
            missing={<>
              {t.omadaNoControllerPrefix}<span className="font-mono">OMADA_URL</span>{t.omadaNoControllerComma}
              <span className="font-mono">OMADA_CLIENT_ID</span>{t.omadaNoControllerAnd}
              <span className="font-mono">OMADA_CLIENT_SECRET</span>{t.omadaNoControllerSuffix}
            </>}
            syncDisabled={!anyOmadaSource}
          >
            <SourcePicker
              sources={omadaSources}
              modes={om.extra.modes}
              onChange={(key, v) => om.setExtra((e) => ({ modes: { ...e.modes, [key]: v } }))}
              ariaLabel={t.sourceImportOmadaAria}
              accent={IMPORTER.omada.accent}
            />
          </AutoSyncSection>

          <AutoSyncSection
            importer="tailscale"
            sync={ts}
            ready={ts.config?.credentials_configured ?? false}
            missing={<>
              {t.tailscaleNoCredentialPrefix}<span className="font-mono">TAILSCALE_OAUTH_CLIENT_ID</span>{t.tailscaleNoCredentialAnd}
              <span className="font-mono">TAILSCALE_OAUTH_CLIENT_SECRET</span>{t.tailscaleNoCredentialOr}
              <span className="font-mono">TAILSCALE_API_KEY</span>{t.tailscaleNoCredentialSuffix}
            </>}
            toggleLabel={t.tailscaleAutoSyncInventory}
            syncNote={t.tailscaleSyncNote}
          >
            {/* The filters apply to auto-sync and to Re-sync now, not to the
                import modal, which asks each time. */}
            <div className="space-y-1.5 pt-1">
              <label className="text-xs text-muted-foreground" htmlFor="ts-sync-tags">{t.tailscaleTags}</label>
              <input
                id="ts-sync-tags"
                value={ts.extra.tags}
                onChange={(ev) => { const tags = ev.target.value; ts.setExtra((e) => ({ ...e, tags })) }}
                placeholder={t.tailscaleTagsPlaceholder}
                className="w-full px-2 py-1 rounded-md text-xs font-mono bg-background border border-border text-foreground focus:outline-none"
                aria-label={t.tailscaleTagsAria}
              />
              <SyncOption
                label={t.tailscaleIncludeShared}
                checked={ts.extra.include_shared}
                onChange={(v) => ts.setExtra((e) => ({ ...e, include_shared: v }))}
                ariaLabel={t.tailscaleIncludeSharedAria}
                accent={IMPORTER.tailscale.accent}
              />
            </div>
          </AutoSyncSection>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose}>{t.cancel}</Button>
          <Button
            onClick={handleSave}
            disabled={saving || unifiBlocksSave || omadaBlocksSave}
            title={
              unifiBlocksSave ? t.saveBlockedTitle
                : omadaBlocksSave ? t.saveBlockedOmadaTitle
                : undefined
            }
            style={{ background: '#00d4ff', color: '#0d1117' }}
          >
            {saving ? t.saving : t.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
