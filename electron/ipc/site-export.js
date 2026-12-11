'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 网站导出 IPC：取数/落盘/方案持久化
 * 纯生成逻辑在 services/site-export.js（buildSite），本层只做「取文档 + 收主题 token + 写文件 + 审计」。 */
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const { app } = require('electron');
const db = require('../db');
const siteExport = require('../services/site-export');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 取数/落盘各收敛为一个模块：IPC 不再自己拼 postsWithFields 与写文件循环，MCP export_site 复用同一份 */
const siteData = require('../services/site-export-data');
const siteFs = require('../services/site-export-fs');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 引入网站导出提示词生成器（人机交接 prompt） */
const siteExportPrompt = require('../services/site-export-prompt');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · saveFile 与 pickDirectory 同从 dialog 单一来源引入（此前 savePrompt 内联 require，属同一来源的第二次 import） */
const { pickDirectory, saveFile } = require('../services/dialog');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 主题 token 从 themes.css 现场解析全量（突破前端手抄的 8 项白名单） */
const themeTokens = require('../services/theme-tokens');
const { S, handle, currentUser, safeAudit, getLog } = require('./shared');

/** 方案文件放 userData（独立于业务库，切库不丢；磁盘位置稳定可 grep） */
const PLAN_FILE = 'site-export-plans.json';
function plansPath() {
  return path.join(app.getPath('userData'), PLAN_FILE);
}

async function readPlans() {
  try {
    const txt = await fsp.readFile(plansPath(), 'utf8');
    const obj = JSON.parse(txt);
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
  } catch (e) {
    return {}; // 不存在/损坏 = 空方案集，不让导出功能因此崩
  }
}

async function writePlans(obj) {
  await fsp.mkdir(path.dirname(plansPath()), { recursive: true });
  await fsp.writeFile(plansPath(), JSON.stringify(obj, null, 2), 'utf8');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 主题 token 解析单一入口：
 * 前端只传 theme key（空=当前主题），这里从 themes.css 现场解析全量 token，替代旧版前端手抄的 8 项白名单。
 * 兜底：CSS 解析失败或未知主题不阻断导出，退回空对象让 buildSite 走中立配色。 */
function resolveThemeTokens(themeKey, useSkin) {
  if (useSkin === false) return {};
  const key = String(themeKey || '').trim() || String(db.getSetting('theme') || 'light');
  try {
    return themeTokens.forExport(key).tokens;
  } catch (e) {
    getLog().warn(`[网站导出] 主题 token 解析失败，退中立配色：${e.message}`);
    return {};
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 删除本层 loadPosts：取数逻辑收敛到 services/site-export-data（MCP export_site 与本层共用，避免两套答案） */

function registerSiteExport() {
  /* 选择输出目录：复用 dialog 单一来源（禁止业务模块直调 showOpenDialog） */
  handle('siteExport:chooseDir', async () => {
    return await pickDirectory({ title: 'Choose export directory', create: true });
  });

  /* 可选文档清单（工具页结构树 + 标签云数据源） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · listPosts 补 tnames（标签，全角分号分隔），
   * 让结构树/标签云有真实数据；与 buildPrompt 的 docs 映射保持同字段（一处口径）。 */
  handle('siteExport:listPosts', async () => {
    const rows = db.postsWithFields({});
    return rows.map(r => ({
      id: r.id, title: r.title || '', cname: r.cname || '', rname: r.rname || '',
      tnames: r.tnames || '', updated_at: r.updated_at || ''
    }));
  });

  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 生成「总设置提示词」：取当前文档清单 + 配置 + 站点文案，交纯函数产出交接 prompt（交给 MCP 执行网站导出） */
  handle('siteExport:buildPrompt', async p => {
    const rows = db.postsWithFields({});
    const docs = rows.map(r => ({
      id: r.id, title: r.title || '', cname: r.cname || '', rname: r.rname || '',
      updated_at: r.updated_at || ''
    }));
    const cfg = p.config || {};
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 按主题 key 从 CSS 现场解析全量 token 写进提示词（替代旧版手抄 8 项） */
    const themeTokens = resolveThemeTokens(cfg.themeKey, cfg.useSkin);
    const text = siteExportPrompt.buildHandoffPrompt(cfg, { docs, labels: p.labels || {}, themeTokens });
    safeAudit(currentUser(), '生成网站导出提示词', 'site', '', { scope: (p.config && p.config.scope) || 'all' });
    return { text };
  });

  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 生成站点到用户选的目录：按 scope 取数 + 收主题 token + 写文件 + 审计；opts 含四类自定义，themeTokens 由渲染层从 getComputedStyle 收集 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 落盘改走 site-export-fs（含「只删本工具生成的旧文件」），修反复导出留下幽灵旧页的 bug */
  handle('siteExport:run', async p => {
    const scope = ['all', 'ids', 'one'].includes(p.scope) ? p.scope : 'all';
    const posts = siteData.loadPosts(scope, p.ids);
    if (!posts.length) throw new Error('No documents to export');
    const opts = p.opts || {};
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 按主题 key 解析全量 token（含 useSkin=false 走中立），写入独立 theme.css */
    const themeTokens = resolveThemeTokens(p.themeKey !== undefined ? p.themeKey : opts.themeKey, opts.useSkin);
    const result = siteExport.buildSite(posts, opts, themeTokens);
    const outDir = p.outDir;
    if (!outDir || typeof outDir !== 'string') throw new Error('Output directory required');
    const w = await siteFs.writeSite(outDir, result.files, { clean: p.clean !== false });
    const uid = currentUser();
    safeAudit(uid, '网站导出', 'site', String(posts.length), { count: result.files.length });
    getLog().info(`[操作] 网站导出完成 → ${outDir}（${posts.length} 篇，${result.files.length} 文件，清理旧文件 ${w.removed}）`);
    return { outDir, count: posts.length, files: result.files.length, removed: w.removed };
  });

  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 把交接提示词保存为 .md（复用 dialog 单一来源） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · saveFile 改从文件顶部 import，删除函数内联 require */
  handle('siteExport:savePrompt', async p => {
    const text = String((p && p.text) || '');
    if (!text) throw new Error('Prompt text required');
    const filePath = await saveFile({
      title: 'Save handoff prompt',
      defaultPath: 'site-export-handoff-prompt.md',
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    });
    if (!filePath) return null;
    await fsp.writeFile(filePath, text, 'utf8');
    safeAudit(currentUser(), '保存网站导出提示词', 'site', '', { file: path.basename(filePath) });
    getLog().info(`[操作] 网站导出提示词已保存 → ${path.basename(filePath)}`);
    return filePath;
  });

  /* 方案持久化：保存 / 列出 / 载入 / 删除 */
  handle('siteExport:savePlan', async p => {
    const name = S(p.name).slice(0, 120);
    if (!name) throw new Error('Plan name required');
    const all = await readPlans();
    all[name] = p.config && typeof p.config === 'object' ? p.config : {};
    await writePlans(all);
    return { name };
  });

  handle('siteExport:listPlans', async () => {
    const all = await readPlans();
    return Object.keys(all).sort();
  });

  handle('siteExport:loadPlan', async p => {
    const name = S(p.name).slice(0, 120);
    const all = await readPlans();
    if (!(name in all)) throw new Error('Plan not found');
    return all[name];
  });

  handle('siteExport:deletePlan', async p => {
    const name = S(p.name).slice(0, 120);
    const all = await readPlans();
    delete all[name];
    await writePlans(all);
    return { name };
  });
}

module.exports = { registerSiteExport, PLAN_FILE };
