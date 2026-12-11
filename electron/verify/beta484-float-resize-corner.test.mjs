/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.484 · 本契约文件：浮窗 resize 改回右下角单把手 + 图标不压文字 */
/**
 * Beta.484 · 用户反馈「运行窗口四边拉扯会挡住滚动手柄，改回右下角调整大小，图标避免与文字重叠」。
 *
 * 反转 Beta.475 的四边隐形把手方案：四条边的 8px 把手覆盖了滚动条区域，
 * 用户拖滚动条时误触 resize。改回右下角单一把手。
 *
 * 图标不压文字：右下角把手图标盖在 foot 区最右侧，给 .fl-foot 加 padding-right 留出专属空间，
 * 使运行浮窗的「当前行/条数」文字与 MCP 浮窗的按钮组都不与图标重叠。
 *
 * 单一来源：resize 判据仍是 v.is_current 无关；把手统一 data-dir='se'，拖拽/键盘共用 applySize + clampToViewport。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => readFileSync(path.join(ROOT, rel), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');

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

const src = read('src/components/FloatShell.vue');
const tpl = strip(src);
const css = strip(src);

section('1. 取消四边把手，改右下角单把手（核心）');
ok(!/v-for="dir in \['n', 's', 'e', 'w'\]"/.test(tpl), '★ 不再渲染四边把手');
ok(!/class="fl-resize-[nswe]"/.test(tpl), '模板无 fl-resize-n/s/e/w 四边类');
ok(/class="fl-resize"/.test(tpl) && /data-dir="se"/.test(tpl), '★ 单个右下角把手 data-dir="se"');
ok(/\.fl-resize-se/.test(css) || /\.fl-resize\s*\{/.test(css), '有右下角把手样式');

section('2. 图标不与文字重叠（核心）');
// .fl-foot 有两条规则（collapsed 的 display:none + 正常态），收集全部找含 padding 的
const footBlocks = [...css.matchAll(/\.fl-foot\s*\{([\s\S]*?)\}/g)].map(m => m[1]);
ok(footBlocks.length > 0, '.fl-foot 规则存在');
ok(
  footBlocks.some(b => /padding-right:/.test(b) || /padding:\s*[^;]*\b24px\b/.test(b)),
  '★ .fl-foot 右侧留出专属空间（padding-right 或 padding 简写右值）为右下角图标避让'
);
// 把手定位在右下角，且尺寸明确（不会铺满整条边）
const grip = /\.fl-resize\s*\{([\s\S]*?)\}/.exec(css);
ok(Boolean(grip) && /right:\s*\d+px/.test(grip[1]) && /bottom:\s*\d+px/.test(grip[1]), '把手定位在右下角');
ok(grip && /width:\s*\d+px/.test(grip[1]) && /height:\s*\d+px/.test(grip[1]), '把手是明确尺寸的小方块（非整边铺满）');
// 斜纹图标（CSS 渐变，不引入新 Icon 语义）
ok(/repeating-linear-gradient|linear-gradient/.test(css), '★ 把手用 CSS 斜纹图标（resize 语义，非手搓 SVG）');

section('3. 拖拽逻辑：右下角锚定左上角');
ok(/rsDir/.test(src) === false || /'se'/.test(src), 'resize 方向统一 se');
ok(/applySize\(/.test(src) && /clampToViewport\(/.test(src), '拖拽与键盘仍共用 applySize + clampToViewport（不变量保留）');

section('4. 台账与编排');
const ledger = strip(read('electron/verify/attribution-ledger.mjs'));
ok(/const R484 = \[/.test(ledger), 'R484 段清单存在');
ok(/\.\.\.R483,\s*\.\.\.R484/.test(ledger), 'R484 并入 LEDGER');
ok(/beta484-float-resize-corner\.test\.mjs/.test(read('scripts/run-tests.mjs')), '本契约注册进 run-tests.mjs');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
