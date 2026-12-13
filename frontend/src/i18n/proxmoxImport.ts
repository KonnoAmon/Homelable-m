// Proxmox import dialog. The labels, hints and notifications shared with the
// other importers live in i18n/integrations.ts; only the device-row units that
// Proxmox adds itself are kept here. Raw status values stay as the backend
// reports them and are never translated.

const en = {
  vcpu: (count: number) => `${count} vCPU`,
  ramGb: (gb: number) => `${gb} GB RAM`,
}

const zhCN: typeof en = {
  vcpu: (count) => `${count} vCPU`,
  ramGb: (gb) => `${gb} GB 内存`,
}

export const proxmoxImportMessages = { en, 'zh-CN': zhCN }
