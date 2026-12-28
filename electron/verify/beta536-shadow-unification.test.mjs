/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.536 · 契约：统一所有阴影，向浅阴影对齐
 *   概念对齐（联网）：阴影是层级语言非装饰、全产品单一光源、参数是 z 高度单调函数、必须 token 化；
 *     浅阴影 = 低透明(5–15%)+小偏移+小模糊+双层叠加；深底靠表面色/边框表达层级、阴影退为极淡。
 *   §1 8 套彩色主题阴影值统一为浅阴影范式  §2 wire 保持无影  §3 硬编码投影清零  §4 描边环/语义辉光保留  §5 台账/注册/文档 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = f => readFileSync(path.join(ROOT, f), 'utf8');
const strip = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const { ok, section, done } = createHarness();

const themes = strip(read('src/styles/themes.css'));

/* 解析每个 [data-theme='x'] 块内的 --shadow / --shadow-lg 值 */
function themeShadows() {
  const out = {};
  const re = /\[data-theme='([^']+)'\]\s*\{([\s\S]*?)\n\}/g;
  let m;
  while ((m = re.exec(themes))) {
    const name = m[1];
    const body = m[2];
    const s = /--shadow:\s*([^;]+);/.exec(body);
    const lg = /--shadow-lg:\s*([^;]+);/.exec(body);
    if (s || lg) out[name] = { shadow: s && s[1].trim(), lg: lg && lg[1].trim() };
  }
  return out;
}

const SHALLOW = '0 1px 3px rgba(16, 24, 40, 0.07), 0 1px 2px rgba(16, 24, 40, 0.04)';
const SHALLOW_LG = '0 10px 32px rgba(16, 24, 40, 0.14)';

section('1. 8 套彩色主题阴影值统一为浅阴影范式');
{
  const ts = themeShadows();
  const colorThemes = ['light', 'dark', 'cs16', 'forest', 'latte', 'aqua', 'halflife', 'dusk'];
  for (const t of colorThemes) {
    ok(!!ts[t] && ts[t].shadow === SHALLOW, `★ ${t} --shadow = 双层浅阴影`);
    ok(!!ts[t] && ts[t].lg === SHALLOW_LG, `★ ${t} --shadow-lg = 浅阴影`);
  }
  const distinctShadow = new Set(colorThemes.map(t => ts[t] && ts[t].shadow));
  const distinctLg = new Set(colorThemes.map(t => ts[t] && ts[t].lg));
  ok(distinctShadow.size === 1 && distinctLg.size === 1, '★ 8 套彩色主题阴影值完全一致（单一来源）');
  ok(!/rgba\(0, 0, 0, 0\.(35|4|45|5|55)\)/.test(themes), '★ 主题阴影无浓黑单层残留（0.35–0.55 已清零）');
}

section('2. wire 线框主题保持无影（刻意取舍，不靠阴影表达层级）');
{
  const ts = themeShadows();
  ok(ts.wire && ts.wire.shadow === 'none' && ts.wire.lg === 'none', 'wire 主题 --shadow/--shadow-lg = none');
}

section('3. 硬编码投影清零（改用 var(--shadow)/var(--shadow-lg)）');
{
  const targets = {
    'src/components/BackToTop.vue': 'var(--shadow)',
    'src/components/FloatShell.vue': 'var(--shadow-lg)',
    'src/styles/components.css': 'var(--shadow)',
    'src/components/SharePanel.vue': 'var(--shadow-lg)',
    'src/App.vue': 'var(--shadow)'
  };
  for (const [f, token] of Object.entries(targets)) {
    const code = strip(read(f));
    ok(code.includes('box-shadow: ' + token), `★ ${f} 投影改用 ${token}`);
  }
  /* 投影类残留：rgba(0,0,0,0.x) 形式的 box-shadow（排除描边 0 0 0 / inset / 语义辉光 color-mix） */
  const allCss = ['src/App.vue', 'src/components/BackToTop.vue', 'src/components/FloatShell.vue', 'src/components/SharePanel.vue', 'src/styles/components.css']
    .map(read).join('\n');
  const depthResidue = allCss.match(/box-shadow:\s*-?\d+px\s+\d+px\s+\d+px\s+rgba\(0,\s*0,\s*0,\s*0\.\d+\)/g) || [];
  ok(depthResidue.length === 0, `★ 目标文件无 rgba 浓投影残留（残留 ${depthResidue.length} 处）`);
}

section('4. 描边环 / 焦点环 / 语义辉光保留（不是层级投影）');
{
  ok(/box-shadow:\s*0 0 0 2px var\(--accent\)/.test(read('src/styles/tabs.css')), '焦点/选中描边环保留（线不是影）');
  ok(/box-shadow:\s*inset 0 0 0 1px var\(--border\)/.test(read('src/components/settings/StorageUsage.vue')), 'inset 内描边保留');
  ok(/box-shadow:\s*0 8px 24px color-mix\(in srgb, var\(--danger\)/.test(read('src/App.vue')), 'danger 语义辉光保留（告警语义，非层级）');
  ok(/box-shadow:\s*0 4px 12px color-mix\(in srgb, var\(--danger\)/.test(read('src/styles/animations.css')), 'animations danger 辉光保留');
}

section('5. 台账 / 契约注册 / 文档');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/536:\s*'hy4flash-free'/.test(ledger) && /const R536 = \[/.test(ledger) && /\.\.\.R536\b/.test(ledger), '台账登记 536 型号 / R536 段 / 并入 LEDGER');
  ok(/beta536-shadow-unification\.test\.mjs/.test(read('scripts/run-tests.mjs')), '本契约已注册进 run-tests.mjs');
  ok(existsSync(path.join(ROOT, 'docs/规格-CloseBook.536-阴影统一向浅对齐.md')), '规格文档存在');
  ok(existsSync(path.join(ROOT, '验收清单-CloseBook.536-阴影统一向浅对齐.md')), '验收清单存在');
}

done();
