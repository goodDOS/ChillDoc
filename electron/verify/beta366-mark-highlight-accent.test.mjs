/**
 * Beta.366 契约（Beta.369 修订）：搜索命中高亮必须「看得清」，且与页内查找同源
 *
 * 【改向历程，如实记录 —— 这份文件现在是「高亮可读性门」而不是「某个色值门」】
 *   · Beta.366 初版：`.mark` 改 --accent-weak 弱底 + --text 字（避免黄底撞蓝色 accent 编号）。
 *   · Beta.367 修订：补 1px accent 内描边救可见性（弱底叠 surface 只有 1.12–1.50）。
 *   · Beta.368 修订：回归实心 --mark-bg + --mark-text（业内搜索高亮语义）。
 *   · Beta.369 修订：用户要求「高亮色 = 背景反相色，文字色 = 高亮色的反相色」，
 *     色值改由 :root 的派生变量 `rgb(from var(--surface) calc(255 - r) …)` 计算。
 *   · Beta.372 演进：用户要求「高亮色相也要反」，反相源改为带色相的 --accent，
 *     即 `rgb(from var(--accent) calc(255 - r) …)`（逐通道 255-c = 色相 +180°）。
 *     变量/落地规则的唯一守护者是 beta369 + beta372 契约；本文件仍只锁「可读性门」。
 *
 * 【为什么不在这份里继续锁具体色值/变量】
 *   反相语义、四枚变量、九套主题的字/底对比度与 ΔE，已由
 *   `beta369-mark-inverse-color.test.mjs` 全量锁定。同一件事在两处锁 = 两处一起漂移，
 *   正是 no-duplicate-code 规矩要拦的形态（Beta.366/367 已经互相改过三次）。
 *   故本文件收缩为它真正独有的意图：
 *     ① .mark 必须是「实心色块」（有底色、非透明、无描边兜底）；
 *     ② .mark / .pf-hit / .fo-hit 三者的透明策略各归其位（正文实心、覆盖层半透明）；
 *     ③ 裸 <mark> 的 color:inherit 不得被顺手删（编辑器文字改色依赖）；
 *     ④ 主题层不得出现会压过 .mark 的第二套高亮色（Beta.368 踩过的特异性坑）。
 *       —— 这条保留在 beta369 第 5 节，此处只做交叉引用，不重复断言。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = rel => readFileSync(path.join(root, rel), 'utf8');

const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('src/styles/base.css'));
const block = sel => (css.match(new RegExp(`(^|\\n)\\s*${sel.replace('.', '\\.')}\\s*\\{([^}]*)\\}`)) || ['', ''])[2];

section('1. .mark 是实心色块（不是描边、不是透明）');

{
  const mark = block('.mark');
  ok(mark !== '', '（依据）找到 .mark 规则');
  ok(/background:\s*var\(--mark-bg\)/.test(mark), '★ .mark 有实心底色（--mark-bg）');
  ok(/color:\s*var\(--mark-text\)/.test(mark), '★ .mark 有专属文字色（--mark-text），不靠继承混同正文');
  ok(!/transparent/.test(mark), '★ .mark 底色不得透明（搜索命中要「一块」而不是「一层纱」）');
  ok(!/box-shadow/.test(mark), '★ .mark 不得靠描边兜底（描边=用框冒充色块，Beta.367 已推翻）');
  ok(
    !/\bborder(?:-(?:top|right|bottom|left|width|style|color))?\s*:/.test(mark),
    '★ .mark 不用 border（inline 盒会被撑高 2px，相邻命中的行距会参差）'
  );
}

section('2. 三处高亮的透明策略各归其位');

{
  const pf = block('.pf-hit');
  const fo = block('.fo-hit');
  ok(/background:\s*var\(--mark-find-bg\)/.test(pf), '★ .pf-hit（正文查找）实心底色 —— 它包的是真实文本，不怕遮字');
  ok(!/transparent/.test(pf), '★ .pf-hit 不透明（正文查找与搜索命中同强度）');
  ok(/color-mix\(in srgb,\s*var\(--mark-find-bg\)\s+\d+%,\s*transparent\)/.test(fo), '★ .fo-hit 必须半透明');
  ok(
    /color:\s*transparent/.test(fo),
    '★ .fo-hit 文字 transparent（它只画底色，字由下面的 <input> 自己渲染；实心会盖住用户正在输入的字）'
  );
  ok(/mark\s*\{\s*color:\s*inherit/.test(css), '★ 裸 <mark> 的 color:inherit 仍在（编辑器文字改色依赖，Beta.336）');
}

section('3. 交叉引用：反相语义由 beta369 唯一守护');

{
  const t369 = read('electron/verify/beta369-mark-inverse-color.test.mjs');
  ok(t369.length > 0, '（依据）beta369-mark-inverse-color.test.mjs 存在（反相语义的唯一守护者）');
  ok(
    /反相/.test(t369) && /deltaE|ΔE/.test(t369),
    '（依据）beta369 同时覆盖「反相取值」与「ΔE 可见性」，本文件不再重复这两件事'
  );
  const runTests = read('scripts/run-tests.mjs');
  ok(/beta369-mark-inverse-color\.test\.mjs/.test(runTests), '★ beta369 已注册进测试编排');
}

done();
