/**
 * Beta.517 契约：网站编辑更新加入版本号 + 程序所有导出物带版本号/日期识别
 *
 * 用户原话（2026-12-16）：「网站编辑更新加入版本号，程序的所有导出物要加入版本号或日期加以识别」
 *
 * 验证点：
 *   1. appinfo 版本号/导出识别戳单一来源（appVersion / exportStamp）
 *   2. MD / TXT / PDF 导出落款带版本号（sys.exportFooter {ver}）；批量导出文件名精确到秒
 *   3. 文档包 manifest.app.version 带版本号；文档包/文件名到秒
 *   4. 全量备份 / 自动备份 文件名或 checksums 带版本号 + 日期
 *   5. 站点导出：页脚识别戳（ChillDoc v<ver> · YYYY-MM-DD）、site-manifest.json.appVersion/generatedAt、结果区识别戳
 *   6. 目录编辑器：fileStamps 为清单返回「版本 · 日期」，普通文件返回修改日期；目录树显示徽标
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const require = createRequire(import.meta.url);
const { ok, section, done } = createHarness();

const appinfo = require(ROOT + '/electron/services/appinfo.js');
const pkgVersion = JSON.parse(read('package.json')).version;

section('1. appinfo：版本号 / 导出识别戳单一来源');
{
  ok(appinfo.appVersion() === pkgVersion, '★ appVersion() 读 package.json.version（与包版本同源）');
  ok(typeof appinfo.exportStamp === 'function' && /ChillDoc v\d/.test(appinfo.exportStamp(new Date('2026-12-16T05:00:00Z'))), '★ exportStamp 形如「ChillDoc v<版本> · 本地时间」');
  const src = read('electron/services/appinfo.js');
  ok(/function appVersion\(\) \{/.test(src) && /function exportStamp\(at\) \{/.test(src), 'appinfo 导出 appVersion/exportStamp');
}

section('2. MD / TXT / PDF 导出落款带版本号');
{
  const src = read('electron/services/export-text.js');
  const code = strip(src);
  const hits = code.match(/sys\.exportFooter', \{ time:[^}]*ver: exportVer\(\)/g) || [];
  ok(hits.length === 3, '★ md / pdf / txt 三处落款都传 ver（实际 ' + hits.length + '）');
  ok(/const exportVer = \(\) => appVersion\(\);/.test(code), 'exportVer 派生自 appVersion（单一来源，不写死版本号）');
  const sysCn = await import('file://' + path.join(ROOT, 'electron/i18n/parts/sys.zh-CN.js'));
  const sysEn = await import('file://' + path.join(ROOT, 'electron/i18n/parts/sys.en.js'));
  ok(/\{ver\}/.test(sysCn.default.exportFooter) && /\{ver\}/.test(sysEn.default.exportFooter), '★ 12 语 exportFooter 含 {ver} 占位');
  for (const l of ['ar', 'de', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru']) {
    const m = await import('file://' + path.join(ROOT, `electron/i18n/parts/sys.${l}.js`));
    ok(/\{ver\}/.test(m.default.exportFooter), `sys.${l} exportFooter 含 {ver}`);
  }
  const ex = strip(read('electron/ipc/exports.js'));
  ok(/compactStamp\(\)/.test(ex) && /exportFileName', \{ date: compactStamp\(\) \}/.test(ex), '★ 批量导出 md/txt/pdf 文件名时间到秒（compactStamp）');
}

section('3. 文档包 / 全量备份 / 自动备份 带版本号或日期');
{
  const arch = strip(read('electron/services/archpack.js'));
  ok(/app: \{ name: APP_NAME, version: appVersion\(\) \}/.test(arch), '★ 文档包 manifest.app.version 带版本号');
  const pack = strip(read('electron/ipc/pack.js'));
  ok(/compactStamp\(\)/.test(pack) && /packFileName', \{ date: compactStamp\(\) \}/.test(pack), '★ 批量文档包文件名到秒');
  const zb = strip(read('electron/services/zip-backup.js'));
  ok(/exportedAt: exportStamp\(\)/.test(zb) && /appVersion: appVersion\(\)/.test(zb), '★ 全量备份 checksums 带 appVersion + exportedAt（版本 · 时间）');
  const ab = strip(read('electron/services/auto-backup.js'));
  ok(/archive-auto-backup_v\$\{appVersion\(\)\}_\$\{stamp\(\)\}\.zip/.test(ab), '★ 自动备份文件名带版本号（archive-auto-backup_v<ver>_<时间>.zip）');
  const st = strip(read('electron/ipc/storage.js'));
  ok(/archive-full-backup_v\$\{require\('\.\.\/services\/appinfo'\)\.appVersion\(\)\}_\$\{compactStampMinute\(\)\}\.zip/.test(st), '★ 手动全量备份文件名带版本号 + 日期');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 第 4/5 节随旧网站导出工具删除改写：只验静态站源清单版本戳（site-manifest.json appVersion/generatedAt）与提示词口径，目录巡检/页脚 HTML 断言已随功能删除 */
