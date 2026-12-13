import type { EnvironmentField } from '@/types'

interface EnvironmentMessages {
  title: string
  fields: Record<EnvironmentField, string>
}

const en: EnvironmentMessages = {
  title: 'Environment',
  fields: {
    os: 'OS',
    cpu: 'CPU',
    ram: 'RAM',
    disk: 'Disk',
    runtime: 'Runtime',
    purpose: 'Purpose',
  },
}

const zhCN: typeof en = {
  title: '环境',
  fields: {
    os: '操作系统',
    cpu: 'CPU',
    ram: '内存',
    disk: '磁盘',
    runtime: '运行时',
    purpose: '用途',
  },
}

export const environmentMessages = { en, 'zh-CN': zhCN }
