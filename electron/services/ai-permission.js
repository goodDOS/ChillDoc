'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 新建：AI 权限矩阵（发展方案 CloseBook.544 第 2 阶段任务 2.1）
 *
 * 【概念对齐（AI Permission Matrix / capability × resource × operation，OWASP LLM06 Excessive Agency）】
 *   把「AI 能对哪个对象做什么操作、是否需要人确认」显式建模成**可读写的规则表**，默认最严（deny by default）；
 *   判定只在服务层这一处函数（decide）完成，MCP 工具过滤 / 写工具闸门 / 确认票判定全部消费它的结果 ——
 *   不允许任何调用点自己再写一套 if 链（历史踩坑：两处各判，一处漏改就成了漏洞）。
 *
 * 【与既有三闸的关系（不替换，只在上面收窄/放行）】
 *   既有三闸：① AI 专用码（ai-write.gate）② 写总开关 api.allowAiCode ③ 删除确认票（NEEDS_CONFIRM）。
 *   矩阵只回答两件事：
 *     allow   —— 这类操作在这个分区/字段上是否被允许（默认：读 true、写 false、删 false）→ 拒绝时 gate 回 reason='matrix-denied'
 *     confirm —— 即使允许，是否仍需要人的一次性确认票（默认：写 true、删 true）
 *   所以写总开关、AI 码、确认票三道既有闸一个都不会被绕过；矩阵只是在更前面的位置决定「能不能走到那三道闸」。
 *
 * 【数据落点】
 *   settings 表一条 JSON：`ai.permissionMatrix`（不新开表，随账户业务库加密落盘；setSettingSafe 白名单需登记该 key）。
 *   形状 { version:1, defaults:{read,write,delete,confirmWrite,confirmDelete}, regions:{'<id>':{...}}, fields:{'<code>':{...}} }。
 *   缺省/损坏一律回退 DEFAULT_MATRIX（最严），读不到绝不等于放行。
 */
const db = require('../db');

/** settings 表键名（与设置白名单登记处一致，单一来源） */
const KEY = 'ai.permissionMatrix';

/** 默认矩阵（最严）：只读放开、写/删关闭、写/删都要确认 */
const DEFAULT_MATRIX = Object.freeze({
  version: 1,
  defaults: Object.freeze({ read: true, write: false, delete: false, confirmWrite: true, confirmDelete: true }),
  regions: Object.freeze({}),
  fields: Object.freeze({})
});

const BOOL_KEYS = ['read', 'write', 'delete', 'confirmWrite', 'confirmDelete'];

/** 只保留已知布尔键（其余忽略），undefined 不覆盖 */
function pickFlags(src) {
  const out = {};
  if (!src || typeof src !== 'object') return out;
  for (const k of BOOL_KEYS) {
    if (typeof src[k] === 'boolean') out[k] = src[k];
  }
  return out;
}

/** 规范化矩阵：缺省回退最严、未知键丢弃、深拷贝（不暴露内部冻结对象） */
function normalize(m) {
  const src = m && typeof m === 'object' ? m : {};
  const defaults = { ...DEFAULT_MATRIX.defaults, ...pickFlags(src.defaults) };
  const regions = {};
  if (src.regions && typeof src.regions === 'object') {
    for (const [id, v] of Object.entries(src.regions)) {
      const k = String(id || '').trim();
      if (!k) continue;
      const f = pickFlags(v);
      if (Object.keys(f).length) regions[k] = f;
    }
  }
  const fields = {};
  if (src.fields && typeof src.fields === 'object') {
    for (const [code, v] of Object.entries(src.fields)) {
      const k = String(code || '').trim();
      if (!k) continue;
      const f = pickFlags(v);
      if (Object.keys(f).length) fields[k] = f;
    }
  }
  return { version: 1, defaults, regions, fields };
}

/** 读当前账户矩阵（未配置/读取失败 → 默认最严） */
function getMatrix() {
  try {
    const v = db.getSetting(KEY);
    if (!v) return normalize(DEFAULT_MATRIX);
    return normalize(v);
  } catch (e) {
    return normalize(DEFAULT_MATRIX);
  }
}

/**
 * 写矩阵（设置页改动 / 测试直接调）：经 setSettingSafe 落审计 + 白名单，并立即 persistNow（安全配置不允许 500ms debounce 丢）。
 * @param {string} uid
 * @param {object} partial 全量或局部矩阵（缺的字段回退最严）
 */
function setMatrix(uid, partial) {
  const m = normalize(partial);
  db.setSettingSafe(KEY, m, uid);
  try {
    db.persistNow();
  } catch (e) {
    /* 落盘失败不阻断（内存态已生效） */
  }
  return m;
}

/** 恢复默认（最严） */
function resetMatrix(uid) {
  return setMatrix(uid, DEFAULT_MATRIX);
}

/**
 * 合并「该操作的基线权限」与「分区/字段覆写」。
 * 生效规则：按优先级 field > region > defaults，逐键回退（未覆写的键用上一级）。
 * 一个对象可以列多个 region/field；**任一命中拒绝即拒绝**（最严胜出，避免多对象写时漏判一个）。
 */
