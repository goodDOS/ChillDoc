/** 轻量全局事件总线：用于「全局刷新」等跨页面通知 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.415 · 事件名常量单一来源：日程卡「打开来源」→ 便签放大浮窗。
 * 收发两端 import 同一个常量，不各写一遍字符串（避免拼错后静默失效）。 */
export const OPEN_NOTE_SOURCE = 'open-note-source';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · MCP 工作状态事件名单一来源：浮窗广播、App 挂模式类共用，避免两处硬编码字符串拼错后静默失效。 */
export const MCP_STATUS = 'mcp-status';

const _listeners = {};
export const bus = {
  on(e, fn) {
    (_listeners[e] || (_listeners[e] = [])).push(fn);
  },
  off(e, fn) {
    if (_listeners[e]) _listeners[e] = _listeners[e].filter(f => f !== fn);
  },
  // 返回各监听器返回值（可为 Promise），便于调用方 await 并判断成败（如全局刷新）
  emit(e, ...args) {
    return (_listeners[e] || []).map(fn => {
      try {
        return fn(...args);
      } catch (err) {
        console.error('[bus]', e, err);
        return Promise.reject(err);
      }
    });
  }
};
