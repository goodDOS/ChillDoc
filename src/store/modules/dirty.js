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
