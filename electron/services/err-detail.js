'use strict';
/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 新增统一错误详描器（调试模式报错详尽化）：
 *   logger / ipc/shared / api/mcp / api/server 四处边界共用这一份实现，不再各自拼 err.stack
 *   （no-duplicate-code：详描判据只有一处）。
 *
 * 【概念对齐：调试模式（debug mode）】
 *   业界惯例：调试模式开启时，错误输出附带完整堆栈（stack trace）、错误原因链（Error cause，ES2022 标准，
 *   见 MDN Error/cause）与上下文（操作名/参数/耗时）；关闭时只给简短消息，不把内部路径暴露给普通使用者
 *   （OWASP Error Handling：内部细节只在 debug 下暴露）。本模块只负责「展开」这一件事，
 *   是否调用、调用后往哪输出由调用方按 `logger.isDebug()` 决定。
 *
 * 输出形态（可 grep、可读、不截断 stack）：
 *   Error: top-boom
 *     code: E_TOP
 *     prop.extraField: x
 *     stack:
 *       Error: top-boom
 *           at ...
 *     caused by (1): Error: root-boom
 *       stack: ...
 *     context:
 *       tool: get_post
 *       args: {"id":999999}
 */

/** 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 调用点栈占位文案集中在本模块（本文件只输出日志/调试文本，按 standardize 白名单登记） */
const CALL_SITE_NOTE = '（调用方未传错误对象，以下为调用点堆栈）';
/** cause 链最多展开层数（防病态链条把日志撑爆；循环引用另有 WeakSet 兜底） */
const MAX_CAUSE_DEPTH = 8;
/** 单个属性值的最大输出长度（字符） */
const MAX_VALUE_LEN = 4000;
/** describeArgs 单行摘要的最大总长 */
const MAX_ARGS_LEN = 800;
/** describeArgs 单个字符串值的最大长度 */
const MAX_ARG_VALUE_LEN = 200;
/** 敏感键名：值的真实内容绝不落日志 / 不返回给调用方（脱敏为 ***） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.509 · 敏感键补 authorization/cookie/api-key：
 *   抓接入身份现场日志时请求头里的 Bearer 令牌/Cookie/API Key 必须脱敏，仍走 describeArgs 单一判据。 */
const SENSITIVE_KEY = /pass(word|wd)?|pwd|token|secret|ticket|answer|sec_?qa|op_?code|ai_?code|authorization|cookie|api[-_]?key/i;
/** 精确匹配的敏感键：操作码（IPC opcode/aicode 的 p.code / oldCode）与安全问答（p.qa）——
 *   不用后缀正则是为了不误伤 fieldCode / regionCode 等业务参数 */
function isSensitiveKey(k) {
  return SENSITIVE_KEY.test(k) || /^(code|oldCode|newCode|qa)$/i.test(k);
}
/** 常见错误字段：单独成行，比塞进 prop.* 更易读 */
const KNOWN_FIELDS = ['code', 'errno', 'syscall', 'path', 'reason', 'status'];
const SKIP_KEYS = new Set(['name', 'message', 'stack', 'cause', 'errors', ...KNOWN_FIELDS]);

function isErrorLike(v) {
  return (
    v instanceof Error ||
    (v && typeof v === 'object' && typeof v.stack === 'string' && typeof v.message === 'string')
  );
}

function safeString(v) {
  try {
    return String(v);
  } catch (e) {
    return '[unprintable]';
  }
}

function truncate(s, max) {
  const str = safeString(s);
  return str.length > max ? str.slice(0, max) + '…' : str;
}

/** 安全序列化：循环引用 / 函数 / BigInt / 深嵌套都不抛错 */
function jsonSafe(v, depth, seen) {
  if (v === null) return null;
  const t = typeof v;
  if (t === 'string') return truncate(v, MAX_VALUE_LEN);
  if (t === 'number' || t === 'boolean') return v;
  if (t === 'bigint') return `${v}n`;
  if (t === 'undefined') return '[undefined]';
  if (t === 'function') return `[Function: ${v.name || 'anonymous'}]`;
  if (t === 'symbol') return safeString(v);
  if (v instanceof Error) {
    return { name: v.name, message: v.message, ...(v.code !== undefined ? { code: v.code } : {}) };
  }
  if (seen.has(v)) return '[Circular]';
  if (depth > 6) return '[Object]';
  seen.add(v);
  if (Array.isArray(v)) return v.slice(0, 50).map(x => jsonSafe(x, depth + 1, seen));
  const out = {};
  const keys = Object.keys(v).slice(0, 80);
  for (const k of keys) out[k] = jsonSafe(v[k], depth + 1, seen);
  return out;
}

function toJson(v) {
  try {
    const s = JSON.stringify(jsonSafe(v, 0, new WeakSet()));
    return s === undefined ? safeString(v) : truncate(s, MAX_VALUE_LEN);
  } catch (e) {
    return '[unserializable]';
  }
}

function valueText(v) {
  if (v === null) return 'null';
  if (v === undefined) return 'undefined';
  const t = typeof v;
  if (t === 'string') return truncate(v, MAX_VALUE_LEN);
  if (t === 'number' || t === 'boolean' || t === 'bigint') return safeString(v);
  if (t === 'function') return `[Function: ${v.name || 'anonymous'}]`;
  if (t === 'symbol') return safeString(v);
  return toJson(v);
}

