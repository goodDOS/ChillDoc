import { store } from './state';

/**
 * 离开守卫：各页面（如 PostView）注册一个守卫函数，
 * 返回 true 允许离开 / false 阻止离开（内部通常用该 Tab 的 dirty 判断并弹确认框）。
 *
 * ★ Beta.384：多标签后守卫必须**按 Tab 分**。
 *   原来只有一个 _leaveGuard 变量 —— 两个文档实例同时挂载时后者会覆盖前者，
 *   切 Tab 时用错守卫：编辑 A 的未保存状态会被 B 的守卫判断，
 *   出现「A 没改却问你要不要保存」「B 改了却不问」这类跨标签串扰。
 *
 * 未传 tabId 时回落到激活 Tab：存量的 `guardLeave()` 调用（全局刷新等）
 * 不改也能工作，语义仍是「当前正在看的这一页」。
 */
const _guards = new Map();

/** 无活动 Tab 时的兜底键（登录门/初始化阶段） */
const GLOBAL = '__global__';

function keyOf(tabId) {
  return tabId || store.activeTabId || GLOBAL;
}

export function setLeaveGuard(fn, tabId) {
  _guards.set(keyOf(tabId), fn);
}

export function clearLeaveGuard(tabId) {
  _guards.delete(keyOf(tabId));
}

// 供导航模块（nav.js / tabs.js）在切换页面前调用
export async function guardLeave(tabId) {
  const fn = _guards.get(keyOf(tabId)) || _guards.get(GLOBAL);
  if (typeof fn !== 'function') return true;
  try {
    return await fn();
  } catch (e) {
    return false;
  }
}

/** 供「登出/切库」一并清空，避免旧用户的守卫闭包残留（E-10）。 */
export function clearAllLeaveGuards() {
  _guards.clear();
}
