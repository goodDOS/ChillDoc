/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 新建：文档级双链与反链（post_links 表读写、标题重命名联动、反链查询）
 *
 * 【模型】
 *   · 出链：每篇文档正文里的 [[标题]] / [[标题|别名]] / [[标题#锚点]] / [[id:<n>|别名]]，
 *     保存时解析并落 post_links（source_id → target_id / target_title / raw）。
 *   · 反链：按 target_id 反查 source_id，排除已删除与模板文档。
 *   · 重命名联动（feature-linkage）：标题是「产出」，全库正文的 [[ ]] 与 post_links 是消费端；
 *     改标题时重写引用方正文的标题段（保留别名/锚点）+ 重建其链接表，保证反链不丢（Obsidian 语义）。
 *   · 重名消歧：标题不唯一时按「已发布优先 + id 最小」解析；需要精确指向时用 [[id:<n>|别名]] 兜底。
 */
'use strict';
const core = require('./core');
const { all, get, run, nowIso } = core;

const WIKI_RE = /\[\[([^[\]<>\n]{1,400})\]\]/g;
const ID_FORM_RE = /^id:(\d+)$/i;

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 纯函数：拆解 [[标题#锚点|别名]] 为三段（解析与重写共用同一口径） */
function splitRaw(raw) {
  let body = String(raw == null ? '' : raw).trim();
  if (body.length > 400) body = body.slice(0, 400);
  let alias = '';
  const pipe = body.indexOf('|');
  if (pipe >= 0) {
    alias = body.slice(pipe + 1).trim().slice(0, 200);
    body = body.slice(0, pipe).trim();
  }
  let anchor = '';
  const hash = body.indexOf('#');
  if (hash >= 0) {
    anchor = body.slice(hash + 1).trim().slice(0, 200);
    body = body.slice(0, hash).trim();
  }
  return { title: body, alias, anchor };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 从正文 HTML 提取去重后的 [[…]] 原始内容（去标签后匹配，避免误吃属性） */
function extractRawLinks(html) {
  const text = String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ');
  const out = [];
  const seen = new Set();
  WIKI_RE.lastIndex = 0;
  let m;
  while ((m = WIKI_RE.exec(text))) {
    const raw = m[1].trim();
    if (!raw || seen.has(raw)) continue;
    seen.add(raw);
    out.push(raw);
  }
  return out;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 解析单条链接目标（id: 形式精确；标题形式多篇同名取已发布优先、id 最小） */
function resolveLink(raw) {
  const parts = splitRaw(raw);
  let row = null;
  const idm = ID_FORM_RE.exec(parts.title);
  if (idm) {
    row = get("SELECT id, title FROM posts WHERE id=? AND deleted_at IS NULL AND status<>'template'", [Number(idm[1])]);
  } else if (parts.title) {
    row = get(
      "SELECT id, title FROM posts WHERE title=? AND deleted_at IS NULL AND status<>'template' ORDER BY CASE WHEN status='published' THEN 0 ELSE 1 END, id ASC LIMIT 1",
      [parts.title]
    );
  }
  return {
    ...parts,
    targetId: row ? Number(row.id) : null,
    targetTitle: row ? row.title : parts.title
  };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 重建一篇文档的出链表（保存/重命名后唯一同步入口） */
function syncLinks(postId, html) {
  const sid = Number(postId);
  if (!sid) return [];
  run('DELETE FROM post_links WHERE source_id=?', [sid]);
  const raws = extractRawLinks(html);
  const stamp = nowIso();
  for (const raw of raws) {
    const r = resolveLink(raw);
    core.insert('INSERT INTO post_links(source_id,target_id,target_title,raw,created_at) VALUES(?,?,?,?,?)', [
      sid,
      r.targetId,
      String(r.targetTitle || r.title || '').slice(0, 300),
      raw,
      stamp
    ]);
  }
  return raws;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 新建文档/改名后补链：把此前未解析、标题匹配的待解析行补上 target_id */
function resolvePendingLinks(title, id) {
  const t = String(title || '').trim();
  if (!t || !id) return 0;
  run('UPDATE post_links SET target_id=? WHERE target_title=? AND target_id IS NULL', [Number(id), t]);
  return 1;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 出链解析结果（getPost 附带给前端渲染链接；目标失效时 targetId 置空） */
function linksOf(postId) {
  const rows = all(
    `SELECT l.raw AS raw, l.target_id AS targetId, l.target_title AS targetTitle,
            t.title AS currentTitle, t.status AS targetStatus, t.deleted_at AS targetDeleted
     FROM post_links l LEFT JOIN posts t ON t.id=l.target_id
     WHERE l.source_id=? ORDER BY l.id ASC`,
    [Number(postId)]
  );
  return rows.map(r => {
    const p = splitRaw(r.raw);
    const alive = r.targetId && r.targetDeleted == null && r.targetStatus !== 'template';
    return {
      raw: r.raw,
      title: p.title,
      alias: p.alias,
      anchor: p.anchor,
      targetId: alive ? Number(r.targetId) : null,
      targetTitle: alive ? r.currentTitle || r.targetTitle || p.title : p.title
    };
  });
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 反链列表：按引用方去重，排除软删除与模板文档 */
function backlinks(postId) {
  const tid = Number(postId);
  if (!tid) return [];
  return all(
    `SELECT p.id AS id, p.title AS title, p.no AS no, p.updated_at AS updated_at,
            MIN(l.raw) AS raw, substr(p.content_text, 1, 160) AS snippet
     FROM post_links l JOIN posts p ON p.id=l.source_id
     WHERE l.target_id=? AND p.deleted_at IS NULL AND p.status<>'template'
     GROUP BY p.id ORDER BY p.updated_at DESC`,
    [tid]
  );
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 单篇正文内的链接重写纯函数：只改标题段，别名/锚点原样保留，id: 形式不动 */
function rewriteRawTitle(html, oldTitle, newTitle) {
  const from = String(oldTitle || '').trim();
  const to = String(newTitle || '').trim();
  if (!from || !to || from === to) return String(html || '');
  return String(html || '').replace(WIKI_RE, (whole, raw) => {
    const p = splitRaw(raw);
    if (ID_FORM_RE.test(p.title)) return whole;
    if (p.title !== from) return whole;
    let next = '[[' + to;
    if (p.anchor) next += '#' + p.anchor;
    if (p.alias) next += '|' + p.alias;
    next += ']]';
    return next;
  });
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 标题重命名联动：重写其它文档正文引用 + 重建其链接表 + 更新 post_links 目标标题 */
function renameTitleLinks(oldTitle, newTitle, editorId) {
  const from = String(oldTitle || '').trim();
  const to = String(newTitle || '').trim();
  const eid = Number(editorId) || 0;
  if (!from || !to || from === to) return 0;
  const rows = all('SELECT id, content_html FROM posts WHERE deleted_at IS NULL AND id<>?', [eid]);
  let affected = 0;
  for (const row of rows) {
    const html = String(row.content_html || '');
    if (html.indexOf('[[') < 0) continue;
    const next = rewriteRawTitle(html, from, to);
    if (next === html) continue;
    run('UPDATE posts SET content_html=?, content_text=? WHERE id=?', [
      next,
      core.htmlToText(next).slice(0, 20000),
      row.id
    ]);
    syncLinks(row.id, next);
    affected++;
  }
  run('UPDATE post_links SET target_title=?, target_id=? WHERE target_title=? AND (target_id=? OR target_id IS NULL)', [
    to,
    eid,
    from,
    eid
  ]);
  return affected;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 彻底删除文档时清掉它的出链与被链，不留孤儿行 */
function removeFor(postId) {
  const pid = Number(postId);
  if (!pid) return;
  run('DELETE FROM post_links WHERE source_id=? OR target_id=?', [pid, pid]);
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 全局知识图谱数据：节点（未删除文档）+ 边（已解析的 [[ ]] 链接），供常显图谱面板与全局图谱渲染（含出链/回链计数） */
function graph() {
  const nodes = all(
    "SELECT id, title, status, updated_at FROM posts WHERE deleted_at IS NULL AND status<>'template' ORDER BY updated_at DESC"
  ).map(r => ({ id: Number(r.id), title: r.title, status: r.status }));
  const edges = all(
    `SELECT DISTINCT l.source_id AS source, l.target_id AS target
     FROM post_links l
     JOIN posts s ON s.id=l.source_id AND s.deleted_at IS NULL AND s.status<>'template'
     JOIN posts t ON t.id=l.target_id AND t.deleted_at IS NULL AND t.status<>'template'
     WHERE l.target_id IS NOT NULL`
  ).map(r => ({ source: Number(r.source), target: Number(r.target) }));
  return { nodes, edges };
}

module.exports = {
  splitRaw,
  extractRawLinks,
  rewriteRawTitle,
  syncLinks,
  resolvePendingLinks,
  linksOf,
  backlinks,
  renameTitleLinks,
  removeFor,
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 导出 graph 供 posts 汇总与 post:graph 通道 */
  graph
};
