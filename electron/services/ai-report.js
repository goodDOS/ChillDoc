'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 新建：AI 行为可验报告（发展方案 CloseBook.544 第 2 阶段任务 2.2）
 *
 * 【数据单一来源】只读既有 `audit_log`（不新开表）：AI 专属 action 以 `AI ` 开头（AI 凭码写入 / AI 修改文档 /
 *   AI 删除被拦下 / AI 权限拒绝 …），且 detail 带 `source=mcp-direct;tool=…`；另有 `by=mcp` 的来源印记。
 *   过滤判据只在 matchAiAudit 一处实现，报告页与导出都调它（不各写一遍 LIKE）。
 *
 * 【回执（receipt）从哪来】删除/修改类工具的返回里带 confirmed:{via,title}（Beta.541 统一回执），
 *   写审计 detail 时亦写入同形状 JSON（或 `by=user-confirm` / `confirm=denied` 等）；parseReceipt 从 detail
 *   抽出 {via,title} 供报告逐条核对 —— 「AI 干了啥」可对回执，不是只看一句动作名。
 *
 * 【链完整性】复用 db.verifyAuditChain()；报告顶部带 chain{ok,total,chained,brokenAt,detail}，
 *   链断时前端红字告警并显示 brokenAt（不遮掩）。
 */
const db = require('../db');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · i18n 文案取自主进程字典（sys/menu 域）：report 标题类键放 sys 域（不受渲染层 settings 域约束） */
const i18n = require('../i18n');

/** 报告文案取主进程 sys 域（aiReport* / aiPerm* 在 sys.zh-CN 里也有同值；主进程 t() 只认 sys/menu 域） */
const tr = (k, p) => i18n.t(k, p);

/** AI 审计动作前缀（唯一判据的组成部分） */
const AI_ACTION_PREFIX = 'AI ';

/** 一条审计是否属于「AI 操作」（唯一过滤判据，报告与导出共用） */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · matchAiAudit 单一过滤判据（AI 前缀或 source=mcp/by=mcp/tool=）
function matchAiAudit(row) {
  if (!row || typeof row !== 'object') return false;
  const action = String(row.action || '');
  if (action.startsWith(AI_ACTION_PREFIX)) return true;
  const detail = String(row.detail || '');
  return /source=mcp|by=mcp|tool=[a-z_]+/.test(detail);
}

/** 从 detail 字符串里抽 `key=value`（分号分隔；value 可含 JSON 串到分号或结尾） */
function pickField(detail, key) {
  const s = String(detail || '');
  const re = new RegExp(`(?:^|[;\\s；])${key}=([^;；\\n{"'\\s]*)`);
  const m = re.exec(s);
  return m ? m[1] : '';
}

/** 从 detail 里抽 `confirmed={...}` JSON 回执（或 by=user-confirm） */
function parseReceipt(detail) {
  const s = String(detail || '');
  const m = /confirmed\s*[:=]\s*(\{[^{}]*\})/.exec(s);
  if (m) {
    try {
      const o = JSON.parse(m[1]);
      if (o && (o.via || o.title)) return { via: String(o.via || ''), title: String(o.title || '') };
    } catch (e) {
      /* 非 JSON 时退回字段提取 */
    }
  }
  if (/by=user-confirm/.test(s)) return { via: 'ask', title: '' };
  return null;
}

/** 一条审计 → 报告行（规范化形状；未知字段留空） */
function toRow(a) {
  const detail = String((a && a.detail) || '');
  const action = String((a && a.action) || '');
  const receipt = parseReceipt(detail);
  return {
    id: a.id,
    time: a.created_at || '',
    action,
    tool: pickField(detail, 'tool'),
    entity: a.entity || '',
    entityId: a.entity_id == null ? '' : String(a.entity_id),
    detailRaw: detail,
    receipt,
    client: pickField(detail, 'client'),
    model: pickField(detail, 'model'),
    user: a.user_name || ''
  };
}

/** 分类计数：写入 / 删除 / 确认 / 拒绝 */
function countSummary(rows) {
  const s = { writes: 0, deletes: 0, confirmations: 0, denials: 0 };
  for (const r of rows || []) {
    const a = r.action || '';
    if (/拒绝|被拦下|matrix-denied|denied/i.test(a) || /confirm=denied|reason=matrix-denied/.test(r.detailRaw)) s.denials++;
    else if (/已确认/.test(a)) s.confirmations++;
    else if (/删除|彻底删除/.test(a)) s.deletes++;
    else if (/凭码写入|修改文档|保存|合并|还原版本|恢复文档|界面操作/.test(a)) s.writes++;
  }
  return s;
}

