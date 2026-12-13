import { useState, useEffect, useRef } from 'react'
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
import { liveSettingsMessages } from '@/i18n/liveSettings'

const STANDALONE = import.meta.env.VITE_STANDALONE === 'true'

const MIN_STATUS_INTERVAL = 10
const MAX_STATUS_INTERVAL = 3600
const MIN_SERVICE_INTERVAL = 30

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
  const live = liveSettingsMessages[locale]
  const unifiSources = UNIFI_SOURCES.map(({ key }) => ({ key, ...t.unifiSources[key] }))
  const omadaSources = OMADA_SOURCES.map(({ key }) => ({ key, ...t.omadaSources[key] }))
  const [interval, setIntervalValue] = useState(60)
  const [serviceCheckEnabled, setServiceCheckEnabled] = useState(false)
  const [serviceInterval, setServiceInterval] = useState(300)
  // STATUS_CHECKER_ENABLED is the first default; the master switch overrides it
  // once the server has told us the current value, or the user changes it.
  const [checkerEnabled, setCheckerEnabled] = useState(true)
  // null = still loading, false = the request failed, true = value known.
  const [checkerKnown, setCheckerKnown] = useState<boolean | null>(null)
  const [checkerTouched, setCheckerTouched] = useState(false)
  const checkerTouchedRef = useRef(false)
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
  // The backend rejects an out-of-range interval with a 422 after the earlier
  // configs persisted; validate here so Save stays all-or-nothing.
  const statusIntervalValid =
    Number.isFinite(interval) && interval >= MIN_STATUS_INTERVAL && interval <= MAX_STATUS_INTERVAL
  const serviceIntervalValid =
    Number.isFinite(serviceInterval) && serviceInterval >= MIN_SERVICE_INTERVAL && serviceInterval <= MAX_STATUS_INTERVAL
  const intervalsValid = statusIntervalValid && serviceIntervalValid
  const hideIp = useCanvasStore((s) => s.hideIp)
  const setHideIp = useCanvasStore((s) => s.setHideIp)

  useEffect(() => {
    if (!open || STANDALONE) return
    // Until this request answers, the server's value is unknown: saving must
    // not submit the local default and overwrite it.
    setCheckerKnown(null)
    setCheckerTouched(false)
    checkerTouchedRef.current = false
    settingsApi.get()
      .then((res) => {
        setIntervalValue(res.data.interval_seconds)
        setServiceCheckEnabled(res.data.service_check_enabled)
        setServiceInterval(res.data.service_check_interval)
        // A choice made while this request was in flight wins.
        if (!checkerTouchedRef.current) {
          setCheckerEnabled(res.data.status_checker_enabled !== false)
        }
        setCheckerKnown(true)
      })
      .catch(() => {/* keep the defaults; leave the master switch unsaved */ setCheckerKnown(false) })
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
    // Canvas prefs (alignment, hide-IP) persist on change; the status-check
    // settings and each loaded auto-sync config need an API round-trip.
    if (STANDALONE) {
      onClose()
      return
    }
    if (!intervalsValid) return
    setSaving(true)
    try {
      await settingsApi.save({
        interval_seconds: interval,
        service_check_enabled: serviceCheckEnabled,
        service_check_interval: serviceInterval,
        // Only an explicit choice is submitted: a load failure must never
        // overwrite the server's master switch with the local default.
        ...(checkerTouched ? { status_checker_enabled: checkerEnabled } : {}),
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
      <DialogContent className="bg-popover border-border max-w-[calc(100%-2rem)] sm:max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="text-foreground">{t.settingsTitle}</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5 py-2 min-h-0 overflow-y-auto">
          {/* Left column */}
          <div className="space-y-5">
          {/* Status checker */}
          {!STANDALONE && (
          <div className="space-y-1.5">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs text-foreground">{live.statusChecks}</span>
              <input
                type="checkbox"
                checked={checkerEnabled}
                onChange={(e) => {
                  setCheckerEnabled(e.target.checked)
                  checkerTouchedRef.current = true
                  setCheckerKnown(true)
                  setCheckerTouched(true)
                }}
                className="cursor-pointer accent-primary"
                aria-label={live.toggleStatusChecks}
              />
            </label>
            {checkerKnown === false && (
              <p className="text-[10px] text-warning leading-tight">{live.statusCheckerUnknown}</p>
            )}
            {!checkerEnabled && (
              <p className="text-[10px] text-warning leading-tight">{live.statusCheckerOff}</p>
            )}

            <label className="block pt-2 text-xs text-muted-foreground">{t.statusCheckInterval}</label>
            <div className={checkerEnabled ? 'flex items-center gap-2' : 'flex items-center gap-2 opacity-50'}>
              <input
                type="number"
                min={MIN_STATUS_INTERVAL}
                max={MAX_STATUS_INTERVAL}
                disabled={!checkerEnabled}
                aria-label={t.statusCheckIntervalAria}
                aria-invalid={!statusIntervalValid}
                value={interval}
                onChange={(e) => { const v = Number(e.target.value); if (!isNaN(v)) setIntervalValue(v) }}
                className="w-24 px-2 py-1 rounded-md text-xs font-mono bg-background border border-border text-foreground focus:outline-none focus:border-primary"
              />
              <span className="text-xs text-muted-foreground">{t.seconds}</span>
            </div>
            {!statusIntervalValid && (
              <p className="text-[10px] text-destructive leading-tight" role="alert">
                {live.intervalOutOfRange(MIN_STATUS_INTERVAL, MAX_STATUS_INTERVAL)}
              </p>
            )}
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
                  min={MIN_SERVICE_INTERVAL}
                  max={MAX_STATUS_INTERVAL}
                  disabled={!checkerEnabled}
                  value={serviceInterval}
                  onChange={(e) => { const v = Number(e.target.value); if (!isNaN(v)) setServiceInterval(v) }}
                  className="w-24 px-2 py-1 rounded-md text-xs font-mono bg-background border border-border text-foreground focus:outline-none focus:border-primary"
                  aria-label={t.serviceCheckIntervalAria}
                  aria-invalid={!serviceIntervalValid}
                />
                <span className="text-xs text-muted-foreground">{t.seconds}</span>
              </div>
              {!serviceIntervalValid && (
                <p className="text-[10px] text-destructive leading-tight" role="alert">
                  {live.intervalOutOfRange(MIN_SERVICE_INTERVAL, MAX_STATUS_INTERVAL)}
                </p>
              )}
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
          {/* Git sync — connection edited in its own dialog; runs a push. */}
          {!STANDALONE && <GitSyncSettings />}

          {/* Importer auto-sync. Each renders once its config has loaded. */}
          <AutoSyncSection
            importer="zigbee"
            sync={zb}
            ready={zb.config?.host_configured ?? false}
            missing={live.notConnected(IMPORTER.zigbee.name)}
            description={t.zigbeeDescription}
            onApplied={zb.reload}
            showWhenUnloaded={!STANDALONE}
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
            missing={live.notConnected(IMPORTER.zwave.name)}
            description={t.zwaveDescription}
            onApplied={zw.reload}
            showWhenUnloaded={!STANDALONE}
          />

          <AutoSyncSection
            importer="proxmox"
            sync={pm}
            ready={pm.config?.token_configured ?? false}
            missing={live.notConnected(IMPORTER.proxmox.name)}
            description={t.proxmoxDescription}
            onApplied={pm.reload}
            showWhenUnloaded={!STANDALONE}
            syncBlocked={pm.config && !pm.config.host && (pm.config.endpoints ?? []).length === 0 ? (
              <p className="text-[10px] text-warning leading-tight pt-1">
                {live.proxmoxNoServer}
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
              </div>
            )}
          </AutoSyncSection>

          <AutoSyncSection
            importer="unraid"
            sync={ur}
            ready={Boolean(ur.config?.api_key_configured && ur.config.host)}
            missing={live.notConnected(IMPORTER.unraid.name)}
            toggleLabel={t.unraidAutoSyncInventory}
            description={t.unraidDescription}
            onApplied={ur.reload}
            showWhenUnloaded={!STANDALONE}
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
            missing={live.notConnected(IMPORTER.unifi.name)}
            syncDisabled={!anyUnifiSource}
            onApplied={un.reload}
            showWhenUnloaded={!STANDALONE}
            syncBlocked={un.config && !un.config.host ? (
              <p className="text-[10px] text-warning leading-tight pt-1">
                {live.unifiNoHost}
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
            missing={live.notConnected(IMPORTER.omada.name)}
            syncDisabled={!anyOmadaSource}
            onApplied={om.reload}
            showWhenUnloaded={!STANDALONE}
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
            missing={live.notConnected(IMPORTER.tailscale.name)}
            toggleLabel={t.tailscaleAutoSyncInventory}
            onApplied={ts.reload}
            showWhenUnloaded={!STANDALONE}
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
            disabled={saving || unifiBlocksSave || omadaBlocksSave || !intervalsValid}
            title={
              unifiBlocksSave ? t.saveBlockedTitle
                : omadaBlocksSave ? t.saveBlockedOmadaTitle
                : !intervalsValid ? live.intervalOutOfRange(
                  statusIntervalValid ? MIN_SERVICE_INTERVAL : MIN_STATUS_INTERVAL,
                  MAX_STATUS_INTERVAL,
                )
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
