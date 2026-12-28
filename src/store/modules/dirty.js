import { store } from './state';

/**
 * 「未保存改动」标记。
 *
 * ★ Beta.384：多标签后脏状态必须**按 Tab 分**，否则一份标脏会误伤另一份：
 *   · 编辑 A 时切到 B，`store.dirty` 仍为 true → 在 B 里点导航会莫名弹「未保存」；
 *   · 在 A 保存后 `store.dirty = false` → B 的未保存状态也被清掉，关 B 不再询问。
 *
 * 兼容策略：`store.dirty` 保留为**激活 Tab 的派生字段** ——
 *   存量代码（App.vue 全局刷新、NavToolbar）继续读它，语义不变。
 */
function tabOf(tabId) {
  const id = tabId || store.activeTabId;
  return store.tabs.find(t => t.id === id) || null;
}

/** 读某个 Tab 自己的脏状态（多实例里必须用它，不能读全局）。 */
export function isTabDirty(tabId) {
  const tab = tabOf(tabId);
  return !!(tab && tab.dirty);
}

/** 把全局派生字段同步成激活 Tab 的状态（切 Tab / 初始化 / 清空后调用）。 */
export function syncActiveDirty() {
  const tab = tabOf();
  store.dirty = !!(tab && tab.dirty);
}

export function markDirty(tabId) {
  const tab = tabOf(tabId);
  if (tab) tab.dirty = true;
  // 即使 tab 还没建（极端初始化顺序），也把全局置真，宁可多问一次不可漏问
  store.dirty = true;
}

export function clearDirty(tabId) {
  const tab = tabOf(tabId);
  if (tab) tab.dirty = false;
  const active = tabOf();
  store.dirty = !!(active && active.dirty);
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · 标签保存态：已持久化标记 + 单一判据 tabSaveState（TabBar 徽标唯一来源）。
 *   · tab.saved=true：该 Tab 已载入库内文档（PostView.load 成功）或保存成功；换页（applyTabEntry）时重置 false；
 *   · 有改动（dirty）→ 'unsaved'（未保存优先，与是否持久化无关）；
 *   · 无改动且已持久化 → 'saved'；
 *   · 非文档页或未持久化的空白新文档 → ''（不显示徽标）。 */
export function markTabSaved(tabId) {
  const tab = tabOf(tabId);
  if (tab) tab.saved = true;
}

/** 某个 Tab 的保存态：'unsaved' | 'saved' | ''（跨标签/浮层列表共用，不各写一份判断）。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · tabSaveState 判据（主列表/溢出列表共用）：非文档页空、脏=unsaved、已持久化=saved */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · tabSaveState 增编辑态门：只有编辑态（tab.editing=true）才显示保存态，
 *   查看/预览态（!editing）返回 '' 不显示（用户：「文档预览态不应显示，只有编辑态显示」）。门放判据内 → 主列表/溢出列表/aria-label 三处同源，不各写 one if。 */
export function tabSaveState(tab) {
  if (!tab || tab.page !== 'post' || !tab.editing) return '';
  if (tab.dirty) return 'unsaved';
  return tab.saved ? 'saved' : '';
}
