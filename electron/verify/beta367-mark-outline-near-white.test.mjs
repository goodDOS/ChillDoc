/**
 * Beta.367 契约（Beta.369 修订）：forest / latte / aqua 三套新浅色主题底色接近白色
 *
 * 【这份文件的历史，如实记录】
 *   Beta.367 原本还锁一件「.mark 补 1px accent 内描边」，起因是 Beta.366 的 accent 弱底
 *   在卡片上近乎隐形（块 vs 底仅 1.12–1.50）。此后方向连续两次变更：
 *     · Beta.368：回归实心 --mark-bg（业内高亮语义），删描边；
 *     · Beta.369：用户要求反相 —— 高亮色 = 反相(背景)，文字色 = 反相(高亮色)。
 *   高亮那部分已由 `beta369-mark-inverse-color.test.mjs` 全量接管（含九套主题的字/底
 *   对比度与 CIE ΔE 可见性）。本文件因此**收缩回报纸级的原始意图**：
 *   「三套新浅色主题的底色要像商务明亮那样接近白色，且边界色 / 强调色 / 文字色不被顺手改坏」。
 *   同一件事不在两处锁 —— 三度改向的教训就是两处断言互相追赶。
 *
 * 【这一场锁什么】
 *   ① forest / latte / aqua 的 --bg 接近白色（亮度 ≥ 0.90 且 --bg↔--surface ≤ 1.12）；
 *   ② 三套的 --surface 为纯白，四级表面依次加深（学商务明亮）；
 *   ③ 边界色 --border / --border-strong 未被顺手改掉（上一轮刚按对比度修过）；
 *   ④ 强调色 / 文字色 / --accent-weak 未被顺带改掉（后者仍服务 ::selection 与 hover）；
 *   ⑤ 底色提亮后，text / text-2 / text-3 在 surface 上仍达 AA 4.5。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';
import { hexToRgb, cssHex, contrast, luminance, themeBlock } from './_color.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = rel => readFileSync(path.join(root, rel), 'utf8');

const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const themes = strip(read('src/styles/themes.css'));

section('1. 三套新浅色主题：底色接近白色');

{
  for (const t of ['forest', 'latte', 'aqua']) {
    const b = themeBlock(themes, t);
    const bg = cssHex(b, 'bg');
    const surf = cssHex(b, 'surface');
    const s2 = cssHex(b, 'surface-2');
    const s3 = cssHex(b, 'surface-3');
    ok(!!(bg && surf && s2 && s3), `★ ${t}：bg / surface / surface-2 / surface-3 均取到`);
    if (!(bg && surf && s2 && s3)) continue;

    const bgLum = luminance(hexToRgb(bg));
    ok(bgLum >= 0.9, `★ ${t}：--bg 亮度 ${bgLum.toFixed(3)} ≥ 0.90（接近白色）`);

    const bgVsSurf = contrast(hexToRgb(bg), hexToRgb(surf));
    ok(bgVsSurf <= 1.12, `★ ${t}：--bg ↔ --surface = ${bgVsSurf.toFixed(3)} ≤ 1.12（与 light 同级）`);

    ok(surf.toLowerCase() === '#ffffff', `★ ${t}：--surface 为纯白（学商务明亮）`);

    const l1 = luminance(hexToRgb(surf));
    const l2 = luminance(hexToRgb(s2));
    const l3 = luminance(hexToRgb(s3));
    ok(l1 > l2 && l2 > l3, `★ ${t}：四级表面依次加深（${l1.toFixed(3)} > ${l2.toFixed(3)} > ${l3.toFixed(3)}）`);
  }
}

section('2. 边界色未被顺手改掉（上一轮按对比度修过）');

{
  const expect = {
    forest: { border: '#82a26b', strong: '#788f64' },
    latte: { border: '#b0926b', strong: '#a0825e' },
    aqua: { border: '#66a69d', strong: '#58948d' }
  };
  for (const [t, v] of Object.entries(expect)) {
    const b = themeBlock(themes, t);
    ok(cssHex(b, 'border') === v.border, `（依据）${t} --border 仍为 ${v.border}`);
    ok(cssHex(b, 'border-strong') === v.strong, `（依据）${t} --border-strong 仍为 ${v.strong}`);
  }
}

section('3. 强调色 / 文字色 / 弱底未被顺带改掉');

{
  const expect = {
    forest: { accent: '#38674a', text: '#22301f', weak: '#d9e7cf' },
    latte: { accent: '#7c5235', text: '#3a2e24', weak: '#efe0cf' },
    aqua: { accent: '#286d67', text: '#1d3b3a', weak: '#d3ece8' }
  };
  for (const [t, v] of Object.entries(expect)) {
    const b = themeBlock(themes, t);
    ok(cssHex(b, 'accent') === v.accent, `（依据）${t} --accent 仍为 ${v.accent}`);
    ok(cssHex(b, 'text') === v.text, `（依据）${t} --text 仍为 ${v.text}`);
    /* --accent-weak 不再用于高亮（Beta.369 改反相），但仍被 ::selection / hover 态使用，
     * 故仍须守住它没被顺手改掉 —— 否则选中态会跟着变。 */
    ok(cssHex(b, 'accent-weak') === v.weak, `（依据）${t} --accent-weak 仍为 ${v.weak}（仍服务 ::selection / hover）`);
  }
}

section('4. 底色提亮后，文字在 surface 上仍达 AA');

{
  for (const t of ['forest', 'latte', 'aqua']) {
    const b = themeBlock(themes, t);
    const surf = hexToRgb(cssHex(b, 'surface'));
    for (const k of ['text', 'text-2', 'text-3']) {
      const fg = cssHex(b, k);
      ok(!!fg, `★ ${t}：${k} 取到`);
      if (!fg) continue;
      const r = contrast(hexToRgb(fg), surf);
      ok(r >= 4.5, `★ ${t}：${k} / surface = ${r.toFixed(2)} ≥ 4.5`);
    }
  }
}

section('5. 高亮可见性已移交 beta369（本文件不重复）');

{
  const t369 = read('electron/verify/beta369-mark-inverse-color.test.mjs');
  ok(/deltaE/.test(t369), '（依据）beta369 用 CIE ΔE 锁「高亮块 vs 卡片底」，替代了 Beta.367 的描边方案');
  ok(!/box-shadow/.test(strip(read('src/styles/base.css')).match(/(^|\n)\.mark\s*\{[^}]*\}/)?.[0] || ''), '（依据）.mark 已无描边，本文件不再为描边背书');
}

done();
