/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 新建契约：工具页 + MCP 迁移 + 网站导出工具
 *
 * 【用户反馈 2026-12-03】「新增工具页面，把MCP功能移进去，并新增网站导出工具，
 *   可以根据极优网站标准把文档结构导出为完整网站，可选套用当前程序皮肤，
 *   该可自定义的都提供自定义，工具ui设计要对齐当前设计」
 *
 * 【联网对齐「极优网站标准」】Core Web Vitals（LCP/INP/CLS）+ SEO + 无障碍 + 响应式：
 *   LCP≤2.5s / INP≤200ms / CLS≤0.1（75 分位）；语义化标签、meta、图片宽高+懒加载、
 *   内联关键 CSS、font-display:swap、viewport、skip link、无框架 JS。
 *
 * 【规格确认 AskUserQuestion】三范围均可（整库/选批/单篇）+ 方案可保存载入继续编辑；
 *   皮肤勾选框+可选主题；四类自定义全开；MCP 完全移走。
 *
 * 【本契约守什么（结构化判据）】
 *   1. 工具页登记：App.vue import + v-if、NAV_IDS/META/PAGE_LABELS 三处、i18n 12 语 navTools。
 *   2. MCP 迁移：设置页不再引用 ApiSection/AiCodeSection，工具页引用。
 *   3. 网站导出 service（site-export.js）：极优标准 HTML（doctype/viewport/title/description/
 *      canonical/og/语义标签/图片 lazy+宽高/skip link/media query/font-display），皮肤内联，
 *      四类自定义接线，三范围；纯函数可单测。
 *   4. 方案持久化 + 导出通道：IPC 通道 + preload + api 映射。
 *
 * 运行：node electron/verify/beta448-tools-site-export.test.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const app = stripComments(read('src/App.vue'));
const navPrefs = stripComments(read('src/store/modules/navPrefs.js'));
const navMeta = stripComments(read('src/store/modules/navMeta.js'));
const navJs = stripComments(read('src/store/modules/nav.js'));
const settings = stripComments(read('src/pages/SettingsPage.vue'));
const toolsExists = existsSync(path.join(ROOT, 'src/pages/ToolsPage.vue'));
const panelExists = existsSync(path.join(ROOT, 'src/components/tools/SiteExportPanel.vue'));
const siteExportExists = existsSync(path.join(ROOT, 'electron/services/site-export.js'));
const siteExportIpcExists = existsSync(path.join(ROOT, 'electron/ipc/site-export.js'));