section('4. 静态站源：清单 / 结果区 版本·日期识别戳');
{
  const siteExport = require(ROOT + '/electron/services/site-export.js');
  const POSTS = [{ id: 1, title: 'T', content_html: '<p>x</p>', status: 'published', tags: [], fields: {} }];
  const built = siteExport.buildSourceExport(POSTS, { exportedAt: '2026-12-16T00:00:00.000Z' });
  ok(built.files.some(f => f.path === 'site-manifest.json'), '★ 静态站源产物含 site-manifest.json');
  const m = JSON.parse(built.files.find(f => f.path === 'site-manifest.json').content);
  ok(m.appVersion === pkgVersion, '★ site-manifest.json 含 appVersion（= 程序版本）');
  ok(m.generatedAt === '2026-12-16T00:00:00.000Z', 'generatedAt 已写入（可注入确定值）');
  const noExportAt = siteExport.buildSourceExport(POSTS, {});
  ok(Boolean(JSON.parse(noExportAt.files.find(f => f.path === 'site-manifest.json').content).generatedAt), '未传 exportedAt 时 generatedAt 仍有值（当前时间）');
  const ipc = strip(read('electron/ipc/site-export.js'));
  ok(/siteVersion: appVersion\(\), exportedAt \}/.test(ipc), '★ 导出返回 siteVersion + exportedAt（结果区识别戳）');
  ok(/site-source-prompt_\$\{compactStamp\(\)\}\.md/.test(ipc), '★ 提示词保存文件名带日期戳');
  ok(/cfg\.updatedAt = new Date\(\)\.toISOString\(\)/.test(ipc) && /\.map\(name => \{/.test(ipc) && /updatedAt: String\(c\.updatedAt \|\| ''\)/.test(ipc) && /appVersion: String\(c\.appVersion \|\| ''\)/.test(ipc), '★ 保存的方案带 updatedAt，列表返回 updatedAt/appVersion');
  const prompt = read('electron/services/site-export-prompt.js');
  ok(/appVersion/.test(prompt) && /generatedAt/.test(prompt), '★ 静态站源交接提示词同步版本/日期口径');
}

section('5. 静态站源预览：内存构建 + 不写盘');
{
  const ipc = strip(read('electron/ipc/site-export.js'));
  ok(/handle\('siteExport:previewSource'/.test(ipc), '★ 新增 siteExport:previewSource 预览通道（内存构建）');
  ok(/function buildFromPayload\(p, exportedAt\)/.test(ipc) && /siteExport\.buildSourceExport\(posts, \{ \.\.\.opts, exportedAt \}\)/.test(ipc), '★ run 与 previewSource 共用 buildFromPayload（单一来源）');
  ok(!/siteExport:previewWindow|siteExport:previewSite|siteExport:inspectDir/.test(ipc), '独立预览窗 / 站点目录巡检旧通道已删除');
  const panel = read('src/components/tools/SiteSourcePanel.vue');
  ok(/A\.siteExportPreviewSource\(buildPayload\(\)\)/.test(panel), '面板右侧预览调用 siteExportPreviewSource');
  ok(/previewSourceTitle|previewSourceMeta|previewBinary|previewTruncated/.test(panel), '预览区使用新 i18n 键（来源/计数/二进制/截断）');
}

done();
