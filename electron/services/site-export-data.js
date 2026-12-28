'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 网站导出取数单一来源：IPC 与 MCP export_site 共用，避免两处各拼一遍 postsWithFields/getPost
 *
 * 为什么单独一层：取数要处理「列表查询有 rname/cname/tnames、getPost 没有」这个差异，
 * 两处各写一遍必然漏字段（Beta.448 的 IPC 版就是这么补的）。收敛到这里，新增调用方只传 scope/ids。
 */
const db = require('../db');

/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · loadPosts 收敛为取数单一来源（IPC 与 MCP export_site 共用，避免两套元信息回填）
 * 按范围取文档，统一补齐正文与元信息（rname/cname/tnames 从列表索引回填）
 */
function loadPosts(scope, ids, opts = {}) {
  /* 未知范围一律按 'all'：调用方可能来自 MCP 的自由字符串，隐式落 else 分支太脆 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 显式 includeDrafts 开关（默认 false 仅已发布） */
  const includeDrafts = opts && opts.includeDrafts === true;
  const mode = scope === 'one' || scope === 'ids' ? scope : 'all';
  let rows;
  if (mode === 'one') {
    const id = Array.isArray(ids) && ids.length ? ids[0] : null;
    rows = id ? [db.getPost(id)].filter(Boolean) : [];
  } else if (mode === 'ids') {
    rows = (Array.isArray(ids) ? ids : []).map(id => db.getPost(id)).filter(Boolean);
  } else {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · all 模式含草稿时必须显式 anyStatus（默认列表只回已发布），否则开关形同虚设 */
    rows = db.postsWithFields(includeDrafts ? { anyStatus: true } : {}).map(r => db.getPost(r.id)).filter(Boolean);
  }
  const meta = new Map();
  try {
    for (const r of db.postsWithFields(includeDrafts ? { anyStatus: true } : {})) meta.set(String(r.id), r);
  } catch (e) { /* 索引库未开时降级：元信息留空，站点仍可生成 */ }
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 草稿/模板口径统一：三种 scope 默认只导出已发布（status==='published'），
   *   与列表查询默认过滤一致；只有显式 opts.includeDrafts===true 才纳入草稿/模板（IPC 与 MCP 同参同名），单篇/按 id 不再绕过。 */
  return rows
    .filter(p => p && (includeDrafts || p.status === 'published'))
    .map(p => {
      const m = meta.get(String(p.id)) || {};
      return { ...p, rname: p.rname || m.rname || '', cname: p.cname || m.cname || '', tnames: p.tnames || m.tnames || '' };
    });
}

module.exports = { loadPosts };