/**
 * 生成报告快照。
 * @param {{page?:number, pageSize?:number, q?:string}} [opts]
 * @returns {{rows:Array, total:number, page:number, pageSize:number, chain:object, summary:object, generatedAt:string}}
 */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · buildReport 读 audit_log 全量过滤 + chain/summary
function buildReport(opts = {}) {
  const page = Math.max(1, parseInt(opts.page || 1, 10) || 1);
  const pageSize = Math.max(1, Math.min(200, parseInt(opts.pageSize || 50, 10) || 50));
  const q = String(opts.q || '').trim();
  /* 分页取 audit_log 全量（listAudit 固定 50/页），再按单一判据过滤 —— 不改 db.listAudit 签名，
   * 避免影响审计页既有口径（它也走 listAudit）。 */
  let all = [];
  let totalAudit = 0;
  let p = 1;
  const guard = 500; // 防异常无限循环（如 db 返回 total=0 却给行）
  for (; p <= guard; p++) {
    const r = db.listAudit({ page: p, q });
    const rows = (r && r.rows) || [];
    if (p === 1) totalAudit = (r && r.total) || 0;
    all = all.concat(rows);
    if (rows.length < 50 || all.length >= totalAudit) break;
  }
  const filtered = all.filter(matchAiAudit);
  const total = filtered.length;
  const start = (page - 1) * pageSize;
  const rows = filtered.slice(start, start + pageSize).map(toRow);
  let chain;
  try {
    chain = db.verifyAuditChain();
  } catch (e) {
    chain = { ok: false, total: 0, chained: 0, brokenAt: null, detail: String((e && e.message) || e) };
  }
  /* summary 以**全量筛后集合**计（不是当前页），否则分页时汇总数字会跳变 */
  const summary = countSummary(filtered.map(toRow));
  return {
    rows,
    total,
    page,
    pageSize,
    chain,
    summary,
    generatedAt: db.nowIso ? db.nowIso() : new Date().toISOString()
  };
}

/**
 * 导出 Markdown 报告（含标题、汇总、链状态、逐条表格）。
 * 不写文件：写盘由 IPC 层用 dialog.saveFile 让用户选路径（与其它导出同口径）。
 */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · exportMarkdown 生成 Markdown 报告（主进程 sys 域文案）
function exportMarkdown(report) {
  const rep = report && typeof report === 'object' ? report : {};
  const rows = Array.isArray(rep.rows) ? rep.rows : [];
  const s = rep.summary || countSummary(rows);
  const L = [];
  L.push('# ' + tr('sys.aiReportTitle'));
  L.push('');
  L.push(`- ${tr('sys.aiReportGeneratedAt')}: ${rep.generatedAt || ''}`);
  L.push(`- ${tr('sys.aiReportSummary')}: writes=${s.writes || 0}, deletes=${s.deletes || 0}, confirmations=${s.confirmations || 0}, denials=${s.denials || 0}`);
  if (rep.chain) {
    L.push(`- ${tr('sys.aiReportChain')}: ${rep.chain.ok ? tr('sys.chainOkSys') : tr('sys.chainBadSys')} — ${rep.chain.detail || ''}`);
  }
  L.push('');
  L.push('| ' + [tr('sys.aiReportTimeCol'), tr('sys.aiReportColAction'), tr('sys.aiReportColTool'), tr('sys.aiReportColEntity'), tr('sys.aiReportColReceipt')].join(' | ') + ' |');
  L.push('| --- | --- | --- | --- | --- |');
  for (const r of rows) {
    const rc = r.receipt ? `${r.receipt.via || ''}${r.receipt.title ? ' / ' + r.receipt.title : ''}` : '';
    const cells = [r.time, r.action, r.tool, `${r.entity || ''}${r.entityId ? ' #' + r.entityId : ''}`, rc].map(x => String(x == null ? '' : x).replace(/\|/g, '\\|').replace(/\n/g, ' '));
    L.push('| ' + cells.join(' | ') + ' |');
  }
  L.push('');
  return L.join('\n');
}

module.exports = {
  AI_ACTION_PREFIX,
  matchAiAudit,
  parseReceipt,
  pickField,
  toRow,
  countSummary,
  buildReport,
  exportMarkdown
};
