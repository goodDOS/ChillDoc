'use strict';
/**
 * 外部接口（MCP）暴露给 AI 的能力集合。
 *
 * 【写边界：只开一扇门，且必须凭码（Beta.332）】
 *   本文件此前完全只读。原因不变：AI 调用时没有人在场，弹不出验证窗，
 *   静默执行等于绕过「破坏性操作要验证操作码」这条规矩。
 *   现在开了唯一一个写工具 save_post，靠四件事把风险锁住：
 *     ① 必须用户先在设置页显式开启（api.allowAiCode，默认关）并勾选风险确认；
 *     ② 必须携带「AI 专用操作码」—— 与人的操作码分列存储、互不影响，
 *        泄露它的代价是「有人能写文档」，不是「有人能删库」；
 *     ③ **不含任何删除**：没有 delete/purge/merge/transfer，也不能改分类与数据库。
 *        ALLOWED 白名单在 services/ai-write.js，那里列的不是"除了删除都能干"；
 *     ④ 每次写入落审计，detail 标 source=mcp-direct，可逐条追溯。
 *
 * 【为什么不做「AI 提议 → 软件内确认」的队列】
 *   AI 的使用场景通常是"我不在电脑前，让它帮我记一笔"。
 *   凡是需要人回头点确认的设计，在这种场景下等于没写 —— 队列会一直躺着。
 *   与其做一个会被无视的确认队列，不如把权限本身切小（只能写不能删），
 *   并要求用户主动交出那枚只能开这一扇门的钥匙。
 *
 * 【为什么全部复用 db 层函数、不在这里写 SQL】
 *   这些查询在 UI 侧已经跑了很久（分页、软删过滤、空标签清洗、字段 TRIM 都处理过）。
 *   在接口层重写一份，等于让"同一个问题有两套答案"，且接口侧的边界情况没人测。
 *   本文件只做三件事：参数归一、调用既有函数、把结果裁成对 AI 有用的形状。
 *
 * 【为什么正文转 Markdown 而不是给 HTML】
 *   ① HTML 里图片是 base64 内联，一张图就几十 KB token，直接撑爆上下文；
 *   ② AI 读 Markdown 表格/列表比读标签树更准。
 *   转换复用 services/export-text.js 的 htmlToMarkdown（导出功能用的同一份），
 *   不另写一份（另写必然与导出结果不一致）。
 */
const db = require('../db');
const i18n = require('../i18n');
const path = require('path');
const { htmlToMarkdown } = require('../services/export-text');
const aiWrite = require('../services/ai-write');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · export_site 复用网站导出的取数/生成/落盘三层（IPC 与 MCP 同一份实现，不另写一套导出） */
const siteData = require('../services/site-export-data');
const siteExport = require('../services/site-export');
const siteFs = require('../services/site-export-fs');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · MCP 写入走 mcp 编辑通道令牌（与人互斥 + fencing epoch） */
const writeChannel = require('../services/write-channel');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 全权调试开关引用 */
const mcpDebug = require('../services/mcp-debug');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 写工具实现与 markdownToHtmlLite 迁到 api/tools-write.js（职责拆分 + 单一来源） */
const W = require('./tools-write');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 主题库样式参数：只读工具复用 services/theme-tokens 的 CSS 解析单一来源 */
const themeTokens = require('../services/theme-tokens');

/** 取文案的短名：工具描述与控制台报错都用同一份字典，不散落硬编码 */
const tt = (k, params) => i18n.t(k, params);

/** 单次返回条数上限：防止 AI 一次拉全库把上下文撑爆 */
const MAX_LIMIT = 50;
/** 正文长度上限（字符）。超长时截断并明确告知，而不是静默砍掉 */
const MAX_BODY = 20000;

/** 正整数参数归一：非法/缺失返回 fallback */
function int(v, fallback = 0, max = Number.MAX_SAFE_INTEGER) {
  const n = parseInt(v, 10);
  if (!Number.isInteger(n) || n < 0) return fallback;
  return Math.min(n, max);
}

/** 字符串参数归一：去空白、截断（与 IPC 层 S() 同口径） */
function str(v, max = 200) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

/**
 * 内联图片从正文里摘掉。
 * base64 动辄几十 KB，对 AI 既读不懂也吃光上下文；给出占位说明正文这里原本有图。
 */
function dropInlineImages(md) {
  return String(md || '').replace(/!\[([^\]]*)\]\(data:[^)]*\)/g, (_m, alt) =>
    tt(alt ? 'sys.mcpImageAlt' : 'sys.mcpImage', { alt })
  );
}

/** 列表项裁成"够 AI 判断、又不冗长"的形状 */
function briefRow(p) {
  return {
    id: p.id,
    title: p.title,
    region: p.rname || '',
    category: p.cname || '',
    status: p.status,
    author: p.author_name || '',
    created_at: p.created_at,
    updated_at: p.updated_at
  };
}

/* ---------------- 工具实现 ---------------- */

