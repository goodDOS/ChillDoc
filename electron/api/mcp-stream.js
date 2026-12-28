'use strict';
/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 新建：MCP 通知通道（进度通知 + 取消）单一来源。
 *
 * 【为什么现在建，而不是等某个具体长任务】
 *   Beta.522 的决策是「触发才做」——触发条件是「出现秒级以上、需要中途告诉客户端进展的 MCP 工具」。
 *   本轮用户选了「C 做了」：先把通道按协议口径建好，让后续任何长任务工具只需 `emitProgress()` 一行，
 *   不必再改协议层与 HTTP 层（两处各改一次就是两类故障面）。
 *
 * 【概念联网对齐（concept-web-align）】
 *   · MCP streamable HTTP：服务端可在同一条 SSE 流（`GET /mcp` → `text/event-stream`）上向客户端推 JSON-RPC 通知；
 *     进度通知是 `notifications/progress`，取消是 `notifications/cancelled`。两者在 2024-11-05 起各版本规范均存在，
 *     不是 2026-07-28 才有；因此这里按通用形状实现，2025-03-26 客户端也认。
 *     来源：https://modelcontextprotocol.io/specification/2025-03-26/basic/utilities/progress
 *   · 进度通知的形状：{ method, params: { progressToken, progress, total?, message? } }；
 *     progressToken 由客户端在自己的请求 params._meta.progressToken 里带。
 *   · 规范允许服务端只开一条 SSE 流（streamable HTTP 的「GET 收到消息」通道），无需每条请求一个流。
 *
 * 【为什么放独立模块，不塞进 mcp.js / server.js】
 *   mcp.js 是纯 JSON-RPC 分发（不碰 HTTP），server.js 是 HTTP 门禁与响应写回；
 *   通知是「服务端主动往连接里写」的第三件事，三处职责分开，各自可独立单测。
 *
 * 【安全边界与既有门禁一致】
 *   · 不监听额外端口，复用同一条已鉴权 / 已做 Origin+Host 校验的 HTTP server。
 *   · SSE 连接不做二次鉴权绕过：GET /mcp 与 POST /mcp 走同一组门（server.js 在路由前判定）。
 *   · 客户端断开由 res 的 close 事件回收，不允许有悬挂订阅（stop() 时一并销毁）。
 */

const path = require('path');

/** 一条 SSE 连接的最长存活毫秒（客户端可随时重连；防止半开连接长期占用） */
const STREAM_TTL_MS = 30 * 60 * 1000;

/** 当前打开的 SSE 流集合：{ res, progressToken, createdAt } */
const streams = new Set();
/** 最近一次有进度的调用令牌（桌面浮窗收尾 done/error 帧据此关联；closeAll 清空） */
let activeProgressToken = '';

/**
 * 打开一条 SSE 流。返回关闭函数（幂等）。
 * @param {import('http').ServerResponse} res
 * @param {{progressToken?: string}} [opts]
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · openStream：登记 SSE 连接、发 connected 注释行、断线自动回收 */
function openStream(res, opts = {}) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store',
    Connection: 'keep-alive',
    'X-Content-Type-Options': 'nosniff'
  });
  /* SSE 注释行：立刻让客户端知道流建立（也压掉代理缓冲） */
  res.write(': connected\n\n');

  const entry = { res, progressToken: opts.progressToken || '', createdAt: Date.now() };
  streams.add(entry);

  let timer = setTimeout(() => close(), STREAM_TTL_MS);
  /* 不让保活定时器拖住进程退出（Electron 退出时不需要等这条流） */
  if (typeof timer.unref === 'function') timer.unref();

  function close() {
    if (!streams.has(entry)) return;
    streams.delete(entry);
    clearTimeout(timer);
    try {
      res.end();
    } catch {
      /* 已断开 */
    }
  }
  res.on('close', close);
  res.on('error', close);
  return close;
}

/** 把一条 JSON-RPC 通知写成 SSE 事件的帧（`event: message` + `data: <json>`） */
function frame(payload) {
  return `event: message\ndata: ${JSON.stringify(payload)}\n\n`;
}

