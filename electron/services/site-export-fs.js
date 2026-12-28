'use strict';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 网站导出入库单一来源：写文件 + 只清理「本工具生成的」旧文件（含 sitemap/robots）
 *
 * 为什么需要清理：同一个输出目录反复导出时，被删文档或改过标题的旧 .html 会留在原地，
 * 站点出现幽灵页面（导航里没有、搜索引擎却抓得到）。但输出目录是用户选的，不能乱删，
 * 所以：① 每个生成文件带生成标记；② 只删带标记且不属于本次文件的 html/sitemap/robots。
 *
 * 路径安全：rel 一律 resolve 后校验仍在 outDir 内，不做字符串前后缀的排除法。
 */
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · MARK 改为从 site-export 引用（标记的单一来源在生成侧，清理侧只读不另抄） */
const { MARK } = require('./site-export');

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 清理范围补 .css/.js：theme.css/site.css/site.js 改为独立资源后，
 * 旧版本残留的样式/脚本文件也应能被「只删本工具生成」的清理逻辑覆盖。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 清理范围补图片扩展名：外置到 assets/media/ 的图片，
 * 改标题/删图后旧文件也须被「只删本工具生成」覆盖，否则站点残留无引用图片。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 清理范围补 .json：site-manifest.json 带 MARK，旧清单也能按「只清本工具生成」规则处理 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · 清理范围补 .md/.yml/.yaml：导出形态新增内容源（content/posts/*.md）与管理配置（admin/config.yml），旧内容源也须可被「只清本工具生成」覆盖 */
