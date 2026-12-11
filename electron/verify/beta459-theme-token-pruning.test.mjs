/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.459 · 新建契约：export_site 默认按 usage 裁剪 theme.css
 *
 * 【联网对齐】Panda CSS removeUnusedTokens（「a variable stays only if something uses it」）、
 *   Design Token Tree Shaking（usage analysis → filtered output）、safelist 保底（Panda staticCss.themes / CSDN safelist）。
 *   本地 file:// 站点无需网络 RTT，未引用的 design token 是纯死重量。
 *
 * 【守住六件事】
 *   ① 权威派生：保留集从 site.css 的 var(--x) 现场提取，不手抄清单；
 *   ② 默认裁剪：theme.css 恰含 site.css 引用集（+ safelist），不含未引用 token；
 *   ③ safelist：核心 8 项永远在，站点不会因裁剪回退到浏览器默认色；
 *   ④ 能力不设限：opts.themeKeys 数组=手动保留集，'all'/'*'=全量（Beta.458 成果不回退）；
 *   ⑤ 同源同值：裁剪后的 token 值与 themes.css 现场解析逐项一致；
 *   ⑥ 口径一致：12 语 / MCP schema / 提示词 / 规格文档都说明裁剪用法。
 *
 * 运行：node electron/verify/beta459-theme-token-pruning.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { ok, section, done } from './_harness.mjs';

// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.459 · 契约从磁盘派生权威源，不写死 token 清单
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const read = f => readFileSync(path.join(ROOT, f), 'utf8');
const siteExport = require(path.join(ROOT, 'electron/services/site-export.js'));
const themeTokens = require(path.join(ROOT, 'electron/services/theme-tokens.js'));
const prompt = require(path.join(ROOT, 'electron/services/site-export-prompt.js'));
const { TOOLS } = require(path.join(ROOT, 'electron/api/tools.js'));

const POSTS = [{ id: 9, title: '裁剪', content_html: '<p>hi</p>', cname: '类' }];
const byPath = files => new Map(files.map(f => [f.path, f.content]));
const declaredOf = css => [...css.matchAll(/(--[\w-]+):/g)].map(m => m[1]);
const themeCssOf = opts => byPath(siteExport.buildSite(POSTS, opts, themeTokens.forExport('dark').tokens).files).get('assets/theme.css');

