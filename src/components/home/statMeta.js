/**
 * 首页六张统计卡的标识（标题 key + 图标名）。
 *
 * 【为什么单独一份】这六项原来在 StatCards（卡片的 aria-label）与 StatDetail（详情页标题与图标）
 * 各写一遍，且**逐字相同**。分叉的后果不是样式问题，而是读屏念出的卡名与打开后的详情标题不一致；
 * 换图标也要改两处。故收成一份，两个组件都引用它。
 *
 * 只放「卡片身份」，不放数值 / 图表 / 布局 —— 那些各自页面自己管。
 *
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 从 StatCards 的 TITLE_KEY 与 StatDetail 的 TITLE/ICON 合并而来（两处逐字相同的 6 条） */
export const STAT_META = {
  docs: { title: 'home.docOverview', icon: 'stack' },
  usage: { title: 'home.usageTime', icon: 'clock' },
  clean: { title: 'home.pendingClean', icon: 'folder-open' },
  security: { title: 'home.securityStorage', icon: 'lock' },
  lan: { title: 'home.lanPanel', icon: 'lan-share' },
  login: { title: 'home.loginStats', icon: 'user' },
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 新增「账户安全」卡身份（shield 图标：盾牌内勾=已验证/安全；与 security 的 lock 区分） */
  accountSec: { title: 'home.accountSec', icon: 'shield' }
};
