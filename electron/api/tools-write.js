'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 新建：MCP 写工具的实现体（文档/分类体系/便签提醒/界面操作）
 *
 * 【为什么从 api/tools.js 拆出来】
 *   Beta.451 时 tools.js 已有 473 行，只装「读 + 两个写」。本轮按用户要求补齐全量权力后，
 *   写工具从 2 个变成 20+ 个；继续堆在同一个文件里会变成「什么都干」的大文件，
 *   新增一个工具时没人能看清它的位置与约定。按职责拆开：
 *     api/tools.js        —— 工具清单（name / description / schema / run 绑定），唯一白名单
 *     api/tools-write.js  —— 写工具的实现
 *   清单仍集中在 tools.js，因为「谁能被调用」的答案必须只有一个地方可查。
 *
 * 【统一约定】
 *   1. 每个写工具首行 `const g = gateFor('工具名', uid, args.code)` —— 闸门顺序与 save_post 一致：
 *      先参数校验（AI 能立刻改正），再验码（不泄露库内信息）。
 *   2. 每个写工具必须显式给 db 层传 writer：MCP 走 mcp 令牌，全权调试走 system。
 *   3. 全部复用 db 既有函数，不在此写 SQL。
 */
const db = require('../db');
const i18n = require('../i18n');
const aiWrite = require('../services/ai-write');
const writeChannel = require('../services/write-channel');
const mcpDebug = require('../services/mcp-debug');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 界面操作通道（主进程侧白名单 + 等回执） */
const uiBridge = require('../services/ui-bridge');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除确认票（AI 删除 → 人在应用内确认 → 票据一次性） */
const confirmTicket = require('../services/confirm-ticket');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 确认桥（缺票时在应用内问人）+ 接入方署名 */
const confirmBridge = require('../services/confirm-bridge');
const mcpPeer = require('../services/mcp-peer');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 确认对象的人话标题（确认框 / 回执 / 审计唯一来源） */
const entityLabel = require('../services/entity-label');

const tt = (k, params) => i18n.t(k, params);

/** 正整数归一（与 tools.js 同口径） */
function int(v, fallback = 0, max = Number.MAX_SAFE_INTEGER) {
  const n = parseInt(v, 10);
  if (!Number.isInteger(n) || n < 0) return fallback;
  return Math.min(n, max);
}
function str(v, max = 200) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 写入令牌在两处统一决定：
 * 全权调试 = system（越过人机互斥），常态 = mcp（通道归人或被暂停时 db 层拒绝）。 */
