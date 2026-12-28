/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.533 · 工具卡片状态派生单一来源（纯函数，不 import i18n/组件）：
 *   面板 expose.status 与主窗 ToolsPage 初始/刷新取数共用这一份，避免两处各写一套「运行中/未启动」「方案就绪/暂无方案」判据。
 *   纯数据 + 注入 translate：Node 契约可直接测，不依赖渲染层 store/IPC。 */
/**
 * MCP 卡片状态：以接口服务是否在跑为准（与 ApiSection expose.status 旧口径一致）。
 * @param {boolean} running 服务是否运行中
 * @returns {{on:boolean,key:string}}
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.533 · MCP 卡片状态定义（运行中/未启动，键与旧 expose 同口径） */
export function mcpStatusDef(running) {
  return { on: !!running, key: running ? 'settings.apiRunning' : 'settings.apiStopped' };
}

/**
 * 静态站源卡片状态：以方案数量为准（与静态站源面板旧口径一致）。
 * @param {number|Array} plans 方案数或方案数组
 * @returns {{on:boolean,key:string,params?:{n:number}}}
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.533 · 网站导出卡片状态定义（方案数 >0 就绪，否则暂无方案） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 更名：网站导出 → 静态站源（同一份方案数判据，函数改名为 siteSourceStatusDef） */
export function siteSourceStatusDef(plans) {
  const n = Array.isArray(plans) ? plans.length : Number(plans) || 0;
  return n > 0 ? { on: true, key: 'tools.cardPlansReady', params: { n } } : { on: false, key: 'tools.cardPlansNone' };
}

/**
 * 把状态定义翻译成卡片展示对象 { on, label }；translate 由调用方注入（组件/composable 传 i18n 的 t）。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.533 · 状态定义 → {on,label}（translate 注入，纯函数可单测） */
export function statusView(def, translate) {
  const d = def || {};
  const tr = typeof translate === 'function' ? translate : k => k;
  return { on: !!d.on, label: d.key ? tr(d.key, d.params || {}) : '' };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.533 · MCP 卡片状态便捷入口（面板 expose 与 ToolsPage 共用） */
export function mcpCardStatus(running, translate) {
  return statusView(mcpStatusDef(running), translate);
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.533 · 网站导出卡片状态便捷入口（面板 expose 与 ToolsPage 共用） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 更名：siteCardStatus → siteSourceCardStatus（静态站源卡片） */
export function siteSourceCardStatus(plans, translate) {
  return statusView(siteSourceStatusDef(plans), translate);
}