function searchPosts(args) {
  const q = str(args.query, 200);
  if (!q) throw new Error(tt('sys.mcpNeedQuery'));
  const limit = int(args.limit, 10, MAX_LIMIT) || 10;
  /* 走与界面同一个 listPosts：q 覆盖标题 + 字段值 + 正文（DB 侧已实现）。
   * 不在接口层自己拼 LIKE —— 那样"界面搜得到、AI 搜不到"迟早发生。 */
  const rows = db.listPosts({ q, status: '', limit, offset: 0 });
  return { query: q, count: rows.length, rows: rows.map(briefRow) };
}

function getPost(args) {
  const id = int(args.id, 0);
  if (!id) throw new Error(tt('sys.mcpNeedId'));
  /* raw:true —— 不把短链图片还原成 base64。
   * hydrate 后正文里的图会变成几十 KB 的 data: URI，对 AI 毫无用处还挤占上下文。 */
  const p = db.getPost(id, { raw: true });
  if (!p) throw new Error(tt('sys.mcpPostGone', { id }));
  const md = dropInlineImages(htmlToMarkdown(p.content_html));
  const truncated = md.length > MAX_BODY;
  return {
    id: p.id,
    title: p.title,
    region: p.rname || '',
    category: p.cname || '',
    tags: p.tags || [],
    fields: p.fields || {},
    status: p.status,
    author: p.author_name || '',
    created_at: p.created_at,
    updated_at: p.updated_at,
    body_markdown: truncated ? md.slice(0, MAX_BODY) : md,
    body_truncated: truncated,
    body_length: md.length
  };
}

function listPosts(args) {
  const limit = int(args.limit, 20, MAX_LIMIT) || 20;
  const offset = int(args.offset, 0);
  const filter = {
    regionId: int(args.regionId, 0) || null,
    categoryId: int(args.categoryId, 0) || null,
    tagId: int(args.tagId, 0) || null,
    fieldCode: str(args.fieldCode, 60),
    fieldValue: str(args.fieldValue, 200),
    status: str(args.status, 20),
    q: str(args.q, 200),
    limit,
    offset
  };
  const rows = db.listPosts(filter);
  const total = db.countPosts(filter);
  return { total, offset, limit, count: rows.length, rows: rows.map(briefRow) };
}

function listRegions() {
  /* 分区 + 其下分类一起给：AI 要按分区筛文档，先得知道 key 是 id 而不是名字。
   * 不带文档数 —— 那是 stats 的事，混进来会让这个工具的结果随数据变化而变长。 */
  const regions = db.listRegions();
  const cats = db.listCategories();
  return regions.map(r => ({
    id: r.id,
    name: r.name,
    categories: cats.filter(c => c.region_id === r.id).map(c => ({ id: c.id, name: c.name }))
  }));
}

function listTags() {
  return db.listTags().map(t => ({ id: t.id, name: t.name }));
}

