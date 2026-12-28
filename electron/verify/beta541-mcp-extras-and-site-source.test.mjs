/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 新建契约：
 *   MCP 向 Gridea Pro 对齐（Resources / Prompts / 未开启能力不上 tools/list / 工具描述使用时机）
 *   + 静态站源完善（manifest 校验和 / 导出差异预览 / config.yml 动态自定义字段 / Gridea 映射补全）
 *   + 删除确认可读回执统一。
 *
 * 用户原话：「就按你的方案全部执行」（承 Beta.540 之后提出的优先级 1–5）。
 *
 * 【概念对齐（concept-web-align）】
 *   · MCP Resources / Prompts：MCP 规范里 server 除 tools 外还可暴露 resources（URI 寻址的只读上下文）
 *     与 prompts（可复用的提示词模板）；Gridea Pro 采用「42 工具 + Resources + 5 个内置工作流提示词」的形态。
 *   · 能力分级可见：Gridea Pro 的 DEPLOY_ENABLED 默认不注册发布工具 —— 未开启的能力不出现在 tools/list，
 *     避免 AI 反复尝试注定被拒的调用。
 *   · 差异预览 / 校验和：导出前让人先看到「会新增/修改/清理哪些文件」，manifest 带每文件 sha256 供校验；
 *     Gridea Pro 的 frontmatter 中 feature（特色图）/ isTop（置顶）由自定义字段 cover / top 映射。
 *
 * 运行：node electron/verify/beta541-mcp-extras-and-site-source.test.mjs
 */
import { readFileSync, existsSync, mkdtempSync, unlinkSync, rmSync } from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => existsSync(path.join(ROOT, p));
const require = createRequire(import.meta.url);
const { ok, section, done } = createHarness();

/* ---------------- 夹具：fake electron（只替宿主 API，业务全部走真实源码） ---------------- */
const TMP = mkdtempSync(path.join(os.tmpdir(), 'chilldoc-b541-'));
const FAKE = path.join(TMP, 'fake-electron.js');
import { writeFileSync } from 'node:fs';
writeFileSync(
  FAKE,
  `module.exports = {
  app: { getPath: () => ${JSON.stringify(TMP)}, getVersion: () => '0.9.0-TEST' },
  safeStorage: { isEncryptionAvailable: () => false },
  ipcMain: { handle() {} },
  BrowserWindow: class {}
};`
);
const Module = require('module');
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  if (req === 'electron') return FAKE;
  return origResolve.call(this, req, ...rest);
};

const mcp = require(path.join(ROOT, 'electron/api/mcp.js'));
const mcpContext = require(path.join(ROOT, 'electron/api/mcp-context.js'));
const { TOOLS, READ_ONLY, TOOL_MAP, visibleTools } = require(path.join(ROOT, 'electron/api/tools.js'));
const db = require(path.join(ROOT, 'electron/db.js'));
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · resources/read 前置检查读 state.locked（空环境默认未解锁），测试显式置 false 再验未登录 / 未知 URI 两条路径 */
const state = require(path.join(ROOT, 'electron/state.js'));
const siteExport = require(path.join(ROOT, 'electron/services/site-export.js'));
const siteFs = require(path.join(ROOT, 'electron/services/site-export-fs.js'));

const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'de', 'fr', 'es', 'it', 'ko', 'ru', 'ar', 'is'];
const IMG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2n2QAAAAASUVORK5CYII=';
const BASE_POST = {
  id: 12,
  title: 'Hello World',
  content_html: `<p>hi<img src="data:image/png;base64,${IMG_B64}"></p>`,
  created_at: '2026-12-21 10:00:00',
  updated_at: '2026-12-21 11:00:00',
  status: 'published',
  cname: '随笔',
  rname: '技术区',
  tnames: '技术；生活',
  fields: { mood: 'calm' },
  no: 3
};
const OPTS = {
  siteTitle: 'Test Site',
  siteDesc: 'Desc',
  navMode: 'flat',
  withCats: false,
  withHome: true,
  showMeta: true,
  perPage: 20,
  exportedAt: '2026-12-22T00:00:00.000Z',
  labels: { lang: 'zh-CN' }
};

