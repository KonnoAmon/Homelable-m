const en = {
  justNow: 'just now',
  minutesAgo: (n: number) => `${n}m ago`,
  hoursAgo: (n: number) => `${n}h ago`,
  daysAgo: (n: number) => `${n}d ago`,
  weeksAgo: (n: number) => `${n}w ago`,
  monthsAgo: (n: number) => `${n}mo ago`,
  yearsAgo: (n: number) => `${n}y ago`,
}

const zhCN: typeof en = {
  justNow: '刚刚',
  minutesAgo: (n) => `${n} 分钟前`,
  hoursAgo: (n) => `${n} 小时前`,
  daysAgo: (n) => `${n} 天前`,
  weeksAgo: (n) => `${n} 周前`,
  monthsAgo: (n) => `${n} 个月前`,
  yearsAgo: (n) => `${n} 年前`,
}

export const timeMessages = { en, 'zh-CN': zhCN }
