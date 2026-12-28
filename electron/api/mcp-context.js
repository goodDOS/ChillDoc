'use strict';
/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 新建：MCP Resources + Prompts 数据层。
 *
 * 【为什么单独一层，不写进 mcp.js】
 *   mcp.js 只做 JSON-RPC 协议转换（方法分发、错误码、结果形状）；资源/提示词的「读什么、怎么拼」属于
 *   业务上下文。混在一起会出现「改一段提示词要读懂协议分发」的老问题（与 tools.js / tools-write.js 同一条分工）。
 *
 * 【概念联网对齐（concept-web-align）】
 *   · MCP 规范：resources 是 URI 寻址的只读上下文（resources/list + resources/read）；
 *     prompts 是可复用的提示词模板（prompts/list + prompts/get，支持 arguments 代入）。
 *   · Gridea Pro 的 MCP 形态：除工具外提供 Resources 与 5 个内置工作流提示词（写作助手 / 闪念整理成文 /
 *     内容审查 / 站点健康检查 / 文章翻译）；本模块按 ChillDoc 的数据模型对齐这 5 个场景：
 *       write_post → save_post，notes_to_post → save_post（便签整理为文档），
 *       review_post → get_post / update_post，library_health → get_stats / list_*，
 *       translate_post → get_post（只读，写入需用户明确要求）。
 *
 * 【为什么资源内容是 JSON 文本】
 *   与 tools/call 返回的 content[0].text 同口径：AI 读 JSON 比读表格更稳，不需要额外解析规则。
 *   资源只读，读前由协议层统一走 precondition()（锁定 / 未登录拒绝）。
 */
const db = require('../db');
const i18n = require('../i18n');
const { appVersion } = require('../services/appinfo');

/** 资源 MIME：JSON 文本（与 tools 返回同口径） */
const MIME = 'application/json';

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · MCP 2026-07-28 SEP-2549 缓存提示：列表与读取结果统一附带 ttlMs/cacheScope（单一来源）。
 *   ttlMs 取 0：tools/list 随写能力开关/账户变化，prompts 与资源描述随界面语言变化，任何正缓存都会让客户端读到过期清单；
 *   cacheScope 取 'private'：内容是当前账户/当前语言下的结果，不能跨用户共享缓存。 */
const CACHE_HINTS = Object.freeze({ ttlMs: 0, cacheScope: 'private' });
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · cacheHints：唯一取法（四个列表/读取结果都调它，不各写一份值） */
const cacheHints = () => ({ ...CACHE_HINTS });

/* ---------------- Resource 数据构造（只读） ---------------- */

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · safe：库未就绪降级单一实现（三个资源构造共用） */
function safe(fn, fallback) {
  try {
    return fn();
  } catch (e) {
    return fallback;
  }
}

/** 库概况：应用、版本、当前账户、总量统计（homeStats 失败时降级空统计，不让资源整体报错） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · siteInfo：chilldoc://site/info 数据（应用/版本/当前账户/总量统计，失败降级空统计） */
function siteInfo() {
  const stats = safe(() => {
    const s = db.homeStats() || {};
    return {
      posts: s.posts,
      regions: s.regions,
      cats: s.cats,
      tags: s.tags,
      fields: s.fields,
      notes: s.notes,
      drafts: s.drafts,
      trash: s.trash
    };
  }, {});
  const user = safe(() => {
    const acc = db.currentAccount();
    return acc ? { id: acc.id || '', name: acc.name || acc.username || '' } : null;
  }, null);
  return { app: 'ChillDoc', appVersion: appVersion(), user, stats };
}

