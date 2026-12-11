/**
 * CloseBook.435：导出卡片样式统一 —— 菜单档只能有一份实现
 * （CloseBook.440 改写：从「共同出处里抄同值五项」升级为「直接复用 .ctx-menu」）
 *
 * 用户原话：「所有导出卡片样式应当统一啊」（435）
 *           「导出卡片应当使用更多浮窗同一样式」（440）
 *
 * 【435 / 437 两轮的教训】
 *   435 把导出菜单 + 浏览记录浮窗并成一份共同皮肤；437 按形态再拆成「面板档 / 菜单档」。
 *   两次都对，但都停在「两份规则、数值抄成一样」——
 *   只要还留着第二份，下次改圆角 / 改玻璃就必然再分叉一次。
 *   用户 440 的话把方向说透了：不是「抄得像」，是「用同一个」。
 *
 * 【440 的结构】
 *   导出面板（ShareMenu 的 .share-popup）**同时挂 .ctx-menu**，菜单项挂 .ctx-item ——
 *   右键菜单 / 「更多」浮层 / 用户菜单用的就是这两个类。
 *   ⇒ 底 / 描边 / 圆角 / 阴影 / 内距 / 项高 / 高亮 / wire / 毛玻璃 / 降级回退
 *     全部只有 ContextMenu.vue + themes.css 的 `.ctx-menu` 那一份；
 *     .share-popup 只剩「图标 + 文字横排」这一条本面板独有的布局。
 *
 * 【判据的立场】
 *   不断言任何具体数值（那只能防住这一次），只断言**来源唯一**：
 *     ① 面板确实挂上了菜单档的类（否则「统一」只是口头）；
 *     ② 组件与 components.css 里都没有第二份皮肤；
 *     ③ themes.css 里没有任何 `.share-popup` 选择器（连档位都不许单独开）。
 *   任何一条被破坏，都意味着又有人给它开了一份新来源。
 *
 * 运行：node electron/verify/beta435-export-card-unified.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

const componentsCss = read('src/styles/components.css');
const themes = read('src/styles/themes.css');
const shareMenu = read('src/components/post/ShareMenu.vue');
const ctxMenu = read('src/components/ContextMenu.vue');

/** 剥掉注释：本仓库的注释里大量出现「background: var(--surface)」这类**说明文字**，
 *  不剥会把说明当成声明，结论与事实相反（Beta.434 已踩过一次）。 */
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

/** 取一条规则体（选择器 → `{…}`），找不到返回空串 */
function ruleBody(src, selector) {
  const i = src.indexOf(selector);
  if (i < 0) return '';
  const b = src.indexOf('{', i);
  const e = src.indexOf('\n}', b);
  return b < 0 || e < 0 ? '' : src.slice(b + 1, e);
}

/* ══════════════════════════════════════════════════════════════
   1. 面板确实复用菜单档的类（这是「同一样式」的唯一落地方式）
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 第 1 节：改判「面板是否挂上菜单档的类」，不再比对五项数值
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 改判「面板是否挂上菜单档的类」，不再比对五项数值
section('1. 导出面板复用 .ctx-menu / .ctx-item（不是抄一份同值皮肤）');

const popupCls = (/class="([^"]*\bshare-popup\b[^"]*)"/.exec(shareMenu) || ['', ''])[1];
ok(popupCls !== '', '★ 模板里找到 .share-popup 的面板节点');
ok(/\bctx-menu\b/.test(popupCls), '★ 面板同时挂 .ctx-menu（与「更多」浮层 / 右键菜单同一个类）');

const itemCls = (/class="([^"]*\bshare-option\b[^"]*)"/.exec(shareMenu) || ['', ''])[1];
ok(itemCls !== '', '★ 模板里找到 .share-option 的菜单项节点');
ok(/\bctx-item\b/.test(itemCls), '★ 菜单项同时挂 .ctx-item（行高 / 内距 / 圆角 / 高亮都走菜单档）');
ok(/:class="\{ highlight:/.test(shareMenu), '★ 高亮由 .highlight 类驱动（与「更多」浮层同一套，不用 :hover 另写一份）');

/* 菜单档的实现必须真的存在且是唯一来源：.ctx-menu 的规则体里要有实底与内距 */
const ctxBody = ruleBody(strip(ctxMenu), '.ctx-menu {');
ok(ctxBody !== '', '取到 .ctx-menu 规则体（取不到时下一条会假绿）');
for (const [prop, re] of [
  ['底色', /background:\s*var\(--surface\)\s*;/],
  ['圆角', /border-radius:\s*var\(--radius-sm\)\s*;/],
  ['内边距', /padding:\s*4px\s*;/]
]) {
  ok(re.test(ctxBody), `★ 菜单档规则体给出${prop}（导出面板继承的就是这一份）`);
}
const ctxItemBody = ruleBody(strip(ctxMenu), '.ctx-item {');
ok(ctxItemBody !== '', '取到 .ctx-item 规则体（菜单项几何的唯一出处）');
ok(/height:\s*30px\s*;/.test(ctxItemBody), '★ 菜单项行高 30px 由 .ctx-item 给（导出面板不再自己写 padding 撑高）');

