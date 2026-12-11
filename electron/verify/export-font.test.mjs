/**
 * 字体栈一致性契约（Beta.337 新增）。
 *
 * 【为什么要有这一场】
 *   「全站字体只有一个来源」是项目一直挂在嘴上的原则，但 Beta.337 之前它只对**界面**成立：
 *   `src/styles/themes.css` 的 `--font-ui` 是界面唯一来源，而
 *   `electron/services/export-text.js` 的导出模板里**另写了一份**字体栈字面量。
 *
 *   两份真相的直接后果（不是理论问题，是已经发生的）：
 *   · 界面栈有 emoji 专用字族（'Segoe UI Emoji' 排在 'Segoe UI' 之前），导出那份没有
 *     → 同一个标题，界面上 emoji 是彩色、导出的 HTML 里可能是黑白；
 *   · 界面栈是唯一补了阿拉伯语兜底的地方（程序支持 ar），导出那份没有
 *     → 阿拉伯语文档导出后在 Linux 上掉到 serif。
 *   · 更要命的是：以后谁改界面字体（比如换掉 'Helvetica Neue'），导出这份不会跟着变，
 *     而且没人会注意到 —— 导出是低频操作，漂移可以潜藏很久。
 *
 * 【为什么不在运行时读 CSS】
 *   主进程 require 一个 .css 文件需要打包期处理（asar 内路径、vite 内联），
 *   为一件「静态常量对齐」的事引入构建耦合不划算。所以：常量留在 appinfo.js，
 *   一致性**由本测试守**。漂移 → 报红 → 改的人立刻知道要同步。
 *
 * 【本条测试锁什么】
 *   1. themes.css 的 --font-ui 与 appinfo.js 的 EXPORT_FONT_STACK 字族列表逐项对齐
 *      （允许导出栈**少** emoji 专用字族，见 appinfo.js 注释；不允许少阿拉伯兜底、不允许顺序不同）；
 *   2. 两处都不得回退到 serif（界面与导出都必须是无衬线）；
 *   3. export-text.js 不得再出现写死的 font-family 字面量（必须引用常量）；
 *   4. 界面的 --font-ui 必须含阿拉伯语兜底（程序支持 ar）；
 *   5. --font-ui 与 --font-mono 都必须定义在 :root 而非某个主题块里
 *      （否则登录门禁页在 JS 跑起来之前拿不到变量，会闪一下 Times 衬线）。
 *
 * 运行：node electron/verify/export-font.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();

const read = rel => readFileSync(path.join(root, rel), 'utf8');

/** 从 font-family 的值里抽出字族名列表（去引号、去空白、丢掉 generic family 前的修饰） */
function families(cssValue) {
  return cssValue
    .split(',')
    .map(s => s.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean);
}

section('1. 界面字体栈：唯一定义在 :root');

const themes = read('src/styles/themes.css');

/* 抓 --font-ui 的整段值（可能跨行） */
const uiMatch = themes.match(/--font-ui:\s*([\s\S]*?);/);
ok(uiMatch, '★ themes.css 定义了 --font-ui');
const uiFamilies = uiMatch ? families(uiMatch[1].replace(/\s+/g, ' ').trim()) : [];

const monoMatch = themes.match(/--font-mono:\s*([\s\S]*?);/);
ok(monoMatch, '★ themes.css 定义了 --font-mono');

/* --font-ui / --font-mono 必须在 :root 块内：themes.css 有多个 :root 块（z-index 刻度、
 * 遮罩动画、字体、字号…各占一块），所以要判**任意**一个 :root 块含该声明，
 * 而不是只取第一块。写成「任意 :root 块」而不是「某个具体行号」，
 * 是因为拆块/合块属于正常重构，不该被测试拦。
 * 若把它们写进 [data-theme='light'] 之类的主题块，登录门禁页（此时还没有 data-theme）
 * 就拿不到变量，font-family 整条声明失效 → 首帧回落 Times 衬线。 */