/* ================= 1. MCP Resources / Prompts 协议能力 ================= */
section('1. MCP Resources / Prompts：能力声明 + 3 资源 + 5 提示词');
{
  ok(exists('electron/api/mcp-context.js'), '★ 新增 mcp-context.js（资源/提示词数据层，与协议层分责）');
  const src = read('electron/api/mcp-context.js');
  ok(/module\.exports/.test(src) && /RESOURCES/.test(src) && /PROMPTS/.test(src), 'mcp-context 导出 RESOURCES / PROMPTS');
  ok(Array.isArray(mcpContext.RESOURCES) && mcpContext.RESOURCES.length === 3, '声明 3 个 Resource');
  const uris = mcpContext.RESOURCES.map(r => r.uri);
  for (const u of ['chilldoc://site/info', 'chilldoc://taxonomy', 'chilldoc://recent']) {
    ok(uris.includes(u), `Resource ${u} 已登记`);
  }
  ok(Array.isArray(mcpContext.PROMPTS) && mcpContext.PROMPTS.length === 5, '声明 5 个内置工作流提示词');
  const pn = mcpContext.PROMPTS.map(p => p.name);
  for (const n of ['write_post', 'notes_to_post', 'review_post', 'library_health', 'translate_post']) {
    ok(pn.includes(n), `Prompt ${n} 已登记`);
  }

  /* 运行：列表 / 取用（不依赖库数据） */
  const rl = mcpContext.listResources();
  ok(rl.length === 3 && rl.every(r => r.description && r.mimeType === 'application/json'), 'listResources 返回 3 条且带描述与 mimeType');
  const pl = mcpContext.listPrompts();
  ok(pl.length === 5 && pl.every(p => p.description && Array.isArray(p.arguments)), 'listPrompts 返回 5 条且带描述与参数表');
  const gp = mcpContext.getPrompt('write_post', { topic: '测试主题' });
  ok(gp && Array.isArray(gp.messages) && gp.messages.length >= 1, 'getPrompt 返回 messages 数组');
  ok(gp && /测试主题/.test(JSON.stringify(gp.messages)), '★ getPrompt 把参数代入 guidance 文本');
  ok(mcpContext.getPrompt('no_such_prompt', {}) === null, '未知 prompt 返回 null');
  ok(mcpContext.readResource('chilldoc://no-such-resource') === null, '未知 resource 返回 null');

  /* 协议层声明与分发 */
  const ms = read('electron/api/mcp.js');
  ok(/capabilities:\s*\{\s*tools:\s*\{\s*listChanged:\s*false\s*\},\s*resources:\s*\{\}\s*,\s*prompts:\s*\{\}\s*\}/.test(ms), '★ initialize 声明 resources 与 prompts 能力');
  for (const c of ["case 'resources/list'", "case 'resources/read'", "case 'prompts/list'", "case 'prompts/get'"]) {
    ok(ms.includes(c), `mcp.js 分发 ${c}`);
  }
  ok(/require\('\.\/mcp-context'\)|require\("\.\/mcp-context"\)/.test(ms), 'mcp.js 经 mcp-context 取数据（单一来源）');
}

