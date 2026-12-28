/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · 新建契约：声明支持的静态博客编辑器 + 适配 Gridea Pro
 *
 * 用户原话：「需要声明支持哪些静态博客编辑器，以及适配Gridea Pro，技术文档 https://gridea.pro/docs/」
 *
 * 【概念联网对齐（concept-web-align）】
 *   · Gridea Pro 官方文档（https://gridea.pro/docs/）：桌面静态博客客户端，沿用 Gridea 数据目录结构
 *     post/（文章）+ config/tags.json、categories.json、menus.json + post-images/（图片）；
 *   · frontmatter 用 title/createdAt/updatedAt/tags（名称）/categories（名称）+ published/hideInList/feature/isTop；
 *     启动时 DataMigrator 为 config/*.json 补 6 位 NanoID，并把名称型 tags/categories 转成 tagIDs/categoryIDs；
 *   · 声明支持的静态博客编辑器：Sveltia CMS、Decap CMS、Gridea Pro，以及消费 content/posts/*.md 的通用 SSG
 *     （Hugo / Astro / VitePress / Eleventy / Next static export）。
 *
 * 验证点：
 *   1. Gridea Pro 兼容产物（post/ + config/*.json + post-images/ + manifest target）
 *   2. 默认 Sveltia/Decap 目标不回归（content/posts + admin + assets/media）
 *   3. 提示词声明支持清单与目标分支
 *   4. 面板目标编辑器下拉（声明 + 切换）
 *   5. 12 语新键与繁体转写
 *   6. 台账 / 契约注册 / 规格与验收文档
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => existsSync(path.join(ROOT, p));
const require = createRequire(import.meta.url);
const { ok, section, done } = createHarness();

const siteExport = require(ROOT + '/electron/services/site-export.js');
const promptMod = require(ROOT + '/electron/services/site-export-prompt.js');
const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'de', 'fr', 'es', 'it', 'ko', 'ru', 'ar', 'is'];

const IMG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2n2QAAAAASUVORK5CYII=';
const POSTS = [
  {
    id: 12,
    title: 'Hello World',
    content_html: `<p>hi<img src="data:image/png;base64,${IMG_B64}"></p>`,
    created_at: '2026-12-21 10:00:00',
    updated_at: '2026-12-21 11:00:00',
    status: 'published',
    cname: '随笔',
    rname: '技术区',
    tnames: '技术；生活'
  }
];
const BASE = { siteTitle: 'Demo', siteDesc: 'D', exportedAt: '2026-12-21T00:00:00.000Z' };
const build = target => siteExport.buildSourceExport(POSTS, { ...BASE, target });
const byPath = r => Object.fromEntries(r.files.map(f => [f.path, f.content]));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · 第一节锚点：Gridea Pro 兼容产物 */
section('1. Gridea Pro 兼容内容源产物（post/ + config JSON + post-images/ + manifest）');
{
  const r = build('gridea');
  const paths = r.files.map(f => f.path);
  const map = byPath(r);
  ok(paths.some(p => /^post\/\d+-.+\.md$/.test(p)), '★ 文章落 Gridea Pro 的 post/<slug>.md');
  ok(!paths.some(p => p.startsWith('content/posts/') || p.startsWith('admin/')), 'Gridea 目标不产 Sveltia 布局文件');
  const md = map[paths.find(p => /^post\//.test(p))];
  for (const key of ['generator:', 'title:', 'createdAt:', 'updatedAt:', 'tags:', 'categories:', 'published:', 'hideInList:', 'feature:', 'isTop:']) {
    ok(new RegExp('^' + key.replace(':', '\\:'), 'm').test(md), `frontmatter 含 ${key}`);
  }
  ok(!/^date:/m.test(md) && !/^id:/m.test(md), '不写 Sveltia 专用 date/id 字段');
  ok(/"技术"/.test(md) && /"生活"/.test(md) && /"随笔"/.test(md), 'tags/categories 用名称（Gridea Pro 迁移口径）');
  ok(/\.\.\/post-images\//.test(md), '正文图片用相对路径 ../post-images/');
  ok(paths.some(p => /^post-images\/[a-z0-9]+\.png$/.test(p)), '图片落 post-images/<hash>.png');
  const tags = JSON.parse(map['config/tags.json']);
  ok(tags.tags.some(t => t.name === '技术' && typeof t.slug === 'string' && t.slug.length >= 4 && t.count === 1), 'config/tags.json：名称 + slug + count');
  const cats = JSON.parse(map['config/categories.json']);
  ok(cats.categories.some(c => c.name === '随笔' && typeof c.slug === 'string'), 'config/categories.json：名称 + slug');
  const menus = JSON.parse(map['config/menus.json']);
  ok(menus.menus.length >= 3 && menus.menus.some(m => m.link === '/'), 'config/menus.json：基础导航');
  const mf = JSON.parse(map['site-manifest.json']);
  ok(mf.target === 'gridea-pro' && mf.contentSource.docsUrl === 'https://gridea.pro/docs/' && mf.contentSource.postsDir === 'post' && mf.contentSource.mediaDir === 'post-images', '★ manifest 声明 gridea-pro 与官方技术文档');
  ok(mf.docs.length === 1 && mf.docs[0].source.startsWith('post/'), 'manifest.docs[].source 指向 post/');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · 第二节锚点：默认目标回归 */
section('2. 默认 Sveltia/Decap 目标保持不变（回归）');
{
  const r = build('sveltia');
  const paths = r.files.map(f => f.path);
  ok(paths.some(p => /^content\/posts\/.+\.md$/.test(p)), '默认仍产 content/posts/*.md');
  ok(paths.includes('content/site.json') && paths.includes('admin/config.yml') && paths.includes('admin/index.html'), '默认仍产内容源配置与管理页');
  ok(paths.some(p => /^assets\/media\//.test(p)), '默认仍产 assets/media');
  const mf = JSON.parse(byPath(r)['site-manifest.json']);
  ok(!mf.target && mf.contentSource.postsDir === 'content/posts', '默认 manifest 不带 gridea 目标字段');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · 第三节锚点：支持编辑器声明 */
section('3. 支持编辑器声明与提示词目标分支');
{
  const declared = promptMod.SUPPORTED_EDITORS.join('\n');
  ok(/Sveltia CMS/.test(declared) && /Decap CMS/.test(declared) && /Gridea Pro/.test(declared), '★ 声明支持 Sveltia / Decap / Gridea Pro');
  ok(/Hugo/.test(declared) && /Astro/.test(declared) && /VitePress/.test(declared) && /Eleventy/.test(declared), '声明支持通用静态站生成器');
  ok(declared.includes('https://gridea.pro/docs/'), '声明给出 Gridea Pro 官方技术文档');
  const ctx = { docs: [{ id: 12, title: 'Hello World' }], labels: { lang: 'zh-CN' } };
  const gp = promptMod.buildHandoffPrompt({ scope: 'all', cfg: { target: 'gridea', siteTitle: 'Demo' } }, ctx);
  const sp = promptMod.buildHandoffPrompt({ scope: 'all', cfg: { target: 'sveltia', siteTitle: 'Demo' } }, ctx);
  ok(/## 0\. Supported editors/.test(gp) && /## 0\. Supported editors/.test(sp), '两种目标都声明支持清单');
  ok(/post\/<slug>\.md/.test(gp) && /config\/tags\.json/.test(gp) && /https:\/\/gridea\.pro\/docs\//.test(gp), 'Gridea 提示词布局与官方技术文档');
  ok(/tagIDs|categoryIDs/.test(gp), 'Gridea 提示词说明名称转 ID 的自动迁移');
  ok(/content\/posts\/<slug>\.md/.test(sp) && /admin\/config\.yml/.test(sp), '默认提示词保留 Sveltia 布局');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · 第四节锚点：面板目标编辑器 */
section('4. 面板目标编辑器下拉（支持声明 + 可切换）');
{
  const panel = read('src/components/tools/SiteSourcePanel.vue');
  ok(/target:\s*'sveltia'/.test(panel), 'cfg.target 默认 sveltia');
  ok(/targetOptions\s*=\s*computed/.test(panel) && /value:\s*'gridea'/.test(panel) && /value:\s*'sveltia'/.test(panel), '目标选项含 sveltia / gridea');
  ok(/v-model="cfg\.target"/.test(panel) && /tools\.targetEditor/.test(panel) && /tools\.targetHint/.test(panel), '模板暴露目标编辑器下拉与声明文案');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · 第五节锚点：12 语新键 */
section('5. 12 语新键与繁体转写');
for (const lang of LANGS) {
  const txt = read(`src/i18n/parts/tools.${lang}.js`);
  for (const k of ['targetEditor', 'targetSveltia', 'targetGridea', 'targetHint']) {
    ok(new RegExp(`\\b${k}:`).test(txt), `${lang} 含 ${k}`);
  }
  ok(/Beta\.539/.test(txt), `${lang} 含 Beta.539 索引追溯`);
}
{
  const tw = read('src/i18n/parts/tools.zh-TW.js');
  ok(/目標編輯器/.test(tw), 'zh-TW 由简体转写：目標編輯器');
  ok(/靜態博客客戶端/.test(tw), 'zh-TW 由简体转写：靜態博客客戶端');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · 第六节锚点：台账与文档 */
section('6. 台账 / 契约注册 / 规格与验收文档');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/539:\s*'hy4flash-free'/.test(ledger), 'ROUND_MODEL[539] 登记当前型号');
  ok(/const R539 = \[/.test(ledger) && /\.\.\.R539,/.test(ledger), 'R539 段并入 LEDGER');
  ok(read('scripts/run-tests.mjs').includes("'electron/verify/beta539-gridea-pro-supported-editors.test.mjs',"), '契约注册进编排器');
  const spec = read('docs/规格-CloseBook.539-支持编辑器与GrideaPro适配.md');
  ok(spec.includes('https://gridea.pro/docs/') && /Sveltia/.test(spec) && /Gridea Pro/.test(spec), '规格声明支持清单与官方文档');
  const ac = read('验收清单-CloseBook.539-支持编辑器与GrideaPro适配.md');
  ok(/CloseBook\.539/.test(ac), '验收清单编号 CloseBook.539');
  ok(exists('验收清单-CloseBook.539-支持编辑器与GrideaPro适配.md'), '验收清单文件存在');
}

done();
