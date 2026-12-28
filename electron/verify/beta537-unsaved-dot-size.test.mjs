/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.537 · 契约：标签「未保存」状态点放大到业界 8px 标准
 *   概念对齐（联网）：Scale Design System / Wot Design 状态点 8–10px；Interface Lineage「One-Pixel State Signal」——
 *     未保存点要在外围视觉可察觉又不喧宾夺主；颜色不可作为唯一信号（本实现仍保留 title/aria-label 文字线索）。
 *   根因：dot 图标 r=1 + size=12 实际仅约 2px，远低于标准。
 *   §1 8px 实心圆  §2 溢出列表共用放大  §3 图标库/TabBar 模板未动（契约稳定）  §4 无障碍线索保留  §5 台账/文档 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = f => readFileSync(path.join(ROOT, f), 'utf8');
const { ok, section, done } = createHarness();

const css = read('src/styles/tabs.css');
const bar = read('src/components/TabBar.vue');
const icons = read('src/components/icon-antd.js');

function ruleBody(selector, source) {
  const i = source.indexOf(selector);
  if (i < 0) return '';
  const s = source.indexOf('{', i);
  const e = source.indexOf('}', s);
  return source.slice(s + 1, e);
}

section('1. 未保存态 8px 实心圆（替代过小 dot）');
{
  const dotBody = ruleBody('.tab-state.warn::after', css);
  ok(/\.tab-state\.warn::after\s*\{/.test(css), '★ .tab-state.warn 用 ::after 画状态点');
  ok(/width:\s*8px/.test(dotBody) && /height:\s*8px/.test(dotBody), '★ 状态点 8×8px（业界标准 8–10px）');
  ok(/border-radius:\s*50%/.test(dotBody), '实心圆点（border-radius 50%）');
  ok(/background:\s*currentColor/.test(dotBody), '颜色继承 currentColor = --warn-text');
  ok(/\.tab-state\.warn\s*\{[\s\S]{0,60}color:\s*var\(--warn-text\)/.test(css), 'warn 容器走 --warn-text 语义色');
  ok(/\.tab-state\.warn\s*>\s*svg\s*\{\s*[\s\S]{0,40}display:\s*none/.test(css), '★ 隐藏过小的 dot svg（约 2px）');
}

section('2. 溢出列表同源放大（举一反三）');
{
  ok(/\.tabbar-list-pick \.tab-state\s*\{/.test(css), '溢出列表 .tabbar-list-pick .tab-state 锚点保留');
  ok(/class="tab-state"/.test(bar) && (bar.match(/class="tab-state"/g) || []).length >= 2, '主列表与溢出列表共用 .tab-state 容器类（放大一并生效）');
}

section('3. 图标库与 TabBar 模板未动（契约稳定）');
{
  ok(/dot:\s*\{/.test(icons) && /cx:\s*'12'/.test(icons) && /r:\s*'1'/.test(icons), '图标库 dot 定义未改（全局语义稳定）');
  ok(/dot: \['lucide', 'dot'\]/.test(read('scripts/gen-icons.mjs')), 'gen-icons 清单 dot 未改');
  ok(/<Icon :name="stateOf\(tab\) === 'unsaved' \? 'dot' : 'check'" :size="12" :stroke="2" \/>/.test(bar), 'TabBar 模板 Icon 写法未改（beta520/523 断言稳定）');
}

section('4. 无障碍：颜色非唯一信号');
{
  ok(/:title="stateLabel\(tab\)"/.test(bar) && /:aria-label="stateLabel\(tab\)"/.test(bar), '状态点保留 title/aria-label 文字线索（不靠颜色单独传达）');
}

section('5. 台账 / 契约注册 / 文档');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/537:\s*'hy4flash-free'/.test(ledger) && /const R537 = \[/.test(ledger) && /\.\.\.R537\b/.test(ledger), '台账登记 537 型号 / R537 段 / 并入 LEDGER');
  ok(/beta537-unsaved-dot-size\.test\.mjs/.test(read('scripts/run-tests.mjs')), '本契约已注册进 run-tests.mjs');
  ok(existsSync(path.join(ROOT, 'docs/规格-CloseBook.537-未保存状态点放大.md')), '规格文档存在');
  ok(existsSync(path.join(ROOT, '验收清单-CloseBook.537-未保存状态点放大.md')), '验收清单存在');
}

done();
