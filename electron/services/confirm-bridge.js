'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新建「删除确认桥」：
 * 把 MCP 的删除请求变成应用内的一个确认框，用户点「允许」才拿得到一次性确认票。
 *
 * 【与 ui-bridge 复用同一套请求/回执通道，但语义相反】
 *   ui-bridge 是「AI 指挥界面做事」；本模块是「界面替人向 AI 要许可」。两者都用 requestId + 超时 + 一次性 Promise，
 *   因为要解决的是同一个问题：主进程把事交给渲染层后，必须等一个明确的结果，而不是发出去就当成功。
 *
 * 【超时为什么算拒绝，而不是放行】
 *   确认框没人点（用户离开、界面崩了）时，如果超时等于放行，那闸门就形同虚设。
 *   这里超时返回 approved:false，工具报「需要确认」，AI 拿不到票 —— fail closed。
 *
 * 【为什么窗口由本模块自己取（不接受调用方注入 send）】
 *   tools-write 在主进程深处被 MCP 的 HTTP 处理链调用，若在此处 require('state') 的时机
 *   早于 webContents 就绪，注入的 send 就会一直是空引用 —— 而空引用会让确认框永远弹不出来，
 *   表现为「AI 删东西静默失败」。所以每次 ask 时现取 state.win，与本仓其它「发到界面」的模块同口径。
 */
const crypto = require('crypto');
const { getLog } = require('./logger');

/** 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 等人点确认的耐心 2 分钟（与确认票 TTL 对齐） */
const WAIT_MS = 2 * 60 * 1000;
/**
 * 实际使用的等待上限：生产恒等于 WAIT_MS，只有测试会临时改小它。
 * 单独留一个可变出口，是为了能**真跑一次超时分支** —— 否则「超时放行」这种最危险的
 * 变异只能靠读代码判断，契约也就守不住 fail-closed（第一版活性变异实测就是这个洞）。
 */
let waitMs = WAIT_MS;
/** 同时最多挂几个确认（多开客户端同时删时别把界面堆满） */
const MAX_PENDING = 8;

/** requestId → { resolve, timer, payload } */
const pending = new Map();

/** 改到界面：与 ui-bridge 同一取窗逻辑（延迟 require 防循环依赖） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 取窗：每次现取 state.win，避免注入的空引用让确认框静默弹不出来 */
function channelSender() {
  const state = require('../state');
  return state && state.win && !state.win.isDestroyed() ? state.win : null;
}

/**
 * 向界面发起一次确认，等结果。
 * @param {{tool:string, entity:string, id:number|string, title:string, peer:string, model:string}} p
 * @returns {Promise<{approved:boolean, token?:string, reason?:string}>}
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新增：等一个明确的人为结果（超时=拒绝，无窗口直接拒绝） */
function ask(payload) {
  if (pending.size >= MAX_PENDING) {
    getLog().warn('[MCP] 待确认的删除请求过多，本次直接拒绝');
    return Promise.resolve({ approved: false, reason: 'busy' });
  }
  const win = channelSender();
  /* 窗口不在（已关闭到托盘并销毁 / 无头模式）：没人能点确认，直接拒绝，不留悬空 Promise */
  if (!win) {
    getLog().warn(`[MCP] 删除确认无处可问（${payload && payload.tool}），按拒绝处理`);
    return Promise.resolve({ approved: false, reason: 'no-window' });
  }
  const requestId = crypto.randomBytes(12).toString('hex');
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      pending.delete(requestId);
      getLog().warn(`[MCP] 删除确认超时（${payload.tool}），按拒绝处理`);
      resolve({ approved: false, reason: 'timeout' });
    }, waitMs);
    pending.set(requestId, { resolve, timer, payload });
    try {
      win.webContents.send('confirm:request', { requestId, ...payload });
    } catch (e) {
      clearTimeout(timer);
      pending.delete(requestId);
      resolve({ approved: false, reason: 'send-failed' });
    }
  });
}

/**
 * 渲染层回执。
 * @param {{requestId:string, approved:boolean, token?:string}} r
 * @returns {boolean} 是否命中了一个挂起的请求（重复/过期回执返回 false，不报错）
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新增：回执入口（一次性，拿到即删） */
function settle(r) {
  const id = String((r && r.requestId) || '');
  const rec = pending.get(id);
  if (!rec) return false;
  pending.delete(id);
  clearTimeout(rec.timer);
  rec.resolve({
    approved: !!(r && r.approved),
    token: String((r && r.token) || ''),
    reason: String((r && r.reason) || '')
  });
  return true;
}

/** 仅在测试里改小等待上限：返回可恢复原值的函数（生产代码不要调用） */
function __setWaitMs(ms) {
  const prev = waitMs;
  waitMs = Math.max(1, parseInt(ms, 10) || 1);
  return () => {
    waitMs = prev;
  };
}

/** 待确认数（测试与浮窗展示用） */
function size() {
  return pending.size;
}

/**
 * 现在能不能问人。
 * 判据只有两处：窗口在（能弹框）且队列没满（能排进去）。
 * 供 MCP 协议层在**调用工具之前**给一个立刻可读的 CONFIRM_REQUIRED，而不是让 AI 白等两分钟。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新增：确认通道可用性（唯一判据，协议层只调用不复制） */
function canAsk() {
  return pending.size < MAX_PENDING && !!channelSender();
}

/** 取一条挂起请求的载荷（排障用：知道卡在哪条确认上） */
function describePending() {
  return Array.from(pending.values()).map(r => ({
    tool: r.payload && r.payload.tool,
    entity: r.payload && r.payload.entity,
    id: r.payload && r.payload.id
  }));
}

/** 应用退出 / 切账户：把所有挂起的确认按拒绝收尾，不留悬空 Promise */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新增：退出/切账户即全部拒绝 */
function cancelAll(reason) {
  for (const [id, rec] of pending) {
    clearTimeout(rec.timer);
    rec.resolve({ approved: false, reason: reason || 'cancelled' });
    pending.delete(id);
  }
}

module.exports = { ask, settle, size, canAsk, describePending, cancelAll, WAIT_MS, __setWaitMs };