section('2. MCP 协议运行：resources/list、resources/read、prompts/list、prompts/get');
{
  const awaitD = async m => await mcp.dispatch(m);
  const init = await awaitD({ jsonrpc: '2.0', id: 1, method: 'initialize' });
  ok(init.result.capabilities.resources && init.result.capabilities.prompts, '★ initialize 返回 resources/prompts 能力');
  ok(init.result.capabilities.tools && init.result.capabilities.tools.listChanged === false, 'tools 能力保留（不回退）');

  const rl = await awaitD({ jsonrpc: '2.0', id: 2, method: 'resources/list' });
  ok(rl.result && Array.isArray(rl.result.resources) && rl.result.resources.length === 3, 'resources/list 返回 3 条');
  ok(rl.result.resources.every(r => r.uri && r.name && r.mimeType), '资源项带 uri/name/mimeType');

  const pl = await awaitD({ jsonrpc: '2.0', id: 3, method: 'prompts/list' });
  ok(pl.result && Array.isArray(pl.result.prompts) && pl.result.prompts.length === 5, 'prompts/list 返回 5 条');

  const gp = await awaitD({
    jsonrpc: '2.0',
    id: 4,
    method: 'prompts/get',
    params: { name: 'review_post', arguments: { postId: '12' } }
  });
  ok(gp.result && Array.isArray(gp.result.messages), 'prompts/get 返回 messages');
  ok(/12/.test(JSON.stringify(gp.result.messages)), 'prompt 参数已代入');

  const badP = await awaitD({ jsonrpc: '2.0', id: 5, method: 'prompts/get', params: { name: 'nope' } });
  ok(badP.error && badP.error.code === -32602, '未知 prompt → -32602 Invalid params');

  /* 未登录态：resources/read 被前置检查拒绝（gate），不走数据 */
  state.locked = false;
  const gated = await awaitD({ jsonrpc: '2.0', id: 6, method: 'resources/read', params: { uri: 'chilldoc://site/info' } });
  ok(gated.error && gated.error.code === -32003, '★ 未登录/未解锁读资源 → JSON-RPC 错误 -32003（不泄漏数据）');

  /* 登录态：未知 URI → -32002 Resource not found */
  const prevAcc = db.currentAccount;
  db.currentAccount = () => ({ id: 'tag-541-test' });
  const wrong = await awaitD({ jsonrpc: '2.0', id: 7, method: 'resources/read', params: { uri: 'chilldoc://missing' } });
  ok(wrong.error && wrong.error.code === -32002, '未知 resource URI → -32002 Resource not found');
  db.currentAccount = prevAcc;
}

/* ================= 3. 工具可见性过滤 + 描述使用时机 ================= */
section('3. 未开启写能力时 tools/list 不暴露写工具（只读 12 个）');
{
  const ts = read('electron/api/tools.js');
  ok(/function visibleTools\s*\(/.test(ts) && /visibleTools/.test(ts), '★ tools.js 新增 visibleTools()');
  const ms = read('electron/api/mcp.js');
  ok(/tools:\s*visibleTools\(\)\.map\(/.test(ms), '★ tools/list 使用 visibleTools()（不再直接 TOOLS.map）');
  ok(/const\s*\{[^}]*visibleTools[^}]*\}\s*=\s*require\('\.\/tools'\)/.test(ms), 'mcp.js 从 tools.js 引入 visibleTools');

  /* 本测试环境未登录、写开关未开（默认关）→ 只读集合 */
  const vis = visibleTools();
  ok(Array.isArray(vis) && vis.length === READ_ONLY.size, `★ 未开启写开关：visibleTools 数量 = 只读 ${READ_ONLY.size}（实得 ${vis.length}）`);
  ok(vis.every(t => READ_ONLY.has(t.name)), '可见工具全部来自 READ_ONLY（写工具已隐藏）');
  ok(!vis.some(t => t.name === 'save_post' || t.name === 'delete_post' || t.name === 'ui_click'), '写/操作工具未出现在列表');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 新增只读长任务 check_archive，工具定义总数 34 → 35 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 新增只读长任务 export_library，工具总数 35 → 36 */
  ok(TOOLS.length === 36, '工具定义总数为 36（仅过滤可见性，不改白名单本体）');

  /* 运行：dispatch tools/list 与 visibleTools 同口径 */
  const tl = await mcp.dispatch({ jsonrpc: '2.0', id: 8, method: 'tools/list' });
  ok(tl.result && tl.result.tools.length === READ_ONLY.size, '★ tools/list 运行返回只读工具');
  ok(tl.result.tools.every(t => READ_ONLY.has(t.name)), 'tools/list 结果均在只读集合');
  ok(!!tl.result.instructions, 'instructions 仍保留（Beta.485 不回退）');
}

