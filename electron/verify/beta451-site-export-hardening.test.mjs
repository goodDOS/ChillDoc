/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 新建契约：工具图标改锤子 + 网站导出工具功能/缺陷复查
 *
 * 【用户要求】「工具图标改为锤子，并再次检查网站导出工具的功能是否齐全以及bug」
 *
 * 【联网对齐】hammer（🔨）在开发语境的通用语义是「构建/修正（build/repair）」，
 *   与工具页「改造与生成」的职责一致；Unicode 符号表与 Material Symbols 均如此归类。
 *
 * 【本轮修掉的真实缺陷（每条对应下方断言）】
 *   1. 指定主题导出是假控件：collectTokens() 恒读当前主题 → 离屏 data-theme 探针取真实级联。
 *   2. canonical 全站同址：详情页/分页页被判重复页 → 每页按 relPath 生成各自绝对 URL。
 *   3. 反复导出残留幽灵页：旧 .html 不清 → 只删带生成标记的旧产物。
 *   4. 覆盖风险：导出目录里已有非本工具文件会被静默覆盖 → 写前全量检查，冲突整体拒绝。
 *   5. font-display:swap 写在 :root 上无效（描述符只用于 @font-face，站点零外部字体）→ 移除。
 *   6. 缺 sitemap.xml / robots.txt：有域名时补齐 SEO 最小集合。
 *   7. MCP 无导出执行端：提示词交给 AI 也无法落地 → 新增 export_site（凭码、绝对路径）。
 *
 * 运行：node electron/verify/beta451-site-export-hardening.test.mjs
 */
import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const require = createRequire(import.meta.url);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 本轮契约根路径（台账 R451 锚点） */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = s =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const siteExport = require(path.join(ROOT, 'electron/services/site-export.js'));
const siteFs = require(path.join(ROOT, 'electron/services/site-export-fs.js'));
const sitePrompt = require(path.join(ROOT, 'electron/services/site-export-prompt.js'));

const POSTS = [
  { id: 1, title: '甲 文档', content_html: '<p>一</p>', updated_at: '2026-01-02T03:04:05', cname: '', rname: '', tnames: '' },
  { id: 2, title: '乙文档', content_html: '<p>二</p>', updated_at: '2026-02-03T04:05:06', cname: '分类', rname: '分区', tnames: 'a；b' }
];
const OPTS = { siteTitle: 'S', siteDesc: 'D', domain: 'https://ex.com/', perPage: 1, withHome: true };