/** 分类体系快照：分区（含分类）+ 标签 + 自定义字段定义 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · taxonomy：chilldoc://taxonomy 数据（分区与分类、标签、自定义字段定义） */
function taxonomy() {
  const regions = [];
  try {
    for (const r of db.listRegions() || []) {
      const cats = safe(() => (db.listCategories(r.id) || []).map(c => ({ id: c.id, name: c.name, code: c.code || '' })), []);
      regions.push({ id: r.id, name: r.name, code: r.code || '', categories: cats });
    }
  } catch (e) {
    /* 库未就绪：返回空体系，不影响其他部分 */
  }
  const tags = safe(() => (db.listTags() || []).map(t => ({ id: t.id, name: t.name })), []);
  const fields = safe(
    () =>
      (db.listFieldDefs() || []).map(d => ({
        code: d.code,
        name: d.name,
        type: d.type,
        options: Array.isArray(d.options) ? d.options : [],
        required: !!d.required,
        unique: !!d.unique_field
      })),
    []
  );
  return { regions, tags, fields };
}

/** 最近更新的文档（默认 10 条）：只读摘要，不含正文 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · recent：chilldoc://recent 数据（最近 10 篇文档摘要，不含正文） */
function recent() {
  const rows = safe(() => db.listPosts({ limit: 10 }) || [], []);
  return {
    count: rows.length,
    docs: rows.map(r => ({
      id: r.id,
      title: r.title,
      region: r.rname || '',
      category: r.cname || '',
      status: r.status,
      updated_at: r.updated_at
    }))
  };
}

/** 公告资源表：URI / 名称 / 文案键 / 构造器。列表与读取共用同一份声明 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 3 个 Resource 声明（site/info、taxonomy、recent），列表与读取共用 */
const RESOURCES = [
  { uri: 'chilldoc://site/info', name: 'site-info', key: 'mcpResSiteInfo', build: siteInfo },
  { uri: 'chilldoc://taxonomy', name: 'taxonomy', key: 'mcpResTaxonomy', build: taxonomy },
  { uri: 'chilldoc://recent', name: 'recent', key: 'mcpResRecent', build: recent }
];

/** resources/list：名称/描述/mimeType（描述走 i18n） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · listResources：返回 uri/name/description/mimeType */
function listResources() {
  return RESOURCES.map(r => ({
    uri: r.uri,
    name: r.name,
    description: i18n.t(`sys.${r.key}`),
    mimeType: MIME
  }));
}

/**
 * resources/read：未登记 URI 返回 null（协议层据此回 -32002）；命中则返回 MCP 规定的 contents 数组。
 * @param {string} uri
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · readResource：未登记 URI 返回 null（协议层 ← -32002），命中返回 contents 数组 */
function readResource(uri) {
  const key = String(uri || '');
  const r = RESOURCES.find(x => x.uri === key);
  if (!r) return null;
  const data = r.build();
  return {
    contents: [
      {
        uri: key,
        mimeType: MIME,
        text: JSON.stringify(data, null, 2)
      }
    ],
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · readResource 结果附缓存提示（SEP-2549） */
    ...cacheHints()
  };
}