section('4. 工具描述补充「使用时机」（zh-CN 口径 + 12 语键齐全）');
{
  const zh = read('electron/i18n/parts/sys.zh-CN.js');
  const pick = k => {
    const m = new RegExp(`${k}:\\s*\\n?\\s*'([^']*)'`).exec(zh);
    return m ? m[1] : '';
  };
  ok(/list_regions|先/.test(pick('mcpDescSavePost')), '★ save_post 描述写明先查分区（list_regions）');
  ok(/先/.test(pick('mcpDescSearch')) && /get_post/.test(pick('mcpDescSearch')), 'search_posts 描述写明定位后再 get_post');
  ok(/先/.test(pick('mcpDescListPosts')) && /list_regions/.test(pick('mcpDescListPosts')), 'list_posts 描述写明先用 list_regions 拿筛选 ID');
  ok(/先/.test(pick('mcpDescUpdatePost')) && /get_post/.test(pick('mcpDescUpdatePost')), 'update_post 描述写明先 get_post 确认原文');
  ok(/先/.test(pick('mcpDescDeletePost')) && /get_post|search_posts/.test(pick('mcpDescDeletePost')), 'delete_post 描述写明先确认对象');
  for (const l of LANGS) {
    const s = read(`electron/i18n/parts/sys.${l}.js`);
    for (const k of ['mcpDescSavePost', 'mcpDescSearch', 'mcpDescListPosts', 'mcpDescUpdatePost', 'mcpDescDeletePost']) {
      ok(new RegExp(`${k}:`).test(s), `${l}: ${k} 存在`);
    }
  }
}

/* ================= 5. i18n：新增键 12 语 ================= */
section('5. 12 语新键：资源/提示词/差异摘要/Gridea 菜单');
{
  const SYS_KEYS = [
    'mcpResSiteInfo', 'mcpResTaxonomy', 'mcpResRecent', 'mcpResourceMissing',
    'mcpPromptWrite', 'mcpPromptNotes', 'mcpPromptReview', 'mcpPromptHealth', 'mcpPromptTranslate',
    'mcpPromptArgTopic', 'mcpPromptArgNoteIds', 'mcpPromptArgPostId', 'mcpPromptArgLang'
  ];
  const TOOL_KEYS = ['diffSummary', 'grideaMenus', 'grideaMenusHint'];
  for (const l of LANGS) {
    const sys = read(`electron/i18n/parts/sys.${l}.js`);
    const tools = read(`src/i18n/parts/tools.${l}.js`);
    for (const k of SYS_KEYS) ok(new RegExp(`${k}:\\s*'[^']+'`).test(sys), `${l}: sys.${k} 非空`);
    for (const k of TOOL_KEYS) ok(new RegExp(`${k}:\\s*'[^']+'`).test(tools), `${l}: tools.${k} 非空`);
  }
  /* 繁体 = 简体转写：表示资源的样例键在 12 语中不得含简体专属字形 */
  const tw = read('electron/i18n/parts/sys.zh-TW.js');
  ok(/mcpResTaxonomy:\s*'[^']*'/.test(tw) && !/资源/.test(/mcpResTaxonomy:\s*'([^']*)'/.exec(tw)[1]), 'zh-TW 资源文案已转写（不含简体「资源」）');
}

/* ================= 6. 静态站源：manifest 校验和 ================= */
section('6. site-manifest.json 校验和：覆盖非 manifest 全部文件、sha256 实测一致');
{
  const { files } = siteExport.buildSourceExport([BASE_POST], OPTS);
  const mf = JSON.parse(files.find(f => f.path === 'site-manifest.json').content);
  ok(mf.checksums && typeof mf.checksums === 'object' && !Array.isArray(mf.checksums), '★ manifest 新增 checksums 对象');
  const nonManifest = files.filter(f => f.path !== 'site-manifest.json');
  ok(Object.keys(mf.checksums).length === nonManifest.length, `checksums 条目数 = 非 manifest 文件数 ${nonManifest.length}（实得 ${Object.keys(mf.checksums).length}）`);
  ok(!('site-manifest.json' in mf.checksums), 'checksums 不含 manifest 自身（避免递归）');
  const md = nonManifest.find(f => f.path.endsWith('.md'));
  const buf = Buffer.isBuffer(md.content) ? md.content : Buffer.from(md.content, 'utf8');
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  ok(mf.checksums[md.path] && mf.checksums[md.path].sha256 === sha, '★ md 的 sha256 与实测一致');
  ok(mf.checksums[md.path].size === buf.length, 'md 的 size 与实测字节数一致');
  ok(Array.isArray(mf.files) && mf.files.includes('site-manifest.json'), 'manifest.files 仍为字符串数组（Beta.538 不回退）');
}