section('1. 工具页图标 = 锤子（hammer）');
{
  const navMeta = stripComments(read('src/store/modules/navMeta.js'));
  ok(/tools:\s*\{[^}]*icon:\s*'hammer'/.test(navMeta), '★ 工具页图标 hammer（用户指名）');
  const genIcons = stripComments(read('scripts/gen-icons.mjs'));
  ok(/hammer:\s*\['lucide',\s*'hammer'\]/.test(genIcons), 'hammer 登记在图标清单（单一来源）');
  ok(/^\s*hammer:\s*\{/m.test(read('src/components/icon-antd.js')), '图标库已生成 hammer');
}

section('2. 站内 URL 与 canonical（每页各自绝对地址）');
const built = siteExport.buildSite(POSTS, OPTS, {});
const byPath = new Map(built.files.map(f => [f.path, f.content]));
{
  const slug1 = encodeURIComponent(siteExport.postSlug(POSTS[0]));
  ok(byPath.has(`posts/${siteExport.postSlug(POSTS[0])}.html`), '详情页文件名沿用 postSlug（id 前缀 + 标题）');
  const detail = byPath.get(`posts/${siteExport.postSlug(POSTS[0])}.html`);
  ok(detail.includes(`href="https://ex.com/posts/${slug1}.html"`), '★ 详情页 canonical 指向自己（中文已编码）');
  ok(detail.includes('href="../assets/site.css"'), '详情页 CSS 仍用 ../ 前缀（回归）');
  const home = byPath.get('index.html');
  ok(home.includes('href="https://ex.com/index.html"'), '★ 首页 canonical 指向首页');
  ok(!/rel="canonical"[^>]*\/posts\//.test(home), '首页 canonical 不串到详情页');
  const page2 = byPath.get('index-1.html');
  ok(page2.includes('href="https://ex.com/index-1.html"'), '★ 分页页 canonical 指向自己');
  ok(/<title>S — 2\/2<\/title>/.test(page2), '★ 分页页 title 带页码');
}

section('3. sitemap.xml / robots.txt（有域名才生成）');
{
  ok(byPath.has('sitemap.xml') && byPath.has('robots.txt'), '★ 有域名时生成 sitemap + robots');
  const sm = byPath.get('sitemap.xml');
  ok(sm.includes('https://ex.com/posts/'), '★ sitemap 含详情页绝对 URL');
  ok(sm.includes('<lastmod>2026-01-02</lastmod>'), '★ sitemap 含 lastmod（ISO 取日期）');
  ok(sm.includes('https://ex.com/index-1.html'), 'sitemap 含分页页');
  ok(byPath.get('robots.txt').includes('Sitemap: https://ex.com/sitemap.xml'), '★ robots 指向 sitemap');
  const noDomain = siteExport.buildSite(POSTS, { siteTitle: 'S' }, {});
  ok(!noDomain.files.some(f => f.path === 'sitemap.xml'), '无域名不生成 sitemap（相对路径无意义）');
  ok(siteExport.absUrl('https://ex.com/', 'a b.html') === 'https://ex.com/a%20b.html', 'absUrl 去尾斜杠 + 逐段编码');
}

section('4. 规范与生成标记');
{
  const css = byPath.get('assets/site.css');
  const themeCss = byPath.get('assets/theme.css');
  ok(!/:root\{[^}]*font-display/.test(css), '★ :root 不写无效 font-display（描述符只用于 @font-face）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · token 从 site.css 内联改为独立 theme.css：这里守「theme.css 有 token、site.css 只 var() 引用」 */
  ok(themeCss && /--bg:/.test(themeCss) && /--accent:/.test(themeCss), '★ 皮肤 token 写入独立 theme.css');
  ok(/var\(--bg[,)]/.test(css) && !/:root\{/.test(css), '★ site.css 只引用 token、不再内联定义');
  ok(byPath.has('assets/site.js'), '★ 独立 site.js 渐进增强已生成');
  for (const f of built.files) ok(f.content.includes(siteExport.MARK), `${f.path} 带生成标记`);
}

section('5. 落盘：清理旧产物 / 不覆盖用户文件');
{
  const mk = () => mkdtempSync(path.join(os.tmpdir(), 'chilldoc-site451-'));
  /* 5a. 第二次导出少一篇 → 旧详情页被清理，其余仍在 */
  const dirA = mk();
  const r1 = await siteFs.writeSite(dirA, built.files, {});
  ok(r1.written === built.files.length, '首次导出写入全部文件');
  const one = siteExport.buildSite([POSTS[0]], { siteTitle: 'S', domain: 'https://ex.com' }, {});
  const r2 = await siteFs.writeSite(dirA, one.files, {});
  ok(r2.removed >= 1, '★ 第二次导出清理掉不再生成的旧详情页');
  ok(!existsSync(path.join(dirA, 'posts', `${siteExport.postSlug(POSTS[1])}.html`)), '被删文档的旧页确实消失');
  ok(existsSync(path.join(dirA, 'index.html')), '新产物正常写入');
  /* 5b. 目标位置已有非本工具文件 → 整体拒绝，内容不变 */
  const dirB = mk();
  writeFileSync(path.join(dirB, 'index.html'), '<html>user own</html>', 'utf8');
  let err = '';
  try { await siteFs.writeSite(dirB, built.files, {}); } catch (e) { err = String(e.message || e); }
  ok(/Refusing to overwrite/.test(err), '★ 拒绝覆盖非本工具生成的文件');
  ok(readFileSync(path.join(dirB, 'index.html'), 'utf8').includes('user own'), '用户文件内容未被改动');
  ok(!existsSync(path.join(dirB, 'assets', 'site.css')), '冲突时整体不写（不留半成品）');
  /* 5c. 清理只认生成标记，不动用户文件 */
  const dirC = mk();
  writeFileSync(path.join(dirC, 'notes.html'), '<html>keep me</html>', 'utf8');
  await siteFs.writeSite(dirC, built.files, {});
  ok(existsSync(path.join(dirC, 'notes.html')), '★ 清理不删非本工具文件（无标记）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 5d 路径越界必须被拒：此前契约只断言「拒绝覆盖」，把 inside() 的边界校验整段删掉也照样全绿（活性变异实测 68/0）。这里真实调用 writeSite 传越界 rel，断言既不写出文件、也在目录外不留残骸。 */
  /* 5d. 生成清单里的 rel 越界（../ 逃出输出目录）→ 必须拒绝，且不得在目录外落任何文件 */
  const dirD = mk();
  const escapeName = `escaped-451-${path.basename(dirD)}.html`;
  const escapeTarget = path.join(path.dirname(dirD), escapeName);
  let escErr = '';
  try {
    await siteFs.writeSite(dirD, [{ path: `../${escapeName}`, content: `${siteExport.MARK} x` }], {});
  } catch (e) {
    escErr = String(e.message || e);
  }
  ok(/escapes output directory/i.test(escErr), '★ rel 用 ../ 逃出输出目录被拒绝');
  ok(!existsSync(escapeTarget), '★ 目录外没有被写出任何文件（越界不落地）');
  ok(!existsSync(path.join(dirD, 'index.html')), '越界请求整体不写（不留半成品）');
  rmSync(dirA, { recursive: true, force: true });
  rmSync(dirB, { recursive: true, force: true });
  rmSync(dirC, { recursive: true, force: true });
  rmSync(dirD, { recursive: true, force: true });
}

section('6. MCP export_site（提示词的执行端）');
{
  const tools = require(path.join(ROOT, 'electron/api/tools.js'));
  const def = tools.TOOL_MAP.get('export_site');
  ok(!!def, '★ 工具清单含 export_site');
  ok(def.inputSchema.required.includes('outDir') && def.inputSchema.required.includes('code'), '必填 outDir + code');
  ok(String(def.inputSchema.properties.scope.enum) === 'all,ids,one', 'scope 枚举 all/ids/one');
  ok(/mcpDescExportSite/.test(read('electron/api/tools.js')), '描述走 i18n（12 语键）');
  let e1 = '';
  try { await def.run({}, null); } catch (e) { e1 = String(e.message || e); }
  ok(e1.length > 0, '★ 缺 outDir 被拒（参数校验先于验码）');
  let e2 = '';
  try { await def.run({ outDir: 'rel/site' }, null); } catch (e) { e2 = String(e.message || e); }
  ok(e2.length > 0, '★ 相对路径被拒（无法确定写到哪里）');
  const aw = require(path.join(ROOT, 'electron/services/ai-write.js'));
  ok(aw.ALLOWED.includes('export_site'), '★ export_site 在凭码白名单');
  ok(aw.ALLOWED.includes('save_post'), 'save_post 仍在白名单');
  const mcpSrc = stripComments(read('electron/api/mcp.js'));
  ok(/async function dispatch\(msg\)/.test(mcpSrc), 'dispatch 为 async');
  ok(/await tool\.run\(args, currentUserId\(\)\)/.test(mcpSrc), '★ 工具 run 统一 await（异步落盘拿得到结果）');
  const serverSrc = stripComments(read('electron/api/server.js'));
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 判据放宽到「赋值自 await dispatch」：Beta.454 把 dispatch 放进 actor 上下文闭包，
   * 变量名由 out 变 r，但「server 层必须 await」这条意图不变；仍在检查赋值形态，不是只查出现。 */
  ok(/=\s*await dispatch\(msg\)/.test(serverSrc), 'server 层 await dispatch');
}

section('7. 交接提示词与执行端对齐');
{
  const p = sitePrompt.buildHandoffPrompt(
    { scope: 'ids', picked: [1], useSkin: true, themeKey: 'dark', cfg: { siteTitle: 'S', domain: 'https://ex.com' } },
    { docs: [{ id: 1, title: '甲', cname: '', rname: '' }], labels: { lang: 'zh-CN' }, themeTokens: { '--bg': '#111', '--text': '#eee' } }
  );
  ok(p.includes('export_site'), '★ 提示词写明调用 MCP export_site');
  ok(p.includes('--bg') && p.includes('#111'), '★ 提示词带皮肤 token 实际值（人机所见一致）');
  ok(p.includes('sitemap.xml') && p.includes('robots.txt'), '★ 布局含 sitemap/robots（与 buildSite 同口径）');
  ok(!/font-display:\s*swap/i.test(p), '提示词不再要求已移除的 font-display');
  ok(p.includes('[1]'), '提示词带 ids 列表');
  ok(/(never echo it|never reuse an old one)/.test(p), '提示词要求向用户索要 code 且不复述');
  const noTok = sitePrompt.buildHandoffPrompt({ scope: 'all', picked: [], cfg: {} }, { docs: [], labels: { lang: 'en' } });
  ok(/neutral palette/.test(noTok), '无 token 时明确回落中立配色');
}

section('8. 指定主题真生效 + 12 语文案');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 指定主题机制从「前端手抄 8 项」改为「前端传 key、主进程从 themes.css 现场解析全量」。
   * 断言仍守同一件事：选了主题必须真生效、不再恒读当前主题；只是守的位置从 collectTokens 移到 theme key 传递 + forExport 解析。 */
  const panel = read('src/components/tools/SiteExportPanel.vue');
  const ipcSrc = read('electron/ipc/site-export.js');
  ok(!/function collectTokens\(/.test(panel), '★ 前端不再手抄 token 白名单（Beta.458 已删除 collectTokens）');
  ok(/themeKey:\s*themeKey\.value/.test(panel), '★ 导出按所选主题传 key（不再恒读当前主题）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 判据依据随代码格式化改写：
   * currentConfig 由多行压成单行（删 scope/picked 后语句变短），themeKey 仍在返回对象里；
   * 断言改为「currentConfig 函数体内同时含 themeKey 与 cfg」的结构判据，不再绑定换行。 */
  ok(/function currentConfig\(\)\s*\{[\s\S]*?themeKey:\s*themeKey\.value[\s\S]*?cfg:[\s\S]*?\}/.test(panel), '★ 所选主题 key 进入 currentConfig 供提示词生成使用');
  ok(/themeTokens\.forExport\(key\)/.test(ipcSrc), '★ 主进程按 key 从 themes.css 现场解析全量 token');
  ok(/db\.getSetting\('theme'\)/.test(ipcSrc), '★ 空 key 时回退当前主题（current 语义保留）');
  ok(/useSkin === false\) return \{\}/.test(ipcSrc), '不套皮肤时传空，service 走中立配色');
  for (const lang of ['zh-CN', 'zh-TW', 'en', 'ja', 'de', 'fr', 'es', 'it', 'ko', 'ru', 'ar', 'is']) {
    const src = read(`electron/i18n/parts/sys.${lang}.js`);
    ok(/mcpDescExportSite:/.test(src) && /mcpNeedOutDir:/.test(src), `${lang} 有 export_site 文案`);
  }
}

done();
