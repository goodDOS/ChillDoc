'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新建「操作来源上下文」：把 MCP 客户端身份沿调用链带到 db 层，
 * 让创建/修改/删除的署名与审计自动带上来路，而不是每个工具各自拼一遍字符串。
 *
 * 【为什么要 AsyncLocalStorage，而不是给 db 函数多加一个参数】
 *   写入链路是「HTTP 请求 → dispatch → tool.run → db.savePost/saveVersion → audit」，
 *   中间隔着 3 层。给每层加 actor 参数意味着：
 *     ① 每个工具都要记得传，新增工具漏传就退化成「真人操作」—— 印记消失且无人报错；
 *     ② db 的公开函数签名被横切关注点污染，测试与 IPC 调用点全要跟着改。
 *   AsyncLocalStorage 让「这次调用是谁发起的」成为隐式上下文，作用域由入口一次性划定，
 *   db 层只读不传。Node 的 ALS 跨 await 保持，MCP 的异步工具（export_site / ui_click）不会丢。
 *
 * 【为什么单独成模块】
 *   署名（author_name / 版本 user_name）与审计 detail 必须同源。两处各拼一次，
 *   就会出现「版本里写 WorkBuddy、审计里写 undici」这种对不上的情况。
 *
 * 【边界】
 *   只有 MCP HTTP 入口会 run() 上下文；真人从界面操作时上下文为空，
 *   displayName() 返回空串、auditMark() 返回 null，调用方自然回落到账户名 —— 不需要 if 分支散布在各处。
 */
const { AsyncLocalStorage } = require('async_hooks');

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 进程级单例（ALS 本身无状态，store 随 run 回调生灭） */
const als = new AsyncLocalStorage();

/** 署名与审计字段的长度上限：写入库的字必须可展示、可 grep，不能无限长 */
const MAX_NAME = 80;

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 统一清洗：分号/换行会破坏 detail 的 `a=b;c=d` 结构，替换为空格 */
function clean(v, max = MAX_NAME) {
  return String(v == null ? '' : v)
    .replace(/[;\r\n]+/g, ' ')
    .trim()
    .slice(0, max);
}

/**
 * 在指定来源上下文中执行 fn。
 * @param {{source:string, client?:string, version?:string, model?:string, ua?:string, displayName?:string}} meta
 * @param {Function} fn
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新增：入口划定作用域（HTTP 层每条请求一次） */
function run(meta, fn) {
  return als.run(meta || null, fn);
}

/** 当前上下文（无则 null）。测试与排障用 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新增 */
function current() {
  return als.getStore() || null;
}

/**
 * 人类可读署名：写进 posts.author_name / post_versions.user_name。
 * 无 MCP 上下文返回空串 —— 调用方据此回落账户名（不要在这里返回「系统」，那会覆盖真人名）。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新增：署名唯一来源 */
function displayName() {
  const c = als.getStore();
  if (!c) return '';
  const name = clean(c.displayName);
  return name ? name.slice(0, MAX_NAME) : '';
}

/**
 * 审计标记：机器可读的来路字段。
 * @returns {{by:string, client:string, model:string}|null}
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新增：审计标记（无上下文返回 null） */
function auditMark() {
  const c = als.getStore();
  if (!c) return null;
  const client = clean([c.client, c.version].filter(Boolean).join(' ')) || 'unknown';
  /* 协议不携带模型；未显式声明就记 unset，绝不猜测（见 services/mcp-peer.js 的概念对齐说明） */
  const model = clean(c.model) || 'unset';
  return { by: clean(c.source) || 'mcp', client, model };
}

/**
 * 把审计标记拼成 detail 后缀：`by=mcp;client=WorkBuddy 1.2.3;model=claude-sonnet-4.5`
 * 与既有 `source=mcp-direct;tool=...` 同一套 ASCII 键值风格，可跨语言 grep。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新增：detail 后缀格式化 */
function formatAuditMark(mark) {
  if (!mark) return '';
  return `by=${mark.by};client=${mark.client};model=${mark.model}`;
}

module.exports = { run, current, displayName, auditMark, formatAuditMark, MAX_NAME };
