/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 新建契约：export_site 突破 8 项白名单 —— CSS/JS 拆独立文件、token 全量现场解析、零内联。
 *
 * 【守住的六件事】
 *   ① 突破白名单：theme.css 写入该主题从 themes.css 现场解析的全量 token（>8 项），不再手抄 8 个；
 *   ② 独立资源：theme.css / site.css / site.js 三份独立文件，HTML 用 <link>/<script defer> 引用；
 *   ③ 零内联：HTML 无 <style> 块、无内联 <script> 代码；site.css 无 :root 定义，只 var() 引用；
 *   ④ 单一来源：theme-tokens.forExport 与 get_theme_tokens.get 同源；前端只传 theme key；
 *   ⑤ 防注入：AI 传的 themeTokens 里 } ; < > 被清洗，非法 key 被拒；
 *   ⑥ 极优标准：script defer、图片 lazy + width/height、skip link、reduced-motion。
 *
 * 运行：node electron/verify/beta458-export-split-assets.test.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { ok, section, done } from './_harness.mjs';

// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 契约从磁盘派生权威源，不写死主题 token 清单
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const read = f => readFileSync(path.join(ROOT, f), 'utf8');
const siteExport = require(path.join(ROOT, 'electron/services/site-export.js'));
const themeTokens = require(path.join(ROOT, 'electron/services/theme-tokens.js'));
const prompt = require(path.join(ROOT, 'electron/services/site-export-prompt.js'));
const { TOOLS, TOOL_MAP } = require(path.join(ROOT, 'electron/api/tools.js'));

const POSTS = [{ id: 7, title: '甲', content_html: '<p>hi</p>', cname: '类', author_name: '作者', updated_at: '2026-01-02' }];
const byPath = files => new Map(files.map(f => [f.path, f.content]));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.459 · 断言随设计更新：默认裁剪到 site.css 引用集，
 * 但 opts.themeKeys='all' 必须能带出全量（Beta.458「突破 8 项白名单」能力不回退）。 */
