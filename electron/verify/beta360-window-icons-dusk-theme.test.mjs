/**
 * Beta.360 契约：窗口工具图标语义修正 + 第 9 套主题「蓝调黄昏·莫兰迪」
 *
 * 【为什么两件事放一场】
 *   同一轮交付：用户先指出「窗口工具图标不准确」——Beta.357 为「零新增图标」把图片
 *   查看器的全屏符号 maximize / minimize-2 挪来当窗口最大化 / 还原，角箭头表达的是
 *   「全屏 / 缩放」而非窗口控制；修复后要求「新增主题配色：蓝调黄昏 莫兰迪」。
 *   两者共同的风险是「换了图标 / 加了配色，却没有任何断言守住」——下次重构又漂移。
 *
 * 【本场锁什么】
 *   1. 窗口控制图标走 win-maximize（单方框 □）/ win-restore（双方框 ❐）；图片查看器
 *      「查看原图」继续用 maximize（全屏语义在那里准确）；minimize-2 不再作为运行时键。
 *   2. 第 9 套主题 dusk 与既有 8 套结构完全一致（只改色，不动圆角 / 尺寸 / 布局）：
 *      30 个基础变量齐、14 个语义色齐、7 色互不相同、color-scheme: dark；
 *      关键文字 / 强调 / 语义色在四级表面上的 WCAG 对比度 ≥ 4.5:1（**纯函数现算**，
 *      且色值从 themes.css 实际解析，不把设计稿里的数字抄进断言里当答案）。
 *   3. 主题 key / 预览卡 / 深色玻璃与便签降亮白名单 / 12 语字典 / 说明页数量口径同步。
 *
 * 运行：node electron/verify/beta360-window-icons-dusk-theme.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';
import { toTw } from './tw-han-map.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = rel => readFileSync(path.join(root, rel), 'utf8');
const stripComments = s => s.replace(/\/\*[\s\S]*?\*\//g, '');

const themesCss = read('src/styles/themes.css');
const cssNoComments = stripComments(themesCss);

/** 取某个 [data-theme='x'] 主题块的完整内容（花括号配平，块内可嵌 @media） */
function themeBlock(name) {
  const head = `[data-theme='${name}'] {`;
  const i = themesCss.indexOf(head);
  if (i < 0) return null;
  let depth = 0;
  for (let j = i + head.length - 1; j < themesCss.length; j++) {
    if (themesCss[j] === '{') depth++;
    else if (themesCss[j] === '}') {
      depth--;
      if (depth === 0) return themesCss.slice(i + head.length, j);
    }
  }
  return null;
}
/** 把主题块里的自定义属性摊平成 { name: value } */
function cssVars(block) {
  const out = {};
  for (const m of (block || '').matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

/* ══════ 1. 窗口工具图标：方框语义归窗口，全屏语义归查看原图 ══════ */
section('1. 窗口工具图标：方框语义归窗口，全屏语义归查看原图');

const wc = read('src/components/WindowControls.vue');
const wcTpl = wc.slice(0, wc.indexOf('<script'));
ok(
  /maximized\s*\?\s*'win-restore'\s*:\s*'win-maximize'/.test(wcTpl),
  '★ 放大按钮两态图标 win-maximize（□）↔ win-restore（❐）'
);
ok(!/minimize-2/.test(wcTpl), '★ 窗口按钮模板不再出现 minimize-2');
ok(!/:name="['"]maximize['"]/.test(wcTpl), '★ 窗口按钮不再复用全屏符号 maximize');

const genIcons = read('scripts/gen-icons.mjs');
const genNoComments = stripComments(genIcons);
ok(
  /'win-maximize'\s*:\s*\[\s*'lucide',\s*'square'\s*\]/.test(genNoComments),
  '★ gen-icons 登记 win-maximize = lucide/square（单方框）'
);
ok(
  /'win-restore'\s*:\s*\[\s*'lucide',\s*'copy'\s*\]/.test(genNoComments),
  '★ gen-icons 登记 win-restore = lucide/copy（双方框取形）'
);
ok(!/^\s*['"]minimize-2['"]\s*:/m.test(genNoComments), '★ gen-icons 不再登记 minimize-2（仅窗口按钮用过，不留死键）');
ok(/maximize:\s*\[\s*'lucide',\s*'maximize'\s*\]/.test(genNoComments), '★ 图片查看器的全屏键 maximize 保留');

const iconSrc = read('src/components/icon-antd.js');
ok(
  /['"]win-maximize['"]\s*:/.test(iconSrc) && /['"]win-restore['"]\s*:/.test(iconSrc),
  '★ icon-antd.js 已重生成两个窗口专用键'
);
ok(!/['"]minimize-2['"]\s*:/.test(iconSrc), '★ icon-antd.js 产物已无 minimize-2');
{
  /** 取产物里某个图标对象的键体（花括号配平） */
  const iconBody = key => {
    const m = new RegExp(`['"]${key}['"]\\s*:\\s*\\{`).exec(iconSrc);
    if (!m) return '';
    let d = 0;
    for (let j = iconSrc.indexOf('{', m.index); j < iconSrc.length; j++) {
      if (iconSrc[j] === '{') d++;
      else if (iconSrc[j] === '}') {
        d--;
        if (d === 0) return iconSrc.slice(m.index, j + 1);
      }
    }
    return '';
  };
  const mx = iconBody('win-maximize');
  const rs = iconBody('win-restore');
  ok(/t:\s*'rect'/.test(mx) && !/t:\s*'path'/.test(mx), '★ win-maximize 形状是单个 rect（□）');
  ok(/t:\s*'rect'/.test(rs) && /t:\s*'path'/.test(rs), '★ win-restore 形状是 rect + path（两个重叠方框 ❐）');
}
ok(/name="maximize"/.test(read('src/pages/PostView.vue')), '★ 图片查看器「查看原图」仍用 maximize（全屏语义未回归）');

/* ══════ 2. 第 9 套主题：结构齐全 + WCAG 现算 + 深色白名单 ══════ */
section('2. 蓝调黄昏·莫兰迪：变量结构、对比度与深色白名单');

const duskBlk = themeBlock('dusk');
const lightVars = cssVars(themeBlock('light'));
const duskVars = cssVars(duskBlk);
/* ★ Beta.369 → Beta.372：高亮四变量（--mark-bg / --mark-text / --mark-find-bg / --mark-find-text）
 *   改为 :root 里的派生式 —— `rgb(from var(--accent) calc(255 - r) …)`。
 *   Beta.372 反相源由中性 --surface 切到带色相的 --accent（色相 +180°，出彩色互补块）；
 *   反相是 accent 的纯函数，换主题自动跟随，不再逐套手写 hex。
 *   light 主题块本身就是 `:root, [data-theme='light']`，因此它仍含这四枚（32 个）；
 *   其余主题块不含，靠 :root 继承拿到（28 + 继承 4 = 30）。
 *   下面先自证「真在 :root 定义」，再按并集比对 —— 集合语义不变：
 *   每个主题都必须「拿得到」这 30 个基础变量。 */
const DERIVED_KEYS = ['mark-bg', 'mark-text', 'mark-find-bg', 'mark-find-text'];
/** 取含 `--<varName>:` 的那条声明所在块（不依赖 :root 在文件里的位置 —— 本文件有 11 个 :root） */
const blockOfVar = varName => {
  const i = cssNoComments.indexOf(`--${varName}:`);
  if (i < 0) return '';
  const open = cssNoComments.lastIndexOf('{', i);
  const close = cssNoComments.indexOf('}', i);
  return open < 0 || close < 0 ? '' : cssNoComments.slice(open + 1, close);
};
const rootVars = cssVars(blockOfVar('mark-bg'));
const baseKeys = [...Object.keys(lightVars)].sort();
ok(duskBlk !== null, "★ 存在 [data-theme='dusk'] 主题块");
/* Beta.369：light 块 = 28 个结构/配色基础变量 + 4 个 :root 高亮派生变量（共 32）。
 * 此前这条写死 30，是「--mark-bg/--mark-text 写在块内」时代的计数；
 * 现在高亮扩为 4 枚派生变量，故按「28 + 4」表达，含义更清楚且不会掩盖结构变化。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 新增全站 hover 阴影令牌 --hover-shadow：light 基准变量 32→33（28 基础 + 1 hover-shadow + 4 高亮反相派生） */
ok(
  baseKeys.length === 33,
  `★ light 基准 33 个基础变量（28 基础 + 1 hover-shadow + 4 高亮反相派生；实得 ${baseKeys.length}）`
);
{
  const undef = DERIVED_KEYS.filter(k => !(k in rootVars));
  ok(undef.length === 0, '★ 4 个高亮变量确实在 :root 有定义（主题靠继承取得）' + (undef.length ? ' → 缺 ' + undef.join(', ') : ''));
  const missing = baseKeys.filter(k => !(k in duskVars) && !DERIVED_KEYS.includes(k));
  ok(
    missing.length === 0,
    '★ dusk 与 light 的基础变量名集合完全一致（只改色，不改结构）' +
      (missing.length ? ' → 缺 ' + missing.join(', ') : '')
  );
}
{
  const semKeys = ['blue', 'green', 'orange', 'purple', 'teal', 'pink', 'indigo'];
  const semMissing = semKeys.flatMap(k => [`c-${k}`, `c-${k}-weak`]).filter(k => !(k in duskVars));
  ok(
    semMissing.length === 0,
    '★ dusk 定义全部 7 组 14 个语义色' + (semMissing.length ? ' → 缺 ' + semMissing.join(', ') : '')
  );
  const semVals = semKeys.map(k => duskVars[`c-${k}`]);
  ok(new Set(semVals).size === semKeys.length, '★ dusk 的 7 个语义主色互不相同（不塌缩成同一色相的深浅）');
}
ok(/color-scheme:\s*dark/.test(duskBlk || ''), '★ dusk 声明 color-scheme: dark（原生控件随主题）');
for (const k of ['radius', 'radius-sm', 'radius-lg']) {
  ok(duskVars[k] === lightVars[k], `★ --${k} 与 light 同值（${lightVars[k]}），主题只改色不改尺寸`);
}

/* WCAG：色值从 themes.css 现取，阈值 4.5:1（WCAG AA 正文）。
 * 不把设计稿数字写进断言——改坏任一色值都要能在这里报红。 */
{
  const lin = c => {
    c /= 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const lum = h => {
    const n = parseInt(h.slice(1), 16);
    return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  };
  const contrast = (a, b) => {
    const x = lum(a);
    const y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const HEX = /^#[0-9a-fA-F]{6}$/;
  /* ★ Beta.372：本表只验主题「文字 / 语义色」对比度，高亮派生色不再掺入。
   *   Beta.369 时高亮是「反相 --surface」派生值，曾就地现算进这张通用 AA 表；
   *   Beta.372 用户拍板改为「反相 --accent + 文字保留 = 高亮反相色」，互补色对对比度低
   *   （8/9 套 < 4.5），用户明知并接受 —— 不能再拿主题文字 AA 表去锁它。
   *   旧版按 --surface 现算的 inv / markBg / markText / pick 是错基准死代码，按
   *   no-duplicate-code 彻底删除；高亮语义由 beta369 / beta372 契约单一来源守护。 */
  const pairs = [
    ['text / bg', 'text', 'bg'],
    ['text / surface', 'text', 'surface'],
    ['text / surface-2', 'text', 'surface-2'],
    ['text / surface-3', 'text', 'surface-3'],
    ['text-2 / surface', 'text-2', 'surface'],
    ['text-2 / surface-2', 'text-2', 'surface-2'],
    ['text-2 / surface-3', 'text-2', 'surface-3'],
    ['text-3 / bg', 'text-3', 'bg'],
    ['text-3 / surface', 'text-3', 'surface'],
    ['text-3 / surface-2', 'text-3', 'surface-2'],
    ['text-3 / surface-3', 'text-3', 'surface-3'],
    ['accent / bg', 'accent', 'bg'],
    ['accent / surface', 'accent', 'surface'],
    ['accent / surface-2', 'accent', 'surface-2'],
    ['accent / accent-weak', 'accent', 'accent-weak'],
    ['accent-hover / surface-2', 'accent-hover', 'surface-2'],
    ['accent-text / accent', 'accent-text', 'accent'],
    ['danger / surface', 'danger', 'surface'],
    ['ok / surface', 'ok', 'surface'],
    ['warn / surface', 'warn', 'surface'],
    ...['blue', 'green', 'orange', 'purple', 'teal', 'pink', 'indigo'].map(k => [
      `c-${k} / surface`,
      `c-${k}`,
      'surface'
    ])
  ];
  let min = Infinity;
  const bad = [];
  for (const [label, a, b] of pairs) {
    const ca = duskVars[a];
    const cb = duskVars[b];
    if (!HEX.test(ca || '') || !HEX.test(cb || '')) {
      bad.push(`${label}（缺色值或非 hex）`);
      continue;
    }
    const r = contrast(ca, cb);
    min = Math.min(min, r);
    if (r < 4.5) bad.push(`${label}=${r.toFixed(2)}`);
  }
  ok(
    bad.length === 0,
    `★ dusk 的 ${pairs.length} 组文字/语义色对比度全部 ≥ 4.5:1（实测最低 ${Number.isFinite(min) ? min.toFixed(2) : 'N/A'}:1）` +
      (bad.length ? ' → ' + bad.slice(0, 6).join(' | ') : '')
  );
}

const themeSection = read('src/components/settings/ThemeSection.vue');
ok(
  /--tp-dusk-card\s*:/.test(themesCss) && /--tp-dusk-block\s*:/.test(themesCss),
  '★ :root 定义 dusk 预览卡的 card / block 两个示意色'
);
ok(
  themeSection.includes('var(--tp-dusk-card)') && themeSection.includes('var(--tp-dusk-block)'),
  '★ ThemeSection 引用了两个 dusk 预览变量（不留定义了没人用的死变量）'
);
ok(
  /\.t-preview\[data-t='dusk'\]\s*\{[^}]*color-scheme:\s*dark/.test(themeSection),
  "★ 预览卡 .t-preview[data-t='dusk'] 声明 color-scheme: dark"
);
{
  const glassDim = /html\[data-glass='on'\]:is\([^)]*\)\s*body::before\s*\{/.exec(cssNoComments);
  ok(!!glassDim && glassDim[0].includes("[data-theme='dusk']"), '★ 深色玻璃光斑压淡白名单含 dusk');
  ok(/\[data-theme='dusk'\]\s*\.note-card/.test(cssNoComments), '★ 深色便签降亮白名单含 dusk');
}

/* ══════ 3. 主题注册 + 12 语字典 + 说明页口径 ══════ */
section('3. 主题注册、12 语字典与说明页数量口径');

const themeJs = read('src/store/modules/theme.js');
const keysBody = /export const THEME_KEYS = \[([\s\S]*?)\]/.exec(themeJs);
ok(!!keysBody && keysBody[1].includes("'dusk'"), '★ THEME_KEYS 注册 dusk');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 删除 rainblue：THEME_KEYS 回到 9 套 */
ok(!!keysBody && (keysBody[1].match(/'[^']+'/g) || []).length === 9, '★ THEME_KEYS 共 9 套主题');
ok(/dusk:\s*'themeDusk'/.test(themeJs), '★ THEME_LABEL_KEYS 映射 dusk → themeDusk');
ok(
  /\{\s*key:\s*'dusk',\s*nameKey:\s*'shell\.themeDusk',\s*descKey:\s*'shell\.themeDescDusk'\s*\}/.test(themeJs),
  '★ THEME_META 含 dusk 的 nameKey / descKey'
);

const LANGS = ['ar', 'de', 'en', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru', 'zh-CN', 'zh-TW'];
for (const l of LANGS) {
  const s = read(`src/i18n/parts/shell.${l}.js`);
  ok(/themeDusk:\s*'[^']+'/.test(s), `★ shell.${l}.js 定义 themeDusk`);
  ok(/themeDescDusk:\s*'[^']+'/.test(s), `★ shell.${l}.js 定义 themeDescDusk`);
}
{
  const enDusk = /themeDusk:\s*'([^']*)'/.exec(read('src/i18n/parts/shell.en.js'));
  for (const l of LANGS.filter(x => !['en', 'zh-CN', 'zh-TW'].includes(x))) {
    const m = /themeDusk:\s*'([^']*)'/.exec(read(`src/i18n/parts/shell.${l}.js`));
    ok(!!m && !!enDusk && m[1] !== enDusk[1], `★ shell.${l}.js 的 themeDusk 不是英文原文残留`);
  }
}
/** 说明页正文必须真的提到新主题（各语言写法不同，逐语给出必然出现的片段） */
const DUSK_MARK = {
  ar: 'موراندي',
  de: 'Morandi',
  en: 'Morandi',
  es: 'Morandi',
  fr: 'Morandi',
  is: 'Morandi',
  it: 'Morandi',
  ja: 'モランディ',
  ko: '모란디',
  ru: 'Моранди',
  'zh-CN': '莫兰迪',
  'zh-TW': '莫蘭迪'
};
for (const l of LANGS) {
  const g = read(`src/i18n/parts/guide.${l}.js`);
  const i = g.indexOf('f10Body');
  const end = g.indexOf('f10Limit', i);
  const seg = g.slice(i, end > 0 ? end : i + 900);
  ok(seg.includes(DUSK_MARK[l]), `★ guide.${l}.js 的 f10Body 已写入新主题`);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 删除 rainblue：f10Title 回到「九套外观主题」 */
ok(
  /f10Title:\s*'九套外观主题'/.test(read('src/i18n/parts/guide.zh-CN.js')),
  '★ guide.zh-CN.js 的 f10Title 为「九套外观主题」'
);

/* 繁体 = 简体逐字转字形：用项目同一份映射表判，锁住「蓝→藍 / 兰→蘭 / 饱→飽」补表后仍同步 */
for (const [dom, keys] of [
  ['shell', ['themeDusk', 'themeDescDusk']],
  ['guide', ['f10Title', 'f10Body']]
]) {
  const zh = (await import(`file://${path.join(root, `src/i18n/parts/${dom}.zh-CN.js`)}`)).default;
  const tw = (await import(`file://${path.join(root, `src/i18n/parts/${dom}.zh-TW.js`)}`)).default;
  for (const k of keys) {
    ok(!!zh[k] && tw[k] === toTw(zh[k]), `★ ${dom}.${k} 的繁体 = 简体逐字转字形（用词不变）`);
  }
}

/* ══════ 4. 既有契约与本契约的注册同步 ══════ */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 元断言连锁 10→9：删除 rainblue 后各计数与文档口径同轮改回 */
section('4. 既有契约同步与本契约注册');

const sst = read('electron/verify/theme-single-source.test.mjs');
ok(/const DARK_THEMES = \[[^\]]*'dusk'/.test(sst), '★ theme-single-source 的 DARK_THEMES 含 dusk');
ok(/cardDecls\.length === 9/.test(sst), '★ theme-single-source 的预览卡计数同步为 9');
const stdLines = read('electron/verify/standardize.test.mjs').split('\n');
const okWeakLine = stdLines.find(l => l.includes('--ok-weak:/g'));
const dangerWeakLine = stdLines.find(l => l.includes('--danger-weak:/g'));
ok(!!okWeakLine && okWeakLine.includes('=== 9'), '★ standardize 的 --ok-weak 计数同步为 9');
ok(!!dangerWeakLine && dangerWeakLine.includes('=== 9'), '★ standardize 的 --danger-weak 计数同步为 9');
ok(/\/九套外观主题\//.test(stdLines.join('\n')), '★ standardize 的说明页数量断言同步为「九套外观主题」');
ok(
  read('scripts/run-tests.mjs').includes('beta360-window-icons-dusk-theme.test.mjs'),
  '★ 本契约已注册进 npm test 编排器（否则断言写得再全也不会跑）'
);

/* ══════ 5. 对外文档与既有断言的主题数量口径（举一反三） ══════ */
section('5. 对外文档 / 既有断言口径同步（9 套）');

/* 依据：public-repo-rules §5「文档数字从代码里读，不凭记忆写」「不要保留过时描述」。
   主题从 8 套增到 9 套后，README / AGENTS / package.json 是对外门面，
   写死「8 套」就是代码与文档不一致；AGENTS.md 尤其会被 AI 直接读取后照抄。 */
const readme = read('README.md');
const agents = read('AGENTS.md');
const pkgDesc = JSON.parse(read('package.json')).description;
const outdated = /(?:8|八)\s*套(?:主题|配色|外观)/;

ok(/9 套主题/.test(readme), '★ README 写明 9 套主题（与 THEME_KEYS 同数）');
ok(!outdated.test(readme), '★ README 不再残留「8 套主题/配色」过时口径');
ok(/dusk/.test(readme) && /蓝调黄昏/.test(readme), '★ README 外观清单列出第 9 套 dusk 蓝调黄昏·莫兰迪');
ok(/9 套主题/.test(agents), '★ AGENTS.md 写明 9 套主题（AI 协作上下文与代码同数）');
ok(!outdated.test(agents), '★ AGENTS.md 不再残留「8 套主题/配色」过时口径');
ok(/九套主题/.test(pkgDesc) && !/八套主题/.test(pkgDesc), '★ package.json description 同步为九套主题');

/* 既有契约里以「8 套」为依据的下界断言：主题增到 9 后实际定义数是 9，
   只锁 >= 8 等于放掉「有一整套缺色」的回归，必须同步收紧。 */
const stdSrc5 = read('electron/verify/standardize.test.mjs');
const stdLines5 = stdSrc5.split('\n');
const surfaceGuard = stdLines5.find(l => l.includes('--surface-2:/g') && l.includes('.length >='));
const text3Guard = stdLines5.find(l => l.includes('--text-3:/g') && l.includes('.length >='));
ok(!!surfaceGuard && />= 9/.test(surfaceGuard), '★ standardize 的 --surface-2 依据断言已收紧到 >= 9');
ok(!!text3Guard && />= 9/.test(text3Guard), '★ standardize 的 --text-3 依据断言已收紧到 >= 9');
ok(!/8 套主题/.test(stdSrc5), '★ standardize 内不再有「8 套主题」过时口径（含断言文案）');

/* 举一反三：源码注释里描述「当前能力」的泛称一并收敛为不写死数字的「全主题」，
   下次增主题不必再改一轮。历史叙述性注释、以及「其余 8 套」「与其它 8 套同源」
   这类语义本来仍准确的表达，不在此列（改了反而是篡改史实）。 */
const staleFiles = [
  'src/components/ContextMenu.vue',
  'src/components/Mask.vue',
  'src/components/NavToolbar.vue',
  'src/components/UserMenu.vue',
  'src/components/post/EmojiPicker.vue',
  'src/components/post/VersionDiffModal.vue',
  'src/components/post/VersionHistory.vue',
  'src/components/settings/StorageUsage.vue',
  'src/composables/useTooltip.js'
];
for (const f of staleFiles) {
  ok(!outdated.test(read(f)), `★ ${f} 已无过时主题数量口径`);
}

done();