section('1. 工具页登记（App + 导航三处 + 子页面）');
{
  ok(toolsExists, '★ 新建 ToolsPage.vue 存在');
  ok(/import\s+ToolsPage\s+from/.test(app), '★ App.vue 引入 ToolsPage');
  ok(/store\.page === 'tools'/.test(app) && /<ToolsPage\b/.test(app), '★ App.vue 有 tools 页分支');
  ok(/'tools'/.test(navPrefs), '★ navPrefs NAV_IDS 含 tools');
  ok(/tools:\s*\{[^}]*page:\s*'tools'/.test(navMeta), '★ navMeta 登记 tools 元数据（icon/key/page）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.449 · 工具页图标断言随 tune→wrench 更新（用户「工具页图标用锤子或扳手」） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 断言随 wrench→hammer 更新（用户「工具图标改为锤子」） */
  ok(/tools:\s*\{[^}]*icon:\s*'hammer'/.test(navMeta), '★ 工具页图标为 hammer 锤子（用户指名）');
  ok(/tools:/.test(navJs), '★ nav.js PAGE_LABELS 含 tools');
}

section('2. MCP 完全迁移：设置页移除、工具页承接');
{
  ok(!/<ApiSection\b/.test(settings), '★★ 设置页不再渲染 ApiSection');
  ok(!/<AiCodeSection\b/.test(settings), '★★ 设置页不再渲染 AiCodeSection（其存在理由是该接口，一并迁移）');
  if (toolsExists) {
    const tools = stripComments(read('src/pages/ToolsPage.vue'));
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 契约随卡片化重构更新：工具页从「直接平铺 <ApiSection/>」改为「toolDefs 注册组件 + <component :is> 按需展开」，断言 essence（引入了这两个组件）不变，只适配新结构。 */
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 契约随 AI 码并入 MCP 详情更新：toolDefs 从单 comp 改为 panels 数组，仍断言「注册并渲染 ApiSection / SiteExportPanel」的 essence 不变，只适配新结构。 */
    ok(/import ApiSection\b/.test(tools) && /panels:\s*\[ApiSection/.test(tools), '★★ 工具页注册并渲染 ApiSection（MCP 合集 panels 数组）');
    ok(/import SiteExportPanel\b/.test(tools) && /panels:\s*\[SiteExportPanel/.test(tools), '★★ 工具页注册并渲染 SiteExportPanel（site panels 数组）');
  }
}

section('3. 网站导出核心（主进程纯函数 site-export.js）');
{
  ok(siteExportExists, '★ electron/services/site-export.js 存在');
  if (siteExportExists) {
    const se = stripComments(read('electron/services/site-export.js'));
    /* 极优标准 HTML 头 */
    ok(/<!doctype html>/i.test(se), '★ doctype html');
    ok(/<meta\s+name="viewport"/i.test(se), '★ viewport meta（响应式）');
    ok(/<title>/.test(se) && /<meta\s+name="description"/i.test(se), '★ title + description meta（SEO）');
    ok(/rel="canonical"/i.test(se), '★ canonical（SEO）');
    ok(/og:title/i.test(se) && /og:description/i.test(se), '★ og 标签（社交分享 SEO）');
    ok(/<header[\s>]/i.test(se) && /<nav[\s>]/i.test(se) && /<main[\s>]/i.test(se) && /<article[\s>]/i.test(se), '★ 语义化标签 header/nav/main/article');
    /* CWV 优化 */
    ok(/loading="lazy"/i.test(se), '★ 图片 loading=lazy（LCP 优化）');
    ok(/width=/.test(se) && /height=/.test(se), '★ 图片带 width/height（CLS 优化）');
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 原断言要求 font-display:swap，但该描述符只能用于 @font-face、站点零外部字体；改判「系统字体栈 + 不出现写在 :root 的无效声明」 */
    ok(/font-family:/i.test(se) && !/:root\{[^}]*font-display/.test(se), '★ 系统字体栈；不在 :root 写无效的 font-display');
    ok(/@media/.test(se), '★ 媒体查询（响应式）');
    ok(/prefers-reduced-motion/i.test(se), '★ prefers-reduced-motion（无障碍）');
    ok(/skip/i.test(se), '★ skip link（无障碍跳转到 main）');
    /* 皮肤 + 自定义 */
    ok(/accent/.test(se) && /fontBody|font-body/i.test(se), '★ 主题色 + 字体自定义接线');
    ok(/useSkin/.test(se), '★ 皮肤开关接线');
    ok(/favicon|analytics|customHead/.test(se), '★ SEO/统计自定义接线');
    /* 三范围由 buildSite 接收已筛好的 posts（范围筛选在 IPC loadPosts），此处守「接收 posts 数组」的纯函数边界 */
    ok(/function buildSite\(posts/.test(se), '★ buildSite 接收 posts 数组（范围筛选在 IPC，service 只做纯变换）');
  }
  /* 三范围在 site-export-data.loadPosts 里按 scope 分派 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 范围分派从 IPC 收敛到 services/site-export-data（IPC 与 MCP export_site 共用同一份取数） */
  const dataSrc = stripComments(read('electron/services/site-export-data.js'));
  ok(/scope === 'one'/.test(dataSrc) && /scope === 'ids'/.test(dataSrc) && /'all'/.test(dataSrc), '★ 三范围 all/ids/one 在 site-export-data 分派（IPC 与 MCP 共用）');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.449 · 路径模型守卫：此前详情页与首页共用根相对链接，详情页 CSS/导航全 404（浏览器实测 cssLoaded:false、bg 透明） */
section('3b. Beta.449 路径模型与站点文案（修详情页链接全断真 bug）');
{
  const se = siteExportExists ? stripComments(read('electron/services/site-export.js')) : '';
  /* 统一 postHref：站点内链接经它生成，支持 prefix 深度 + encodeURIComponent */
  ok(/function postHref\(post, prefix\)/.test(se), '★★ 统一 postHref(post, prefix)：所有站内链接一处生成（全局模型，不补丁）');
  ok(/encodeURIComponent\(postSlug\(post\)\)/.test(se), '★ 链接文件名 encodeURIComponent（中文文件名 file:// 与 http 都可点）');
  /* 详情页 prefix='../'，首页 prefix='' */
  ok(/prefix: '\.\.\/'/.test(se), '★★ 详情页 prefix=../（CSS 与导航相对上一级，修 404）');
  ok(/buildNav\(posts, cfg, '\.\.\/'\)/.test(se) && /buildNav\(posts, cfg, ''\)/.test(se), '★ 导航按深度各生成一份（详情页 ../、首页根）');
  ok(/href="\$\{base\}assets\/site\.css"/.test(se), '★ CSS 路径走 base 前缀（不再写死 assets/site.css）');
  /* 站点文案单一来源：labels 由 UI 传入，不再硬编码英文/zh-CN */
  ok(/DEFAULT_LABELS/.test(se) && /labelsOf\(/.test(se), '★ 站点文案走 labels 配置（lang/skip/未分类/页脚单一来源）');
  ok(/lang="\$\{esc\(L\.lang\)\}"/.test(se) && /href="#main">\$\{esc\(L\.skip\)\}/.test(se), '★ HTML 模板里 lang/skip 走 labels 插值（非字面量硬编码，随界面语言）');
  /* 自定义 head 防 </head> 注入破坏结构 */
  ok(/safeHead/.test(se) && /safeAnalytics/.test(se) && /head\s*>/i.test(se), '★ 自定义 head/统计经 safeHead/safeAnalytics 处理（堵 </head> 提前闭合）');
  /* UI 传 labels */
  const panel = panelExists ? stripComments(read('src/components/tools/SiteExportPanel.vue')) : '';
  ok(/const labels = \{/.test(panel) && /siteSkip/.test(panel) && /lang\.value/.test(panel), '★ UI 按当前语言传 labels 给导出');
}

section('4. 导出与方案持久化通道（IPC + preload + api）');
{
  ok(siteExportIpcExists, '★ electron/ipc/site-export.js 存在');
  const preload = read('electron/preload.js');
  const apiIdx = read('electron/ipc.js');
  ok(/registerSiteExport/.test(apiIdx), '★ ipc.js 注册 site-export');
  ok(/siteExportRun/.test(preload), '★ preload 映射 siteExportRun');
  ok(/siteExportSavePlan/.test(preload) && /siteExportLoadPlan/.test(preload), '★ preload 映射方案保存/载入');
  if (siteExportIpcExists) {
    const ipc = stripComments(read('electron/ipc/site-export.js'));
    ok(/siteExport:run/.test(ipc), '★ IPC siteExport:run');
    ok(/siteExport:savePlan/.test(ipc) && /siteExport:loadPlan/.test(ipc), '★ IPC 方案持久化');
    ok(/site-export-plans\.json/.test(ipc), '★ 方案落盘文件 site-export-plans.json');
  }
}

section('5. i18n：tools 域 + navTools（12 语同步，繁体逐字）');
{
  const langs = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'ru', 'it', 'ar', 'is'];
  for (const l of langs) {
    ok(existsSync(path.join(ROOT, `src/i18n/parts/tools.${l}.js`)), `${l}：tools 域语言包存在`);
    const shell = read(`src/i18n/parts/shell.${l}.js`);
    ok(/navTools:/.test(shell), `${l}：shell.navTools 存在`);
  }
  const tw = read('src/i18n/parts/tools.zh-TW.js');
  const cn = read('src/i18n/parts/tools.zh-CN.js');
  ok(/工具/.test(cn) && /工具/.test(tw), '★ zh-CN/zh-TW tools 域有内容');
}

section('6. UI 对齐设计系统（复用共享类/令牌）');
{
  ok(panelExists, '★ SiteExportPanel.vue 存在');
  if (panelExists) {
    const panel = stripComments(read('src/components/tools/SiteExportPanel.vue'));
    ok(/class="card/.test(panel), '★ 复用全局 .card');
    ok(/var\(--/.test(panel), '★ 用主题令牌（主题只改色、随主题走）');
    ok(/:aria-label=/.test(panel) && /:title=/.test(panel) || /aria-label/.test(panel), '★ 图标按钮带可读线索');
  }
}

done();
