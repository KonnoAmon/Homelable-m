const en = {
  label: 'Filter by purpose',
  allPurposes: 'All purposes',
  option: (purpose: string, count: number) => `${purpose} (${count})`,
}

const zhCN: typeof en = {
  label: '按用途筛选',
  allPurposes: '全部用途',
  option: (purpose, count) => `${purpose}（${count}）`,
}

export const purposeFilterMessages = { en, 'zh-CN': zhCN }