/**
 * 广播一条 JSON-RPC 通知。按 progressToken 过滤：给了 token 就只发给带了该 token 的流（没有就发给全部）。
 * @param {object} payload 完整 JSON-RPC 通知（无 id）
 * @param {{progressToken?: string}} [opts]
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · broadcast：通知按 progressToken 路由（带 token 的流精确匹配，否则广播） */
function broadcast(payload, opts = {}) {
  const want = opts.progressToken ? String(opts.progressToken) : '';
  let n = 0;
  for (const s of [...streams]) {
    if (want && s.progressToken && s.progressToken !== want) continue;
    try {
      s.res.write(frame(payload));
      n++;
    } catch {
      streams.delete(s);
    }
  }
  return n;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 桌面端进度广播（与 SSE 同源）：
 *   McpWorkFloat 是渲染层，拿不到 SSE 流；主进程把同一条进度再发一条 IPC `mcp:progress` 到主窗口，
 *   桌面浮窗据此显示进度条 + 完成提示。无窗口/测试环境静默跳过（不抛错、不影响 MCP 客户端）。
 *   activeProgressToken 记下最近一次有进度的调用，供 tools/call 收尾发 done/error 帧关联同一任务。 */
function broadcastToWin(channel, payload) {
  try {
    /* 懒 require：mcp-stream 在 mock 环境下可独立加载（state 的路径由主进程入口保证） */
    const st = require(path.join(__dirname, '..', 'state.js'));
    if (st && st.win && !st.win.isDestroyed() && st.win.webContents) {
      st.win.webContents.send(channel, payload);
    }
  } catch {
    /* 无窗口 / 模块未就绪：静默 */
  }
}

/**
 * 进度通知：notifications/progress。
 * @param {string|number} progressToken 客户端在请求 _meta.progressToken 里给的值
 * @param {number} progress 当前进度
 * @param {number} [total] 总量（可缺省）
 * @param {string} [message] 人话描述
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · emitProgress：单入口推 notifications/progress（progressToken/progress/total/message） */
function emitProgress(progressToken, progress, total, message) {
  if (progressToken === undefined || progressToken === null || progressToken === '') return 0;
  const params = { progressToken, progress };
  if (typeof total === 'number') params.total = total;
  if (message) params.message = String(message);
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 同一进度推给桌面浮窗（mcp:progress），SSE 与桌面两消费端同源不漂移 */
  activeProgressToken = String(progressToken);
  broadcastToWin('mcp:progress', {
    progressToken: activeProgressToken,
    progress,
    total: typeof total === 'number' ? total : null,
    message: message ? String(message) : ''
  });
  return broadcast({ jsonrpc: '2.0', method: 'notifications/progress', params }, { progressToken });
}

/** 取消通知：notifications/cancelled（客户端按 requestId 取消一次已发出的请求） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · emitCancelled：单入口推 notifications/cancelled（requestId/reason） */
function emitCancelled(requestId, reason) {
  if (requestId === undefined || requestId === null) return 0;
  const params = { requestId };
  if (reason) params.reason = String(reason);
  return broadcast({ jsonrpc: '2.0', method: 'notifications/cancelled', params });
}

/** 当前打开的流数（契约与调试用；status() 也可展示） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · streamCount：给状态面板与契约读流数 */
function streamCount() {
  return streams.size;
}

/** 关闭全部流（server.stop 时调用：不能留半开连接） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · closeAll：停止服务时销毁全部 SSE 订阅 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · closeAll 追加清空 activeProgressToken（防重启后 done 帧关联旧任务） */
function closeAll() {
  for (const s of [...streams]) {
    try {
      s.res.end();
    } catch {
      /* 忽略 */
    }
  }
  streams.clear();
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 停止服务清空进度令牌（防重启后 done 帧关联到旧任务） */
  activeProgressToken = '';
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 导出 activeProgressToken 读取（契约与收尾帧关联用） */
function activeToken() {
  return activeProgressToken;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 收尾帧：phase='done'|'error'（可带 tool 名），让桌面浮窗把进度条换成完成/失败状态行 */
function emitProgressEnd(phase, tool) {
  if (!activeProgressToken) return;
  broadcastToWin('mcp:progress', {
    progressToken: activeProgressToken,
    phase: phase === 'error' ? 'error' : 'done',
    ...(tool ? { tool: String(tool) } : {})
  });
}

module.exports = { openStream, broadcast, emitProgress, emitCancelled, streamCount, closeAll, STREAM_TTL_MS, activeToken, emitProgressEnd };
