import { getLocale } from '@/lib/locale'

// The Omada controller import dialog. Credentials, the Omada ID, site names,
// controller URLs and raw backend errors are data and are never translated.
const en = {
  title: 'Omada Import',
  importFrom: 'Import from',
  sources: {
    infrastructure: {
      label: 'Infrastructure',
      hint: 'Adopted gateways, switches and APs — with IP, model, firmware and uplink.',
    },
    clients: {
      label: 'Clients',
      hint: 'Clients connected right now — with IP and the switch port or AP they use.',
    },
  },
  sourceFound: (count: number) => `${count} found`,
  selectAtLeastOne: 'Select at least one source.',
  selectAtLeastOneToast: 'Select at least one source',
  importToInventory: 'Import to Inventory',
  footerNote:
    'Leave the client ID and secret blank to use the ones in the server .env (only sent to the OMADA_URL configured there). Everything lands in the device inventory as pending, to approve onto a canvas like any other discovery.',
  controllerUrlLabel: 'Controller URL',
  controllerUrlPlaceholder: 'https://192.168.0.2:8043',
  controllerUrlHint:
    'Port 8043 for a software controller, 443 for an OC200/OC300. For a cloud-based controller, the interface URL from Settings > Platform Integration.',
  omadaIdLabel: 'Omada ID (optional)',
  omadaIdPlaceholder: 'read from the controller',
  siteLabel: 'Site (optional)',
  sitePlaceholder: 'every site',
  clientIdLabel: 'Client ID (optional)',
  clientIdPlaceholder: 'Open API client ID',
  clientSecretLabel: 'Client Secret (optional)',
  clientSecretPlaceholder: '••••••••',
  credentialsNote:
    'Create a client-mode application under Settings > Platform Integration on the controller. The Omada ID is shown there too; a cloud-based controller needs it.',
  verifyTls: 'Verify TLS certificate',
  tlsCloudHint: '(always on for a cloud-based controller)',
  tlsSelfSignedHint: '(off for a self-signed controller)',
  enterControllerUrl: 'Enter the controller URL',
  importSuccess: (infra: number, clients: number, created: number, updated: number) =>
    `Imported ${infra} device(s) and ${clients} client(s) — ${created} new, ${updated} updated`,
  importFailed: 'Omada import failed',
}

const zhCN: typeof en = {
  title: 'Omada 导入',
  importFrom: '从以下来源导入',
  sources: {
    infrastructure: {
      label: '基础设施',
      hint: '已纳管的网关、交换机和 AP，包含 IP、型号、固件和上行链路。',
    },
    clients: {
      label: '客户端',
      hint: '当前已连接的客户端，包含 IP 以及所使用的交换机端口或 AP。',
    },
  },
  sourceFound: (count) => `找到 ${count} 个`,
  selectAtLeastOne: '请至少选择一个来源。',
  selectAtLeastOneToast: '请至少选择一个来源',
  importToInventory: '导入到设备清单',
  footerNote:
    '客户端 ID 和密钥留空时，将使用服务器 .env 中的配置（仅发送到那里配置的 OMADA_URL）。所有内容都会以待处理状态进入设备清单，像其他发现一样确认后再添加到画布。',
  controllerUrlLabel: '控制器 URL',
  controllerUrlPlaceholder: 'https://192.168.0.2:8043',
  controllerUrlHint:
    '软件控制器使用端口 8043，OC200/OC300 使用 443。云控制器请填写“设置 > 平台集成”中的接口 URL。',
  omadaIdLabel: 'Omada ID（可选）',
  omadaIdPlaceholder: '从控制器读取',
  siteLabel: '站点（可选）',
  sitePlaceholder: '所有站点',
  clientIdLabel: '客户端 ID（可选）',
  clientIdPlaceholder: 'Open API 客户端 ID',
  clientSecretLabel: '客户端密钥（可选）',
  clientSecretPlaceholder: '••••••••',
  credentialsNote:
    '请在控制器的“设置 > 平台集成”中创建客户端模式应用。Omada ID 也会显示在那里；云控制器需要填写。',
  verifyTls: '验证 TLS 证书',
  tlsCloudHint: '（云控制器始终启用）',
  tlsSelfSignedHint: '（自签名控制器请关闭）',
  enterControllerUrl: '请输入控制器地址',
  importSuccess: (infra, clients, created, updated) =>
    `已导入 ${infra} 台设备和 ${clients} 个客户端 — 新增 ${created}，更新 ${updated}`,
  importFailed: 'Omada 导入失败',
}

export const omadaImportMessages = { en, 'zh-CN': zhCN }

// Read at notification time, including in callbacks started before a language change.
export function getOmadaImportMessages() {
  return omadaImportMessages[getLocale()]
}
