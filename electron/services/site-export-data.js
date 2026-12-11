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
function loadPosts(scope, ids) {
  /* 未知范围一律按 'all'：调用方可能来自 MCP 的自由字符串，隐式落 else 分支太脆 */
  const mode = scope === 'one' || scope === 'ids' ? scope : 'all';
  let rows;
  if (mode === 'one') {
    const id = Array.isArray(ids) && ids.length ? ids[0] : null;
    rows = id ? [db.getPost(id)].filter(Boolean) : [];
  } else if (mode === 'ids') {
    rows = (Array.isArray(ids) ? ids : []).map(id => db.getPost(id)).filter(Boolean);
  } else {
    rows = db.postsWithFields({}).map(r => db.getPost(r.id)).filter(Boolean);
  }
  const meta = new Map();
  try {
    for (const r of db.postsWithFields({})) meta.set(String(r.id), r);
  } catch (e) { /* 索引库未开时降级：元信息留空，站点仍可生成 */ }
  return rows.map(p => {
    const m = meta.get(String(p.id)) || {};
    return { ...p, rname: p.rname || m.rname || '', cname: p.cname || m.cname || '', tnames: p.tnames || m.tnames || '' };
  });
}

module.exports = { loadPosts };
