'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 网站导出 IPC：取数/落盘/方案持久化
 * 纯生成逻辑在 services/site-export.js，本层只做「取文档 + 写文件 + 审计」。 */
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 精简 IPC：删除站点目录巡检 / 独立预览窗 / 站点 HTML 预览通道（随旧「网站导出」工具一并移除，静态站源只导出内容源） */
const { app, shell, ipcMain } = require('electron');
const db = require('../db');
const siteExport = require('../services/site-export');
const siteData = require('../services/site-export-data');
const siteFs = require('../services/site-export-fs');
const siteExportPrompt = require('../services/site-export-prompt');
const { pickDirectory, saveFile } = require('../services/dialog');
const { compactStamp } = require('../services/timefmt');
const { appVersion } = require('../services/appinfo');
const { S, handle, currentUser, safeAudit, getLog } = require('./shared');

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 导出取消集：渲染层按 taskId 发取消信号，写入循环每个文件前查一次 */
const cancelTasks = new Set();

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

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 自定义字段定义单一来源：服务端从 db.listFieldDefs() 取（不信任渲染层传值），失败降级空数组不阻断导出 */
function fieldDefsSafe() {
  try {
    return db.listFieldDefs();
  } catch (e) {
    return [];
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 静态站源构建单一入口：按配置取文档并产内容源文件清单（run 与 previewSource 共用，不另写一套） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 构建时附上 fieldDefs，config.yml 动态字段与导出正文共用同一份定义 */
function buildFromPayload(p, exportedAt) {
  const scope = ['all', 'ids', 'one'].includes(p && p.scope) ? p.scope : 'all';
  const opts = { ...((p && p.opts && typeof p.opts === 'object') ? p.opts : {}), fieldDefs: fieldDefsSafe() };
  const posts = siteData.loadPosts(scope, p && p.ids, { includeDrafts: opts.includeDrafts === true });
  if (!posts.length) throw new Error('No documents to export');
  return { posts, result: siteExport.buildSourceExport(posts, { ...opts, exportedAt }), scope };
}

function registerSiteExport() {
  /* 选择输出目录：复用 dialog 单一来源（禁止业务模块直调 showOpenDialog） */
  handle('siteExport:chooseDir', async () => {
    return await pickDirectory({ title: 'Choose export directory', create: true });
  });

  /* 可选文档清单（DocPicker 浮层结构树 + 站点信息） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · listPosts 补 tnames（标签，全角分号分隔），与 buildPrompt docs 映射同字段（一处口径）。 */
  handle('siteExport:listPosts', async () => {
    const rows = db.postsWithFields({});
    return rows.map(r => ({
      id: r.id, title: r.title || '', cname: r.cname || '', rname: r.rname || '',
      tnames: r.tnames || '', updated_at: r.updated_at || ''
    }));
  });

  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 生成「总设置提示词」：取当前文档清单 + 配置 + 站点文案，交纯函数产出交接 prompt */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 提示词改为「静态站源交接提示词」：不再解析主题 token（皮肤/HTML 站点已删） */
  handle('siteExport:buildPrompt', async p => {
    const rows = db.postsWithFields({});
    const docs = rows.map(r => ({
      id: r.id, title: r.title || '', cname: r.cname || '', rname: r.rname || '',
      updated_at: r.updated_at || ''
    }));
    const cfg = (p && p.config) || {};
    const text = siteExportPrompt.buildHandoffPrompt(cfg, { docs, labels: (p && p.labels) || {} });
    safeAudit(currentUser(), '生成静态站源提示词', 'site', '', { scope: cfg.scope || 'all' });
    return { text };
  });

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 新增 siteExport:previewSource：用当前配置在内存中构建内容源文件清单（不写盘），供面板右侧「导出源预览」展示真实文件与内容 */
  handle('siteExport:previewSource', async p => {
    const { posts, result } = buildFromPayload(p, new Date().toISOString());
    const MAX_TEXT = 24 * 1024;
    const files = result.files.map(f => {
      if (f.binary || Buffer.isBuffer(f.content)) {
        return { path: f.path, size: Buffer.isBuffer(f.content) ? f.content.length : 0, binary: true };
      }
      const text = String(f.content || '');
      return { path: f.path, size: Buffer.byteLength(text, 'utf8'), binary: false, text: text.slice(0, MAX_TEXT), truncated: text.length > MAX_TEXT };
    });
    return { count: posts.length, files };
  });

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 新增 siteExport:previewDiff：以当前配置在内存构建文件清单，与目标目录现有磁盘内容比对（不写盘），复用 site-export-fs.diffExport 的清理判据 */
  handle('siteExport:previewDiff', async p => {
    const outDir = p && p.outDir;
    if (!outDir || typeof outDir !== 'string') throw new Error('Output directory required');
    const { result } = buildFromPayload(p, new Date().toISOString());
    const d = await siteFs.diffExport(outDir, result.files);
    return { outDir, added: d.added, changed: d.changed, unchanged: d.unchanged, removed: d.removed };
  });

  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 生成站点到用户选的目录：按 scope 取数 + 写文件 + 审计 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 导出补进度/取消/结果摘要：事件走 sender.send('siteExport:progress')，taskId 由渲染层生成 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · run 只产静态站源（buildFromPayload → buildSourceExport），返回结果去掉 entry/form（无 HTML 页面） */
  handle('siteExport:run', async (p, e) => {
    const taskId = S(p && p.taskId).slice(0, 80) || '';
    cancelTasks.delete(taskId);
    const sendProgress = payload => {
      try {
        if (e && e.sender && !e.sender.isDestroyed()) e.sender.send('siteExport:progress', { taskId, ...payload });
      } catch (err) { /* 窗口已关：进度事件丢了不影响导出本身 */ }
    };
    sendProgress({ phase: 'collect', done: 0, total: 0 });
    const exportedAt = new Date().toISOString();
    const { posts, result } = buildFromPayload(p, exportedAt);
    const outDir = p.outDir;
    if (!outDir || typeof outDir !== 'string') throw new Error('Output directory required');
    sendProgress({ phase: 'build', done: 0, total: result.files.length });
    const w = await siteFs.writeSite(outDir, result.files, {
      clean: p.clean !== false,
      onProgress: (done, total) => sendProgress({ phase: 'write', done, total }),
      shouldCancel: () => !!taskId && cancelTasks.has(taskId)
    });
    cancelTasks.delete(taskId);
    sendProgress({ phase: 'done', done: result.files.length, total: result.files.length });
    const uid = currentUser();
    safeAudit(uid, '静态站源导出', 'site', String(posts.length), { count: result.files.length });
    getLog().info(`[操作] 静态站源导出完成 → ${outDir}（${posts.length} 篇，${result.files.length} 文件，清理旧文件 ${w.removed}）`);
    return { outDir, count: posts.length, files: result.files.length, removed: w.removed, siteVersion: appVersion(), exportedAt };
  });

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 取消信号（fire-and-forget）：渲染层点「取消导出」发 taskId，写入循环下一文件前停 */
  ipcMain.on('siteExport:cancel', (e, p) => {
    const id = S(p && p.taskId).slice(0, 80);
    if (id) cancelTasks.add(id);
  });

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 打开导出目录（shell.openPath 单一窄通道，不接受任意可执行文件） */
  handle('siteExport:openDir', async p => {
    const dir = S(p && p.dir).slice(0, 1024);
    if (!dir) throw new Error('Output directory required');
    const err = await shell.openPath(dir);
    if (err) throw new Error(err);
    return { ok: true };
  });

  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 把交接提示词保存为 .md（复用 dialog 单一来源） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · saveFile 改从文件顶部 import，删除函数内联 require */
  handle('siteExport:savePrompt', async p => {
    const text = String((p && p.text) || '');
    if (!text) throw new Error('Prompt text required');
    const filePath = await saveFile({
      title: 'Save handoff prompt',
      /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.517 · 提示词文件名带日期戳（compactStamp），重复保存不覆盖 */
      defaultPath: `site-source-prompt_${compactStamp()}.md`,
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    });
    if (!filePath) return null;
    await fsp.writeFile(filePath, text, 'utf8');
    safeAudit(currentUser(), '保存静态站源提示词', 'site', '', { file: path.basename(filePath) });
    getLog().info(`[操作] 静态站源提示词已保存 → ${path.basename(filePath)}`);
    return filePath;
  });

  /* 方案持久化：保存 / 列出 / 载入 / 删除 */
  handle('siteExport:savePlan', async p => {
    const name = S(p.name).slice(0, 120);
    if (!name) throw new Error('Plan name required');
    const all = await readPlans();
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.517 · 方案元数据：保存时写入 updatedAt（日期识别），旧版方案对象无此字段 */
    const cfg = p.config && typeof p.config === 'object' ? p.config : {};
    cfg.updatedAt = new Date().toISOString();
    all[name] = cfg;
    await writePlans(all);
    return { name, updatedAt: cfg.updatedAt };
  });

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.517 · 方案列表携带每个方案的版本号/日期（旧方案缺省为空串，不阻断列表） */
  handle('siteExport:listPlans', async () => {
    const all = await readPlans();
    return Object.keys(all).sort().map(name => {
      const c = all[name] && typeof all[name] === 'object' ? all[name] : {};
      return { name, updatedAt: String(c.updatedAt || ''), version: String((c.meta && c.meta.version) || ''), appVersion: String(c.appVersion || '') };
    });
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