function writer() {
  return writeChannel.writerToken(mcpDebug.isActive() ? 'system' : 'mcp');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.489 · 独立 AI 码入参单一来源：
 * 业务参数含 code 的工具（save_field/save_region/save_category）若从 args.code 取 AI 码，
 * 会把字段/分区/分类编码当码校验（用户实测 save_field 永远 aiCodeErrWrong 或把 AI 码写成字段编码）。
 * authCodeOf 给「无业务 code」的工具用（aiCode 优先、code 兜底，旧客户端不破）；
 * 有业务 code 的工具必须显式传 str(args.aiCode)，绝不回落到业务编码。 */
function authCodeOf(args) {
  const a = args || {};
  return str(a.aiCode, 64) || str(a.code, 64);
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.490 · 写入前校验字段 code 已定义：
 * 旧实现只遍历 field_defs 写入，未知 code 静默丢弃，调用方以为写入成功（用户实测【低】）。
 * 有值却查不到定义 → 明确报错，把「静默丢弃」升级为可发现错误。空值不算（等价于没填）。 */
function assertFieldsDefined(fields) {
  if (!fields || typeof fields !== 'object') return;
  const known = new Set(db.listFieldDefs().map(d => d.code));
  const unknown = Object.keys(fields).filter(
    c => !known.has(c) && String(fields[c] == null ? '' : fields[c]).trim() !== ''
  );
  if (unknown.length) throw new Error(tt('sys.mcpUnknownFieldCodes', { codes: unknown.join(', ') }));
}

/** 凭码闸门：与 save_post 完全同一套判定，只是错误码按工具区分 */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · gateFor 透传 meta（regionId/fieldCode）进矩阵 + 越权审计
function gateFor(tool, uid, code, meta) {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 透传分区/字段目标进矩阵判定（分区 × 字段 × 操作四维）；越权矩阵拒绝写审计 */
  const g = aiWrite.gate(uid, tool, code, meta);
  if (!g.ok) {
    if (g.reason === 'matrix-denied') {
      const d = meta && meta.regionId != null ? `;region=${meta.regionId}` : '';
      // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 矩阵拒绝写 AI 权限拒绝审计（matrix-denied）
      db.safeAudit(uid, 'AI 权限拒绝', 'tool', tool, `source=mcp-direct;tool=${tool};reason=matrix-denied${d}`);
    }
    const e = new Error(tt(g.msgKey));
    e.code = g.reason === 'wrong-code' ? 'AI_CODE_WRONG' : 'AI_CODE_DENIED';
    throw e;
  }
  return g;
}

/** 审计统一格式：detail 用 ASCII 标识，可跨语言 grep */
function note(tool, extra) {
  return `source=mcp-direct;tool=${tool}${extra ? ';' + extra : ''}`;
}

/**
 * 删除类操作的确认闸门（Beta.455）。
 *
 * 【为什么放在工具里，而不是提示词里】
 *   联网对齐的结论一致：提示词是软约束，模型被提示注入、或自己一心想做成这件事时照样能调；
 *   闸门必须在工具处理函数里，没确认就**无条件失败**（fail closed，不是 fail open）。
 *
 * 【为什么确认后改码 + 签票，而不是让 AI 带码进 mcp.json】
 *   码交给 AI = 长期交出删除权，提示注入、日志、配置同步都会把它带走，且再也回不到「人点头」。
 *   这里改为：人在应用内点确认 → 现场把操作码改成随机新值 → AI 手里那枚立即失效 →
 *   系统用新码签一张**一次性**票据直写 db。同意粒度是「删这一个」，不是「以后随便删」。
 *
 * 【两条入口，一个出口】
 *   - 带 confirm_token：AI 已经拿到过一次确认票，校验并消费它（一次性，重放必失败）；
 *   - 不带：现场在应用内弹确认框问人。人点「允许」才拿票并**当场用掉**，人点拒绝/超时则抛错。
 *   两者最终都返回同一张系统票据（mintTicket），工具体后面的写法不需要关心走的是哪条路。
 *
 * @param {{tool:string, uid:string, entity:string, id:number, token:string}} p
 * @returns {Promise<{ticket:string, via:'token'|'ask', title:string}>}
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新增：删除类持有一次性确认票才执行 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 缺票时改为在应用内问人（ask），人允许才签票并当场消费 */
async function consumeConfirm(p) {
  const label = entityLabel.describe(p.entity, p.id);
  const token = str(p.token, 120);
  if (token) {
    const okTicket = confirmTicket.consume(p.uid, p.tool, p.entity, p.id, token);
    if (!okTicket) throw new Error(tt('sys.mcpNeedConfirm'));
    return { ticket: writeChannel.mintTicket(p.uid), via: 'token', title: label.title };
  }

  const peer = mcpPeer.snapshot() || {};
  const res = await confirmBridge.ask({
    tool: p.tool,
    entity: p.entity,
    id: String(p.id),
    title: label.title,
    found: label.found,
    /* 只给程序名：模型在下面单独一行（带上 label 的「· 模型」会与下一行重复成两遍） */
    peer: peer.program || '',
    model: peer.model || ''
  });
  if (!res.approved) {
    const e = new Error(tt('sys.mcpNeedConfirm'));
    e.code = 'CONFIRM_REQUIRED';
    /* 人点了拒绝 / 超时 / 无窗口：一律不执行，并在审计留痕（「删除未遂」也是要能查到的事） */
    db.safeAudit(p.uid, 'AI 删除被拦下', p.entity, p.id, note(p.tool, `confirm=${res.reason || 'denied'}`));
    throw e;
  }
  const fresh = confirmTicket.issue({ uid: p.uid, tool: p.tool, entity: p.entity, id: p.id });
  confirmTicket.consume(p.uid, p.tool, p.entity, p.id, fresh);
  db.safeAudit(p.uid, 'AI 删除已确认', p.entity, p.id, note(p.tool, 'by=user-confirm'));
  return { ticket: writeChannel.mintTicket(p.uid), via: 'ask', title: label.title };
}

/* ---------------- 文档 ---------------- */

/**
 * 修改既有文档。与 save_post 的区别是它**会覆盖正文** ——
 * 这正是 Beta.332 当初拒绝提供的能力，用户现在明确要求开放（全量权力）。
 * 风险由三点兜住：必须凭码、写入前先校验文档存在、每次写入自动留历史版本
 * （saveVersion 由 db.savePost 内部完成，改坏了能还原）。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 修改既有文档（会覆盖正文，自动留历史版本） */
function updatePost(args, uid) {
  const id = int(args.id, 0);
  if (!id) throw new Error(tt('sys.mcpNeedId'));
  const title = str(args.title, 200);
  if (!title) throw new Error(tt('sys.mcpNeedTitle'));
  const regionId = int(args.regionId, 0);
  if (!regionId) throw new Error(tt('sys.mcpNeedRegion'));

  gateFor('update_post', uid, authCodeOf(args));
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.490 · 写入前校验字段定义，未知 code 明确报错（不再静默丢弃） */
  assertFieldsDefined(args.fields);

  const existing = db.getPostRaw(id);
  if (!existing) throw new Error(tt('sys.mcpPostGone', { id }));

  /* 未给的字段沿用旧值：AI 只想改正文时不必把整份文档重述一遍（重述容易漏字段） */
  const body = typeof args.body_markdown === 'string' ? args.body_markdown : null;
  const r = db.savePost(
    {
      id,
      title,
      regionId,
      categoryId: args.categoryId !== undefined ? int(args.categoryId, 0) || null : existing.category_id,
      fields: args.fields && typeof args.fields === 'object' ? args.fields : undefined,
      tags: Array.isArray(args.tags) ? args.tags : undefined,
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · savePost 只认 contentHtml：
       * 给了 Markdown 就转 HTML，没给就沿用库里的原文（raw 形态是短链，savePost 内的 extract 幂等）。 */
      contentHtml: body === null ? existing.content_html : markdownToHtmlLite(body),
      status: str(args.status, 20) || existing.status
    },
    uid,
    { writer: writer() }
  );
  db.safeAudit(uid, 'AI 修改文档', 'post', id, note('update_post', `title=${title.slice(0, 60)}`));
  return { id, title, changed: r.changed !== false };
}

/** 移入回收站（可恢复）。恢复靠 restore_post。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 移入回收站也要人确认（Beta.455 起 async） */
async function deletePost(args, uid) {
  const id = int(args.id, 0);
  if (!id) throw new Error(tt('sys.mcpNeedId'));
  gateFor('delete_post', uid, authCodeOf(args));
  if (!db.getPostRaw(id)) throw new Error(tt('sys.mcpPostGone', { id }));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 先要人的确认票，再用系统票据直写 */
  const dpTicket = (await consumeConfirm({ tool: 'delete_post', uid, entity: 'post', id, token: args.confirm_token }));
  db.deletePost(id, uid, false, { writer: writer(), __opTicket: dpTicket.ticket });
  db.safeAudit(uid, 'AI 删除文档', 'post', id, note('delete_post'));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 可读回执统一：confirmed 带 via（token/ask）与确认对象人话标题 */
  return { id, trashed: true, confirmed: { via: dpTicket.via, title: dpTicket.title } };
}

/** 彻底删除（不可恢复）。必须在标题参数里原样回填文档标题，防误删。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 彻底删除：标题回填 + 人确认，双重闸门 */
async function purgePost(args, uid) {
  const id = int(args.id, 0);
  if (!id) throw new Error(tt('sys.mcpNeedId'));
  gateFor('purge_post', uid, authCodeOf(args));
  const p = db.getPostRaw(id);
  if (!p) throw new Error(tt('sys.mcpPostGone', { id }));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 二次确认：彻底删除不可逆，
   * 要求调用方回填当前标题（confirm_title）。AI 若没先读文档就拿不到标题，等于强制先看一眼再删。 */
  const confirm = str(args.confirm_title, 200);
  if (confirm !== String(p.title || '').trim()) throw new Error(tt('sys.mcpConfirmTitleMismatch'));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 彻底删除同样要确认票（且票据绑定 post:此时 id，换对象即作废） */
  const pgTicket = (await consumeConfirm({ tool: 'purge_post', uid, entity: 'post', id, token: args.confirm_token }));
  db.purgePost(id, uid, { writer: writer(), __opTicket: pgTicket.ticket });
  db.safeAudit(uid, 'AI 彻底删除文档', 'post', id, note('purge_post', `title=${String(p.title).slice(0, 60)}`));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 可读回执统一：confirmed 带 via 与确认对象人话标题 */
  return { id, purged: true, confirmed: { via: pgTicket.via, title: pgTicket.title } };
}

function restorePost(args, uid) {
  const id = int(args.id, 0);
  if (!id) throw new Error(tt('sys.mcpNeedId'));
  gateFor('restore_post', uid, authCodeOf(args));
  db.restoreFromTrash(id, uid, { writer: writer() });
  db.safeAudit(uid, 'AI 恢复文档', 'post', id, note('restore_post'));
  return { id, restored: true };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 还原版本会覆盖当前正文，按删除类口径要确认 */
async function restoreVersion(args, uid) {
  const postId = int(args.postId, 0);
  const versionId = int(args.versionId, 0);
  if (!postId || !versionId) throw new Error(tt('sys.mcpNeedId'));
  gateFor('restore_version', uid, authCodeOf(args));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 还原历史版本会覆盖当前正文（不可撤销），按删除类口径要确认票 */
  const rvTicket = (await consumeConfirm({ tool: 'restore_version', uid, entity: 'post', id: postId, token: args.confirm_token }));
  db.restoreVersion(postId, versionId, uid, { writer: writer(), __opTicket: rvTicket.ticket });
  db.safeAudit(uid, 'AI 还原版本', 'post', postId, note('restore_version', `v=${versionId}`));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 可读回执统一：confirmed 带 via 与确认对象人话标题 */
  return { postId, versionId, restored: true, confirmed: { via: rvTicket.via, title: rvTicket.title } };
}

/**
 * 合并：把一份 draft 合进目标文档（字段取新值、标签取并集、正文追加）。
 * 这是「AI 提修订建议、由人合并」那条路径的程序化版本 —— 保留它是因为
 * 用户要求全量权力，且合并本身不删除任何东西。
 */
function mergePost(args, uid) {
  const targetId = int(args.targetId, 0);
  if (!targetId) throw new Error(tt('sys.mcpNeedId'));
  const draft = args.draft && typeof args.draft === 'object' ? args.draft : null;
  if (!draft || !str(draft.title, 200)) throw new Error(tt('sys.mcpNeedTitle'));
  gateFor('merge_post', uid, authCodeOf(args));
  const r = db.mergePost({ targetId, draft }, uid, { writer: writer() });
  db.safeAudit(uid, 'AI 合并文档', 'post', targetId, note('merge_post'));
  return r;
}

/* ---------------- 分类体系 ---------------- */

function saveRegion(args, uid) {
  const name = str(args.name, 40);
  if (!name) throw new Error(tt('sys.mcpNeedName'));
  gateFor('save_region', uid, str(args.aiCode, 64));
  db.saveRegion(
    { id: int(args.id, 0) || undefined, name, code: str(args.code, 20), color: str(args.color, 20), sort: int(args.sort, 0) },
    uid,
    { writer: writer() }
  );
  db.safeAudit(uid, 'AI 保存分区', 'region', int(args.id, 0) || null, note('save_region', `name=${name}`));
  return { ok: true };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除分区需人确认 */
async function deleteRegion(args, uid) {
  const id = int(args.id, 0);
  if (!id) throw new Error(tt('sys.mcpNeedId'));
  gateFor('delete_region', uid, authCodeOf(args));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除类：先取人的确认票，再用系统票据直写 */
  const drTicket = (await consumeConfirm({ tool: 'delete_region', uid, entity: 'region', id, token: args.confirm_token }));
  db.deleteRegion(id, uid, { writer: writer(), __opTicket: drTicket.ticket });
  db.safeAudit(uid, 'AI 删除分区', 'region', id, note('delete_region'));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 可读回执统一：confirmed 带 via 与确认对象人话标题 */
  return { id, deleted: true, confirmed: { via: drTicket.via, title: drTicket.title } };
}

function saveCategory(args, uid) {
  const name = str(args.name, 40);
  if (!name) throw new Error(tt('sys.mcpNeedName'));
  const regionId = int(args.regionId, 0);
  if (!regionId) throw new Error(tt('sys.mcpNeedRegion'));
  gateFor('save_category', uid, str(args.aiCode, 64));
  db.saveCategory(
    {
      id: int(args.id, 0) || undefined,
      region_id: regionId,
      name,
      code: str(args.code, 20),
      sort: int(args.sort, 0)
    },
    uid,
    { writer: writer() }
  );
  db.safeAudit(uid, 'AI 保存分类', 'category', int(args.id, 0) || null, note('save_category', `name=${name}`));
  return { ok: true };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除分类需人确认 */
async function deleteCategory(args, uid) {
  const id = int(args.id, 0);
  if (!id) throw new Error(tt('sys.mcpNeedId'));
  gateFor('delete_category', uid, authCodeOf(args));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除类：先取人的确认票，再用系统票据直写 */
  const dcTicket = (await consumeConfirm({ tool: 'delete_category', uid, entity: 'category', id, token: args.confirm_token }));
  db.deleteCategory(id, uid, { writer: writer(), __opTicket: dcTicket.ticket });
  db.safeAudit(uid, 'AI 删除分类', 'category', id, note('delete_category'));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 可读回执统一：confirmed 带 via 与确认对象人话标题 */
  return { id, deleted: true, confirmed: { via: dcTicket.via, title: dcTicket.title } };
}

function saveTag(args, uid) {
  const name = str(args.name, 20);
  if (!name) throw new Error(tt('sys.mcpNeedName'));
  gateFor('save_tag', uid, authCodeOf(args));
  db.saveTag({ id: int(args.id, 0) || undefined, name }, uid, { writer: writer() });
  db.safeAudit(uid, 'AI 保存标签', 'tag', int(args.id, 0) || null, note('save_tag', `name=${name}`));
  return { ok: true };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除标签需人确认 */
async function deleteTag(args, uid) {
  const id = int(args.id, 0);
  if (!id) throw new Error(tt('sys.mcpNeedId'));
  gateFor('delete_tag', uid, authCodeOf(args));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除类：先取人的确认票，再用系统票据直写 */
  const dtTicket = (await consumeConfirm({ tool: 'delete_tag', uid, entity: 'tag', id, token: args.confirm_token }));
  db.deleteTag(id, uid, { writer: writer(), __opTicket: dtTicket.ticket });
  db.safeAudit(uid, 'AI 删除标签', 'tag', id, note('delete_tag'));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 可读回执统一：confirmed 带 via 与确认对象人话标题 */
  return { id, deleted: true, confirmed: { via: dtTicket.via, title: dtTicket.title } };
}

function saveField(args, uid) {
  const name = str(args.name, 30);
  const code = str(args.code, 20);
  if (!name || !code) throw new Error(tt('sys.mcpNeedName'));
  gateFor('save_field', uid, str(args.aiCode, 64));
  db.saveFieldDef(
    {
      id: int(args.id, 0) || undefined,
      name,
      code,
      type: str(args.type, 20),
      options: str(args.options, 2000),
      required: !!args.required,
      unique_field: !!args.uniqueField,
      sort: int(args.sort, 0)
    },
    uid,
    { writer: writer() }
  );
  db.safeAudit(uid, 'AI 保存字段', 'field', code, note('save_field', `name=${name}`));
  return { ok: true };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除字段需人确认 */
async function deleteField(args, uid) {
  const id = int(args.id, 0);
  if (!id) throw new Error(tt('sys.mcpNeedId'));
  gateFor('delete_field', uid, authCodeOf(args));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除类：先取人的确认票，再用系统票据直写 */
  const dfTicket = (await consumeConfirm({ tool: 'delete_field', uid, entity: 'field', id, token: args.confirm_token }));
  db.deleteFieldDef(id, uid, { writer: writer(), __opTicket: dfTicket.ticket });
  db.safeAudit(uid, 'AI 删除字段', 'field', id, note('delete_field'));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 可读回执统一：confirmed 带 via 与确认对象人话标题 */
  return { id, deleted: true, confirmed: { via: dfTicket.via, title: dfTicket.title } };
}

/* ---------------- 便签 / 提醒 ---------------- */

function saveNote(args, uid) {
  gateFor('save_note', uid, authCodeOf(args));
  const rows = db.saveNote(
    { id: int(args.id, 0) || undefined, content: str(args.content, 2000), color: str(args.color, 20), sort: int(args.sort, 0) },
    uid,
    { writer: writer() }
  );
  db.safeAudit(uid, 'AI 保存便签', 'note', int(args.id, 0) || null, note('save_note'));
  return { ok: true, count: rows.length, rows };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除便签需人确认 */
async function deleteNote(args, uid) {
  const id = int(args.id, 0);
  if (!id) throw new Error(tt('sys.mcpNeedId'));
  gateFor('delete_note', uid, authCodeOf(args));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除类：先取人的确认票，再用系统票据直写 */
  const dnTicket = (await consumeConfirm({ tool: 'delete_note', uid, entity: 'note', id, token: args.confirm_token }));
  db.deleteNote(id, uid, { writer: writer(), __opTicket: dnTicket.ticket });
  db.safeAudit(uid, 'AI 删除便签', 'note', id, note('delete_note'));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 可读回执统一：confirmed 带 via 与确认对象人话标题 */
  return { id, deleted: true, confirmed: { via: dnTicket.via, title: dnTicket.title } };
}

/**
 * 保存提醒。时间必须是 'YYYY-MM-DD HH:MM:SS'（库里存的就是这个定长格式，
 * 用字符串比较触发，见 db/reminders.js 注释）。时区是**本机本地时间**，
 * 不接受 ISO 带 Z 的写法 —— 那会让「明天 9 点」变成另一个时刻。
 */
function saveReminder(args, uid) {
  const entityId = int(args.entityId, 0);
  if (!entityId) throw new Error(tt('sys.mcpNeedId'));
  gateFor('save_reminder', uid, authCodeOf(args));
  const rows = db.saveReminder(
    {
      entityType: str(args.entityType, 10) === 'note' ? 'note' : 'post',
      entityId,
      remindAt: str(args.remindAt, 19),
      note: str(args.note, 200)
    },
    uid,
    { writer: writer() }
  );
  db.safeAudit(uid, 'AI 保存提醒', 'reminder', entityId, note('save_reminder'));
  return { ok: true, count: rows.length };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除提醒需人确认 */
async function deleteReminder(args, uid) {
  const id = int(args.id, 0);
  if (!id) throw new Error(tt('sys.mcpNeedId'));
  gateFor('delete_reminder', uid, authCodeOf(args));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除类：先取人的确认票，再用系统票据直写 */
  const dmTicket = (await consumeConfirm({ tool: 'delete_reminder', uid, entity: 'reminder', id, token: args.confirm_token }));
  db.deleteReminder(id, uid, { writer: writer(), __opTicket: dmTicket.ticket });
  db.safeAudit(uid, 'AI 删除提醒', 'reminder', id, note('delete_reminder'));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 可读回执统一：confirmed 带 via 与确认对象人话标题 */
  return { id, deleted: true, confirmed: { via: dmTicket.via, title: dmTicket.title } };
}


/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 从 api/tools.js 迁来（单一来源）：save_post 与 update_post 都要把 AI 的 Markdown 转成 Tiptap 认识的极简 HTML，只能有一份实现。 */
/**
 * 极简 Markdown → HTML（唯一实现：save_post 与 update_post 共用）。
 *
 * 【为什么不引入 markdown 库】
 *   已有依赖里有 markdown（Node 侧工具链用），但把任意 Markdown 渲染成 HTML
 *   再喂给 Tiptap 的 schema，风险不在于"会不会报错"，而在于**渲染出 schema 不认识的东西**：
 *   <script> 会被 cleanHtml 剥掉，但表格/嵌入式 HTML 这类会留下结构残渣。
 *   本工具只需要 AI 表达"标题 + 段落 + 列表 + 粗斜体"，用 6 条正则覆盖即可，
 *   剩余的一律当纯文本 —— 宁可少渲染，不可多执行。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.491 · 支持嵌套/有序列表、围栏与缩进代码块：
 * 旧实现只认行首 `- `（缩进子项落成段落，层级永久丢失）、把 ``` 当段落、把 4 空格缩进当普通段落。
 * 用户实测「嵌套列表变四个平级项」「代码块缩进丢失」。重写为按行状态机：
 *   · 围栏 ``` 收集到闭合 → <pre><code>（内容整体转义，保留换行与缩进）；
 *   · 4 空格/tab 起头的连续行 → 缩进代码块 → <pre><code>；
 *   · 列表按缩进分层，生成规范的 <li>父<ul><li>子</li></ul></li> 嵌套；
 *   · 有序 `1.` → <ol>。正文仍先转义再套行内格式（不引入 raw HTML 注入面）。 */
function markdownToHtmlLite(md) {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const src = String(md || '').replace(/\r\n/g, '\n');
  const lines = src.split('\n');
  const out = [];

  /** 列表栈：{ tag:'ul'|'ol', indent }，只登记「已打开」的列表 */
  const stack = [];
  let liOpen = false; // 最近一个 <li> 是否尚未闭合（用于把子列表嵌进父 li）

  const closeLi = () => {
    if (liOpen) {
      out.push('</li>');
      liOpen = false;
    }
  };
  /** 关闭所有 indent 大于指定值的列表（indent=-1 关闭全部） */
  const closeLists = (indent = -1) => {
    while (stack.length && stack[stack.length - 1].indent > indent) {
      closeLi();
      out.push(`</${stack.pop().tag}>`);
    }
  };

  let i = 0;
  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.replace(/\s+$/, '');

    // 空行：收口列表，跳过
    if (!line.trim()) {
      closeLists(-1);
      i++;
      continue;
    }

    // 围栏代码块 ``` / ~~~（收集到闭合；未闭合则吃到结尾，内容不丢）
    const fence = line.match(/^\s*(```+|~~~+)\s*([\w+#.-]*)\s*$/);
    if (fence) {
      closeLists(-1);
      const mark = fence[1][0].repeat(3);
      const buf = [];
      i++;
      while (i < lines.length && !new RegExp(`^\\s*${mark[0]}{3,}\\s*$`).test(lines[i])) {
        buf.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // 跳过闭合围栏
      const cls = fence[2] ? ` class="language-${esc(fence[2])}"` : '';
      out.push(`<pre><code${cls}>${esc(buf.join('\n'))}</code></pre>`);
      continue;
    }

    // 4 空格 / tab 缩进代码块：连续收集（不在列表上下文时才算代码块）
    if (!stack.length && /^( {4}|\t)/.test(raw)) {
      const buf = [];
      while (i < lines.length && (/^( {4}|\t)/.test(lines[i]) || !lines[i].trim())) {
        // 连续空行只在后面还有缩进行时保留
        if (!lines[i].trim() && !(i + 1 < lines.length && /^( {4}|\t)/.test(lines[i + 1]))) break;
        buf.push(lines[i].replace(/^( {4}|\t)/, ''));
        i++;
      }
      out.push(`<pre><code>${esc(buf.join('\n').replace(/\n+$/, ''))}</code></pre>`);
      continue;
    }

    // 标题
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      closeLists(-1);
      out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
      i++;
      continue;
    }

    // 列表项：缩进 + 有序/无序标记
    const li = line.match(/^(\s*)([-*+]|(\d+)\.)\s+(.*)$/);
    if (li) {
      const indent = li[1].replace(/\t/g, '  ').length;
      const ordered = !!li[2].match(/^\d+\.$/);
      const tag = ordered ? 'ol' : 'ul';
      // 先关闭比当前更深的列表
      closeLists(indent);
      const top = stack[stack.length - 1];
      if (!top || top.indent < indent) {
        // 进入更深层：父 li 保持打开，子列表嵌进父 li（规范嵌套）
        out.push(`<${tag}>`);
        stack.push({ tag, indent });
      } else if (top.tag !== tag) {
        // 同层但列表类型变了（ul↔ol）：换一个新列表
        closeLi();
        out.push(`</${top.tag}>`);
        stack.pop();
        out.push(`<${tag}>`);
        stack.push({ tag, indent });
      } else {
        closeLi();
      }
      out.push(`<li>${inline(li[4])}`);
      liOpen = true;
      i++;
      continue;
    }

    // 普通段落
    closeLists(-1);
    out.push(`<p>${inline(line)}</p>`);
    i++;
  }
  closeLists(-1);
  return out.join('');

  /* 行内：先转义再套标签 —— 顺序反了会把 &lt;script&gt; 里的标签名当成真标签 */
  function inline(s) {
    return esc(s)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
  }
}


/* ---------------- 界面操作（Beta.452，见 services/ui-bridge.js 的边界说明） ---------------- */

/**
 * 切换界面页面。
 * 目标页取自白名单常量 PAGES —— 不认识的名字直接拒绝，不拼字符串丢给路由。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 界面操作：切页（白名单页面） */
async function uiNavigate(args, uid) {
  const page = str(args.page, 20);
  if (!uiBridge.PAGES[page]) throw new Error(tt('sys.mcpBadPage'));
  gateFor('ui_navigate', uid, authCodeOf(args));
  const r = await uiBridge.send({ act: 'navigate', page, q: str(args.q, 200) });
  if (!r.ok) throw new Error(tt('sys.mcpUiFailed', { err: r.error }));
  db.safeAudit(uid, 'AI 界面操作', 'ui', page, note('ui_navigate'));
  return { page };
}

/** 在界面上打开某篇文档（等价于用户点列表里那一条） */
async function uiOpenPost(args, uid) {
  const id = int(args.id, 0);
  if (!id) throw new Error(tt('sys.mcpNeedId'));
  gateFor('ui_open_post', uid, authCodeOf(args));
  const r = await uiBridge.send({ act: 'open_post', id });
  if (!r.ok) throw new Error(tt('sys.mcpUiFailed', { err: r.error }));
  db.safeAudit(uid, 'AI 界面操作', 'ui', `post:${id}`, note('ui_open_post'));
  return { id };
}

/**
 * 点一个按钮。
 * - name：模板里 data-mcp-id 的显式名字（普通模式唯一入口，不再有第二份名字白名单）；
 * - ref：ui_controls 返回的引用，只有全权调试模式可用（普通模式主进程直接拒绝）。
 * 不接受 CSS 选择器与 JS 表达式 —— 理由见 services/ui-bridge.js。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 点击面扩到「全权调试可按 ref 点任意可见按钮」，
 * name 路径改为「模板标注即授权」，错误码区分 STALE（界面变了）/ FULL_ONLY（普通模式用 ref）。 */
async function uiClick(args, uid) {
  const name = str(args.name, 40);
  const ref = str(args.ref, 40);
  if (!name && !ref) throw new Error(tt('sys.mcpNeedUiTarget'));
  const full = mcpDebug.isActive();
  if (ref && !full) throw new Error(tt('sys.mcpUiRefFullOnly'));
  gateFor('ui_click', uid, authCodeOf(args));
  const r = await uiBridge.send({ act: 'click', name, ref, any: full });
  if (!r.ok) {
    if (r.error === 'STALE') throw new Error(tt('sys.mcpUiStale'));
    if (r.error === 'FULL_ONLY') throw new Error(tt('sys.mcpUiRefFullOnly'));
    throw new Error(tt('sys.mcpUiFailed', { err: r.error }));
  }
  const target = ref ? `ref:${ref}` : `name:${name}`;
  db.safeAudit(uid, 'AI 界面操作', 'ui', target, note('ui_click'));
  return { name: name || undefined, ref: ref || undefined, clicked: r.label || '', danger: !!r.danger };
}

/**
 * 列出当前界面可点的按钮（只读）。
 * 普通模式只返回带 data-mcp-id 的显式入口；全权调试返回当前页面所有可见且可用的按钮。
 * AI 要靠它拿 ref 才能点没有 data-mcp-id 的控件 —— 否则「任何点击」只能停在三个手写名字上。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 新增 ui_controls：把「可点面」变成可枚举的数据，而不是硬编码清单 */
async function uiControls(args, uid) {
  const full = mcpDebug.isActive();
  const r = await uiBridge.send({ act: 'controls', any: full });
  if (!r.ok) throw new Error(tt('sys.mcpUiFailed', { err: r.error }));
  db.safeAudit(uid, 'AI 界面操作', 'ui', 'controls', note('ui_controls', `count=${r.count}`));
  return { mode: r.mode, count: r.count, controls: r.controls };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 导出 uiControls（只读枚举），供 tools.js 绑定 */
module.exports = {
  updatePost,  deletePost,
  purgePost,
  restorePost,
  restoreVersion,
  mergePost,
  saveRegion,
  deleteRegion,
  saveCategory,
  deleteCategory,
  saveTag,
  deleteTag,
  saveField,
  deleteField,
  saveNote,
  deleteNote,
  saveReminder,
  deleteReminder,
  writer,
  gateFor,
  assertFieldsDefined,
  note,
  markdownToHtmlLite,
  uiNavigate,
  uiOpenPost,
  uiControls,
  uiClick
};
