/* 标签页快捷键的渲染端（Beta.384）。
 *
 * 两路输入汇到同一个 dispatch：
 *   ① 主进程 before-input-event 拦下后转发的 tabs:shortcut（见 electron/services/tabKeys.js）；
 *   ② 渲染端自己的 keydown —— 主进程那层在某些环境（无边框窗口外、开发态 devtools 聚焦）
 *      不一定先收到，双保险；两路都用同一份判定与同一个执行函数，行为不会分叉。
 *
 * 键位（实施稿 §7 / E-11）：
 *   Ctrl+T        新建标签页（当前页再开一份，命中已有则转跳）
 *   Ctrl+W        关闭当前标签页（只剩首页时 no-op，X-01）
 *   Ctrl+Tab      下一个；Ctrl+Shift+Tab 上一个
 *   Ctrl+1..8     切到第 n 个；Ctrl+9 切到最后一个（浏览器习惯）
 *
 * 为什么 Ctrl+W 必须在这里再判一次「只剩首页」：
 *   主进程不知道有几个标签，直接关会把窗口关掉；渲染端这里是最后一道闸。
 */
import { store, closeTab, openInNewTab, stepTab, activateIndex } from '../store';

/** 键位 → 动作；与主进程 actionOf() 保持同一套语义 */
function actionOfEvent(e) {
  if (!e.ctrlKey || e.metaKey || e.altKey) return null;
  if (e.key === 'Tab') return e.shiftKey ? 'cyclePrev' : 'cycleNext';
  if (e.shiftKey) return null;
  if (/^[1-9]$/.test(e.key)) return 'select';
  const k = String(e.key || '').toLowerCase();
  if (k === 't') return 'new';
  if (k === 'w') return 'close';
  return null;
}

/**
 * 执行一个标签动作。返回 true 表示已处理（调用方应 preventDefault）。
 * @param {string} action new / close / cycle / cyclePrev / select
 * @param {string} [key] select 时要跳到的位次字符 '1'..'9'
 */
export function runTabAction(action, key) {
  if (store.mode !== 'app') return false;
  switch (action) {
    case 'new': {
      // 在当前页原样再开一份：已有同身份标签会被去重转跳，不会重复
      openInNewTab(store.page, { ...store.params });
      return true;
    }
    case 'close': {
      // ★ X-01：只剩首页时 no-op，且必须拦截（否则原生行为把窗口关了）
      if (store.tabs.length <= 1) return true;
      closeTab(store.activeTabId);
      return true;
    }
    case 'cycle':
    case 'cycleNext':
      stepTab(1);
      return true;
    case 'cyclePrev':
      stepTab(-1);
      return true;
    case 'select': {
      const n = parseInt(key, 10);
      if (!n) return false;
      // Ctrl+9 = 最后一个（浏览器习惯），其余按位次
      activateIndex(n === 9 ? store.tabs.length - 1 : n - 1);
      return true;
    }
    default:
      return false;
  }
}

/**
 * 装上渲染端快捷键。返回卸载函数。
 * @param {Window} [win] 便于测试注入
 */
export function installTabShortcuts(win) {
  const w = win || (typeof window !== 'undefined' ? window : null);
  if (!w) return () => {};

  const onKey = e => {
    const action = actionOfEvent(e);
    if (!action) return;
    // 先拦再执行：Ctrl+W 的默认动作是关窗口，晚一步就来不及
    e.preventDefault();
    e.stopPropagation();
    runTabAction(action, e.key);
  };
  w.addEventListener('keydown', onKey, true);

  // 主进程转发（动作名与主进程 actionOf 对齐：new/close/cycle/select）。
  // Ctrl+Shift+Tab 在主进程被 shift 过滤掉，走渲染端这一路，故这里无需处理。
  const offIpc = w.arch && typeof w.arch.onTabShortcut === 'function'
    ? w.arch.onTabShortcut(payload => {
        if (payload && payload.action) runTabAction(payload.action, payload.key);
      })
    : null;

  return () => {
    w.removeEventListener('keydown', onKey, true);
    if (typeof offIpc === 'function') offIpc();
  };
}