/* ================= 7. admin/config.yml 动态声明自定义字段 ================= */
section('7. admin/config.yml 按字段定义动态声明 fields 对象（Sveltia/Decap 可编辑自定义字段）');
{
  const fieldDefs = [
    { code: 'mood', name: '心情', type: 'select', options: ['calm', 'happy'] },
    { code: 'link', name: '链接', type: 'url' },
    { code: 'note', name: '备注', type: 'textarea' },
    { code: 'score', name: '评分', type: 'number' }
  ];
  const { files } = siteExport.buildSourceExport([BASE_POST], { ...OPTS, fieldDefs });
  const yml = files.find(f => f.path === 'admin/config.yml').content;
  ok(/widget: object/.test(yml) && /name: fields/.test(yml), '★ config.yml 声明 fields 对象 widget');
  ok(/name: mood/.test(yml) && /widget: select/.test(yml) && /options: \["calm", "happy"\]/.test(yml), 'select 字段映射为 select + options');
  ok(/name: link/.test(yml) && /name: note/.test(yml) && /name: score/.test(yml), 'url/textarea/number 字段均已声明');
  ok(/widget: text/.test(yml) && /widget: number/.test(yml), 'textarea→text、number→number 映射');
  ok(/label: "心情"|label: 心情/.test(yml), '字段 label 用中文名称');

  const noDefs = siteExport.buildSourceExport([BASE_POST], OPTS);
  const yml0 = noDefs.files.find(f => f.path === 'admin/config.yml').content;
  ok(!/widget: object/.test(yml0), '无字段定义时不输出 fields object widget（旧内容不变）');
}

/* ================= 8. Gridea 映射：cover→feature、top→isTop、附加菜单 ================= */
section('8. Gridea Pro 映射：cover→feature、top→isTop、grideaMenus 追加');
{
  const post = { ...BASE_POST, fields: { ...BASE_POST.fields, cover: 'https://cdn.example/a.jpg', top: '1' } };
  const { files } = siteExport.buildSourceExport([post], { ...OPTS, target: 'gridea' });
  const md = files.find(f => /^post\/.*\.md$/.test(f.path)).content;
  ok(/^feature: "https:\/\/cdn\.example\/a\.jpg"$/m.test(md), '★ 自定义字段 cover → frontmatter feature');
  ok(/^isTop: true$/m.test(md), '★ 自定义字段 top=1 → frontmatter isTop: true');

  const plain = siteExport.buildSourceExport([BASE_POST], { ...OPTS, target: 'gridea' });
  const md0 = plain.files.find(f => /^post\/.*\.md$/.test(f.path)).content;
  ok(/^feature: ""$/m.test(md0) && /^isTop: false$/m.test(md0), '无 cover/top 时输出默认空/ false（Beta.539 不回退）');

  const withMenus = siteExport.buildSourceExport([BASE_POST], { ...OPTS, target: 'gridea', grideaMenus: '关于|/about\n友链|/links' });
  const menus = JSON.parse(withMenus.files.find(f => f.path === 'config/menus.json').content);
  ok(menus.menus.some(m => m.name === '关于' && m.link === '/about'), '★ grideaMenus 附加菜单追加（名称|链接）');
  ok(menus.menus.some(m => m.name === 'Home' && m.link === '/'), '默认基础导航仍在');
  const baseMenus = JSON.parse(plain.files.find(f => f.path === 'config/menus.json').content);
  ok(baseMenus.menus.length === 3, '未配置 grideaMenus 时默认仍 3 项');
}

