/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.481 · 本契约文件：版本对比贴顶栏毛玻璃断言 */
/**
 * Beta.481 · 文章版本对比页贴顶栏加毛玻璃，消除滚动正文透出影响可读性。
 *
 * 联网对齐（concept-web-align 规矩）：
 *  - Sticky Blur Header（吸顶模糊导航）：position:sticky + 半透明背景 + backdrop-filter:blur，
 *    正文从底下滚过时被模糊，文字不被透出的内容干扰。
 *    来源：https://layerwise.app/vibe-coding-glossary/blur-effect
 *         https://liuyutao.com/ai-studio/ui-patterns/nav-blur
 *  - 关键护栏：backdrop-filter 只采样元素背后的像素，若背景完全不透明则 blur 静默失效；
 *    且旧浏览器不支持 backdrop-filter，必须给不透明背景兜底（@supports）。
 *    来源：https://codefronts.com/layouts/css-sticky-elements/css-sticky-header-on-scroll-example
 *
 * 据此决策：.df-hd 仍 sticky，但列背景从全不透明 var(--surface-2) 改为半透明色 + backdrop-filter:blur，
 * 并用 @supports (backdrop-filter) 包裹；不支持时保留不透明 surface-2 兜底。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => readFileSync(path.join(ROOT, rel), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');

let pass = 0;
let fail = 0;
const ok = (cond, label) => {
  if (cond) {
    pass++;
    console.log('  ✓ ' + label);
  } else {
    fail++;
    console.log('  ✗ ' + label);
  }
};
const section = t => console.log('\n== ' + t + ' ==');

const src = read('src/components/post/VersionDiffModal.vue');
const css = strip(src);

section('1. sticky 栏结构保持');
ok(/\.df-hd\s*\{[^}]*position:\s*sticky/.test(css), '.df-hd 仍是 position:sticky（贴顶语义不变）');
ok(/\.df-hd\s*\{[^}]*z-index:\s*var\(--z-sticky\)/.test(css), '.df-hd 仍有 z-index 保证不被后续兄弟盖住');

section('2. 半透明背景 + backdrop blur（核心）');
// blur 在 @supports 分支的第二个 .df-hd-col 里，故检查整段 CSS 而非首个规则块
const supports = /@supports[^{]*backdrop-filter[^{]*\{([\s\S]*?)\n\}/.exec(css);
const sbody = supports ? supports[1] : '';
ok(/\.df-hd-col\s*\{/.test(sbody), '.df-hd-col 在 @supports 分支内被覆盖');
ok(/color-mix\(/.test(sbody), '★ 列背景改为半透明（color-mix 从 surface-2 混透明），让 blur 有像素可采样');
ok(/backdrop-filter:\s*blur\(/.test(sbody), '★ 列背景加 backdrop-filter: blur（滚过正文被模糊，文字可读）');
ok(/-webkit-backdrop-filter:\s*blur\(/.test(sbody), '带 -webkit- 前缀兼容 Safari');

section('3. @supports 不透明兜底（可读性护栏）');
ok(/@supports[^{]*backdrop-filter/.test(css), '★ 有 @supports (backdrop-filter) 分支');
ok(/color-mix\(/.test(sbody), '@supports 分支里给半透明 + blur 组合');
// 断言兜底：不支持时 surface-2 不透明仍在（基础规则或 @supports not）
ok(
  /@supports\s+not[^{]*backdrop-filter/.test(css) || /background:\s*var\(--surface-2\)/.test(css),
  '★ 不支持 backdrop-filter 时有不透明 surface-2 兜底（文字对比度不塌）'
);

section('4. 台账与编排');
const ledger = strip(read('electron/verify/attribution-ledger.mjs'));
ok(/const R481 = \[/.test(ledger), 'R481 段清单存在');
ok(/\.\.\.R480,\s*\.\.\.R481/.test(ledger), 'R481 并入 LEDGER');
const runner = read('scripts/run-tests.mjs');
ok(/beta481-diff-sticky-blur\.test\.mjs/.test(runner), '本契约注册进 run-tests.mjs');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