/* ══════════════════════════════════════════════════════════════
   2. 任何地方都不许再有第二份菜单皮肤
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 第 2 节：components.css 里的 .share-popup 皮肤段必须已删除
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · components.css 与组件都不许有第二份菜单皮肤
section('2. 组件与 components.css 都不得再有第二份皮肤');

/* components.css：不再有 `.share-popup { … }` 这条规则（只剩说明注释）。 */
ok(!/^\.share-popup\s*\{/m.test(strip(componentsCss)), '★ components.css 里没有 `.share-popup` 规则体（第二份皮肤已删）');

/* 组件侧：基础规则体不得写皮肤五项 */
const SKIN_PROPS = /(?:^|\n)\s*(background|border|border-radius|box-shadow|padding)\s*:/;
for (const [label, src, selector] of [
  ['ShareMenu（.share-popup）', shareMenu, '.ctx-menu .share-option {'],
  ['ShareMenu（.share-option 文本）', shareMenu, '.ctx-menu .share-option > span {']
]) {
  const body = ruleBody(strip(src), selector);
  ok(body !== '', `取到 ${label} 的规则体`);
  const hit = body.split('\n').filter(l => SKIN_PROPS.test(l));
  ok(
    hit.length === 0,
    `★ ${label} 不写皮肤五项${hit.length ? '（残留：' + hit.map(l => l.trim()).join(' / ') + '）' : ''}`
  );
}

/* 反向守卫：组件里那份布局必须真的存在 —— 否则「删干净」可能是把整个样式块删了。 */
ok(/\.ctx-menu \.share-option\s*\{[\s\S]{0,160}display:\s*flex/.test(strip(shareMenu)),
  '★ 组件里保留了「图标 + 文字横排」这条本面板独有的布局');

/* ══════════════════════════════════════════════════════════════
   3. themes.css：连档位都不许单独开
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 第 3 节：档位随 .ctx-menu，themes 里不得再出现 .share-popup 选择器
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · themes 里不得再出现 .share-popup 选择器：档位随 .ctx-menu
section('3. 毛玻璃 / wire / 降级：导出面板随 .ctx-menu，不单独开档');

const themesCode = strip(themes);
const shareSels = [...themesCode.matchAll(/([^{}]+)\{/g)]
  .map(m => m[1].replace(/\s+/g, ' ').trim())
  .filter(sel => /\.share-popup\b/.test(sel));
ok(
  shareSels.length === 0,
  `★ themes.css 里没有任何 .share-popup 选择器（多出 ${shareSels.length} 处：${shareSels.join(' | ') || '无'}）`
);

/* A 档：22% + blur-float，组里收着 .ctx-menu */
const aTier = (() => {
  const i = themesCode.indexOf("html[data-glass='on'] .dd-popup");
  if (i < 0) return '';
  const end = themesCode.indexOf('\n}', i);
  return end > i ? themesCode.slice(i, end + 2) : '';
})();
ok(aTier !== '', '取到浮层档 A 的选择器组');
ok(/\.ctx-menu/.test(aTier), '★ 浮层档 A 含 .ctx-menu');
ok(
  /var\(--glass-fill-float\)/.test(aTier) && /var\(--glass-blur-float\)/.test(aTier),
  '★ A 档配方是 22% + --glass-blur-float（与「更多」浮层逐项同值）'
);

/* wire 实底组里必须有 .ctx-menu */
const wireBlock = (() => {
  const i = themesCode.indexOf("html[data-theme='wire'] .dd-popup");
  if (i < 0) return '';
  const end = themesCode.indexOf('\n}', i);
  return end > i ? themesCode.slice(i, end + 2) : '';
})();
ok(/\.ctx-menu/.test(wireBlock), '★ wire 实底组含 .ctx-menu（导出面板自动跟随）');
ok(/background:\s*var\(--surface\)/.test(wireBlock), 'wire 下走实底 --surface');

/* 降级组里必须有 .ctx-menu */
const dqIdx = themesCode.indexOf('@media (prefers-reduced-transparency: reduce)');
ok(dqIdx > 0, '存在 prefers-reduced-transparency 降级组');
ok(
  dqIdx > 0 && /html\[data-glass='on'\] \.ctx-menu/.test(themesCode.slice(dqIdx, dqIdx + 8000)),
  '★ 降级组里有 .ctx-menu（关掉透明度时面板回实底）'
);

/* ══════════════════════════════════════════════════════════════
   4. 元断言：本契约已注册进 npm test
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.435 · 第 4 节：元断言防「写了契约没注册」
section('4. 元断言：本契约已注册进 npm test');
const runner = read('scripts/run-tests.mjs');
ok(runner.includes("'electron/verify/beta435-export-card-unified.test.mjs'"), '★ run-tests.mjs 已注册本契约');

done();