section('1. 能力不设上限：默认 usage 裁剪，themeKeys=all 仍写全量');
{
  const full = themeTokens.forExport('dark');
  ok(full.count > 8, `★ 现场解析全量 token（实得 ${full.count} 项，远超旧 8 项白名单）`);
  ok(!Object.keys(full.tokens).some(k => k.startsWith('--tp-')), '★ 预览卡虚构色 --tp-* 不混入导出 token');
  const declaredOf = css => [...css.matchAll(/(--[\w-]+):/g)].map(m => m[1]);
  const defCss = byPath(siteExport.buildSite(POSTS, { useSkin: true }, full.tokens).files).get('assets/theme.css');
  ok(defCss && /:root\{/.test(defCss), 'theme.css 存在且含 :root');
  const used = siteExport.siteTokenKeys();
  const defKeys = declaredOf(defCss);
  ok(used.every(k => defKeys.includes(k)), '★ 默认 theme.css 覆盖 site.css 全部引用 token');
  ok(defKeys.length < full.count, `★ 默认裁剪去掉未引用 token（保留 ${defKeys.length} < 全量 ${full.count}）`);
  /* Beta.458 能力保留：显式 all 时全量仍逐项写入，核心 8 项之外也在 */
  const allCss = byPath(siteExport.buildSite(POSTS, { useSkin: true, themeKeys: 'all' }, full.tokens).files).get('assets/theme.css');
  const allKeys = declaredOf(allCss);
  ok(Object.keys(full.tokens).every(k => allKeys.includes(k)), '★ themeKeys="all" 时全量 token 逐项进入 theme.css（能力不设上限）');
  const core = new Set(siteExport.THEME_TOKEN_KEYS);
  ok(allKeys.some(k => !core.has(k)), '★ 全量模式含 8 核心键之外的 token（白名单已突破）');
}

section('2. 独立资源 + 零内联');
{
  const built = siteExport.buildSite(POSTS, { useSkin: true }, themeTokens.forExport('light').tokens);
  const m = byPath(built.files);
  ok(m.has('assets/theme.css') && m.has('assets/site.css') && m.has('assets/site.js'), '★ 三份独立资源齐全');
  const home = m.get('index.html');
  ok(/href="assets\/theme\.css"/.test(home), '★ 首页先加载 theme.css');
  ok(home.indexOf('theme.css') < home.indexOf('site.css'), 'theme.css 在 site.css 之前（变量先注册）');
  ok(/<script defer src="assets\/site\.js"><\/script>/.test(home), '★ site.js 以 defer 独立加载');
  ok(!/<style[\s>]/.test(home), '★ HTML 无内联 <style>');
  ok(!/<script(?![^>]*\bsrc=)[^>]*>[\s\S]{0,400}?<\/script>/.test(home), '★ HTML 无内联脚本代码（含 src 的外链脚本除外）');
  const siteCss = m.get('assets/site.css');
  ok(!/:root\{/.test(siteCss), '★ site.css 不再内联 :root token 定义');
  ok(/var\(--bg[,)]/.test(siteCss), 'site.css 用 var() 引用 theme.css 的 token');
  const detail = m.get(`posts/${siteExport.postSlug(POSTS[0])}.html`);
  ok(/href="\.\.\/assets\/theme\.css"/.test(detail) && /src="\.\.\/assets\/site\.js"/.test(detail), '详情页资源用 ../ 前缀（回归 Beta.449）');
}

section('3. 极优标准回归（拆资源后不退化）');
{
  const m = byPath(siteExport.buildSite(POSTS, {}, {}).files);
  const home = m.get('index.html');
  ok(/<main id="main">/.test(home) && /skip/.test(home), '语义化 main + skip link 仍在');
  ok(/aria-label=/.test(home), '回到顶部按钮有可读线索');
  ok(/class="lightbox"/.test(home), 'lightbox 容器存在');
  const js = m.get('assets/site.js');
  ok(/addEventListener\('scroll'/.test(js) && /passive:\s*true/.test(js), 'scroll 监听 passive（INP）');
  ok(/lightbox/.test(js), 'site.js 含轻量交互图片放大');
  const siteCss = m.get('assets/site.css');
  ok(/prefers-reduced-motion/.test(siteCss), 'reduced-motion 降级仍在');
  /* 用带图片的正文验懒加载管线（POSTS 无 <img>，现场造一篇） */
  const withImg = [{ id: 8, title: '图', content_html: '<p><img src="data:image/png;base64,AAAA"></p>' }];
  const imgHtml = byPath(siteExport.buildSite(withImg, {}, {}).files).get(`posts/${siteExport.postSlug(withImg[0])}.html`);
  ok(/loading="lazy"/.test(imgHtml) && /width="800"/.test(imgHtml), '图片懒加载 + width/height 仍在（正文优化管线）');

  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 图片外置（非 base64 内联）守门：
   * ① data URI 抽成独立二进制文件；② 同图去重；③ HTML 内 src 换相对路径；④ 详情页带 ../ 前缀。 */
  const PNG1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
  const uri = `data:image/png;base64,${PNG1}`;
  const imgs = [
    { id: 21, title: '甲图', content_html: `<img src="${uri}">` },
    { id: 22, title: '乙图', content_html: `<img src="${uri}">` }
  ];
  const ext = siteExport.extractMedia(imgs);
  ok(ext.media.length === 1 && ext.uriMap.size === 1, '★ 同图内容去重：两处引用只产出一份媒体文件');
  ok(ext.media[0].path.startsWith('assets/media/') && require('node:buffer').Buffer.isBuffer(ext.media[0].content), '媒体文件在 assets/media/ 且是二进制 Buffer（非字符串内联）');
  const built = siteExport.buildSite(imgs, {}, {});
  const mediaFiles = built.files.filter(f => f.path.startsWith('assets/media/'));
  ok(mediaFiles.length === 1, '★ buildSite 把外置图片写入文件清单');
  const detail = byPath(built.files).get(`posts/${siteExport.postSlug(imgs[0])}.html`);
  const index = byPath(built.files).get('index.html');
  ok(!/data:image/.test(detail) && !/data:image/.test(index), '★ 生成的 HTML 不再含 data:image 内联');
  ok(/src="\.\.\/assets\/media\//.test(detail), '★ 详情页图片 src 带 ../ 前缀（相对路径不 404）');
  ok(/src="assets\/media\//.test(index), '★ 首页图片 src 为根相对路径');
  ok(/loading="lazy"/.test(detail), '外置图片仍带懒加载');
}

section('4. 防注入：AI 传入的 themeTokens 被清洗');
{
  const evil = {
    '--bg': 'red;} body{display:none',
    '--evil}': 'x',
    '--ok': '#fff',
    '--font-body': 'a<b>',
  };
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.459 · 注入测试显式 themeKeys 保留 --ok，否则会被默认 usage 裁掉 */
  const css = byPath(siteExport.buildSite(POSTS, { useSkin: true, themeKeys: ['--ok'] }, evil).files).get('assets/theme.css');
  ok((css.match(/}/g) || []).length === 1, '★ theme.css 只有一个闭合 }（注入的 } 被清除，无法跳出 :root）');
  ok(!/;/.test(css.replace(/--[\w-]+:[^;]*;/g, '')), '★ 无游离分号可注入新规则');
  ok(!/--evil/.test(css), '★ 非法 token key（含 }）被拒');
  ok(css.includes('--ok:#fff'), '合法 token 正常写入');
  ok(!/[<>]/.test(css), '★ < > 被清洗（防 HTML 结构破坏）');
}

section('5. 单一来源：前端只传 key，主进程现场解析');
{
  const ipcSrc = read('electron/ipc/site-export.js');
  ok(/themeTokens\.forExport\(key\)/.test(ipcSrc), '★ IPC 按 key 从 themes.css 解析全量');
  ok(/db\.getSetting\('theme'\)/.test(ipcSrc), '空 key 回退当前主题');
  // forExport 与 get 同源：同一主题同一 token 值
  const a = themeTokens.forExport('wire').tokens;
  const b = themeTokens.get('wire').css;
  ok(JSON.stringify(a) === JSON.stringify(b), '★ forExport 与 get_theme_tokens.get 逐项同源（一处派生）');
  const src = read('electron/services/theme-tokens.js');
  ok(/function forExport\(theme\)/.test(src), 'forExport 为唯一导出解析入口');
}

section('6. MCP export_site 支持 theme 参数 + 12 语');
{
  const t = TOOLS.find(x => x.name === 'export_site');
  ok(!!t && TOOL_MAP.get('export_site') === t, 'export_site 已注册');
  ok('theme' in t.inputSchema.properties, '★ schema 暴露 theme 参数（AI 不必手抄 token）');
  ok(t.inputSchema.properties.theme.type === 'string', 'theme 为字符串 key');
  const toolsSrc = read('electron/api/tools.js');
  ok(/themeTokens\.forExport\(theme\)/.test(toolsSrc), '★ export_site run 里按 theme 现场解析全量');
  const langs = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'it', 'ru', 'ar', 'is'];
  let miss = 0;
  for (const l of langs) {
    const m = require(path.join(ROOT, `electron/i18n/parts/sys.${l}.js`));
    const d = m.default || m;
    if (typeof d.mcpArgExportTheme !== 'string' || !d.mcpArgExportTheme) { miss++; console.log('  缺', l, 'mcpArgExportTheme'); }
  }
  ok(miss === 0, `★ 12 语 × mcpArgExportTheme 齐全（缺 ${miss}）`);
}

section('7. 活性变异：判据喂坏实现必须抓红');
{
  /* ① 若把 themeKeys='all' 能力删掉（永远只写引用集），第 1 节全量断言必红；这里验全量模式确实带出非核心键 */
  const tokens = themeTokens.forExport('forest').tokens;
  const allCss = byPath(siteExport.buildSite(POSTS, { useSkin: true, themeKeys: 'all' }, tokens).files).get('assets/theme.css');
  const allKeys = [...allCss.matchAll(/(--[\w-]+):/g)].map(m => m[1]);
  const nonCore = allKeys.filter(k => !siteExport.THEME_TOKEN_KEYS.includes(k));
  ok(nonCore.length > 0, '★ 全量模式带出非核心 token（裁剪能力被硬编码会抓红）');
  /* ② 若 buildThemeCss 不过滤 key，evil} 会进 CSS —— 第 4 节已守；这里验 cleanCssValue 单独行为 */
  const built = siteExport.buildSite(POSTS, { useSkin: true }, { '--x': 'url(javascript:alert(1)) <script>' });
  const css = byPath(built.files).get('assets/theme.css');
  ok(!/[<>]/.test(css) && !/javascript:/.test(css.replace(/--x:[^;]*;/, '')), '★ 危险值里的尖括号被清除');
  /* ③ 提示词不再宣称「只内联 8 项」 */
  const text = prompt.buildHandoffPrompt({ cfg: {}, scope: 'all' }, { docs: [], labels: {}, themeTokens: {} });
  ok(!/Only .* are inlined/.test(text), '★ 提示词不再写「只内联 N 项」（旧白名单词义已清）');
  ok(/theme/.test(text.split('## 11.')[1]), '★ 提示词执行路径引导 AI 传 theme key');
}

done();
