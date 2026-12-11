/**
 * CloseBook.437：浏览记录浮窗改用皮肤浮窗的样式 —— 面板档只有一套骨架
 *
 * 用户原话：「浏览记录浮窗应当使用皮肤浮窗的样式」。
 *
 * 【435 的错分类】
 *   435 把 .plp-popup 并进了 .share-popup（导出菜单）那一档，理由是「同一套导出菜单
 *   两个落点」。但 PostListPopup 自 Beta.388 起只剩浏览记录一种模式 —— 它有标题栏、
 *   有可滚动列表、有底部操作条，是**面板**，不是只有一列动作项的菜单。
 *   跟着菜单走的结果：8px 圆角 + 72% 厚玻璃，与皮肤浮窗并排就是两种观感。
 *
 * 【模型：浮层按形态分两档】
 *   · 面板档 panel：.sk-popup（皮肤浮窗）、.plp-popup（浏览记录浮窗）
 *       圆角 --radius、无外 padding（内容区各给 12px）、A 档玻璃（fill-float 22% + 10px）
 *   · 菜单档 menu：.share-popup（导出）等
 *       圆角 --radius-sm、外 padding 4px、阅读档玻璃（fill-1 72% + 24px）
 *
 * 【判据】
 *   ① 面板档皮肤只有一处出处（components.css），两个类名同组、五项齐全；
 *   ② 组件侧零皮肤（beta435 已按三个组件查，本文件只补「面板档不夹带菜单」）；
 *   ③ 毛玻璃同组同档：两个类名在同一个 glass-on 规则组里，垫层用同一配方；
 *   ④ 骨架逐项对齐：标题栏 padding、关闭按钮尺寸、内容区 padding 同值 ——
 *      「样式一致」不止是底板一致，标题栏和留白也要是同一套。
 *
 * 运行：node electron/verify/beta437-panel-popup-unified.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

const componentsCss = read('src/styles/components.css');
const themes = read('src/styles/themes.css');
const skinPopup = read('src/components/SkinPopup.vue');
const postListPopup = read('src/components/PostListPopup.vue');

const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

function ruleBody(src, selector) {
  const i = src.indexOf(selector);
  if (i < 0) return '';
  const b = src.indexOf('{', i);
  const e = src.indexOf('\n}', b);
  return b < 0 || e < 0 ? '' : src.slice(b + 1, e);
}

/* ══════════════════════════════════════════════════════════════
   1. 面板档共同皮肤：两个类名同组、五项齐全、不含菜单类
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 第 1 节：面板档皮肤的唯一定义（.sk-popup + .plp-popup 同组）
section('1. 面板档共同皮肤：.sk-popup 与 .plp-popup 同组同值');

const panelSkin = ruleBody(strip(componentsCss), '.sk-popup,\n.plp-popup {');
ok(panelSkin !== '', '★ components.css 里有 `.sk-popup, .plp-popup` 面板档皮肤段（两浮层的唯一样式出处）');
for (const [prop, re, who] of [
  ['底色', /background:\s*var\(--surface\)\s*;/, '--surface'],
  ['描边', /border:\s*1px solid var\(--border-strong\)\s*;/, '1px solid --border-strong'],
  ['圆角', /border-radius:\s*var\(--radius\)\s*;/, '--radius（12px，与皮肤浮窗原值相同）'],
  ['阴影', /box-shadow:\s*var\(--shadow-lg\)\s*;/, '--shadow-lg'],
  ['内边距', /padding:\s*0\s*;/, '0（内容区自己给 12px）']
]) {
  ok(re.test(panelSkin), `★ 面板档共同皮肤有${prop}（${who}）`);
}
/* 面板档不得夹带菜单类：两档分离，否则下次又会出现「菜单跟面板一个观感」 */
ok(!/\.share-popup/.test(panelSkin), '★ 面板档不把 .share-popup 拉进来');

