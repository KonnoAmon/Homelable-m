// Container manifest import copy. Container ids, image names, host names and
// every other manifest value stay as data and are never translated.
const en = {
  title: 'Container manifest',
  description:
    'Preview a sanitized container list for one Docker host. Nothing is written to the canvas until you confirm.',

  host: 'Docker host',
  hostPlaceholder: 'Select a Docker host',
  hostOption: (name: string, detail: string) => `${name} — ${detail}`,
  hostMissing: 'No Docker host on this canvas',
  hostMissingHint:
    'Add a node of type “Docker host” first, then import its containers here.',
  hostRequired: 'Choose a Docker host to preview the containers.',

  pasteLabel: 'Container manifest JSON',
  pastePlaceholder: 'Paste the offline container manifest JSON here.',
  chooseFile: 'Choose .json',
  loadSample: 'Load sample',
  reading: 'Reading file…',
  fileReadError: 'Could not read that file. Choose a .json file and try again.',

  noText: 'Paste JSON or choose a .json file to preview the containers.',
  emptyManifest: 'This manifest has no containers.',

  preview: 'Preview',
  source: 'Source',
  summary: (added: number, updated: number, same: number, conflicts: number) =>
    `${added} new · ${updated} changed · ${same} unchanged · ${conflicts} conflict${conflicts === 1 ? '' : 's'}`,

  cancel: 'Cancel',
  confirm: 'Confirm import',
  importing: 'Importing…',
  imported: (added: number, updated: number) =>
    `Added ${added} new container${added === 1 ? '' : 's'}, updated ${updated}.`,
  importFailed: 'Could not import the container manifest.',

  kinds: {
    add: 'New',
    update: 'Changed',
    same: 'Unchanged',
    conflict: 'Conflict',
  },
  reasons: {
    new: 'New container',
    changed: 'Values changed',
    same: 'No changes',
    duplicate: 'Duplicate in manifest',
    ambiguous: 'Ambiguous match',
    identity: 'Container ID changed',
    name: 'Name already in use',
    host: 'Belongs to another host',
  },
  fields: {
    name: 'Name',
    image: 'Image',
    state: 'State',
    ports: 'Ports',
    composeProject: 'Compose project',
    composeService: 'Compose service',
  },
  none: '—',
  existing: 'Existing values',
  changedFrom: (field: string, before: string, after: string) =>
    `${field}: ${before} → ${after}`,
  conflictHint:
    'Resolve the conflicts in the manifest or on the canvas before importing.',
  noChangesHint: 'Everything in this manifest already matches the canvas.',

  errors: {
    json: 'This is not valid JSON.',
    shape: 'The JSON shape does not match a valid container manifest for the target Docker host.',
    fields:
      'The manifest has unsupported fields. Remove environment variables and credentials before importing.',
    item: 'A container entry is invalid. Check the required fields and ports.',
    row: (message: string, row: number) => `${message} (row ${row})`,
    unknown: 'The manifest could not be read.',
  },
}

const zhCN: typeof en = {
  title: '容器清单',
  description: '预览一台 Docker 宿主机上的脱敏容器列表。确认之前不会写入画布。',

  host: 'Docker 宿主机',
  hostPlaceholder: '选择 Docker 宿主机',
  hostOption: (name, detail) => `${name} — ${detail}`,
  hostMissing: '此画布上没有 Docker 宿主机',
  hostMissingHint: '请先添加“Docker 宿主机”类型的节点，再从这里导入它的容器。',
  hostRequired: '请选择 Docker 宿主机以预览容器。',

  pasteLabel: '容器清单 JSON',
  pastePlaceholder: '在此粘贴离线容器清单 JSON。',
  chooseFile: '选择 .json',
  loadSample: '载入示例',
  reading: '正在读取文件…',
  fileReadError: '无法读取该文件，请选择 .json 文件后重试。',

  noText: '粘贴 JSON 或选择 .json 文件后即可预览容器。',
  emptyManifest: '此清单中没有容器。',

  preview: '预览',
  source: '来源',
  summary: (added, updated, same, conflicts) =>
    `新增 ${added} · 变更 ${updated} · 无变化 ${same} · 冲突 ${conflicts}`,

  cancel: '取消',
  confirm: '确认导入',
  importing: '正在导入…',
  imported: (added, updated) => `已新增 ${added} 个容器，更新 ${updated} 个。`,
  importFailed: '无法导入容器清单。',

  kinds: {
    add: '新增',
    update: '变更',
    same: '无变化',
    conflict: '冲突',
  },
  reasons: {
    new: '新容器',
    changed: '字段有变化',
    same: '没有变化',
    duplicate: '清单内重复',
    ambiguous: '匹配不唯一',
    identity: '容器 ID 已变化',
    name: '名称已被占用',
    host: '属于其他宿主机',
  },
  fields: {
    name: '名称',
    image: '镜像',
    state: '状态',
    ports: '端口',
    composeProject: 'Compose 项目',
    composeService: 'Compose 服务',
  },
  none: '—',
  existing: '已有值',
  changedFrom: (field, before, after) => `${field}：${before} → ${after}`,
  conflictHint: '请先在清单或画布中解决冲突，再导入。',
  noChangesHint: '清单中的容器与画布已完全一致。',

  errors: {
    json: 'JSON 格式无效。',
    shape: 'JSON 结构与目标 Docker 宿主机的容器清单不匹配。',
    fields: '清单中存在不支持的字段，请先去除环境变量和凭据再导入。',
    item: '容器条目无效，请检查必填字段与端口。',
    row: (message, row) => `${message}（第 ${row} 行）`,
    unknown: '无法读取该清单。',
  },
}

export const containerImportMessages = { en, 'zh-CN': zhCN }
