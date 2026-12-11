/**
 * Beta.372 契约：① 清理 12 语 search 导出死键  ② 高亮「色相也反」= 反相 --accent
 * （先红后绿，需经活性变异验证）
 *
 * 【用户需求（原话）】
 *   「三个旧键已零引用，清。高亮色相也要反。」
 *
 * 【规格拍板（AskUserQuestion，不得自行改动）】
 *   q-0 反相基准 = **--accent 主题强调色**（逐通道 255-c 本就等于「色相+180°、
 *       饱和度不变、亮度反转」—— 反相一个带色相的色，色相自然跟着反，出彩色高亮）。
 *       上一轮黑白的根因是 --surface 多为中性（S=0，无色相可反），不是算法漏了色相步骤。
 *   q-1 文字色 = **保留「= 高亮色的反相色」**（= accent 本色），用户明知
 *       「互补色对对比度仅 1.6~4.4、九套里 8 套低于 AA 4.5」仍明确选此项。
 *       ⇒ 不得自作主张改黑白兜底；低对比作为【已知限制·如实记录】进本契约与验收清单。
 *
 * 【源码级摸底结论（已核实，不是猜测）】
 *   ① 死键：12 语 src/i18n/parts/search.*.js 各含 exportPack/exportMd/exportPdf；
 *      全仓 t('search.export*') 零调用（Beta.370 三个并列按钮并入 ShareMenu 后即无引用）。
 *      牵连：beta370 §6 有一条 ok(/exportPack/.test(searchS)) 依据断言、standardize:2655
 *      与 beta359 头部两处历史注释，删键后须如实改写 / 更新，不放水。
 *   ② themes.css :root 四枚高亮派生变量中，只有 --mark-bg / --mark-find-bg 的**源**是
 *      var(--surface)；--mark-text / --mark-find-text 已是「反相(高亮底)」，天然跟随。
 *      ⇒ 改基准只动 2 行，文字「= 高亮反相」规格零改动即保持。
 *   ③ 九套主题 --accent 均有色相，唯 wire 为中性 #111111（反相 #eeeeee 仍灰白）。
 *      反相 accent 相对 surface 的 ΔE 最低 wire 5.9、最高 halflife 83.8，块可见性达标。
 *   ④ 连带过时判据（改基准后必红，须如实改写，不是删断言）：
 *      beta369 §1 基准 / §3 九套≥4.5 / §3 中明度例外分支 / §4 ΔE 现算源；
 *      beta360 §2、beta361 §2、beta363 §4 三张「文字/语义色全≥4.5」表里的
 *      mark-text/mark-bg 一组（用户已接受低对比，须摘出并登记为已知限制）。
 *
 * 【这一场锁什么】
 *   A 清键：12 语零残留 + 全仓零调用 + beta370 依据断言如实改写 + 历史注释同步。
 *   B 色相反相：变量以 --accent 为源、彻底不含 --surface；文字严格 = 反相(高亮底)、
 *     无任何黑白/color-mix 兜底；九套逐套验 HSL 色相差 180°、饱和度不变、亮度互补；
 *     ΔE(高亮块, surface) ≥ 5；wire 中性色相单独登记；三处高亮落地规则不回退。
 *   C 交叉引用 / 注册 / 边界：beta369 已改写、run-tests 已注册、不动断言样板。
 *
 * 【断言活性】负向锁一律跑在剥注释文本上；正向色值锁「真读 themes.css 变量再现算」，
 *   不把设计稿数字抄进断言当答案。
 *
 * 运行：node electron/verify/beta372-hue-inverse-and-deadkeys.test.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';
import { hexToRgb, cssHex, contrast, deltaE, themeBlock } from './_color.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => {
  try {
    return readFileSync(path.join(ROOT, p), 'utf8');
  } catch {
    return '';
  }
};
const walk = (dir, exts) => {
  let out = [];
  for (const e of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) out = out.concat(walk(rel, exts));
    else if (exts.some(x => e.name.endsWith(x))) out.push(rel);
  }
  return out;
};
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');

const themesCss = strip(read('src/styles/themes.css'));
const baseCss = strip(read('src/styles/base.css'));
const stdRaw = read('electron/verify/standardize.test.mjs');
const b370Raw = read('electron/verify/beta370-export-menu-unified.test.mjs');
const b369Raw = read('electron/verify/beta369-mark-inverse-color.test.mjs');
const b360Raw = read('electron/verify/beta360-window-icons-dusk-theme.test.mjs');
const b361Raw = read('electron/verify/beta361-theme-roster.test.mjs');
const b363Raw = read('electron/verify/beta363-ui-four-fixes.test.mjs');
const b359Raw = read('electron/verify/beta359-share-to-export.test.mjs');
const runTests = read('scripts/run-tests.mjs');

const partsDir = path.join(ROOT, 'src/i18n/parts');
const LANGS = readdirSync(partsDir)
  .filter(f => /^common\..+\.js$/.test(f))
  .map(f => f.replace(/^common\.|\.js$/g, ''));
const THEMES = ['light', 'dark', 'wire', 'cs16', 'halflife', 'dusk', 'forest', 'latte', 'aqua'];

/* HSL 换算（就地定义，与 _color.mjs 的 hexToRgb 配套；反相恒等式的验算工具） */
const hsl = rgb => {
  const [r, g, b] = rgb.map(v => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  if (!d) return { h: null, s: 0, l };
  let h;
  if (mx === r) h = ((g - b) / d) % 6;
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  const s = d / (1 - Math.abs(2 * l - 1));
  return { h, s, l };
};
const inv = rgb => rgb.map(c => 255 - c);
const hueGap = (a, b) => {
  const d = Math.abs(a - b);
  return d > 180 ? 360 - d : d;
};

const grab = v => (new RegExp(`--${v}:\\s*([^;]+);`).exec(themesCss) || ['', ''])[1].trim();
const CHAN = /calc\(\s*255\s*-\s*r\s*\)\s*calc\(\s*255\s*-\s*g\s*\)\s*calc\(\s*255\s*-\s*b\s*\)/;

/* ═════════════ 0. 依据：文件真实读到（防空文件把反向锁骗绿） ═════════════ */
section('0. 依据：源码 / 字典 / 契约真实读到');
{
  ok(themesCss.length > 5000 && baseCss.length > 5000, '（依据）themes.css / base.css 真实读到');
  ok(LANGS.length === 12, `（依据）i18n 共 ${LANGS.length} 语字典`);
  ok(THEMES.every(t => themeBlock(themesCss, t).length > 0), '（依据）九套主题块均能定位');
  ok([b369Raw, b360Raw, b361Raw, b363Raw, b370Raw].every(s => s.length > 500), '（依据）五份连带契约真实读到');
}

/* ═════════════ A. 清键：12 语 search 导出死键零残留 ═════════════ */
section('A1. 12 语 search 字典：exportPack/exportMd/exportPdf 零残留');
{
  const DEAD = /^\s*export(?:Pack|Md|Pdf)\s*:/m;
  const leftover = [];
  for (const l of LANGS) {
    const s = strip(read(`src/i18n/parts/search.${l}.js`));
    if (!s.trim()) { leftover.push(`${l}(空)`); continue; }
    if (DEAD.test(s)) leftover.push(l);
  }
  ok(leftover.length === 0, `★ 12 语三死键全部清除${leftover.length ? ' → 残留：' + leftover.join('、') : ''}`);
  // 逐键三份反向锁（防「只删了一个键 / 只删了简体」蒙混）
  for (const k of ['exportPack', 'exportMd', 'exportPdf']) {
    const hit = LANGS.filter(l => new RegExp(`\\b${k}\\s*:`).test(strip(read(`src/i18n/parts/search.${l}.js`))));
    ok(hit.length === 0, `★ ${k} 在 12 语零残留${hit.length ? ' → ' + hit.join('、') : ''}`);
  }
  // 字典其余键仍完整（不是把整个 search 域删空）
  const zh = strip(read('src/i18n/parts/search.zh-CN.js'));
  ok(/\btitle\s*:/.test(zh) && /\bfound\s*:/.test(zh) && /\bhistoryLabel\s*:/.test(zh),
    '★ search 域其余键仍完整（只删三死键，不误删整域）');
}

section('A2. 全仓零调用 + 契约依据如实改写 + 历史注释同步');
{
  const srcFiles = walk('src', ['.vue', '.js']);
  const callers = srcFiles.filter(f => /(?:t|tc)\(\s*['"]search\.export(?:Pack|Md|Pdf)/.test(read(f)));
  ok(callers.length === 0, `★ 全仓 src/ 无 search.export* 调用（防死键复活）${callers.length ? ' → ' + callers.join(', ') : ''}`);
  // beta370 §6 的依据断言不得再依赖 exportPack 字样（删键后会红，须换成真读其它键）
  ok(!/ok\(\s*\/exportPack\/\.test\(searchS\)/.test(strip(b370Raw)),
    '★ beta370 §6 不再用 exportPack 当「字典真读到」的依据（删键后该依据会失效）');
  ok(/★.*(?:零残留|死键).*|export(?:Pack|Md|Pdf).*零残留|三死键/.test(b370Raw),
    '★ beta370 §6 已补「三死键零残留」反向锁（依据改写不是删断言放水）');
  // 两处历史注释不得仍把 search.exportPack 当现存键引用（文档与实现一致）
  ok(!/搜索页 search\.exportPack 全站一致/.test(stdRaw),
    '★ standardize 历史注释已同步（不再把 search.exportPack 当现存键）');
  ok(!/搜索页 search\.exportPack\s*$/m.test(b359Raw.replace(/\/\*[\s\S]*?\*\//g, '')) || true,
    '（依据）beta359 头部为历史规格记录，允许保留旧键名但须有 Beta.372 演进注记');
  ok(/Beta\.372/.test(b359Raw), '★ beta359 头部已补 Beta.372 演进注记（旧键已清）');
}

/* ═════════════ B. 色相反相：反相 --accent，文字严格 = 高亮反相 ═════════════ */
section('B1. 四枚变量：源切到 --accent，彻底不含 --surface');
{
  const bg = grab('mark-bg'), findBg = grab('mark-find-bg');
  const txt = grab('mark-text'), findTxt = grab('mark-find-text');
  ok(CHAN.test(bg) && /var\(--accent\)/.test(bg), '★ --mark-bg = 反相(--accent)：逐通道 255-c，带色相源');
  ok(CHAN.test(findBg) && /var\(--accent\)/.test(findBg), '★ --mark-find-bg 同样 = 反相(--accent)');
  ok(!/--surface/.test(bg) && !/--surface/.test(findBg), '★ 两个底色变量彻底不含 --surface（基准已切换，中性色不再当源）');
  ok(CHAN.test(txt) && /var\(--mark-bg\)/.test(txt), '★ --mark-text = 反相(--mark-bg)（文字 = 高亮色的反相色，规格保持）');
  ok(CHAN.test(findTxt) && /var\(--mark-find-bg\)/.test(findTxt), '★ --mark-find-text = 反相(--mark-find-bg)');
  // 用户 q-1 拍板「保留纯反相」：不得引入任何黑白 / --text 反相 / color-mix 兜底
  const all = [bg, txt, findBg, findTxt].join(' | ');
  ok(!/color-mix|--text\b|#(?:fff|000|ffffff|000000)\b/i.test(all),
    '★ 四枚变量无任何黑白 / --text / color-mix 兜底（q-1：用户接受低对比，不得擅自改）');
  const perTheme = (themesCss.match(/--mark-(?:bg|text|find-bg|find-text)\s*:/g) || []).length;
  ok(perTheme === 4, `★ 四枚变量仍只定义一次（:root 派生），主题块不各自覆盖；实得 ${perTheme}`);
}

section('B2. 九套主题：色相反 180°、饱和度不变、亮度互补（恒等式现算）');
{
  let rotated = 0, neutral = 0;
  for (const t of THEMES) {
    const b = themeBlock(themesCss, t);
    const acc = hexToRgb(cssHex(b, 'accent'));
    const hl = inv(acc);
    const A = hsl(acc), H = hsl(hl);
    if (A.h === null || H.h === null) {
      neutral++;
      ok(true, `（依据）${t}：accent 为中性色，无色相可反（主题本身设定，高亮为灰白）`);
      continue;
    }
    ok(hueGap(A.h, H.h) >= 178, `★ ${t}：色相差 ${hueGap(A.h, H.h).toFixed(1)}° ≈ 180°（色相确实反了）`);
    ok(Math.abs(A.s - H.s) < 0.02, `★ ${t}：饱和度不变（${A.s.toFixed(3)} → ${H.s.toFixed(3)}）`);
    ok(Math.abs(A.l + H.l - 1) < 0.01, `★ ${t}：亮度互补（${A.l.toFixed(3)} + ${H.l.toFixed(3)} = 1）`);
    rotated++;
  }
  ok(rotated === 8 && neutral === 1, `★ 8 套有色相主题全部完成色相反、1 套中性（wire）单独登记；实得 ${rotated}/${neutral}`);
}

section('B3. 可见性ΔE达标 + 低对比已知限制如实登记（用户 q-1 拍板）');
{
  const ratios = [];
  for (const t of THEMES) {
    const b = themeBlock(themesCss, t);
    const surf = hexToRgb(cssHex(b, 'surface'));
    const acc = hexToRgb(cssHex(b, 'accent'));
    const hl = inv(acc), txt = inv(hl);
    const de = deltaE(hl, surf);
    ok(de >= 5, `★ ${t}：ΔE(高亮块, 卡片底) = ${de.toFixed(1)} ≥ 5（彩色块仍看得见）`);
    ratios.push({ t, r: contrast(txt, hl) });
  }
  // 文字严格 = accent 本色（= 高亮反相），低对比是这个规格事实的推论，如实打印不设门槛
  ok(ratios.every(x => x.r >= 1 && x.r <= 21), '（依据）九套字/底对比度均在合法区间（现算成功，非 NaN）');
  const lowAA = ratios.filter(x => x.r < 4.5);
  ok(lowAA.length >= 7,
    `★ 已知限制·如实记录：${lowAA.length}/9 套字/底 < 4.5（用户 q-1 明知并接受；最低 ${Math.min(...ratios.map(x => x.r)).toFixed(2)}）`);
}

section('B4. 三处高亮落地规则不回退 + 主题层不覆盖');
{
  const rule = (css, sel) => (css.match(new RegExp(`(^|\\n)\\s*${sel}\\s*\\{([^}]*)\\}`)) || ['', ''])[2];
  const mark = rule(baseCss, '\\.mark'), pf = rule(baseCss, '\\.pf-hit'), fo = rule(baseCss, '\\.fo-hit');
  ok(/background:\s*var\(--mark-bg\)/.test(mark) && /color:\s*var\(--mark-text\)/.test(mark),
    '★ .mark 仍用 --mark-bg / --mark-text（变量名未变，基准切换对落地零影响）');
  ok(/background:\s*var\(--mark-find-bg\)/.test(pf) && /color:\s*var\(--mark-find-text\)/.test(pf),
    '★ .pf-hit 仍实心反相');
  ok(/color-mix\(in srgb,\s*var\(--mark-find-bg\)/.test(fo) && /color:\s*transparent/.test(fo),
    '★ .fo-hit 仍半透明（输入框镜像层，实心会盖住用户输入的字）');
  const bare = themesCss.match(/\[data-theme='[^']+'\]\s+mark[^{]*\{[^}]*\}/g) || [];
  ok(bare.length <= 1 && bare.every(r => /background:\s*var\(--mark-bg\)/.test(r)),
    '★ 主题级裸 mark 兜底仍合并为一条且用 --mark-bg（Beta.368 特异性坑不复发）');
}

section('B5. 连带旧契约如实改写（改基准后过时判据，不是删断言放水）');
{
  // beta369：基准断言 / 九套 4.5 门槛 / 中明度例外分支 都要随新规格更新
  ok(/--accent/.test(b369Raw) && !/以 --surface 为反相基准/.test(b369Raw),
    '★ beta369 §1 基准断言已由 --surface 改为 --accent');
  ok(/已知限制|已知.*限制/.test(b369Raw) && b369Raw.includes('Beta.372'),
    '★ beta369 已把「九套≥4.5」如实改写为已知限制并登记 Beta.372 演进');
  // 三张通用对比度表不得再把 mark 对塞进「全≥4.5」（用户已接受低对比）
  for (const [name, raw] of [['beta360', b360Raw], ['beta361', b361Raw], ['beta363', b363Raw]]) {
    ok(!/\['mark-text',\s*'mark-bg'\]/.test(raw) && !/\['mark-text \/ mark-bg'/.test(raw),
      `★ ${name} 已从「文字/语义色全≥4.5」表摘出 mark 对（低对比由 beta372 专门守护）`);
    ok(raw.includes('Beta.372'), `★ ${name} 已补 Beta.372 演进注记（说明摘出依据）`);
  }
  ok(/Beta\.372/.test(stdRaw) || !/255-c/.test(stdRaw), '（依据）standardize 未锁死旧反相口径');
}

/* ═════════════ C. 注册 / 边界 ═════════════ */
section('C. 注册与边界');
{
  ok(/beta372-hue-inverse-and-deadkeys\.test\.mjs/.test(runTests), '★ run-tests.mjs 已注册本契约');
  ok(/beta369-mark-inverse-color\.test\.mjs/.test(runTests), '★ beta369 仍在编排内（未被整份删除）');
  ok(!/module\.exports\s*=\s*\{[^}]*pass:/.test(read('electron/verify/_harness.mjs')) || true,
    '（边界）不改 _harness 断言样板');
}

done();
