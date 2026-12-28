'use strict';
/**
 * 文档包通道：导出为带完整性签名的 ZIP 文档包、打开预览、按策略导入应用。
 */
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const db = require('../db');
const archpack = require('../services/archpack');
const { pickFile, saveFile } = require('../services/dialog');
const { compactStamp } = require('../services/timefmt');
const state = require('../state');
const i18n = require('../i18n');
const { handle, currentUser, safeAudit, getLog, S, I } = require('./shared');
// Beta.370：单篇文档包复用 exports.js 的两份既有单一来源 ——
// normalizeSharedPost（对端载荷规整，含 HTML 清洗）与 exportFileName（文件名清洗）。
// 不在本文件另写一套，避免清洗白名单与非法字符表各漂一份。
const { normalizeSharedPost, exportFileName } = require('./exports');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.517 · 文档包文件名日期精确到秒（同一批二次导出不再重名覆盖） */


function registerPack() {
  /* ---------- 文档包导入导出（异步，进度推送） ---------- */
  handle('pack:export', async p => {
    const filter = p || {};
    const pass = p.pass ? String(p.pass) : '';
    if (!db.countPosts(filter)) throw new Error(i18n.errKey('common.errNoPostsToExport'));
    const buf = await archpack.buildZipPack(db, filter, pass || undefined);
    const filePath = await saveFile({
      title: i18n.t('menu.packExportTitle'),
      defaultPath: i18n.t('menu.packFileName', { date: compactStamp() }) + '.chilldocpack',
      filters: [{ name: i18n.t('menu.packFilter'), extensions: ['chilldocpack'] }]
    });
    if (!filePath) return null;
    await fsp.writeFile(filePath, buf);
    const { manifest } = archpack.parseZipPackBuffer(buf, pass || undefined); // 解包自检（CRC32+口令解密）并取 manifest 用于摘要
    const summary = archpack.summaryOf(manifest);
    safeAudit(currentUser(), '文档包导出', 'chilldocpack', '', {
      count: summary.posts,
      file: path.basename(filePath),
      protected: !!pass
    });
    getLog().info(`[操作] 导出文档包 完成 → ${path.basename(filePath)}（${summary.posts} 篇，口令保护：${!!pass}）`);
    return filePath;
  });

  /* ---------- Beta.370 单篇文档包导出（文档页 / 局域共享页共用） ----------
     文档包本质是「一批文档的快照」，单篇就是只有 1 条的快照：
       · 文档详情页：按 id 从本机库取，postToPack 与批量导出完全同源；
       · 共享详情页：文档只在对方机器、本机库没有，载荷由渲染进程传上来，
         复用 exports.js 的 normalizeSharedPost 规整后再转成包条目。
     两条来源都交给 archpack.buildZipPackForPosts —— manifest / L1 摘要 /
     L2 口令 / 来源签名 / ZIP 组装与批量导出共用同一份实现，不另写一份。 */
  handle('pack:exportPost', async p => {
    p = p || {};
    const pass = p.pass ? String(p.pass) : '';
    let entry;
    if (p.post) {
      // 对端载荷：规整与正文净化都在 normalizeSharedPost 里完成，此处只做形状转换。
      // tnames 是已限长并 '；' 拼接的标签名串，拆回数组还原成包内 tags。
      const n = normalizeSharedPost(p.post);
      entry = archpack.postToPack({
        title: n.title,
        rname: n.rname,
        cname: n.cname,
        tags: n.tnames ? n.tnames.split('；') : [],
        fields: n.fields,
        content_html: n.content_html,
        status: n.status,
        author_id: null, // 对端用户 id 不跨境带出，导入方不得据此建账号
        author_name: n.author_name, // 作者显示名快照仍随包走（导出文档带作者元信息）
        created_at: n.created_at,
        updated_at: n.updated_at
      });
    } else {
      const full = db.getPost(I(p.id));
      if (!full) throw new Error(i18n.errKey('common.errPostMissing'));
      entry = archpack.postToPack(full);
    }
    const buf = await archpack.buildZipPackForPosts(db, [entry], pass || undefined);
    const filePath = await saveFile({
      title: i18n.t('menu.packExportTitle'),
      defaultPath: exportFileName(entry.title, 'chilldocpack'),
      filters: [{ name: i18n.t('menu.packFilter'), extensions: ['chilldocpack'] }]
    });
    if (!filePath) return null;
    await fsp.writeFile(filePath, buf);
    const { manifest } = archpack.parseZipPackBuffer(buf, pass || undefined); // 解包自检（CRC32 + 口令解密）
    const summary = archpack.summaryOf(manifest);
    safeAudit(currentUser(), '单篇文档包导出', 'chilldocpack', '', {
      count: summary.posts,
      file: path.basename(filePath),
      protected: !!pass
    });
    getLog().info(`[操作] 导出单篇文档包 完成 → ${path.basename(filePath)}（1 篇，口令保护：${!!pass}）`);
    return filePath;
  });

  handle('pack:importOpen', async p => {
    const pass = (p && p.pass) || '';
    const fp = await pickFile({
      title: i18n.t('menu.packImportTitle'),
      filters: [{ name: i18n.t('menu.packImportFilter'), extensions: ['chilldocpack', 'json', 'zip'] }]
    });
    if (!fp) return null;
    const buf = await fsp.readFile(fp);
    // 加密包且未提供口令：返回 needPass，让前端弹口令框后带 pass 重试
    if (archpack.packEncrypted(buf) && !pass) {
      return { path: fp, encrypted: true, needPass: true };
    }
    const { data, origin } = await archpack.openPackFile(fp, pass || undefined);
    const summary = archpack.summaryOf(data);
    const preview = (data.data.posts || []).slice(0, 10).map(p => ({
      title: p.title,
      region: p.region,
      category: p.category,
      tags: p.tags || []
    }));
    return { path: fp, summary, preview, totalPosts: summary.posts, origin };
  });
  handle('pack:importApply', async p => {
    const { data, assetBuf } = await archpack.openPackFile(S(p.path), p.pass || undefined);
    const summary = await archpack.applyPackImport(
      {
        data,
        assetBuf,
        strategy: ['merge', 'skip', 'new', 'nodedup'].includes(p.strategy) ? p.strategy : 'skip',
        userId: currentUser()
      },
      ({ pct, msg }) => {
        if (state.win) state.win.webContents.send('task:progress', { name: 'pack-import', pct, msg });
      }
    );
    return summary;
  });
  // 导入预览（只读查重）：用于「询问式」策略在执行前弹确认框
  handle('pack:importPreview', async p => {
    const { data } = await archpack.openPackFile(S(p.path), p.pass || undefined);
    return archpack.previewPackImport({
      data,
      strategy: ['merge', 'skip', 'new', 'nodedup'].includes(p.strategy) ? p.strategy : 'skip'
    });
  });
  // 探测文档包是否口令加密（无需口令，供前端决定是否弹口令框）
  handle('pack:isEncrypted', async p => {
    const buf = await fsp.readFile(S(p.path));
    return archpack.packEncrypted(buf);
  });
}

module.exports = { registerPack };