/* ══════════════════════════════════════════════════════════════
   2. 毛玻璃：同组同档（A 档 fill-float + blur-float）
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 第 2 节：两浮层共用一个 glass-on 规则组与一个 ::before 配方
section('2. 毛玻璃：面板档同组同档（不再是 435 的阅读档）');

const themesCode = strip(themes);
const panelGlass = ruleBody(themesCode, "html[data-glass='on'] .sk-popup,\nhtml[data-glass='on'] .plp-popup {");
ok(panelGlass !== '', '★ 两浮层共用一个 glass-on 档位规则组（同组的唯一写法）');
ok(/background:\s*transparent/.test(panelGlass), '元素自身 transparent（实底会把模糊堵死）');
ok(/backdrop-filter:\s*none/.test(panelGlass), '元素自身不持滤镜（否则是 Backdrop Root，标题栏滤镜失效）');
ok(/isolation:\s*isolate/.test(panelGlass), '规则里有 isolation（::before 的 z-index:-1 不越界）');

const panelBefore = ruleBody(themesCode, "html[data-glass='on'] .sk-popup::before,\nhtml[data-glass='on'] .plp-popup::before {");
ok(panelBefore !== '', '★ 两浮层的 ::before 垫层同组（同一份配方）');
ok(/var\(--glass-fill-float\)/.test(panelBefore), '垫层用 A 档填充 --glass-fill-float（22%，与皮肤浮窗原值相同）');
ok(/var\(--glass-blur-float\)/.test(panelBefore), '垫层用 A 档模糊 --glass-blur-float（10px，与皮肤浮窗原值相同）');
/* 435 的阅读档配方不得再出现在 plp 身上 */
ok(!/html\[data-glass='on'\] \.plp-popup[^{]*\{[\s\S]{0,400}?glass-fill-1/.test(themesCode),
  '★ .plp-popup 不再走 72% 阅读档（435 的错分类已纠正）');

/* ══════════════════════════════════════════════════════════════
   3. 标题栏：同组同配方
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 第 3 节：两个面板档标题栏合并为一组，配方逐字相同
section('3. 标题栏：.sk-head 与 .plp-head 同组同配方');

const headGlass = ruleBody(themesCode, "html[data-glass='on'] .sk-head,\nhtml[data-glass='on'] .plp-head {");
ok(headGlass !== '', '★ 两个标题栏共用一个 glass-on 规则组');
ok(/var\(--glass-blur\)/.test(headGlass), '标题栏用更厚一档的 --glass-blur');
ok(/color-mix/.test(headGlass), '标题栏是半透明填充（透出底层但不糊字）');

/* ══════════════════════════════════════════════════════════════
   4. 骨架逐项对齐：留白与控件尺寸也要是同一套
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 第 4 节：标题栏/关闭按钮/内容区留白逐项与 .sk-* 同值
section('4. 骨架逐项对齐：留白与控件尺寸同值');

const declOf = (src, selector, prop) => {
  const body = ruleBody(strip(src), selector);
  const m = new RegExp(`(?:^|\\n)\\s*${prop}:\\s*([^;]+);`).exec(body);
  return m ? m[1].trim() : '';
};
const pairs = [
  ['.plp-head {', '.sk-head {', 'padding', '标题栏内边距'],
  ['.plp-body {', '.sk-body {', 'padding', '内容区内边距'],
  ['.plp-close {', '.sk-close {', 'width', '关闭按钮宽度'],
  ['.plp-close {', '.sk-close {', 'height', '关闭按钮高度']
];
for (const [plpSel, skSel, prop, name] of pairs) {
  const a = declOf(postListPopup, plpSel, prop);
  const b = declOf(skinPopup, skSel, prop);
  ok(a !== '' && b !== '', `取到两边的${name}（plp=${a || '缺失'} / sk=${b || '缺失'}）`);
  ok(a === b, `★ ${name}同值（${a} vs ${b}）`);
}

/* ══════════════════════════════════════════════════════════════
   5. wire：面板档方角同组
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 第 5 节：wire 方角特例从两个组件上收到面板档一处
section('5. wire：方角特例同组（组件侧不再各写一份）');

const wirePanel = ruleBody(strip(componentsCss), "[data-theme='wire'] .sk-popup,\n[data-theme='wire'] .plp-popup {");
ok(wirePanel !== '', '★ wire 方角特例在 components.css 面板档一处');
ok(/border-radius:\s*0/.test(wirePanel), 'wire 下圆角归零（线框语汇）');
ok(!/\[data-theme='wire'\] \.sk-popup/.test(strip(skinPopup)), '★ SkinPopup 不再自己写 wire 分支');
ok(!/\[data-theme='wire'\] \.plp-popup/.test(strip(postListPopup)), '★ PostListPopup 不再自己写 wire 分支');

/* ══════════════════════════════════════════════════════════════
   6. 元断言：本契约已注册进 npm test
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 第 6 节：元断言防「写了契约没注册」
section('6. 元断言：本契约已注册进 npm test');
const runner = read('scripts/run-tests.mjs');
ok(runner.includes("'electron/verify/beta437-panel-popup-unified.test.mjs'"), '★ run-tests.mjs 已注册本契约');

done();