function effective(defaults, regions, fields, regionId, fieldCode) {
  const r = regionId == null ? null : regions[String(regionId)];
  const f = fieldCode ? fields[String(fieldCode)] : null;
  const val = (k) => {
    if (f && typeof f[k] === 'boolean') return f[k];
    if (r && typeof r[k] === 'boolean') return r[k];
    return !!defaults[k];
  };
  return {
    read: val('read'),
    write: val('write'),
    delete: val('delete'),
    confirmWrite: val('confirmWrite'),
    confirmDelete: val('confirmDelete')
  };
}

/**
 * 唯一判定函数：AI 能否对本工具/目标执行该操作，是否需要确认票。
 *
 * @param {string} uid 当前账户
 * @param {{tool:string, kind?:'read'|'write'|'delete', regionId?:number|string, fieldCode?:string, regions?:Array, fields?:Array}} meta
 *   meta 由调用方从**工具定义**派生（READ_ONLY → read、NEEDS_CODE → delete、ALLOWED → write），不手写。
 *   regions/fields 可给多值：任一命中拒绝 → 拒绝。
 * @returns {{allow:boolean, confirm:boolean, reason:string}}
 */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 唯一判定函数 decide（分区×字段×操作×确认，单一来源）
function decide(uid, meta) {
  const m = getMatrix();
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 读工具不受矩阵写/删开关限制（默认 read=true，且读的判定只看 read 旗标，不因写/删关闭而误拒） */

  const kind = meta && ['read', 'write', 'delete'].includes(meta.kind) ? meta.kind : 'read';
  const rList = [];
  if (meta && Array.isArray(meta.regions) && meta.regions.length) rList.push(...meta.regions);
  else if (meta && meta.regionId != null && meta.regionId !== '') rList.push(meta.regionId);
  if (!rList.length) rList.push(null);
  const fList = [];
  if (meta && Array.isArray(meta.fields) && meta.fields.length) fList.push(...meta.fields);
  else if (meta && meta.fieldCode) fList.push(meta.fieldCode);
  if (!fList.length) fList.push(null);

  let worst = null;
  for (const rid of rList) {
    for (const fc of fList) {
      const e = effective(m.defaults, m.regions, m.fields, rid, fc);
      /* 迭代顺序只影响拒绝细节的 reason，不影响 allow/confirm 的并集口径 */
      if (!worst) worst = e;
      /* 合并口径：任一拒绝即拒绝；confirm 任一生效即需确认 */
      worst = {
        read: worst.read && e.read,
        write: worst.write && e.write,
        delete: worst.delete && e.delete,
        confirmWrite: worst.confirmWrite || e.confirmWrite,
        confirmDelete: worst.confirmDelete || e.confirmDelete
      };
    }
  }
  const e = worst || effective(m.defaults, m.regions, m.fields, null, null);
  const allow = kind === 'read' ? e.read : kind === 'write' ? e.write : e.delete;
  const confirm = kind === 'delete' ? e.confirmDelete : kind === 'write' ? e.confirmWrite : false;
  return { allow: !!allow, confirm: !!confirm, reason: allow ? 'ok' : 'matrix-denied', kind };
}

/**
 * 按工具名派生 kind（'read' | 'write' | 'delete'）—— 判定维度来自既有权威集合
 * （READ_ONLY / NEEDS_CODE(from ai-write) / NEEDS_CONFIRM），不手抄第二份清单。
 * 调用方（tools.js）已持有这些集合，可自行传 kind；此处提供无依赖的 fallback 供 report / 测试用。
 * @param {string} tool
 */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · kindOfTool 从 NEEDS_CODE/READ_ONLY 派生（不手抄清单）
function kindOfTool(tool) {
  const name = String(tool || '');
  /* 延迟 require 避免循环依赖（tools.js 也会 require 本模块） */
  try {
    const aiWrite = require('./ai-write');
    if (aiWrite.NEEDS_CODE && aiWrite.NEEDS_CODE.has(name)) return 'delete';
    const tools = require('../api/tools');
    if (tools.READ_ONLY && tools.READ_ONLY.has(name)) return 'read';
  } catch (e) {
    /* 加载顺序异常时按最严的写处理（不会误放行） */
    return 'write';
  }
  return 'write';
}

/**
 * 给 UI 的只读快照：矩阵 + 每个工具的生效结论（group/kind 来自工具清单的既有派生子集，不另抄清单）。
 * @param {Array<{name:string,kind:string}>} tools 由 tools.js 传入（tools.js 依赖本模块会形成循环，故由调用方注入）
 */
function describe(tools) {
  const m = getMatrix();
  const rows = (tools || []).map((t) => {
    const kind = t.kind || kindOfTool(t.name);
    const d = decide(null, { tool: t.name, kind });
    return { name: t.name, kind, allow: d.allow, confirm: d.confirm };
  });
  return { matrix: m, tools: rows };
}

module.exports = {
  KEY,
  DEFAULT_MATRIX,
  normalize,
  getMatrix,
  setMatrix,
  resetMatrix,
  effective,
  decide,
  describe,
  kindOfTool
};