const CLEAN_EXT = new Set(['.html', '.xml', '.txt', '.css', '.js', '.json', '.md', '.yml', '.yaml', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.avif']);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 二进制图片由本工具生成（固定前缀 + 图片扩展名），
 * 内容不含 MARK 且无需覆盖保护：二次导出同路径同内容直接覆盖即可，故冲突检查跳过此类文件。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · 清理递归白名单（相对输出根的 posix 路径）：补内容源目录 content / content/posts / admin；posts/assets 仍由既有判据覆盖 */
const CLEAN_RECURSE_DIRS = new Set(['content', 'content/posts', 'admin']);
const MEDIA_DIR_PREFIX = 'assets/media/';
function isGeneratedMedia(rel) {
  const r = String(rel || '').replace(/\\/g, '/');
  if (!r.startsWith(MEDIA_DIR_PREFIX)) return false;
  return CLEAN_EXT.has(path.extname(r).toLowerCase());
}

function inside(outDir, rel) {
  const root = path.resolve(outDir);
  const full = path.resolve(root, rel);
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error('Path escapes output directory');
  return full;
}

async function readHead(file, bytes = 400) {
  try {
    const fh = await fsp.open(file, 'r');
    try {
      const buf = Buffer.alloc(bytes);
      const { bytesRead } = await fh.read(buf, 0, bytes, 0);
      return buf.subarray(0, bytesRead).toString('utf8');
    } finally {
      await fh.close();
    }
  } catch (e) {
    return '';
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 抽出 scanCandidates：cleanStale 与 diffExport 共用同一「清理候选扫描」实现（范围/白名单只此一份，不再各写） */
/** 扫描清理候选：outDir 根下一层 + posts/assets + CLEAN_RECURSE_DIRS 白名单目录内的同扩展名文件 */
async function scanCandidates(root) {
  const candidates = [];
  async function collect(dir) {
    let list;
    try {
      list = await fsp.readdir(dir, { withFileTypes: true });
    } catch (e) {
      return;
    }
    for (const ent of list) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 清理递归补 assets/（theme.css/site.css/site.js 在该目录下，旧产物需可被清理） */
        if (dir === root && (ent.name === 'posts' || ent.name === 'assets')) await collect(full);
        /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · 递归白名单补 content、content/posts、admin（posts/assets 仍由上方既有判据递归；内容源形态的 md/yml/json 同样按 MARK 规则清理） */
        const relDir = path.relative(root, full).replace(/\\/g, '/');
        if (CLEAN_RECURSE_DIRS.has(relDir)) await collect(full);
        continue;
      }
      if (ent.isFile() && CLEAN_EXT.has(path.extname(ent.name).toLowerCase())) candidates.push(full);
    }
  }
  await collect(root);
  return candidates;
}

/**
 * 清理本次未生成、但由本工具生成的旧文件。
 * 扫描范围刻意收窄：outDir 根下一层 + posts/ 一层（本工具只会在这两处写文件）。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 改用共用的 scanCandidates + 抽出 staleGenerated：cleanStale 与 diffExport 同为「本工具生成且本次未生成」判据的单一来源 */
async function staleGenerated(root, keep) {
  const out = [];
  for (const full of await scanCandidates(root)) {
    if (keep.has(path.resolve(full))) continue;
    const head = await readHead(full);
    if (!head.includes(MARK)) continue; // 不是本工具生成的，绝不碰
    out.push(full);
  }
  return out;
}

async function cleanStale(outDir, keep) {
  const root = path.resolve(outDir);
  let removed = 0;
  for (const full of await staleGenerated(root, keep)) {
    try {
      await fsp.unlink(full);
      removed += 1;
    } catch (e) { /* 被占用等情况：跳过，不阻断导出 */ }
  }
  return removed;
}

/**
 * 落盘 + 清理。
 * @param {string} outDir 输出目录（用户选的）
 * @param {Array<{path:string,content:string}>} files 生成清单
 * @param {{clean?:boolean}} [opts] clean=false 时保留旧文件
 * @returns {Promise<{written:number, removed:number}>}
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 落盘前先全量检查冲突：目标位置已有「非本工具生成」的文件就整体拒绝（不写一半、不覆盖用户文件），检查通过才写 */
async function writeSite(outDir, files, opts = {}) {
  const root = path.resolve(outDir);
  await fsp.mkdir(root, { recursive: true });
  const plan = [];
  const keep = new Set();
  for (const f of files) {
    const rel = String(f.path || '').replace(/\\/g, '/');
    const full = inside(root, rel);
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 图片文件（Buffer / 二进制）标记 binary，
     * 文本仍按 utf8 写；冲突检查只针对文本生成文件（图片无 MARK，按固定前缀判为本工具产物）。 */
    plan.push({ full, content: f.content, binary: !!f.binary || Buffer.isBuffer(f.content), media: isGeneratedMedia(rel) });
    keep.add(full);
  }
  for (const { full, media } of plan) {
    if (media) continue;
    const head = await readHead(full);
    if (head && !head.includes(MARK)) {
      throw new Error(`Refusing to overwrite a file not generated by this tool: ${path.relative(root, full)}`);
    }
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 写入循环支持进度回调与取消检查：
   *   每写一个文件前调 opts.shouldCancel()，为真抛 SITE_EXPORT_CANCELLED（面板显示「已取消」，已写文件由下次导出清理规则兜底）；
   *   每写完一个调 opts.onProgress(done,total) 供 IPC 推送到渲染层进度条。 */
  let done = 0;
  for (const { full, content, binary } of plan) {
    if (typeof opts.shouldCancel === 'function' && opts.shouldCancel()) {
      const err = new Error('SITE_EXPORT_CANCELLED');
      err.code = 'SITE_EXPORT_CANCELLED';
      throw err;
    }
    await fsp.mkdir(path.dirname(full), { recursive: true });
    if (binary) await fsp.writeFile(full, content);
    else await fsp.writeFile(full, content, 'utf8');
    done += 1;
    if (typeof opts.onProgress === 'function') opts.onProgress(done, plan.length);
  }
  const removed = opts.clean === false ? 0 : await cleanStale(root, keep);
  return { written: files.length, removed };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 新增 diffExport：导出前差异预览（不写盘）——
 * added=磁盘没有 / changed=字节不同 / unchanged=一致 / removed=磁盘上「本工具生成且本次未生成」的清理候选；
 * removed 与 cleanStale 共用 staleGenerated 判据（MARK + 同一扫描范围），预览与实际清理不会两套口径 */
async function diffExport(outDir, files) {
  const root = path.resolve(outDir);
  const list = Array.isArray(files) ? files : [];
  const keep = new Set();
  const added = [];
  const changed = [];
  let unchanged = 0;
  for (const f of list) {
    const rel = String((f && f.path) || '').replace(/\\/g, '/');
    if (!rel) continue;
    const full = inside(root, rel);
    keep.add(full);
    const next = Buffer.isBuffer(f && f.content)
      ? f.content
      : Buffer.from(String(f && f.content != null ? f.content : ''), 'utf8');
    let cur;
    try {
      cur = await fsp.readFile(full);
    } catch (e) {
      cur = null;
    }
    if (cur === null) added.push(rel);
    else if (Buffer.compare(cur, next) !== 0) changed.push(rel);
    else unchanged += 1;
  }
  const removed = [];
  for (const full of await staleGenerated(root, keep)) {
    removed.push(path.relative(root, full).replace(/\\/g, '/'));
  }
  return { added, changed, unchanged, removed };
}

module.exports = { writeSite, cleanStale, diffExport, MARK };