/* ---------------- Prompt 模板（5 个内置工作流） ---------------- */
/* 模板正文用英文：它是指示 AI 的工作流指令（非界面文案），英文指令在多数模型上更稳定；
 * 每个 prompt 的 description 与参数说明走 i18n（客户端 UI 上展示的是这部分）。 */

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 5 个内置工作流提示词（write_post/notes_to_post/review_post/library_health/translate_post），参数模板代入 */
const PROMPTS = [
  {
    name: 'write_post',
    key: 'mcpPromptWrite',
    args: [{ name: 'topic', key: 'mcpPromptArgTopic', required: false }],
    text: a => `Help the user write and save a document in ChillDoc.

Workflow:
1. If a topic or title was given, call search_posts first to check for an existing document; never duplicate it.
2. Call list_regions to get a valid regionId, list_fields for custom field codes, and list_tags to reuse existing tag names.
3. Draft the body in Markdown (headings, lists, bold, inline code). Show the draft and ask the user to confirm before saving.
4. Call save_post with title, body_markdown, regionId, tags, and the AI operation code the user gave you for this request. Never invent a code or reuse an old one from earlier conversation; if you do not have one, ask the user.
5. Report the saved document id and what was written.

Requested topic: ${a.topic || '(ask the user what to write about)'}`
  },
  {
    name: 'notes_to_post',
    key: 'mcpPromptNotes',
    args: [{ name: 'noteIds', key: 'mcpPromptArgNoteIds', required: false }],
    text: a => `Turn one or more notes in ChillDoc into a structured document.

Workflow:
1. Call list_notes to read available notes${a.noteIds ? `; focus on these note ids: ${a.noteIds}` : ''}.
2. Propose a title, an outline, and a merged Markdown draft. Keep the user's voice; do not invent facts that are not in the notes.
3. After the user approves, call list_regions for regionId and list_tags for tag names, then save_post with the AI operation code the user provides.
4. Ask whether the source notes should be deleted afterwards. delete_note needs the AI operation code and an in-app confirmation from the user.`
  },
  {
    name: 'review_post',
    key: 'mcpPromptReview',
    args: [{ name: 'postId', key: 'mcpPromptArgPostId', required: false }],
    text: a => `Review one document in ChillDoc for clarity, structure, and metadata quality.

Workflow:
1. Call get_post with id ${a.postId || '(ask the user for the document id; list_posts or search_posts can find it)'}.
2. Check: title matches content; heading and paragraph order; tags exist (list_tags); custom fields match their definitions (list_fields).
3. Report concrete findings with suggested rewrites. Only if the user explicitly asks to apply them, call update_post with the AI operation code and the complete revised body_markdown (omitted fields keep their current values).`
  },
  {
    name: 'library_health',
    key: 'mcpPromptHealth',
    args: [],
    text: () => `Run a health check on the ChillDoc library and report findings (read-only unless the user asks for changes).

Workflow:
1. Call get_stats for totals (documents, regions, categories, tags, fields, drafts, trash).
2. Call list_regions to list categories per region, list_tags for tags, and list_fields for custom field definitions.
3. Call list_posts with status "draft" to count waiting drafts, and list_trash for deleted documents.
4. Flag concrete issues: empty regions or categories, tags with no documents, documents without tags, drafts waiting to publish, and likely duplicates (search_posts by title).
5. Output a short prioritized report. Do not modify anything unless the user explicitly asks.`
  },
  {
    name: 'translate_post',
    key: 'mcpPromptTranslate',
    args: [
      { name: 'postId', key: 'mcpPromptArgPostId', required: false },
      { name: 'lang', key: 'mcpPromptArgLang', required: false }
    ],
    text: a => `Translate a ChillDoc document into the target language.

Workflow:
1. Call get_post with id ${a.postId || '(ask the user for the document id)'} to read the title and Markdown body.
2. Translate the title and body into ${a.lang || 'the target language named by the user'}. Keep Markdown structure, code blocks, links and image placeholders unchanged.
3. Present the translation for review. Do not write it back unless asked; if asked, confirm whether to create a new document (save_post) or replace the original (update_post), and use the AI operation code the user provides.`
  }
];

/** prompts/list：把模板的文案键解析为当前语言 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · listPrompts：返回 name/description/arguments（描述与参数说明走 i18n） */
function listPrompts() {
  return PROMPTS.map(p => ({
    name: p.name,
    description: i18n.t(`sys.${p.key}`),
    arguments: (p.args || []).map(x => ({
      name: x.name,
      description: i18n.t(`sys.${x.key}`),
      required: !!x.required
    }))
  }));
}

/**
 * prompts/get：按名称取模板并把 arguments 代入。未登记名称返回 null（协议层回 -32602）。
 * @param {string} name
 * @param {object} [args]
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · getPrompt：按名取模板并代入 arguments；未登记名称返回 null（协议层 ← -32602） */
function getPrompt(name, args) {
  const p = PROMPTS.find(x => x.name === String(name || ''));
  if (!p) return null;
  const a = args && typeof args === 'object' ? args : {};
  return {
    description: i18n.t(`sys.${p.key}`),
    messages: [
      {
        role: 'user',
        content: { type: 'text', text: p.text(a) }
      }
    ]
  };
}

module.exports = { RESOURCES, PROMPTS, listResources, readResource, listPrompts, getPrompt, RESOURCE_MIME: MIME, CACHE_HINTS, cacheHints };
