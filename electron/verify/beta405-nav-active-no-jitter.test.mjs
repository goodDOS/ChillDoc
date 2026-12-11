/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · wire 主题导航 active 用 outline 替代 border，消除更多卡片弹出时的图标抖动
 *
 * 【用户报障】「更多卡片弹出时，自定义导航的图标会抖动」。
 *
 * 【根因（无头 Chromium 实测坐实）】
 *   Sidebar「更多」按钮 moreOpen 时切 .active（:class="{active:moreOpen}"）。
 *   light 等主题 .active 只改 background/color/font-weight，flex 下图标 0 位移；
 *   但 wire 主题 `[data-theme='wire'] .nav-item.active` 用 `border:1px solid var(--text)`，
 *   非 active 时 .nav-item 是 `border:none` —— 切换瞬间多出 1px 边框，内容被挤：
 *     实测 light 位移 0 / 高度差 0；wire 图标+文字各位移 1px、高度 +2px。
 *   这就是「弹出更多 → 图标抖一下」的根因，违反「主题只改色不改结构」硬规矩。
 *
 * 【正解】wire 的 active 墨框改用 outline（outline 不占布局空间，不引起位移），
 *   并给 .nav-item 预留 outline-offset 让它仍贴边可见。举一反三排查：全项目仅此一处。
 *
 * 【守护意图】谁把 wire active 改回 border（或给其它主题 active 加尺寸类属性）→ 报红。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (css, sel) => {
  const m = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([\\s\\S]*?)\\}').exec(css);
  return m ? m[1] : '';
};

const base = stripComments(read('src/styles/base.css'));
const themes = stripComments(read('src/styles/themes.css'));
const all = base + '\n' + themes;

section('1. 根因根除：wire active 不再用 border 改尺寸');
const wireActive = rule(base, "[data-theme='wire'] .nav-item.active");
ok(wireActive !== '', '取到 wire 的 .nav-item.active 规则');
ok(!/border\s*:/.test(wireActive), '★ wire active 不再用 border（1px 边框挤动图标，是抖动的根因）');
ok(/outline\s*:/.test(wireActive), '★ wire active 改用 outline（不占布局空间，不引起位移）');

section('2. 举一反三：所有主题/全局的 .active 都不得用 border/padding/尺寸类属性改结构');
const activeBlocks = [...all.matchAll(/(?:\.nav-item\.active|\[data-theme='[^']+'\]\s+\.nav-item\.active)\s*\{([\s\S]*?)\}/g)];
ok(activeBlocks.length >= 1, `扫到 ${activeBlocks.length} 处 .nav-item.active 规则`);
const layoutProps = /(?<!outline-)(?<!background-)border\s*:|padding\s*:|margin\s*:|(^|[;\s])width\s*:|(^|[;\s])height\s*:/;
const offenders = activeBlocks.filter((m) => layoutProps.test(m[1])).length;
ok(offenders === 0, `★ 无任何 .nav-item.active 用 border/padding/margin/width/height 改尺寸（实得 ${offenders} 处违规）`);

section('3. 视觉等价：wire active 仍有墨框（去掉结构位移不等于去掉边框观感）');
ok(/outline:\s*1px solid var\(--text\)/.test(wireActive), 'wire active 仍是 1px 墨框（只是从 border 换成 outline，观感不变）');

done();
