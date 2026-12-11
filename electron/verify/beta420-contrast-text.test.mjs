/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.420 · 新建契约：P1 对比度修复 —— dark text-3 提亮 + light 弱底语义字色暗化（保留 warn 本色）。
 *
 * Beta.420 契约（视觉审美全修·轮次 2 / P1）：
 *   A. dark --text-3 从 #6b7383 提亮到 #8b94a6：on surface / surface-2 / surface-3 全 ≥4.5（正文口径）。
 *   B. light 弱底语义字色暗化：新增 --ok-text/--warn-text/--danger-text/--info-text，
 *      各自在对应弱底上 ≥4.5；徽标 color 走 var(--*-text, var(--c-*)) fallback，
 *      深色主题不定义 *-text → 自动回退本色（字色本就够亮）。
 *   C. warn 本色 #ff9500 不动（用户拍板保留的已知限制），只加暗化文字色。
 *   D. 森林/拿铁/碧水的 c-* 本色已达标，不引入 *-text（避免无谓变量）。
 */
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';
import { stripCmt } from './_attribution.mjs';
import { hexToRgb, contrast, themeBlock, cssHex } from './_color.mjs';

const { ok, section, done } = createHarness();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const src = (p) => stripCmt(read(p));
const cr = (a, b) => contrast(hexToRgb(a), hexToRgb(b));

(async () => {
  section('1. dark --text-3 提亮（正文对比度）');
  {
    const themes = src('src/styles/themes.css');
    const dark = themeBlock(themes, 'dark');
    const t3 = cssHex(dark, 'text-3');
    ok(!!t3, 'dark 定义 --text-3');
    ok(t3 !== '#6b7383', `★ dark --text-3 已提亮（当前 ${t3}）`);
    for (const surface of ['surface', 'surface-2', 'surface-3']) {
      const bg = cssHex(dark, surface);
      const r = cr(t3, bg);
      ok(r >= 4.5, `★ dark text-3 on ${surface} ≥ 4.5（实测 ${r.toFixed(2)}）`);
    }
  }

  section('2. light 弱底语义字色暗化（新增 *-text）');
  {
    const themes = src('src/styles/themes.css');
    /* light 的变量分散在两个块：*-text 在 :root,[data-theme='light'] 共用块，
     * c-*-weak 弱底在 :is([data-theme='light']) 专用块。分别切块取值，
     * 避免正则取全文首个 --c-green-weak 误中 dark 的深色值。夹具修正，不动断言口径。 */
    const rootStart = themes.indexOf(':root,');
    const rootEnd = themes.indexOf("[data-theme='dark']", rootStart);
    const rootLightBlock = themes.slice(rootStart, rootEnd > 0 ? rootEnd : undefined);
    const isStart = themes.indexOf(":is([data-theme='light'])");
    const isEnd = themes.indexOf('}', isStart);
    const isLightBlock = themes.slice(isStart, isEnd > 0 ? isEnd : undefined);
    const all = themes;
    const rv = (key) => new RegExp(`--${key}:\\s*(#[0-9a-fA-F]{6})`).exec(rootLightBlock)?.[1];
    const lv = (key) => new RegExp(`--${key}:\\s*(#[0-9a-fA-F]{6})`).exec(isLightBlock)?.[1] || rv(key);
    for (const key of ['ok-text', 'warn-text', 'danger-text', 'info-text']) {
      const m = new RegExp(`--${key}:\\s*(#[0-9a-fA-F]{6})`).exec(all);
      ok(!!m, `★ 定义 --${key} 暗化字色`);
    }
    /* 现算：各 *-text 在对应弱底上 ≥4.5（弱底取 light 共用块的值） */
    const pairs = [
      ['ok-text', 'c-green-weak'],
      ['warn-text', 'c-orange-weak'],
      ['danger-text', 'danger-weak'],
      ['info-text', 'c-teal-weak']
    ];
    for (const [fg, bg] of pairs) {
      const f = lv(fg);
      const b = lv(bg);
      ok(f && b && cr(f, b) >= 4.5, `★ --${fg} on --${bg} ≥ 4.5（实测 ${f && b ? cr(f, b).toFixed(2) : '缺值'}）`);
    }

    /* 徽标 color 走 fallback：深色主题未定义 *-text → 回退 c-* 本色 */
    const base = src('src/styles/base.css');
    for (const [cls, vk, fallback] of [
      ['ok', 'ok-text', 'c-green'],
      ['warn', 'warn-text', 'c-orange'],
      ['info', 'info-text', 'c-teal'],
      ['danger', 'danger-text', 'danger']
    ]) {
      const re = new RegExp(`\\.badge\\.${cls}\\s*\\{[^}]*color:\\s*var\\(--${vk},\\s*var\\(--${fallback}\\)\\)`);
      ok(re.test(base), `★ .badge.${cls} 字色走 var(--${vk}, var(--${fallback})) fallback`);
    }
  }

  section('3. warn 本色保留（用户拍板）');
  {
    const all = src('src/styles/themes.css');
    ok(/--warn:\s*#ff9500/.test(all), '★ light --warn 本色仍是 #ff9500（未改）');
  }

  section('4. 深色主题不引入 *-text（自动回退本色）');
  {
    const themes = src('src/styles/themes.css');
    for (const t of ['dark', 'cs16', 'halflife', 'dusk']) {
      const blk = themeBlock(themes, t);
      ok(!/--(ok|warn|danger|info)-text:/.test(blk), `★ ${t} 未定义 *-text（回退 c-* 本色，字色本就够亮）`);
    }
  }

  done();
})();
