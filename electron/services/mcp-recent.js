'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 新建 MCP 最近调用环形缓冲：
 *   工具面板「最近调用」区的唯一数据源（主进程内存态，不落盘）；与运行日志/审计分开——这里只保留可读摘要，最多 MAX 条。 */
const MAX = 30;
const entries = [];

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 记录一条调用（最新在前，超出上限截断） */
function record(e) {
  const x = e && typeof e === 'object' ? e : {};
  entries.unshift({
    time: Number(x.time) || Date.now(),
    method: String(x.method || '').slice(0, 60),
    tool: String(x.tool || '').slice(0, 80),
    ok: x.ok !== false,
    ms: Math.max(0, Number(x.ms) || 0),
    peer: String(x.peer || '').slice(0, 120)
  });
  if (entries.length > MAX) entries.length = MAX;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 读取快照（副本，避免渲染层改到内部数组） */
function recent() {
  return entries.map(x => ({ ...x }));
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 清空（切账户 / 测试夹具用） */
function clear() {
  entries.length = 0;
}

module.exports = { record, recent, clear, MAX };