const rootBlocks = [...themes.matchAll(/:root[^{]*\{([\s\S]*?)\n\}/g)].map(m => m[1]);
ok(rootBlocks.length > 0, 'themes.css 存在 :root 块');
const inRoot = decl => rootBlocks.some(b => new RegExp(decl + ':').test(b));
ok(inRoot('--font-ui'), '★ --font-ui 定义在 :root（首帧即可用，不会闪衬线）');
ok(inRoot('--font-mono'), '★ --font-mono 定义在 :root（同上）');

section('2. 界面字体栈的硬性要求');

ok(
  uiFamilies[uiFamilies.length - 1] === 'sans-serif',
  '★ 界面栈以 sans-serif 收尾（不得回落 serif）'
);
ok(!uiFamilies.includes('serif'), '界面栈不含 serif');

/* emoji 字族必须排在 'Segoe UI' 之前：
 * Windows 的 'Segoe UI' 自带少量单色 emoji 字形，排在前面会让「有的 emoji 彩色、有的黑白线框」。 */
const iEmoji = uiFamilies.findIndex(f => /Color Emoji|Segoe UI Emoji/i.test(f));
const iSegoe = uiFamilies.indexOf('Segoe UI');
ok(iEmoji >= 0, '界面栈含 emoji 专用字族');
ok(iEmoji >= 0 && iSegoe >= 0 && iEmoji < iSegoe, '★ emoji 字族排在 Segoe UI 之前（否则 emoji 单色/彩色混杂）');

/* 阿拉伯语兜底：程序支持 ar（RTL_LANGS 含 ar），字体栈必须显式给出阿拉伯字族，
 * 不能指望「Segoe UI 恰好能覆盖」——那是 Windows 特有的运气，Linux 上会掉到 serif。 */
const ARABIC = ['Noto Naskh Arabic', 'Geeza Pro', 'Tahoma'];
const hasArabic = ARABIC.some(f => uiFamilies.includes(f));
ok(hasArabic, '★ 界面栈含阿拉伯语兜底字族（程序支持 ar）');
for (const f of ARABIC) {
  ok(uiFamilies.includes(f), `阿拉伯兜底含 ${f}`);
}

section('3. 导出字体栈与界面栈对齐');

const appinfo = read('electron/services/appinfo.js');
const expMatch = appinfo.match(/EXPORT_FONT_STACK\s*=\s*([\s\S]*?);\n/);
ok(expMatch, '★ appinfo.js 导出 EXPORT_FONT_STACK');
const expFamilies = expMatch ? families(expMatch[1].trim()) : [];

ok(
  expFamilies[expFamilies.length - 1] === 'sans-serif',
  '★ 导出栈同样以 sans-serif 收尾（导出的 HTML 也不能是衬线）'
);

/* 允许导出栈省略 emoji 专用字族（理由见 appinfo.js 注释），
 * 其余字族必须与界面栈**同序同名** —— 用「过滤掉 emoji 后的界面栈」逐项比对。 */
const uiNoEmoji = uiFamilies.filter(f => !/Color Emoji|Segoe UI Emoji/i.test(f));
const sameOrder = uiNoEmoji.length === expFamilies.length && uiNoEmoji.every((f, i) => f === expFamilies[i]);
ok(
  sameOrder,
  '★ 导出栈与界面栈同序同名（允许仅省略 emoji 专用字族）' +
    (sameOrder ? '' : `\n      界面(去 emoji): ${uiNoEmoji.join(' | ')}\n      导出:           ${expFamilies.join(' | ')}`)
);

for (const f of ARABIC) {
  ok(expFamilies.includes(f), `导出栈同样含阿拉伯兜底 ${f}`);
}

section('4. 导出模板不得再写死字族');

const exportSrc = read('electron/services/export-text.js');
ok(/EXPORT_FONT_STACK/.test(exportSrc), '★ export-text.js 引用统一常量');

/* 逐行找 font-family，不允许出现「不含 ${…} 插值的字面量」 */
const hardLines = exportSrc
  .split('\n')
  .map((l, i) => ({ l: l.trim(), n: i + 1 }))
  .filter(({ l }) => /font-family:/.test(l) && !/\$\{/.test(l));
ok(
  hardLines.length === 0,
  '★ 导出模板里没有写死的 font-family' +
    (hardLines.length ? ' → ' + hardLines.map(h => `L${h.n}: ${h.l}`).join(' | ') : '')
);

/* 覆盖到实际模板行：断言 body 规则用的是插值而非字面量 */
ok(
  /body\s*\{\s*font-family:\s*\$\{EXPORT_FONT_STACK\}/.test(exportSrc),
  '★ 导出 HTML 的 body 规则走 EXPORT_FONT_STACK 插值'
);

section('5. 组件层不得各写一套字族');

/* 与 storage-usage 测试同口径：组件里 font-family 只许 var(--font-ui|--font-mono)。
 * 放在这里再守一遍，是因为本条测试的主题就是「字体只有一处真相」。 */
const { readdirSync, statSync } = await import('node:fs');
function walkVue(dir, out = []) {
  for (const e of readdirSync(dir)) {
    const p = path.join(dir, e);
    if (statSync(p).isDirectory()) walkVue(p, out);
    else if (e.endsWith('.vue')) out.push(p);
  }
  return out;
}
const offenders = [];
for (const f of walkVue(path.join(root, 'src'))) {
  for (const [i, line] of readFileSync(f, 'utf8').split('\n').entries()) {
    if (/font-family:/.test(line) && !/font-family:\s*var\(--font-/.test(line)) {
      offenders.push(`${path.relative(root, f)}:${i + 1}`);
    }
  }
}
ok(
  offenders.length === 0,
  '★ 所有 .vue 的 font-family 都走 var(--font-*)' + (offenders.length ? ' → ' + offenders.join(' | ') : '')
);

done();