function headerOf(err) {
  if (isErrorLike(err)) {
    const name = safeString(err.name || 'Error');
    const msg = err.message == null ? '' : safeString(err.message);
    return msg ? `${name}: ${msg}` : `${name}: (无消息)`;
  }
  if (err === null) return 'null';
  if (err === undefined) return 'undefined';
  if (typeof err === 'object') return `值: ${toJson(err)}`;
  return `值: ${safeString(err)}`;
}

/**
 * 递归渲染一个错误节点（含 code/props/stack/cause/errors）。
 * @param {*} err 任意错误/值
 * @param {string[]} lines 输出行累加器
 * @param {number} base 本层基础缩进（空格数）
 * @param {number} depth cause 层号（0 = 顶层）
 * @param {WeakSet} seen 已展开对象（防循环引用）
 */
function renderNode(err, lines, base, depth, seen) {
  const pad = ' '.repeat(base);
  const isObj = err && (typeof err === 'object' || typeof err === 'function');
  if (depth > 0 && isObj && seen.has(err)) {
    lines.push(`${pad}caused by (${depth}): [循环引用：该错误对象已在上层展开]`);
    return;
  }
  if (isObj) seen.add(err);
  lines.push(`${pad}${depth === 0 ? '' : `caused by (${depth}): `}${headerOf(err)}`);
  if (!isObj) return;

  for (const k of KNOWN_FIELDS) {
    if (err[k] !== undefined && err[k] !== null && err[k] !== '') {
      lines.push(`${pad}  ${k}: ${valueText(err[k])}`);
    }
  }
  for (const k of Object.keys(err)) {
    if (SKIP_KEYS.has(k)) continue;
    lines.push(`${pad}  prop.${k}: ${valueText(err[k])}`);
  }
  if (err.stack) {
    lines.push(`${pad}  stack:`);
    for (const ln of safeString(err.stack).split('\n')) lines.push(`${pad}    ${ln}`);
  }
  if (Array.isArray(err.errors) && err.errors.length) {
    err.errors.forEach((sub, i) => {
      if (sub && typeof sub === 'object' && seen.has(sub)) {
        lines.push(`${pad}  errors[${i}]: [循环引用：该错误对象已在上层展开]`);
        return;
      }
      lines.push(`${pad}  errors[${i}]:`);
      renderNode(sub, lines, base + 4, 0, seen);
    });
  }
  if (err.cause !== undefined) {
    const c = err.cause;
    if (c && typeof c === 'object' && seen.has(c)) {
      lines.push(`${pad}  [循环] cause 指向已展开过的错误，停止展开`);
    } else if (depth + 1 > MAX_CAUSE_DEPTH) {
      lines.push(`${pad}  caused by: [超过 ${MAX_CAUSE_DEPTH} 层，停止展开]`);
    } else {
      renderNode(c, lines, base + 2, depth + 1, seen);
    }
  }
}

/**
 * 把错误展开成多行详尽文本。
 * @param {*} err 错误对象 / 任意值
 * @param {object} [opts]
 * @param {object} [opts.context] 调用方附加上下文（工具名、参数摘要、耗时等）
 * @returns {string}
 */
function formatError(err, opts = {}) {
  const lines = [];
  renderNode(err, lines, 0, 0, new WeakSet());
  if (opts.context && typeof opts.context === 'object') {
    const entries = Object.entries(opts.context);
    if (entries.length) {
      lines.push('  context:');
      for (const [k, v] of entries) {
        lines.push(`    ${k}: ${typeof v === 'string' ? v : valueText(v)}`);
      }
    }
  }
  return lines.join('\n');
}

/** 脱敏 + 截断：给参数摘要用（对象逐层拷贝，敏感键替换成 ***） */
function redact(v, depth, seen) {
  if (v === null || v === undefined) return v;
  const t = typeof v;
  if (t === 'string') return truncate(v, MAX_ARG_VALUE_LEN);
  if (t === 'number' || t === 'boolean') return v;
  if (t === 'bigint') return `${v}n`;
  if (t === 'function') return '[Function]';
  if (t === 'symbol') return safeString(v);
  if (depth > 5) return '[Object]';
  if (seen.has(v)) return '[Circular]';
  seen.add(v);
  if (Array.isArray(v)) return v.slice(0, 30).map(x => redact(x, depth + 1, seen));
  const out = {};
  for (const k of Object.keys(v).slice(0, 60)) {
    if (isSensitiveKey(k)) out[k] = '***';
    else out[k] = redact(v[k], depth + 1, seen);
  }
  return out;
}

/**
 * 生成单行脱敏参数摘要（用于日志与 MCP 调试块）。
 * @param {*} args 入参（对象/数组/原始值/undefined）
 * @returns {string} JSON 字符串；undefined → ''
 */
function describeArgs(args) {
  if (args === undefined) return '';
  if (args === null) return 'null';
  let s;
  try {
    s = JSON.stringify(redact(args, 0, new WeakSet()));
  } catch (e) {
    s = safeString(args);
  }
  if (s === undefined) s = safeString(args);
  return truncate(s, MAX_ARGS_LEN);
}

module.exports = { formatError, describeArgs, CALL_SITE_NOTE };