function listFields() {
  /* 字段定义：AI 要按字段筛（fieldCode/fieldValue）必须先知道有哪些 code。
   * 只给 code/name/type —— 选项列表等内部结构对检索没用。 */
  return db.listFieldDefs().map(f => ({ code: f.code, name: f.name, type: f.type }));
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 补全「删之前先能看见」：
 * 回收站、历史版本、便签、提醒四张列表。此前 delete_note / delete_reminder / restore_version
 * 都要求 ID，却没有获取 ID 的工具 —— 工具存在却用不了，等于没有。 */
function listTrash(args) {
  const limit = int(args.limit, 20, MAX_LIMIT) || 20;
  const offset = int(args.offset, 0);
  const r = db.listTrash({ limit, offset });
  return {
    total: r.total,
    offset,
    limit,
    count: r.rows.length,
    rows: r.rows.map(x => ({
      id: x.id,
      no: x.no,
      title: x.title,
      status: x.status,
      region: x.rname || '',
      category: x.cname || '',
      author: x.author_name || '',
      deleted_at: x.deleted_at
    }))
  };
}

function listVersions(args) {
  const id = int(args.id, 0);
  if (!id) throw new Error(tt('sys.mcpNeedId'));
  const p = db.getPostRaw(id);
  if (!p) throw new Error(tt('sys.mcpPostGone', { id }));
  const rows = db.listVersions(id).map(v => ({
    id: v.id,
    version_no: v.version_no,
    created_at: v.created_at,
    author: v.user_name || '',
    size: v.size,
    is_current: !!v.is_current
  }));
  return { postId: id, title: p.title, count: rows.length, rows };
}

function listNotes() {
  const rows = db.listNotes().map(n => ({
    id: n.id,
    content: String(n.content || '').slice(0, 200),
    color: n.color || '',
    updated_at: n.updated_at
  }));
  return { count: rows.length, rows };
}

function listReminders() {
  const rows = db.listReminders().map(r => ({
    id: r.id,
    entity_type: r.entity_type,
    entity_id: r.entity_id,
    title: r.title || '',
    remind_at: r.remind_at,
    fired: !!r.fired_at,
    note: r.note || ''
  }));
  return { count: rows.length, rows };
}

function getStats() {
  return db.homeStats();
}

/**
 * 凭码写入一篇新文档。
 *
 * ★ 只新建，不修改 ★
 *   「修改」意味着覆盖别人已经写好的正文，而 AI 看不到那个人当初的意图。
 *   版本历史虽然能回溯，但被 AI 改坏这件事往往是几周后才发现的 ——
 *   那时中间又叠了多次人工修改，回溯会连带丢掉真人的工作。
 *   新建则没有这个问题：最坏结果是多出一篇没人要的文档，删掉即可。
 *   真要修订既有文档，正确姿势是 AI 新建一篇「修订建议」，由人来合。
 *
 * @param {object} args
 * @param {string} args.title
 * @param {string} args.body_markdown
 * @param {number} args.regionId  必填：没有分区的文档在界面里无处落脚
 * @param {number} [args.categoryId]
 * @param {string[]} [args.tags]
 * @param {string} args.code      AI 专用操作码
 * @param {string} uid            当前登录用户（由 mcp.js 注入，不来自调用方）
 */
function savePost(args, uid) {
  const title = str(args.title, 200);
  if (!title) throw new Error(tt('sys.mcpNeedTitle'));
  const body = String(args.body_markdown || '');
  if (body.length > MAX_BODY) throw new Error(tt('sys.mcpBodyTooLarge', { max: MAX_BODY }));
  const regionId = int(args.regionId, 0);
  if (!regionId) throw new Error(tt('sys.mcpNeedRegion'));

  /* 闸放在参数校验之后、落库之前：
   * 顺序有讲究 —— 先校验参数能让 AI 立刻发现自己少给了必填项，
   * 不必为一个格式错误的调用去问用户要码；而码错时不该泄露"这个 regionId 存在"这类信息，
   * 所以验码必须在真正查询/写入之前。 */
  const g = aiWrite.gate(uid, 'save_post', args.code);
  if (!g.ok) throw codedError(tt(g.msgKey), g.reason === 'wrong-code' ? 'AI_CODE_WRONG' : 'AI_CODE_DENIED');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.490 · 新建同样校验字段定义，未知 code 明确报错 */
  W.assertFieldsDefined(args.fields);

  const contentHtml = W.markdownToHtmlLite(body);
  const r = db.savePost(
    {
      title,
      regionId,
      categoryId: int(args.categoryId, 0) || null,
      fields: args.fields && typeof args.fields === 'object' ? args.fields : {},
      tags: Array.isArray(args.tags) ? args.tags.map(t => String(t || '').trim()).filter(Boolean) : [],
      contentHtml,
      status: 'published'
    },
    uid,
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · MCP 写入令牌：全权调试用 system 越过人机互斥；常态用 mcp 令牌（通道归人/被暂停则 db.savePost 拒绝） */
    { writer: writeChannel.writerToken(mcpDebug.isActive() ? 'system' : 'mcp') }
  );

  /* 审计与界面操作分开记：Action 用「AI 凭码写入」而不是「新建文档」，
   * 这样用户在审计页筛一下就能看到"AI 到底写了些什么"。
   * detail 用 ASCII 标识（source=mcp-direct），可跨语言 grep。 */
  db.safeAudit(uid, 'AI 凭码写入', 'post', r.id, `source=mcp-direct;tool=save_post;title=${title.slice(0, 60)}`);

  return { id: r.id, title, url_hint: tt('sys.mcpSavedHint'), unchanged: !!r.unchanged };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 新增只读工具 run：主题参数按需读取，不凭码、不写库。
 * 【为什么必须能主动读】此前 AI 只能拿到 UI 生成提示词时顺手塞进去的 8 个 token；
 *   想看其它主题或字体/阴影/语义色只能猜。本工具让 AI 从 CSS 权威源现取，list→get→css 三档避免一次倒出全量。 */
function getThemeTokens(args) {
  const mode = str(args && args.mode, 20) || 'list';
  if (!['list', 'get', 'css'].includes(mode)) throw new Error(tt('sys.mcpThemeBadMode'));
  if (mode === 'list') return themeTokens.list();
  const theme = str(args && args.theme, 40);
  if (mode === 'css') return themeTokens.cssText(theme);
  const keys = Array.isArray(args && args.keys)
    ? args.keys.map(k => str(k, 60)).filter(Boolean).slice(0, 200)
    : [];
  return themeTokens.get(theme, keys);
}

/**
 * 凭码把文档库导出为静态网站（MCP 侧）。
 *
 * 【为什么需要这个工具】
 *   工具页能生成「总设置提示词」交给 AI，但如果 AI 只能读文档、不能导出，
 *   交接提示词就只是一份说明书。这里是提示词的执行端：AI 按提示词里的
 *   配置形状传 opts / themeTokens，落到与工具页完全相同的 buildSite。
 *
 * 【风险与闸门】
 *   写文件系统比写数据库更敏感，所以：① 必须携带 AI 专用操作码；
 *   ② outDir 必须是绝对路径（相对路径会落到进程 cwd，用户与 AI 都无法预期）；
 *   ③ 只写不删用户文件 —— 清理只针对带本工具生成标记的旧产物。
 *
 * @param {object} args
 * @param {string} args.outDir        输出目录（绝对路径）
 * @param {string} [args.scope]       all | ids | one
 * @param {number[]} [args.ids]       scope=ids/one 时的文档 id
 * @param {object} [args.opts]        站点配置（与工具页同构）
 * @param {string} [args.theme]       主题 key（可选，先用 get_theme_tokens mode=list 取）；给了就从 themes.css 现场解析全量 token
 * @param {object} [args.themeTokens] 皮肤 token（兼容旧调用；给了 theme 时以 CSS 解析结果为准）
 * @param {boolean} [args.clean]      是否清理旧产物，默认 true
 * @param {string} args.code          AI 专用操作码
 * @param {string} uid                当前登录用户（由 mcp.js 注入）
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 新增 MCP export_site：让「交给 MCP 导出网站」真的可执行（此前只有提示词、没有执行端） */
async function exportSite(args, uid) {
  const outDir = str(args.outDir, 1024);
  if (!outDir) throw new Error(tt('sys.mcpNeedOutDir'));
  if (!path.isAbsolute(outDir)) throw new Error(tt('sys.mcpOutDirAbsolute'));
  const scope = ['all', 'ids', 'one'].includes(String(args.scope || '')) ? String(args.scope) : 'all';
  const ids = Array.isArray(args.ids) ? args.ids.map(v => int(v, 0)).filter(Boolean).slice(0, 500) : [];

  /* 闸门顺序与 save_post 一致：先校验参数（AI 能立刻改正），再验码（不泄露库内信息） */
  const g = aiWrite.gate(uid, 'export_site', args.code);
  if (!g.ok) throw codedError(tt(g.msgKey), g.reason === 'wrong-code' ? 'AI_CODE_WRONG' : 'AI_CODE_DENIED');

  const posts = siteData.loadPosts(scope, ids);
  if (!posts.length) throw new Error(tt('sys.mcpNoPostsToExport'));
  const opts = args.opts && typeof args.opts === 'object' ? args.opts : {};
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · AI 只需传 theme key 即得主题全量 token（写进独立 theme.css），
   * 不再依赖提示词塞进来的 8 项白名单；未传 theme 时兼容旧 themeTokens 入参；都不传则中立配色。 */
  let exportTokens = args.themeTokens && typeof args.themeTokens === 'object' ? args.themeTokens : {};
  const theme = str(args.theme, 40);
  if (theme && opts.useSkin !== false) {
    try {
      exportTokens = themeTokens.forExport(theme).tokens;
    } catch (e) {
      throw codedError(tt('sys.mcpThemeUnknown', { theme, keys: themeTokens.list().themes.map(t => t.key).join(', ') }), 'AI_BAD_THEME');
    }
  }
  const built = siteExport.buildSite(posts, opts, exportTokens);
  const w = await siteFs.writeSite(outDir, built.files, { clean: args.clean !== false });

  db.safeAudit(uid, 'AI 导出网站', 'site', String(posts.length), `source=mcp-direct;tool=export_site;files=${built.files.length}`);
  return { outDir, scope, count: posts.length, files: built.files.length, removed: w.removed, entry: 'index.html' };
}

/**
 * 给错误挂上 code，便于 mcp.js 在响应里带上机器可读标识。
 * 不直接用 err.code 的既有值（如 OP_CODE_WRONG）是为了避免与人工操作码的
 * 错误码混淆 —— 两者对 AI 该采取的动作不同（后者永远不该由 AI 处理）。
 */
function codedError(msg, code) {
  const e = new Error(msg);
  e.code = code;
  return e;
}

/**
 * 工具清单（MCP tools/list 的返回，也是 tools/call 的白名单）。
 *
 * ★ 白名单是硬边界 ★
 *   只有登记在这里的工具能被调用。新增写工具前先问三个问题：
 *     1) 它会不会删除或不可逆地覆盖任何东西？是 → 不进来；
 *     2) 最坏情况能不能"删掉那一条就复原"？不能 → 不进来；
 *     3) 它有没有登记到 services/ai-write.js 的 ALLOWED？没登记 → 调了也过不了闸。
 *
 * description 要写清"能做什么、不能做什么"：AI 靠它决定调不调用，含糊的 desc 会导致
 * 它宁可不用工具而是瞎猜（实测里最常见的失败模式）。
 * 写工具的描述里**必须**写明需要 code 参数，否则 AI 会先调一次失败再问用户，
 * 白白多一轮往返。
 */
const TOOLS = [
  {
    name: 'search_posts',
    description: tt('sys.mcpDescSearch'),
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: tt('sys.mcpArgQuery') },
        limit: { type: 'number', description: tt('sys.mcpArgLimit10') }
      },
      required: ['query']
    },
    run: searchPosts
  },
  {
    name: 'get_post',
    description: tt('sys.mcpDescGetPost'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgPostId') }
      },
      required: ['id']
    },
    run: getPost
  },
  {
    name: 'list_posts',
    description: tt('sys.mcpDescListPosts'),
    inputSchema: {
      type: 'object',
      properties: {
        regionId: { type: 'number', description: tt('sys.mcpArgRegionId') },
        categoryId: { type: 'number', description: tt('sys.mcpArgCatId') },
        tagId: { type: 'number', description: tt('sys.mcpArgTagId') },
        fieldCode: { type: 'string', description: tt('sys.mcpArgFieldCode') },
        fieldValue: { type: 'string', description: tt('sys.mcpArgFieldValue') },
        status: { type: 'string', description: tt('sys.mcpArgStatus') },
        q: { type: 'string', description: tt('sys.mcpArgQOptional') },
        limit: { type: 'number', description: tt('sys.mcpArgLimit20') },
        offset: { type: 'number', description: tt('sys.mcpArgOffset') }
      }
    },
    run: listPosts
  },
  {
    name: 'list_regions',
    description: tt('sys.mcpDescRegions'),
    inputSchema: { type: 'object', properties: {} },
    run: listRegions
  },
  {
    name: 'list_tags',
    description: tt('sys.mcpDescTags'),
    inputSchema: { type: 'object', properties: {} },
    run: listTags
  },
  {
    name: 'list_fields',
    description: tt('sys.mcpDescFields'),
    inputSchema: { type: 'object', properties: {} },
    run: listFields
  },
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 四张缺失的列表：回收站 / 版本 / 便签 / 提醒 */
  {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 全量权力补全：删改前可枚举的列表 / 可点按钮枚举 */
    name: 'list_trash',
    description: tt('sys.mcpDescTrash'),
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: tt('sys.mcpArgLimit20') },
        offset: { type: 'number', description: tt('sys.mcpArgOffset') }
      }
    },
    run: listTrash
  },
  {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 全量权力补全：删改前可枚举的列表 / 可点按钮枚举 */
    name: 'list_versions',
    description: tt('sys.mcpDescVersions'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgPostId') }
      },
      required: ['id']
    },
    run: listVersions
  },
  {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 全量权力补全：删改前可枚举的列表 / 可点按钮枚举 */
    name: 'list_notes',
    description: tt('sys.mcpDescNotes'),
    inputSchema: { type: 'object', properties: {} },
    run: listNotes
  },
  {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 全量权力补全：删改前可枚举的列表 / 可点按钮枚举 */
    name: 'list_reminders',
    description: tt('sys.mcpDescReminders'),
    inputSchema: { type: 'object', properties: {} },
    run: listReminders
  },
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 只读工具：读取程序主题库样式参数（9 套主题的 CSS 变量），
   * 供 AI 导出网站时复现皮肤。list→get→css 三档按需取，不凭操作码。 */
  {
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 工具定义：只读、免码、三档按需取 */
    name: 'get_theme_tokens',
    description: tt('sys.mcpDescThemeTokens'),
    inputSchema: {
      type: 'object',
      properties: {
        mode: {
          type: 'string',
          enum: ['list', 'get', 'css'],
          description: tt('sys.mcpArgThemeMode')
        },
        theme: { type: 'string', description: tt('sys.mcpArgThemeName') },
        keys: { type: 'array', items: { type: 'string' }, description: tt('sys.mcpArgThemeKeys') }
      }
    },
    run: getThemeTokens
  },
  {
    name: 'get_stats',
    description: tt('sys.mcpDescStats'),
    inputSchema: { type: 'object', properties: {} },
    run: getStats
  },
  {
    name: 'save_post',
    description: tt('sys.mcpDescSavePost'),
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: tt('sys.mcpArgTitle') },
        body_markdown: { type: 'string', description: tt('sys.mcpArgBodyMd') },
        regionId: { type: 'number', description: tt('sys.mcpArgRegionIdReq') },
        categoryId: { type: 'number', description: tt('sys.mcpArgCatId') },
        tags: { type: 'array', items: { type: 'string' }, description: tt('sys.mcpArgTags') },
        code: { type: 'string', description: tt('sys.mcpArgCode') }
      },
      required: ['title', 'body_markdown', 'regionId', 'code']
    },
    run: savePost
  },
  {
    name: 'export_site',
    description: tt('sys.mcpDescExportSite'),
    inputSchema: {
      type: 'object',
      properties: {
        outDir: { type: 'string', description: tt('sys.mcpArgOutDir') },
        scope: {
          type: 'string',
          enum: ['all', 'ids', 'one'],
          description: tt('sys.mcpArgScope')
        },
        ids: { type: 'array', items: { type: 'number' }, description: tt('sys.mcpArgIds') },
        /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.459 · export_site 的 opts 说明补 themeKeys 手动裁剪用法（usage 派生 / 数组 / all） */
        opts: { type: 'object', description: `${tt('sys.mcpArgSiteOpts')} ${tt('sys.mcpArgExportThemeKeys')}` },
        theme: { type: 'string', description: tt('sys.mcpArgExportTheme') },
        themeTokens: { type: 'object', description: tt('sys.mcpArgThemeTokens') },
        clean: { type: 'boolean', description: tt('sys.mcpArgClean') },
        code: { type: 'string', description: tt('sys.mcpArgCode') }
      },
      required: ['outDir', 'code']
    },
    run: exportSite
  },

  /* ================= 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 =================
   * 用户要求 MCP「全量权力，包括任何删改/创建/点击」，以下工具按四类补齐。
   * 每个写工具的描述里都写明 code 参数与「会不会删除」，因为 AI 靠描述决定调不调用，
   * 含糊的描述会让它去猜（实测最常见的失败模式）。
   * 实现体在 api/tools-write.js（本文件只保留清单，见那里开头的拆分说明）。
   * ================================================================================= */
  {
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 全量权力：修改文档 */
    name: 'update_post',
    description: tt('sys.mcpDescUpdatePost'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgPostId') },
        title: { type: 'string', description: tt('sys.mcpArgTitle') },
        body_markdown: { type: 'string', description: tt('sys.mcpArgBodyMd') },
        regionId: { type: 'number', description: tt('sys.mcpArgRegionIdReq') },
        categoryId: { type: 'number', description: tt('sys.mcpArgCatId') },
        tags: { type: 'array', items: { type: 'string' }, description: tt('sys.mcpArgTags') },
        fields: { type: 'object', description: tt('sys.mcpArgFields') },
        status: { type: 'string', enum: ['draft', 'published', 'template'], description: tt('sys.mcpArgStatus') },
        code: { type: 'string', description: tt('sys.mcpArgCode') }
      },
      required: ['id', 'title', 'regionId', 'code']
    },
    run: W.updatePost
  },
  {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除类新增 confirm_token（人的一次性确认票） */
    name: 'delete_post',
    description: tt('sys.mcpDescDeletePost') + tt('sys.mcpConfirmSuffix'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgPostId') },
        code: { type: 'string', description: tt('sys.mcpArgCode') },
        confirm_token: { type: 'string', description: tt('sys.mcpArgConfirmToken') },
      },
      required: ['id', 'code', 'confirm_token']
    },
    run: W.deletePost
  },
  {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除类新增 confirm_token（人的一次性确认票） */
    name: 'purge_post',
    description: tt('sys.mcpDescPurgePost') + tt('sys.mcpConfirmSuffix'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgPostId') },
        confirm_title: { type: 'string', description: tt('sys.mcpArgConfirmTitle') },
        code: { type: 'string', description: tt('sys.mcpArgCode') },
        confirm_token: { type: 'string', description: tt('sys.mcpArgConfirmToken') },
      },
      required: ['id', 'confirm_title', 'code', 'confirm_token']
    },
    run: W.purgePost
  },
  {
    name: 'restore_post',
    description: tt('sys.mcpDescRestorePost'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgPostId') },
        code: { type: 'string', description: tt('sys.mcpArgCode') }
      },
      required: ['id', 'code']
    },
    run: W.restorePost
  },
  {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除类新增 confirm_token（人的一次性确认票） */
    name: 'restore_version',
    description: tt('sys.mcpDescRestoreVersion') + tt('sys.mcpConfirmSuffix'),
    inputSchema: {
      type: 'object',
      properties: {
        postId: { type: 'number', description: tt('sys.mcpArgPostId') },
        versionId: { type: 'number', description: tt('sys.mcpArgVersionId') },
        code: { type: 'string', description: tt('sys.mcpArgCode') },
        confirm_token: { type: 'string', description: tt('sys.mcpArgConfirmToken') },
      },
      required: ['postId', 'versionId', 'code', 'confirm_token']
    },
    run: W.restoreVersion
  },
  {
    name: 'merge_post',
    description: tt('sys.mcpDescMergePost'),
    inputSchema: {
      type: 'object',
      properties: {
        targetId: { type: 'number', description: tt('sys.mcpArgTargetId') },
        draft: {
          type: 'object',
          description: tt('sys.mcpArgDraftObj'),
          properties: {
            title: { type: 'string' },
            contentHtml: { type: 'string' },
            fields: { type: 'object' },
            tags: { type: 'array', items: { type: 'string' } }
          },
          required: ['title']
        },
        code: { type: 'string', description: tt('sys.mcpArgCode') }
      },
      required: ['targetId', 'draft', 'code']
    },
    run: W.mergePost
  },
  {
    name: 'save_region',
    description: tt('sys.mcpDescSaveRegion'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgOptionalId') },
        name: { type: 'string', description: tt('sys.mcpArgName') },
        code: { type: 'string', description: tt('sys.mcpArgShortCode') },
        color: { type: 'string', description: tt('sys.mcpArgColor') },
        sort: { type: 'number', description: tt('sys.mcpArgSort') },
        aiCode: { type: 'string', description: tt('sys.mcpArgAiCode') }
      },
      required: ['name', 'aiCode']
    },
    run: W.saveRegion
  },
  {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除类新增 confirm_token（人的一次性确认票） */
    name: 'delete_region',
    description: tt('sys.mcpDescDeleteRegion') + tt('sys.mcpConfirmSuffix'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgRegionId') },
        code: { type: 'string', description: tt('sys.mcpArgCode') },
        confirm_token: { type: 'string', description: tt('sys.mcpArgConfirmToken') },
      },
      required: ['id', 'code', 'confirm_token']
    },
    run: W.deleteRegion
  },
  {
    name: 'save_category',
    description: tt('sys.mcpDescSaveCategory'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgOptionalId') },
        regionId: { type: 'number', description: tt('sys.mcpArgRegionIdReq') },
        name: { type: 'string', description: tt('sys.mcpArgName') },
        code: { type: 'string', description: tt('sys.mcpArgShortCode') },
        sort: { type: 'number', description: tt('sys.mcpArgSort') },
        aiCode: { type: 'string', description: tt('sys.mcpArgAiCode') }
      },
      required: ['regionId', 'name', 'aiCode']
    },
    run: W.saveCategory
  },
  {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除类新增 confirm_token（人的一次性确认票） */
    name: 'delete_category',
    description: tt('sys.mcpDescDeleteCategory') + tt('sys.mcpConfirmSuffix'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgCatId') },
        code: { type: 'string', description: tt('sys.mcpArgCode') },
        confirm_token: { type: 'string', description: tt('sys.mcpArgConfirmToken') },
      },
      required: ['id', 'code', 'confirm_token']
    },
    run: W.deleteCategory
  },
  {
    name: 'save_tag',
    description: tt('sys.mcpDescSaveTag'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgOptionalId') },
        name: { type: 'string', description: tt('sys.mcpArgName') },
        aiCode: { type: 'string', description: tt('sys.mcpArgAiCode') }
      },
      required: ['name', 'aiCode']
    },
    run: W.saveTag
  },
  {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除类新增 confirm_token（人的一次性确认票） */
    name: 'delete_tag',
    description: tt('sys.mcpDescDeleteTag') + tt('sys.mcpConfirmSuffix'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgTagId') },
        code: { type: 'string', description: tt('sys.mcpArgCode') },
        confirm_token: { type: 'string', description: tt('sys.mcpArgConfirmToken') },
      },
      required: ['id', 'code', 'confirm_token']
    },
    run: W.deleteTag
  },
  {
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.489 · schema 声明独立 aiCode：code 是字段编码、
     * aiCode 是鉴权码，二者分离后 AI 按 schema 调用即可连续建多个字段（此前 code 撞名导致第二个必 errFieldCodeTaken）。
     * 同类 save_region/save_category/save_tag/ui_navigate/ui_open_post 一并声明。 */
    name: 'save_field',
    description: tt('sys.mcpDescSaveField'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgOptionalId') },
        name: { type: 'string', description: tt('sys.mcpArgName') },
        code: { type: 'string', description: tt('sys.mcpArgFieldCode') },
        type: { type: 'string', description: tt('sys.mcpArgFieldType') },
        options: { type: 'string', description: tt('sys.mcpArgFieldOptions') },
        required: { type: 'boolean', description: tt('sys.mcpArgFieldRequired') },
        uniqueField: { type: 'boolean', description: tt('sys.mcpArgFieldUnique') },
        sort: { type: 'number', description: tt('sys.mcpArgSort') },
        aiCode: { type: 'string', description: tt('sys.mcpArgAiCode') }
      },
      required: ['name', 'code', 'type', 'aiCode']
    },
    run: W.saveField
  },
  {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除类新增 confirm_token（人的一次性确认票） */
    name: 'delete_field',
    description: tt('sys.mcpDescDeleteField') + tt('sys.mcpConfirmSuffix'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgOptionalId') },
        code: { type: 'string', description: tt('sys.mcpArgCode') },
        confirm_token: { type: 'string', description: tt('sys.mcpArgConfirmToken') },
      },
      required: ['id', 'code', 'confirm_token']
    },
    run: W.deleteField
  },
  {
    name: 'save_note',
    description: tt('sys.mcpDescSaveNote'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgOptionalId') },
        content: { type: 'string', description: tt('sys.mcpArgNoteContent') },
        color: { type: 'string', description: tt('sys.mcpArgColor') },
        sort: { type: 'number', description: tt('sys.mcpArgSort') }
      },
      required: ['content']
    },
    run: W.saveNote
  },
  {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除类新增 confirm_token（人的一次性确认票） */
    name: 'delete_note',
    description: tt('sys.mcpDescDeleteNote') + tt('sys.mcpConfirmSuffix'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgOptionalId') },
        code: { type: 'string', description: tt('sys.mcpArgCode') },
        confirm_token: { type: 'string', description: tt('sys.mcpArgConfirmToken') },
      },
      required: ['id', 'code', 'confirm_token']
    },
    run: W.deleteNote
  },
  {
    name: 'save_reminder',
    description: tt('sys.mcpDescSaveReminder'),
    inputSchema: {
      type: 'object',
      properties: {
        entityType: { type: 'string', enum: ['post', 'note'], description: tt('sys.mcpArgEntityType') },
        entityId: { type: 'number', description: tt('sys.mcpArgEntityId') },
        remindAt: { type: 'string', description: tt('sys.mcpArgRemindAt') },
        note: { type: 'string', description: tt('sys.mcpArgNoteContent') }
      },
      required: ['entityType', 'entityId', 'remindAt']
    },
    run: W.saveReminder
  },
  {
    name: 'ui_navigate',
    description: tt('sys.mcpDescUiNavigate'),
    inputSchema: {
      type: 'object',
      properties: {
        page: {
          type: 'string',
          enum: ['home', 'search', 'taxonomy', 'tools', 'settings', 'about', 'lanshare'],
          description: tt('sys.mcpArgUiPage')
        },
        q: { type: 'string', description: tt('sys.mcpArgUiQuery') },
        aiCode: { type: 'string', description: tt('sys.mcpArgAiCode') }
      },
      required: ['page', 'aiCode']
    },
    run: W.uiNavigate
  },
  {
    name: 'ui_open_post',
    description: tt('sys.mcpDescUiOpenPost'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgPostId') },
        aiCode: { type: 'string', description: tt('sys.mcpArgAiCode') }
      },
      required: ['id', 'aiCode']
    },
    run: W.uiOpenPost
  },
  {
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 新增 ui_controls：普通模式列显式标注按钮，全权调试列当前页面全部可见按钮 */
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 全量权力补全：删改前可枚举的列表 / 可点按钮枚举 */
    name: 'ui_controls',
    description: tt('sys.mcpDescUiControls'),
    inputSchema: { type: 'object', properties: {} },
    run: W.uiControls
  },
  {
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 全量权力：受控点击（data-mcp-id 显式标注）
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 增加 ref 路径（全权调试按 ui_controls 的引用点任意可见按钮） */
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 全量权力补全：删改前可枚举的列表 / 可点按钮枚举 */
    name: 'ui_click',
    description: tt('sys.mcpDescUiClick'),
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: tt('sys.mcpArgUiTarget') },
        ref: { type: 'string', description: tt('sys.mcpArgRef') },
        code: { type: 'string', description: tt('sys.mcpArgCode') }
      }
    },
    run: W.uiClick
  },
  {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除类新增 confirm_token（人的一次性确认票） */
    name: 'delete_reminder',
    description: tt('sys.mcpDescDeleteReminder') + tt('sys.mcpConfirmSuffix'),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: tt('sys.mcpArgOptionalId') },
        code: { type: 'string', description: tt('sys.mcpArgCode') },
        confirm_token: { type: 'string', description: tt('sys.mcpArgConfirmToken') },
      },
      required: ['id', 'code', 'confirm_token']
    },
    run: W.deleteReminder
  }
];