/* ================= 9. 差异预览：纯函数 diffExport ================= */
section('9. 导出差异预览 diffExport：新增 / 修改 / 不变 / 清理');
{
  ok(typeof siteFs.diffExport === 'function', '★ site-export-fs.js 导出 diffExport');
  const out = mkdtempSync(path.join(os.tmpdir(), 'chilldoc-b541-diff-'));
  const { files } = siteExport.buildSourceExport([BASE_POST], OPTS);
  await siteFs.writeSite(out, files, { clean: false });
  const d0 = await siteFs.diffExport(out, files);
  ok(d0.added.length === 0 && d0.changed.length === 0 && d0.removed.length === 0, '刚导出完：无新增/修改/清理');
  ok(d0.unchanged === files.length, `刚导出完：unchanged = ${files.length}（实得 ${d0.unchanged}）`);

  const mdPath = files.find(f => f.path.endsWith('.md')).path;
  const modFiles = files.map(f => (f.path === mdPath ? { ...f, content: f.content + '\nchanged\n' } : f));
  const d1 = await siteFs.diffExport(out, modFiles);
  ok(d1.changed.includes(mdPath), '★ 内容变化 → changed 列出该文件');
  ok(d1.unchanged === files.length - 1, '其余文件计入 unchanged');

  const newFile = { path: 'content/posts/brand-new.md', content: '---\ntitle: New\n---\nbody\n' };
  const d2 = await siteFs.diffExport(out, [...files, newFile]);
  ok(d2.added.includes('content/posts/brand-new.md'), '★ 磁盘没有的文件 → added');

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 修正夹具：removed 语义是「磁盘存在、本工具生成、本次未生成」的清理候选；
   * 原夹具先 unlink 磁盘文件再期望 removed 命中，与语义相反（删盘后属 added 而非 removed）。改为磁盘保留 site.json、本次清单不含它 */
  const withoutSite = files.filter(f => f.path !== 'content/site.json');
  const d3 = await siteFs.diffExport(out, withoutSite);
  ok(d3.removed.includes('content/site.json'), '★ 磁盘存在但本次未生成（本工具产物）→ removed（会被清理）');
  rmSync(out, { recursive: true, force: true });
}

/* ================= 10. 接线：IPC / preload / 面板 / buildFromPayload ================= */
section('10. 差异预览接线：IPC + preload + 面板 + 字段定义传递');
{
  const ipc = read('electron/ipc/site-export.js');
  ok(ipc.includes("handle('siteExport:previewDiff'"), '★ IPC 新增 siteExport:previewDiff');
  ok(/fieldDefs/.test(ipc) && /listFieldDefs/.test(ipc), '★ buildFromPayload 传入 fieldDefs（来自 db.listFieldDefs，单一来源）');
  ok(ipc.includes('diffExport'), 'IPC previewDiff 复用 site-export-fs.diffExport');
  const pre = read('electron/preload.js');
  ok(pre.includes('siteExportPreviewDiff'), '★ preload 暴露 siteExportPreviewDiff');
  const panel = read('src/components/tools/SiteSourcePanel.vue');
  ok(panel.includes('siteExportPreviewDiff'), '★ SiteSourcePanel 调用差异预览');
  ok(panel.includes('diffSummary'), '面板使用 tools.diffSummary 文案');
  ok(panel.includes('grideaMenus'), '★ 面板提供 Gridea 附加菜单输入（仅 gridea 目标）');
}

/* ================= 11. 删除确认可读回执统一 ================= */
section('11. 删除确认可读回执：consumeConfirm 返回 via/title，9 个删除类工具带 confirmed');
{
  const tw = read('electron/api/tools-write.js');
  ok(/return \{ ticket: writeChannel\.mintTicket\(p\.uid\), via: 'token', title: label\.title \}/.test(tw), '★ consumeConfirm(token) 返回 title 与 via');
  ok(/return \{ ticket: writeChannel\.mintTicket\(p\.uid\), via: 'ask', title: label\.title \}/.test(tw), '★ consumeConfirm(ask) 返回 title 与 via');
  const confirmedCount = (tw.match(/confirmed:\s*\{/g) || []).length;
  ok(confirmedCount >= 9, `★ 9 个删除/恢复类工具返回体带 confirmed 可读回执（实得 ${confirmedCount}）`);
  for (const fn of ['deletePost', 'purgePost', 'restoreVersion', 'deleteRegion', 'deleteCategory', 'deleteTag', 'deleteField', 'deleteNote', 'deleteReminder']) {
    const i = tw.indexOf(`function ${fn}(`);
    ok(i >= 0, `工具函数 ${fn} 存在`);
  }
}

/* ================= 12. 文档 / 台账 / 注册 ================= */
section('12. 规格 / 契约注册 / 归因台账');
{
  ok(exists('docs/规格-CloseBook.541-MCP对齐GrideaPro与静态站源完善.md'), '★ 规格文档存在');
  const rt = read('scripts/run-tests.mjs');
  ok(rt.includes('beta541-mcp-extras-and-site-source.test.mjs'), '★ 新契约已注册进 run-tests');
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/541:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 541 型号');
  ok(/const R541\s*=/.test(ledger), 'R541 台账段存在');
}

done();
