'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 新建：AI 行为可验报告 IPC（发展方案 CloseBook.544 第 2 阶段任务 2.2）
 *
 *   aiReport:list   —— 读 ai-report.buildReport（audit_log 单一来源 + 链状态 + summary）
 *   aiReport:export —— 导出 Markdown 报告：saveFile 让用户选路径（与其它导出同口径），写盘并审计「导出 AI 操作报告」
 *
 * 不新开表：报告完全从 audit_log 派生；链完整性复用 db.verifyAuditChain()。
 */
const fsp = require('node:fs/promises');
const path = require('node:path');
const i18n = require('../i18n');
const { saveFile } = require('../services/dialog');
const { compactStamp } = require('../services/timefmt');
const aiReport = require('../services/ai-report');
const { handle, currentUser, safeAudit, S, I } = require('./shared');

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · ai-report 域 IPC 注册（list/export）
function registerAiReport() {
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · aiReport:list 读 buildReport
  handle('aiReport:list', async p => {
    return aiReport.buildReport({ page: I(p && p.page) || 1, q: S(p && p.q), pageSize: I(p && p.pageSize) || 50 });
  });

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · aiReport:export：Markdown 报告经 saveFile 落盘（用户选路径）+ 审计 */
  handle('aiReport:export', async () => {
    const rep = aiReport.buildReport({ page: 1, pageSize: 100000 });
    const md = aiReport.exportMarkdown(rep);
    const filePath = await saveFile({
      title: i18n.t('settings.aiReportExportTitle'),
      defaultPath: i18n.t('menu.exportFileName', { date: compactStamp() }) + '.md',
      filters: [{ name: i18n.t('menu.mdFilter'), extensions: ['md'] }]
    });
    if (!filePath) return null;
    await fsp.writeFile(filePath, md, 'utf8');
    safeAudit(currentUser(), '导出 AI 操作报告', 'ai-report', '', { count: rep.rows ? rep.rows.length : 0, file: path.basename(filePath) });
    return filePath;
  });
}

module.exports = { registerAiReport };