section('1. 权威派生：siteTokenKeys() 从 site.css 的 var() 现场提取');
{
  const siteCss = byPath(siteExport.buildSite(POSTS, {}, themeTokens.forExport('dark').tokens).files).get('assets/site.css');
  const fromText = new Set();
  const re = /var\(\s*(--[A-Za-z][\w-]*)/g;
  let m;
  while ((m = re.exec(siteCss))) fromText.add(m[1]);
  const derived = siteExport.siteTokenKeys();
  ok(derived.length > 0, '★ 派生出非空 token 集');
  ok(derived.length === fromText.size && derived.every(k => fromText.has(k)), '★ siteTokenKeys() 与 site.css 的 var() 引用逐项一致（权威派生，不手抄）');
  ok(!derived.includes('--x'), '★ 注释里的占位 var(--x) 未被误当成真实 token');
  ok(new Set(derived).size === derived.length, '派生结果无重复');
}

section('2. 默认裁剪：theme.css 只写 site.css 引用集');
{
  const css = themeCssOf({ useSkin: true });
  const keys = declaredOf(css);
  const used = siteExport.siteTokenKeys();
  ok(used.every(k => keys.includes(k)), '★ 默认 theme.css 覆盖 site.css 全部引用 token（不断链）');
  const fullCount = themeTokens.forExport('dark').count;
  ok(keys.length < fullCount, `★ 未引用 token 被裁掉（${keys.length} < 全量 ${fullCount}）`);
  /* 全量里确实存在「未被 site.css 引用」的 token，裁掉它们才有意义 */
  const nonCore = Object.keys(themeTokens.forExport('dark').tokens).filter(k => !used.includes(k));
  ok(nonCore.length > 0, '★ 主题确含未被站点引用的 token（裁剪有实际收益）');
  ok(nonCore.every(k => !keys.includes(k)), '★ 未引用 token 不混入默认 theme.css');
}

section('3. safelist 保底 + 值同源');
{
  const css = themeCssOf({ useSkin: true });
  const keys = declaredOf(css);
  for (const k of siteExport.THEME_TOKEN_KEYS) ok(keys.includes(k), `★ safelist 核心 token ${k} 保底存在`);
  /* 裁剪后的值必须与 themes.css 现场解析逐项一致（不是另算一套） */
  const full = themeTokens.forExport('dark').tokens;
  for (const k of keys) {
    const m = css.match(new RegExp(`${k}:([^;]*);`));
    ok(m && m[1] === full[k], `★ ${k} 裁剪后值与现场解析一致`);
  }
}

section('4. opts.themeKeys 手动覆盖（数组 / all / *）');
{
  const full = themeTokens.forExport('dark').tokens;
  const manualKey = Object.keys(full).find(k => !siteExport.siteTokenKeys().includes(k) && !siteExport.THEME_TOKEN_KEYS.includes(k));
  ok(!!manualKey, '★ 找到一个非引用、非核心的 token 作为手动保留样本');
  const manual = byPath(siteExport.buildSite(POSTS, { useSkin: true, themeKeys: [manualKey] }, full).files).get('assets/theme.css');
  const mk = declaredOf(manual);
  ok(mk.includes(manualKey), '★ 数组模式：手动指定的 token 被保留');
  ok(mk.length > siteExport.siteTokenKeys().length, '★ 数组模式在 safelist 之上叠加手动集');
  ok(mk.every(k => siteExport.siteTokenKeys().includes(k) || siteExport.THEME_TOKEN_KEYS.includes(k) || k === manualKey), '★ 数组模式不额外塞入无关 token');
  for (const sentinel of ['all', '*']) {
    const allCss = byPath(siteExport.buildSite(POSTS, { useSkin: true, themeKeys: sentinel }, full).files).get('assets/theme.css');
    const ak = declaredOf(allCss);
    ok(Object.keys(full).every(k => ak.includes(k)), `★ themeKeys='${sentinel}' 写全量（Beta.458 能力不回退）`);
  }
}

section('5. 口径一致：12 语 / MCP schema / 提示词 / 规格文档');
{
  const langs = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'it', 'ru', 'ar', 'is'];
  let miss = 0;
  for (const l of langs) {
    const m = require(path.join(ROOT, `electron/i18n/parts/sys.${l}.js`));
    const d = m.default || m;
    if (typeof d.mcpArgExportThemeKeys !== 'string' || !d.mcpArgExportThemeKeys.includes('themeKeys')) { miss++; console.log('  缺', l, 'mcpArgExportThemeKeys'); }
  }
  ok(miss === 0, `★ 12 语 × mcpArgExportThemeKeys 齐全（缺 ${miss}）`);
  /* 与 Beta.457 的 get_theme_tokens 参数区分：两者文案不同，不混用 */
  const zh = require(path.join(ROOT, 'electron/i18n/parts/sys.zh-CN.js'));
  ok(zh.mcpArgThemeKeys !== zh.mcpArgExportThemeKeys, '★ 与 get_theme_tokens 的 mcpArgThemeKeys 语义分离');
  const t = TOOLS.find(x => x.name === 'export_site');
  ok(/themeKeys/.test(t.inputSchema.properties.opts.description), '★ export_site 的 opts 描述暴露 themeKeys 用法');
  const text = prompt.buildHandoffPrompt({ cfg: {}, scope: 'all' }, { docs: [], labels: {}, themeTokens: {} });
  ok(/usage analysis/.test(text) && /opts\.themeKeys/.test(text), '★ 提示词说明默认 usage 裁剪与 themeKeys 覆盖');
  ok(!/FULL token set into a standalone/.test(text), '★ 提示词不再宣称写入全量（旧口径已清）');
  const spec = read('docs/tools-page-spec.md');
  ok(/opts\.themeKeys/.test(spec), '★ 公开规格文档与实现同口径');
}

section('6. 活性变异：判据喂坏实现必须抓红');
{
  const isPruned = css => {
    const keys = declaredOf(css);
    const used = siteExport.siteTokenKeys();
    return used.every(k => keys.includes(k)) && keys.length === used.length;
  };
  ok(isPruned(themeCssOf({ useSkin: true })), '当前默认实现通过裁剪判据');
  const allCss = byPath(siteExport.buildSite(POSTS, { useSkin: true, themeKeys: 'all' }, themeTokens.forExport('dark').tokens).files).get('assets/theme.css');
  ok(!isPruned(allCss), '★ 变异：全量 CSS 喂给裁剪判据必须判红（判据不作废）');
  const keepsSafelist = css => siteExport.THEME_TOKEN_KEYS.every(k => declaredOf(css).includes(k));
  ok(keepsSafelist(themeCssOf({ useSkin: true })), '当前实现保住 safelist');
  ok(!keepsSafelist(':root{--bg:#fff;}'), '★ 变异：缺 safelist 的 CSS 被判红');
  /* 若 buildSite 忘记把 themeKeys 传给 buildThemeCss（回归成全量），裁剪判据必须抓红 */
  const forgotCss = byPath(siteExport.buildSite(POSTS, { useSkin: true, themeKeys: [] }, themeTokens.forExport('dark').tokens).files).get('assets/theme.css');
  ok(isPruned(forgotCss), '★ 空数组 themeKeys 回落到 usage 裁剪（不因空数组误开全量）');
}

done();
