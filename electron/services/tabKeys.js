/* 主进程侧的标签页快捷键拦截（Beta.384）。
 *
 * 为什么必须在主进程再拦一遍：
 *   Ctrl+T / Ctrl+W / Ctrl+Tab / Ctrl+1..9 在 Chromium 里是**原生快捷键**。
 *   只做渲染端 keydown 会有两种具体故障：
 *     · Ctrl+W 在渲染端 preventDefault 之前就被原生处理 → 标签关了，窗口也关了；
 *     · 菜单加速键（如果将来加 Menu）会在渲染端拿到事件之前吃掉按键 → 按了没反应。
 *   两处同时拦是唯一稳的写法（实施稿 §7 / E-11）。
 *
 * 只拦这四类键，其余一律放行 —— before-input-event 是全局闸门，
 * 拦多了会吃掉输入框里的按键。
 *
 * 主进程只负责「把按键转给渲染端」，不自己做标签增删：
 *   标签数据在渲染进程的 store 里，主进程不知道当前有几个标签、
 *   能不能关（只剩首页时 Ctrl+W 必须 no-op，见 X-01），
 *   判定留在一个地方才不会有第二份真相。
 */

/** 判断是否属于本模块负责的标签快捷键；命中返回动作名，否则 null */
function actionOf(input) {
  const key = String(input.key || '');
  const ctrl = !!input.control && !input.meta && !input.alt;
  if (!ctrl) return null;
  if (input.shift) return null;
  if (/^[1-9]$/.test(key)) return 'select';
  const k = key.toLowerCase();
  if (k === 't') return 'new';
  if (k === 'w') return 'close';
  if (key === 'Tab') return 'cycle';
  return null;
}

/**
 * 给某个 webContents 装上标签快捷键拦截。
 * @param {Electron.WebContents} wc 主窗口的 webContents
 * @returns {() => void} 卸载函数（窗口重建时先卸再装，避免重复监听）
 */
function installTabKeys(wc) {
  if (!wc || typeof wc.on !== 'function') return () => {};
  const onInput = (e, input) => {
    if (input.type !== 'keyDown') return;
    const action = actionOf(input);
    if (!action) return;
    // ★ 先 preventDefault 再转发：顺序反了的话原生动作可能已经排队
    e.preventDefault();
    if (wc.isDestroyed && wc.isDestroyed()) return;
    wc.send('tabs:shortcut', { action, key: String(input.key || '') });
  };
  wc.on('before-input-event', onInput);
  return () => {
    try {
      wc.removeListener('before-input-event', onInput);
    } catch (err) {}
  };
}

module.exports = { installTabKeys, actionOf };
