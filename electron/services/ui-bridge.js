'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 新建：MCP → 界面的受控操作通道
 *
 * 【为什么不是「让 AI 执行一个函数」】
 *   用户要求「包括任何…点击」。最省事的做法是给渲染层一个 eval 或 window 上的任意方法调用面 ——
 *   那等于把整个渲染进程交给外部进程：任何 XSS 都会升级成任意代码执行，而且 AI 的一次幻觉
 *   就能把界面点到不可恢复的状态。
 *
 * 【本通道的边界（写死，不靠调用方自觉）】
 *   1. **只认五个动作**：navigate（切页）、open_post（打开文档）、new_post（新建）、
 *      controls（列按钮）、click（点按钮）。
 *   2. navigate 的目标页取自白名单常量，不认识的一律拒绝 —— 不是「拼个字符串丢给路由」。
 *   3. click 只接受 `data-mcp-id` 上的名字（本仓约定：可被 AI 点的按钮在模板里显式标注），
 *      不接受 CSS 选择器，更不接受 JS 表达式。渲染层用
 *      `document.querySelector('[data-mcp-id="名字"]')` 找元素，且仍校验它确实是 <button>。
 *      全权调试模式下额外允许按 controls 返回的 ref 点当前界面任意可见按钮（ref = 序号 + 标签哈希），
 *      普通模式这条路径在主进程与渲染层各挡一次。
 *   4. 任何动作都不返回页面正文：controls 只回按钮标签（UI 控件名，不含文档内容），
 *      AI 要读内容走 search_posts / get_post，不从界面里刮 —— 否则「读」这一路就有两套来源。
 *
 * 【为什么动作结果要回给调用方】
 *   主进程 send 出去就返回的话，AI 会以为「写好了」而界面什么都没发生（比如页面还没切过去，
 *   紧接着的 click 找不到按钮）。这里用 requestId + 一次性 Promise 拿回执，超时就明确失败。
 *
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 注释同步两档点击模型（动作由三个变五个）
 */
const crypto = require('crypto');

/** 允许 AI 切到的页面。键 = 对 AI 暴露的名字，值 = 渲染层 e2e/goto 认的页面标识 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 页面白名单不变；本轮只改注释与两档点击边界 */
const PAGES = Object.freeze({
  home: 'home',
  search: 'search',
  taxonomy: 'taxonomy',
  tools: 'tools',
  settings: 'settings',
  about: 'about',
  lanshare: 'lanshare'
});

/* 待回执的动作：requestId → { resolve, timer }。回执由渲染层经 IPC 回送。 */
const pending = new Map();
const TIMEOUT = 5000;

function channelSender() {
  /* 延迟 require 避免循环依赖（main.js 依赖面很广，本模块可能先被 tools 加载） */
  const state = require('../state');
  return state && state.win ? state.win : null;
}

function makeId() {
  return typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
}

/**
 * 发一个界面动作，等回执。
 * @param {{act:string, [k:string]:any}} payload
 * @returns {Promise<{ok:boolean, error?:string}>}
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 发动作并等回执（超时即失败，不假装成功） */
function send(payload) {
  const win = channelSender();
  if (!win || win.isDestroyed()) return Promise.resolve({ ok: false, error: 'NO_WINDOW' });
  const id = makeId();
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve({ ok: false, error: 'TIMEOUT' });
    }, TIMEOUT);
    pending.set(id, { resolve, timer });
    try {
      win.webContents.send('ui:act', { ...payload, requestId: id });
    } catch (e) {
      clearTimeout(timer);
      pending.delete(id);
      resolve({ ok: false, error: 'SEND_FAILED' });
    }
  });
}

/** 渲染层回执（由 ipc 层转发进来） */
function settle(requestId, result) {
  const p = pending.get(String(requestId || ''));
  if (!p) return false;
  pending.delete(requestId);
  clearTimeout(p.timer);
  p.resolve(result && typeof result === 'object' ? result : { ok: false, error: 'BAD_RESULT' });
  return true;
}

/** 窗口销毁/退出时清空，避免挂着的 Promise 永远不 resolve */
function clearAll(reason) {
  for (const [, p] of pending) {
    clearTimeout(p.timer);
    p.resolve({ ok: false, error: reason || 'CANCELLED' });
  }
  pending.clear();
}

module.exports = { PAGES, send, settle, clearAll, pending };
