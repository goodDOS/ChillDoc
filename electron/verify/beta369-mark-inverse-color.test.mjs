/**
 * Beta.369 契约：搜索高亮与页内查找改用「背景反相色」
 *   → Beta.372 演进：反相源由 --surface 改为 --accent（「高亮色相也要反」）
 * （先红后绿，需经活性变异验证；规格变更导致过时判据，如实换依据，不是删断言放水）
 *
 * 【用户需求（原文，两次）】
 *   Beta.369：「全局搜索与页内搜索的高亮色应当是背景的反相色，文字色是高亮色的反相色」
 *   Beta.372：「高亮色相也要反」
 *
 * 【规格拍板（AskUserQuestion，不得自行改动）】
 *   Beta.369：
 *     q-0 反相算法 = **逐通道取反 255-c**（业内「反色/反相」通行语义，一直沿用）
 *     q-1 反相基准 = 当前容器底色 --surface
 *     q-2 页内查找 = 正文查找 .pf-hit 反相实心；输入框覆盖层 .fo-hit 保持半透明
 *     q-3 AA 例外   = 低于 4.5 退到 --text 反相
 *   Beta.372（覆盖 Beta.369 的 q-1 / q-3）：
 *     q-0 反相基准改为 **--accent（主题强调色，带色相）**。上一轮反 --surface 得到黑白，
 *         根因是 --surface 九套里多为中性（S=0，无色相可反），不是算法漏了色相。
 *         逐通道 255-c 在 HSL 下精确等于「色相 +180°、饱和度不变、亮度反转」，
 *         反相一个带色相的 --accent，色相自然跟着反 → 主题强调色的互补彩色块。
 *     q-1 文字色 = **保留「= 高亮色的反相色」**（= accent 本色）。用户明知互补色对
 *         对比度仅 1.6~4.4、九套里 8 套低于 AA 4.5，仍明确选此项、**不接受黑白兜底**。
 *         ⇒ 本契约不再锁「≥4.5」与 q-3 例外分支；低对比作为【已知限制·如实记录】，
 *           并被写成活性锁：若有人擅自加黑白兜底，对比度升高反而会让 §3 报红。
 *
 * 【为什么规则要写成「可计算」而不是「抄一组色值」】
 *   反相是 `主题 --accent → 高亮底 → 文字` 的确定性换算，属于**纯函数**，不是设计稿数字。
 *   九套主题、以后新增主题都应当自动得到正确结果，所以：
 *     · CSS 侧用 `rgb(from ... calc(255 - r) ...)` 让变量自己算（现代相对颜色语法）；
 *     · 不动各主题里既有 --accent-weak 等色值（它们还被 ::selection / hover 使用）；
 *     · 契约用同一套换算从 themes.css 现取现算，核验「变量定义 + 计算口径」自洽。
 *   ★ 色相恒等式（色相+180°/饱和不变/亮度互补）与九套逐套色值，由 beta372 契约
 *     专门守护；本文件聚焦「反相语义 + 三处落地 + 可见性 + 主题层不覆盖」。
 *
 * 【这一场锁什么】
 *   ① 四个高亮色变量存在，用相对颜色语法逐通道取反，且以 --accent 为源、无黑白兜底；
 *   ② .mark 实心反相底 + 反相字；.pf-hit 同样实心反相；.fo-hit 仍半透明；
 *   ③ 九套主题逐套现算：文字严格 = 高亮底反相（= accent 本色），低对比如实登记；
 *   ④ 高亮块 vs 卡片底 ΔE ≥ 5（块必须能看见，不能只靠文字对比）；
 *   ⑤ 主题层不得残留任何会覆盖 .mark 的裸 mark 规则（Beta.368 踩过：特异性更高者生效）；
 *   ⑥ 其它 4 处非文本高亮（::selection / hover 态）不被顺带改掉。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';
import { hexToRgb, cssHex, contrast, deltaE, themeBlock } from './_color.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = rel => readFileSync(path.join(root, rel), 'utf8');

const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const baseCss = strip(read('src/styles/base.css'));
const themesCss = strip(read('src/styles/themes.css'));

/** 取单层规则体 */
const rule = (css, sel) => (css.match(new RegExp(`(^|\\n)\\s*${sel}\\s*\\{([^}]*)\\}`)) || ['', ''])[2];