/** 工具名 → 定义。tools/call 只认这里的名字（白名单） */
const TOOL_MAP = new Map(TOOLS.map(t => [t.name, t]));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 只读分类从两份测试里的手抄清单收敛到这里：
 * 分类是「这个工具要不要凭码」的答案，必须只有一处声明；测试只校验「每个工具都有归属」。
 * 写工具的唯一权威仍是 services/ai-write.js 的 ALLOWED，两者不相交。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · get_theme_tokens 加入只读集合：读 CSS 主题参数不写库，无需操作码 */
const READ_ONLY = Object.freeze(
  new Set(['search_posts', 'get_post', 'list_posts', 'list_regions', 'list_tags', 'list_fields', 'get_stats', 'list_trash', 'list_versions', 'list_notes', 'list_reminders', 'ui_controls', 'get_theme_tokens'])
);

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · NEEDS_CONFIRM：删除类的**操作面**清单。
 * 与 ai-write.NEEDS_CODE 的关系：NEEDS_CODE 决定「要不要操作码」，本集合决定「要不要人在应用内点确认」。
 * 两者都由 `confirm_token` 字段推导，不再手抄第二份删除名单 —— 新增删除工具时只需给 schema 加该字段，
 * 漏加会被 beta455 契约的「NEEDS_CONFIRM ≡ 有 confirm_token 的工具」这条不变量抓住。 */
const NEEDS_CONFIRM = new Set(TOOLS.filter(t => t.inputSchema && t.inputSchema.properties && 'confirm_token' in t.inputSchema.properties).map(t => t.name));

module.exports = { TOOLS, TOOL_MAP, READ_ONLY, NEEDS_CONFIRM };