/* ── 反相算法（与 CSS 侧 `255 - r` 同口径；单一来源在 _color.mjs 里没有，此处就地定义并注释） ── */
const inv = rgb => rgb.map(c => 255 - c);
const toHex = rgb => '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
/** 契约里的「期望值」（Beta.372 口径）：高亮底 = 反相(--accent)；字 = 反相(高亮底) = accent 本色。
 *  q-1 用户明确「保留 = 高亮反相色」、不接受黑白兜底，故无例外分支。 */
function expected(b) {
  const surf = hexToRgb(cssHex(b, 'surface'));
  const acc = hexToRgb(cssHex(b, 'accent'));
  const hl = inv(acc);
  const txt = inv(hl); // = acc 本色
  return { surf, acc, hl, hlHex: toHex(hl), txtHex: toHex(txt), ratio: contrast(txt, hl) };
}

const THEMES = ['light', 'dark', 'wire', 'cs16', 'halflife', 'dusk', 'forest', 'latte', 'aqua'];

section('1. 四个高亮色变量：相对颜色语法逐通道取反，基准 = --accent（带色相）');

{
  /* ★ 不能简单取「第一个 :root」：themes.css 里有 11 个 :root 块（字体、预览卡色、
   *   基础变量、滚动条…），高亮变量所在的不是第一个。这里改用「变量名反查其所属
   *   声明块」：先定位 `--mark-bg:` 出现处，再向前找最近的 `{` 与向后找配对的 `}`。
   *   这样无论变量定义搬到哪个块、块顺序如何调整，断言都跟着变量走。 */
  const blockOf = varName => {
    const i = themesCss.indexOf(`--${varName}:`);
    if (i < 0) return '';
    const open = themesCss.lastIndexOf('{', i);
    const close = themesCss.indexOf('}', i);
    if (open < 0 || close < 0) return '';
    return themesCss.slice(open + 1, close);
  };
  const rootRule = blockOf('mark-bg');
  ok(rootRule !== '', '（依据）找到 --mark-bg 所在的声明块');

  for (const v of ['mark-bg', 'mark-text', 'mark-find-bg', 'mark-find-text']) {
    ok(new RegExp(`--${v}\\s*:`).test(themesCss), `★ 定义 --${v}（高亮语义变量，四枚齐备）`);
  }

  /* 反相信道写法：rgb(from <src> calc(255 - r) calc(255 - g) calc(255 - b)) */
  const chan = /calc\(\s*255\s*-\s*r\s*\)\s*calc\(\s*255\s*-\s*g\s*\)\s*calc\(\s*255\s*-\s*b\s*\)/;
  const grab = v => (new RegExp(`--${v}:\\s*([^;]+);`).exec(themesCss) || ['', ''])[1].trim();

  ok(chan.test(grab('mark-bg')) && /--accent/.test(grab('mark-bg')),
    '★ --mark-bg = 反相(--accent)：逐通道 255-c，带色相源（色相反的前提）');
  ok(!/--surface/.test(grab('mark-bg')),
    '★ --mark-bg 不再以中性 --surface 为源（中性色无色相可反，Beta.372 已切换基准）');
  ok(chan.test(grab('mark-text')), '★ --mark-text = 反相(--mark-bg)（文字色是高亮色的反相色）');
  ok(/--mark-bg/.test(grab('mark-text')), '★ --mark-text 以 --mark-bg 为基准，不是再反相一次 accent');
  ok(chan.test(grab('mark-find-bg')) && /--accent/.test(grab('mark-find-bg')), '★ --mark-find-bg 同样是反相(--accent)');
  ok(chan.test(grab('mark-find-text')) && /--mark-find-bg/.test(grab('mark-find-text')), '★ --mark-find-text = 反相(--mark-find-bg)');

  /* ★ q-1 拍板「保留纯反相、不接受黑白兜底」：四枚变量里不得出现任何兜底构件。
     这是活性锁 —— 若有人把 --mark-text 改 light-dark()/color-contrast()/color-mix()，
     即使可读性变好，本断言也会红（改规格必须用户重新拍板）。 */
  const allVars = ['mark-bg', 'mark-text', 'mark-find-bg', 'mark-find-text'].map(grab).join(' | ');
  ok(!/color-mix|color-contrast|light-dark|--text\b|#(?:fff|000|ffffff|000000)\b/i.test(allVars),
    '★ 四枚变量无任何黑白 / --text / color-mix 兜底（q-1：用户接受低对比，不得擅自改）');

  /* 反向锁：不许写成写死的 hex（那样换主题就不会跟着变，反相就名存实亡） */
  const hard = ['mark-bg', 'mark-text', 'mark-find-bg', 'mark-find-text'].filter(v => /#[0-9a-fA-F]{3,8}/.test(grab(v)));
  ok(hard.length === 0, `★ 反向锁：四枚变量都不得写死 hex${hard.length ? ' → 违规：' + hard.join(', ') : ''}`);

  /* 反向锁：任一主题块里都不得再单独写死 --mark-bg / --mark-text，
     否则「主题局部覆盖」会绕过反相（Beta.368 的同选择器覆盖是同一类问题的 CSS 版）。 */
  const perTheme = (themesCss.match(/--mark-(?:bg|text|find-bg|find-text)\s*:/g) || []).length;
  ok(perTheme === 4, `★ 四项只定义一次（:root 派生），主题块不得各自覆盖；实得 ${perTheme} 处`);
}

section('2. 三处高亮的落地规则');

{
  const mark = rule(baseCss, '\\.mark');
  const pf = rule(baseCss, '\\.pf-hit');
  const fo = rule(baseCss, '\\.fo-hit');

  ok(/background:\s*var\(--mark-bg\)/.test(mark), '★ .mark 用反相底色（实心，搜索列表里的真实文本）');
  ok(/color:\s*var\(--mark-text\)/.test(mark), '★ .mark 用反相文字色');
  ok(
    !/--accent-weak|var\(--accent\)|box-shadow/.test(mark),
    '★ .mark 不得残留 accent 弱底 / 强调色 / inset 描边（Beta.366/367 路线已推翻）'
  );

  ok(
    /background:\s*var\(--mark-find-bg\)/.test(pf) && /color:\s*var\(--mark-find-text\)/.test(pf),
    '★ .pf-hit（正文查找）同样用反相底色 + 反相文字色（q-2）'
  );
  ok(
    !/color-mix/.test(pf),
    '★ .pf-hit 不再半透明（正文查找是真文本，实心不遮字；半透明只留给覆盖层）'
  );

  ok(/color-mix\(in srgb,\s*var\(--mark-find-bg\)/.test(fo), '★ .fo-hit 仍半透明（输入框镜像层，实心会盖住控件自己的字）');
  ok(/color:\s*transparent/.test(fo), '★ .fo-hit 文字仍 transparent（只画底色，字由控件自己渲染）');
}

section('3. 九套主题现算：文字严格 = 高亮反相色；低对比为【已知限制·用户拍板接受】');

{
  let lowAA = 0;
  for (const t of THEMES) {
    const b = themeBlock(themesCss, t);
    const e = expected(b);
    ok(e.acc && e.hl, `★ ${t}：--accent 取到（带色相的反相基准）`);
    if (!e.acc) continue;
    /* q-1：文字色必须严格 = 反相(高亮底) = accent 本色。逐字核对，不接受任何兜底。 */
    ok(e.txtHex === toHex(e.acc),
      `★ ${t}：文字 ${e.txtHex} = --accent 本色（= 高亮反相色，用户明确保留）`);
    ok(Number.isFinite(e.ratio) && e.ratio >= 1,
      `（依据）${t}：字/底对比度 ${e.ratio.toFixed(2)} 现算成功（高亮底 ${e.hlHex}）`);
    if (e.ratio < 4.5) lowAA++;
  }

  /* ★ 已知限制·如实记录（也是活性锁）：q-1 用户明知并接受低对比，故至少 7 套 < 4.5。
     若有人擅自把文字改成黑白兜底，对比度会升到 ≥4.5、lowAA 掉下来 → 这里立刻报红。
     换言之：本断言守的是「规格没被偷偷改掉」，而不是「字够不够清楚」。 */
  ok(lowAA >= 7,
    `★ 已知限制·如实记录：${lowAA}/9 套字/底 < 4.5（q-1 用户拍板接受；不得擅加黑白兜底）`);

  /* 数学性质说明（不是例外分支）：逐通道反相在互补色对上天然低对比，
     这正是「为什么 8 套不达 AA」的解释。q-3 例外分支按 q-1 拍板已取消，不再锁「必须留」。 */
  const midGray = [0x80, 0x80, 0x80];
  const hl = inv(midGray); // #7f7f7f
  const txt = inv(hl);     // #808080 → 与 #7f7f7f 几乎同色
  const raw = contrast(txt, hl);
  ok(raw < 1.5, `★ 中明度样本：纯反相字/底仅 ${raw.toFixed(2)}（自证互补色对天然低对比，非配色失误）`);
}

section('4. 高亮块 vs 卡片底：ΔE ≥ 5（块必须看得见，不能只靠文字对比）');

{
  for (const t of THEMES) {
    const b = themeBlock(themesCss, t);
    const e = expected(b);
    if (!e.surf) continue;
    const de = deltaE(e.hl, e.surf);
    ok(de >= 5, `★ ${t}：ΔE(反相高亮块, surface) = ${de.toFixed(1)} ≥ 5`);
  }
}

section('5. 主题层不得残留覆盖 .mark 的裸 mark 规则（Beta.368 踩过的坑）');

{
  /* Beta.368 根因：`[data-theme='x'] mark` 特异性 (0,1,1) 高于 `.mark` (0,1,0)，
     同值尚可、异值就把高亮悄悄盖回旧色。故这里要求：任何含 mark 的主题级规则
     都不得使用 --accent-weak 之类「非反相」底色。 */
  const bare = themesCss.match(/\[data-theme='[^']+'\]\s+mark[^{]*\{[^}]*\}/g) || [];
  ok(bare.length <= 1, `★ 主题级裸 mark 规则不超过 1 条（合并成一份，避免同选择器互相覆盖；实得 ${bare.length}）`);
  const bad = bare.filter(r => !/background:\s*var\(--mark-bg\)/.test(r));
  ok(bad.length === 0, `★ 所有主题级裸 mark 都用 --mark-bg（反相同源）${bad.length ? ' → 违规：' + bad.map(s => s.slice(0, 40)).join(' | ') : ''}`);
  ok(
    bare.every(r => !/\bcolor\s*:/.test(r)),
    '★ 裸 mark 兜底不写 color（Beta.336：写死会让编辑器高亮文字改色失效）'
  );
}

section('6. 非文本高亮不被顺带改掉（举一反三：只改该改的）');

{
  ok(/::selection/.test(themesCss) && /--accent-weak/.test(themesCss), '（依据）::selection 仍用 --accent-weak（选中态不属于搜索高亮）');
  const active = rule(baseCss, '\\.pf-hit\\.pf-hit-active');
  ok(/var\(--accent\)/.test(active), '（依据）当前查找项 .pf-hit-active 仍以 accent 区分（与普通命中不同色相）');
  ok(/text-decoration/.test(active), '（依据）当前项仍补下划线线索（不依赖换色）');
  ok(/mark\s*\{\s*color:\s*inherit/.test(baseCss), '（依据）裸 mark 的 color:inherit 仍在（编辑器文字改色依赖）');
}

done();
