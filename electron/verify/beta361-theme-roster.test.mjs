/**
 * Beta.361 契约：主题阵容落地（清三套 / 扶正 dusk / 新增三套浅色）
 *
 * 【为什么要有这一场】
 *   前几轮已把主题阵容在设计稿里定稿，本轮把它真正写进产品代码。风险不是「色值算错」
 *   （75 组 WCAG 已由独立 Python 复算过），而是**阵容漂移与架构回退**：
 *     · 清掉 bamboo/sandalwood/sky 后，某处源码/注释/测试还留着旧 key，切主题落到无效态；
 *     · dusk 只是「改了几个色值」，过一阵又被改回冷蓝灰，「黄昏」再次缺席；
 *     · 三套新浅色主题为省事塞回「浅色共用语义层」，独立莫兰迪语义色被抹平，
 *       退回旧四套「一套值抄四遍」的腐化（这正是用户点名要清除的东西）。
 *
 * 【本场锁什么】
 *   1. 最终 9 套阵容精确：THEME_KEYS / THEME_LABEL_KEYS / THEME_META 三处同源；
 *      旧三套 key 在源码范围零残留。
 *   2. 四套（forest / latte / aqua / dusk）结构齐：30 基础变量与 light 同名、
 *      14 语义色齐、7 主色互异、color-scheme、radius 同值；WCAG 从 themes.css
 *      **现取色值现算**（不把设计稿数字抄进断言当答案），28 组全 ≥ 4.5:1。
 *   3. 两类浅色主题架构：共用层 :is() 只服务 light；三套新浅色各自定义 14 个独立
 *      语义色；三套之间同一 --c-* 不得逐字重复；且都不等于共用层的高饱和对应值。
 *   4. dusk 扶正为「黄昏 Afterglow」暖金：强调色为暖色（R>B）、非旧冷蓝值；
 *      冷蓝灰四级表面保留（只换强调层，不动底板）。
 *   5. 预览卡 9 套 --tp-*-card + color-scheme + 无死变量；白名单（便签降亮 /
 *      玻璃光斑）含 dusk、不含三套新浅色。
 *   6. 12 语 i18n：新 6 key 齐、旧 6 key 零残留、繁体逐字转字形、描述真翻译、
 *      说明页保留 Morandi 标记与「九套外观主题」。
 *   7. 对外文档 / electron 侧映射 / 既有契约数量口径同步为 9 套。
 *
 * 运行：node electron/verify/beta361-theme-roster.test.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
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
const themeJs = read('src/store/modules/theme.js');
const themeSection = read('src/components/settings/ThemeSection.vue');

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 删除 rainblue：FINAL 阵容回到 9 套（用户要求删掉幽蓝雨夜），计数断言同步 10→9 */
const FINAL = ['light', 'dark', 'wire', 'cs16', 'halflife', 'dusk', 'forest', 'latte', 'aqua'];
const REMOVED = ['bamboo', 'sandalwood', 'sky'];
const NEW_LIGHT = ['forest', 'latte', 'aqua'];
const SEM = ['blue', 'green', 'orange', 'purple', 'teal', 'pink', 'indigo'];
const LANGS = ['ar', 'de', 'en', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru', 'zh-CN', 'zh-TW'];

/** 取 [data-theme='x'] 块内容（花括号配平） */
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
/** 摊平块内自定义属性 */
function cssVars(block) {
  const out = {};
  for (const m of (block || '').matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

/* ══════ 1. 最终 9 套阵容：三处同源 + 旧 key 零残留 ══════ */
section('1. 最终 9 套阵容：三处注册同源，旧三套零残留');

const keysBody = /export const THEME_KEYS = \[([\s\S]*?)\]/.exec(themeJs);
const keys = keysBody ? [...keysBody[1].matchAll(/'([^']+)'/g)].map(m => m[1]) : [];
ok(keys.length === 9, `THEME_KEYS 恰好 9 套（实际 ${keys.length}）`);
ok(
  FINAL.every(k => keys.includes(k)) && keys.every(k => FINAL.includes(k)),
  '★ THEME_KEYS 集合 = 最终 9 套（清 bamboo/sandalwood/sky，加 forest/latte/aqua，Beta.426 删 rainblue）'
);
ok(
  REMOVED.every(k => !keys.includes(k)),
  '★ THEME_KEYS 不含旧三套'
);

const labelBody = /export const THEME_LABEL_KEYS = \{([\s\S]*?)\n\}/.exec(themeJs);
const labelKeys = labelBody ? [...labelBody[1].matchAll(/^\s*([a-z0-9]+):/gm)].map(m => m[1]) : [];
ok(
  FINAL.every(k => labelKeys.includes(k)) && labelKeys.length === 9,
  `★ THEME_LABEL_KEYS 键集 = 9 套且与 THEME_KEYS 同源（实际 ${labelKeys.length}）`
);
const metaBody = /export const THEME_META = \[([\s\S]*?)\n\]/.exec(themeJs);
const metaKeys = metaBody ? [...metaBody[1].matchAll(/key:\s*'([^']+)'/g)].map(m => m[1]) : [];
ok(
  FINAL.every(k => metaKeys.includes(k)) && metaKeys.length === 9,
  `★ THEME_META 9 张卡且 key 集与 THEME_KEYS 同源（实际 ${metaKeys.length}）`
);
for (const k of NEW_LIGHT) {
  ok(
    new RegExp(`key:\\s*'${k}',\\s*nameKey:\\s*'shell\\.theme${k[0].toUpperCase() + k.slice(1)}'`).test(themeJs),
    `★ THEME_META 的 ${k} 指向 shell.theme${k[0].toUpperCase() + k.slice(1)}`
  );
}

/* 旧三套在「源码范围」零残留。历史验收清单是史实、设计稿在仓库外，均不在此列。
 * 冰岛语 skyndiminni / skylda 含 "sky" 词根，故只匹配带引号的 'sky' 与中文名，不做裸子串。 */
const STALE_SCOPE = [
  'src/store/modules/theme.js',
  'src/styles/themes.css',
  'src/styles/base.css',
  'src/components/settings/ThemeSection.vue',
  'src/pages/LanShare.vue',
  'electron/window.js',
  'electron/shots.js',
  'electron/verify/sticky-head.check.cjs',
  'electron/verify/theme-single-source.test.mjs',
  'electron/verify/standardize.test.mjs',
  'scripts/run-tests.mjs',
  'README.md',
  'AGENTS.md',
  ...LANGS.flatMap(l => [`src/i18n/parts/shell.${l}.js`, `src/i18n/parts/guide.${l}.js`])
];
const staleRe =
  /theme(Bamboo|Sandalwood|Sky)|--tp-(bamboo|sandalwood|sky)-|data-theme='(bamboo|sandalwood|sky)'|data-t='(bamboo|sandalwood|sky)'|\b(bamboo|sandalwood)\b|['"]sky['"]|竹青|檀褐|青空/;
const staleHits = [];
for (const f of STALE_SCOPE) {
  if (!existsSync(path.join(root, f))) continue;
  const src = read(f);
  src.split('\n').forEach((ln, i) => {
    if (staleRe.test(ln) && !/^\s*\*|^\s*\/\//.test(ln)) staleHits.push(`${f}:${i + 1}`);
  });
}
ok(
  staleHits.length === 0,
  '★ 源码范围旧三套 key / 中文名零残留（注释除外单独查）' +
    (staleHits.length ? ' → ' + staleHits.slice(0, 8).join(', ') : '')
);
// 注释里的旧主题名也要收敛（历史报障举例改为现存主题或泛称），但不强求 0：
// 这里锁「源码注释不再用 bamboo/竹青/青空/檀褐 指代当前主题」
const staleComments = [];
for (const f of [
  'src/styles/base.css',
  'src/pages/LanShare.vue',
  'scripts/run-tests.mjs',
  'electron/verify/sticky-head.check.cjs'
]) {
  const src = read(f);
  const m = src.match(/竹青|檀褐|青空|\bbamboo\b|\bsandalwood\b/g);
  if (m) staleComments.push(`${f}(${m.length})`);
}
ok(
  staleComments.length === 0,
  '★ 注释中的旧主题举例已收敛（不含 bamboo/竹青/青空/檀褐）' +
    (staleComments.length ? ' → ' + staleComments.join(', ') : '')
);

/* ══════ 2. 四套结构齐 + WCAG 现算 ══════ */
section('2. forest / latte / aqua / dusk：结构齐 + WCAG 现算');

const lightVars = cssVars(themeBlock('light'));
const baseKeys = Object.keys(lightVars).sort();
/* Beta.369：light 块 = 28 基础 + 4 高亮反相派生变量（--mark-bg / --mark-text /
 *   --mark-find-bg / --mark-find-text，定义在 :root，light 块本身即 :root）。
 *   原先写死 30 是「高亮只有 2 枚且写在块内」时代的计数。 */
const MARK_KEYS = ['mark-bg', 'mark-text', 'mark-find-bg', 'mark-find-text'];
ok(
  baseKeys.length === 33,
  `★ light 基准 33 个基础变量（28 基础 + 1 hover-shadow + 4 高亮派生；实际 ${baseKeys.length}）`
);

const lin = c => {
  c /= 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};
const lum = h => {
  const n = parseInt(h.slice(1), 16);
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
};
const cr = (a, b) => {
  const x = lum(a),
    y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const HEX = /^#[0-9a-fA-F]{6}$/;
const PAIRS = [
  ['text', 'bg'],
  ['text', 'surface'],
  ['text', 'surface-2'],
  ['text', 'surface-3'],
  ['text-2', 'surface'],
  ['text-2', 'surface-2'],
  ['text-2', 'surface-3'],
  ['text-3', 'bg'],
  ['text-3', 'surface'],
  ['text-3', 'surface-2'],
  ['text-3', 'surface-3'],
  ['accent', 'bg'],
  ['accent', 'surface'],
  ['accent', 'surface-2'],
  ['accent', 'accent-weak'],
  ['accent-hover', 'surface-2'],
  ['accent-text', 'accent'],
  ['danger', 'surface'],
  ['ok', 'surface'],
  ['warn', 'surface'],
  /* ★ Beta.372：mark-text/mark-bg 已从本「全 ≥4.5」表摘出。
   *   Beta.369 时高亮是「反相 --surface」派生值，能现算进这张通用 AA 表；
   *   Beta.372 用户拍板改为「反相 --accent + 文字保留 = 高亮反相色」，互补色对对比度低
   *   （8/9 套 < 4.5），用户明知并接受 —— 不能再拿主题文字 AA 表去锁它。
   *   高亮的色相现算与低对比已知限制由 beta372 / beta369 契约专门守护（单一来源）。 */
  ...SEM.map(k => [`c-${k}`, 'surface'])
];

for (const t of [...NEW_LIGHT, 'dusk']) {
  const blk = themeBlock(t);
  const v = cssVars(blk);
  ok(blk !== null, `存在 [data-theme='${t}'] 主题块`);
  const missing = baseKeys.filter(k => !(k in v) && !MARK_KEYS.includes(k));
  ok(
    missing.length === 0,
    `★ ${t} 基础变量与 light 同名集合一致（高亮 4 枚由 :root 继承，不计入块内）` +
      (missing.length ? ' → 缺 ' + missing.join(', ') : '')
  );
  const semMissing = SEM.flatMap(k => [`c-${k}`, `c-${k}-weak`]).filter(k => !(k in v));
  ok(
    semMissing.length === 0,
    `★ ${t} 定义全部 14 个语义色` + (semMissing.length ? ' → 缺 ' + semMissing.join(', ') : '')
  );
  const semVals = SEM.map(k => v[`c-${k}`]);
  ok(new Set(semVals).size === 7, `★ ${t} 的 7 个语义主色互不相同（不塌缩）`);
  for (const k of ['radius', 'radius-sm', 'radius-lg']) {
    ok(v[k] === lightVars[k], `★ ${t} --${k} 与 light 同值（只改色不改结构）`);
  }
  const wantScheme = t === 'dusk' ? 'dark' : 'light';
  ok(new RegExp(`color-scheme:\\s*${wantScheme}`).test(blk || ''), `★ ${t} 声明 color-scheme: ${wantScheme}`);

  let min = Infinity;
  const bad = [];
  /* ★ Beta.372：本表只验「主题文字/语义色」对比度，不再掺入高亮派生色。
   *   旧版为把 mark 对纳入，会就地用 invH(surface) 现算两个色值；基准改 --accent 后
   *   那段现算成了死代码（且会算出低对比误报），按 no-duplicate-code 彻底删除，
   *   高亮语义由 beta369 / beta372 契约单一来源守护。 */
  for (const [a, b] of PAIRS) {
    const ca = v[a],
      cb = v[b];
    if (!HEX.test(ca || '') || !HEX.test(cb || '')) {
      bad.push(`${a}/${b}(缺值/非hex)`);
      continue;
    }
    const r = cr(ca, cb);
    min = Math.min(min, r);
    if (r < 4.5) bad.push(`${a}/${b}=${r.toFixed(2)}`);
  }
  ok(
    bad.length === 0,
    `★ ${t} 的 ${PAIRS.length} 组文字/语义色对比度全 ≥ 4.5:1（实测最低 ${Number.isFinite(min) ? min.toFixed(2) : 'N/A'}:1）` +
      (bad.length ? ' → ' + bad.slice(0, 6).join(' | ') : '')
  );
}

/* ══════ 3. 两类浅色主题架构：共用层收窄 + 三套独立且互不相同 ══════ */
section('3. 两类浅色主题：共用层只服务 light，三套独立莫兰迪语义色');

const sharedRuleMatch = cssNoComments.match(/:is\(\s*\[data-theme='light'\][\s\S]{0,160}?\)\s*\{/);
ok(!!sharedRuleMatch, '★ 存在以 :is() 声明的浅色共用层');
const sharedHead = sharedRuleMatch ? sharedRuleMatch[0] : '';
const sharedSeg = sharedRuleMatch ? cssNoComments.slice(sharedRuleMatch.index, sharedRuleMatch.index + 1600) : '';
ok(/\[data-theme='light'\]/.test(sharedHead), '★ 共用层含 light');
for (const t of [...NEW_LIGHT, ...REMOVED]) {
  ok(!sharedHead.includes(`[data-theme='${t}']`), `★ 共用层不再包含 ${t}（它不共用高饱和语义色）`);
}
for (const k of SEM) {
  ok(
    new RegExp(`--c-${k}\\s*:`).test(sharedSeg) && new RegExp(`--c-${k}-weak\\s*:`).test(sharedSeg),
    `共用层定义 --c-${k} / --c-${k}-weak`
  );
}

// 三套各自在块内定义 14 个 --c-*（不依赖共用层）
for (const t of NEW_LIGHT) {
  const blk = themeBlock(t);
  const decls = (blk || '').match(/^\s*--c-[a-z]+(-weak)?\s*:/gm) || [];
  ok(decls.length === 14, `★ ${t} 主题块内自带 14 个 --c-* 声明（实际 ${decls.length}）`);
}

// 核心 antifraud：三套之间同一 --c-* 不得逐字重复；且不等于共用层高饱和值
const sharedVars = cssVars(`{${sharedSeg.split('{')[1] || ''}`);
const varOf = t => cssVars(themeBlock(t));
for (const key of SEM.flatMap(k => [`c-${k}`, `c-${k}-weak`])) {
  const vals = NEW_LIGHT.map(t => varOf(t)[key]);
  ok(new Set(vals).size === 3, `★ ${key} 在 forest/latte/aqua 三套互不相同（防退回「一套值抄三遍」）`);
  ok(!vals.includes(sharedVars[key]), `★ ${key} 三套都不等于共用层高饱和值 ${sharedVars[key] || ''}`);
}

/* ══════ 4. dusk 扶正为「黄昏 Afterglow」暖金 ══════ */
section('4. dusk 扶正：强调层暖金、冷蓝灰底板保留');

const duskVars = varOf('dusk');
const accent = duskVars['accent'] || '';
ok(HEX.test(accent), `dusk --accent 是合法 hex（${accent}）`);
if (HEX.test(accent)) {
  const n = parseInt(accent.slice(1), 16);
  const r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255;
  ok(r > b, `★ dusk 强调色是暖色（R=${r} > B=${b}），「黄昏」不再是冷蓝雾蓝`);
  ok(r > 0x80, `★ dusk 强调色是明亮的霞金（R=${r} > 128）`);
}
ok(accent.toLowerCase() !== '#93aedb', '★ dusk --accent 不再是被替换掉的冷蓝灰 #93aedb');
// 冷蓝灰四级表面逐字保留（真实黄昏 = 冷蓝天顶 + 暖金地平线）
for (const [k, val] of [
  ['bg', '#1b2029'],
  ['surface', '#222834'],
  ['surface-2', '#29303d'],
  ['surface-3', '#2f3644']
]) {
  ok((duskVars[k] || '').toLowerCase() === val, `★ dusk --${k} 保留冷蓝灰 ${val}（只换强调层，不动底板）`);
}
// accent-text 是深色（暖金底配深字）
const at = duskVars['accent-text'] || '';
if (HEX.test(at)) {
  const n = parseInt(at.slice(1), 16);
  ok(((n >> 16) & 255) < 0x60, '★ dusk --accent-text 为深色（暖金按钮配深字）');
}

/* ══════ 5. 预览卡 9 套 + 白名单 ══════ */
section('5. 预览卡 9 套 + 深色白名单');

for (const t of FINAL) {
  ok(new RegExp(`--tp-${t}-card\\s*:`).test(themesCss), `★ 定义 --tp-${t}-card`);
  ok(
    new RegExp(`\\.t-preview\\[data-t='${t}'\\]\\s*\\{[^}]*color-scheme:`).test(themeSection),
    `★ 预览卡 .t-preview[data-t='${t}'] 声明 color-scheme`
  );
}
for (const t of NEW_LIGHT) {
  ok(
    new RegExp(`\\.t-preview\\[data-t='${t}'\\]\\s*\\{[^}]*color-scheme:\\s*light`).test(themeSection),
    `★ 预览卡 ${t} 为 color-scheme: light`
  );
  ok(themeSection.includes(`var(--tp-${t}-card)`), `★ ThemeSection 引用 --tp-${t}-card（无死变量）`);
}
const tpCardDecls = [...themesCss.matchAll(/--tp-([a-z0-9]+)-card\s*:/g)].map(m => m[1]);
ok(tpCardDecls.length === 9, `★ --tp-*-card 恰好 9 个（实际 ${tpCardDecls.length}）`);
const usedTp = new Set([...themeSection.matchAll(/var\((--tp-[a-z0-9-]+)\)/g)].map(m => m[1]));
const definedTp = [...themesCss.matchAll(/(--tp-[a-z0-9]+-(?:card|block))\s*:/g)].map(m => m[1]);
const deadTp = definedTp.filter(t => !usedTp.has(t));
ok(deadTp.length === 0, '★ 没有定义了却没人引用的 --tp-*' + (deadTp.length ? ' → ' + deadTp.join(', ') : ''));

const noteWhitelist = /\[data-theme='dark'\]\s*\.note-card[\s\S]{0,160}?\{/.exec(cssNoComments);
const noteSeg = noteWhitelist ? cssNoComments.slice(noteWhitelist.index, noteWhitelist.index + 200) : '';
ok(/\[data-theme='dusk'\]\s*\.note-card/.test(cssNoComments), '★ 深色便签降亮白名单含 dusk');
for (const t of NEW_LIGHT) {
  ok(!new RegExp(`\\[data-theme='${t}'\\]\\s*\\.note-card`).test(cssNoComments), `★ 便签降亮白名单不含浅色 ${t}`);
}
const glassDim = /html\[data-glass='on'\]:is\([^)]*\)\s*body::before\s*\{/.exec(cssNoComments);
ok(!!glassDim && glassDim[0].includes("[data-theme='dusk']"), '★ 深色玻璃光斑压淡白名单含 dusk');
for (const t of NEW_LIGHT) {
  ok(!(glassDim && glassDim[0].includes(`[data-theme='${t}']`)), `★ 玻璃光斑白名单不含浅色 ${t}`);
}

/* ══════ 6. 12 语 i18n：新词齐 / 旧词零 / 繁简逐字 / 描述真翻译 ══════ */
section('6. 12 语 i18n：键集、繁简逐字与描述翻译');

const NEW_KEYS = ['themeForest', 'themeLatte', 'themeAqua', 'themeDescForest', 'themeDescLatte', 'themeDescAqua'];
const OLD_KEYS = [
  'themeBamboo',
  'themeSandalwood',
  'themeSky',
  'themeDescBamboo',
  'themeDescSandalwood',
  'themeDescSky'
];
for (const l of LANGS) {
  const s = read(`src/i18n/parts/shell.${l}.js`);
  for (const k of NEW_KEYS) ok(new RegExp(`${k}:\\s*'[^']+'`).test(s), `★ shell.${l}.js 定义 ${k}`);
  for (const k of OLD_KEYS) ok(!new RegExp(`\\b${k}\\s*:`).test(s), `★ shell.${l}.js 不再有 ${k}`);
  ok(/themeDusk:\s*'[^']+'/.test(s), `★ shell.${l}.js 保留 themeDusk`);
  ok(/themeDescDusk:\s*'[^']+'/.test(s), `★ shell.${l}.js 保留 themeDescDusk`);
}
// 键集 12 语一致（用 zh-CN 为基准）
{
  const keySet = src => new Set([...src.matchAll(/^\s{2}([A-Za-z0-9]+):/gm)].map(m => m[1]));
  const base = keySet(read('src/i18n/parts/shell.zh-CN.js'));
  for (const l of LANGS) {
    const ks = keySet(read(`src/i18n/parts/shell.${l}.js`));
    const miss = [...base].filter(k => !ks.has(k));
    const extra = [...ks].filter(k => !base.has(k));
    ok(
      miss.length === 0 && extra.length === 0,
      `★ shell.${l}.js 键集与 zh-CN 一致` +
        (miss.length ? ' 缺 ' + miss.join(',') : '') +
        (extra.length ? ' 多 ' + extra.join(',') : '')
    );
  }
}
// 繁体 = 简体逐字转字形（只校验本轮新增/改动的 key）
{
  const zh = (await import(`file://${path.join(root, 'src/i18n/parts/shell.zh-CN.js')}`)).default;
  const tw = (await import(`file://${path.join(root, 'src/i18n/parts/shell.zh-TW.js')}`)).default;
  for (const k of [...NEW_KEYS, 'themeDescDusk']) {
    ok(!!zh[k] && tw[k] === toTw(zh[k]), `★ shell.${k} 繁体 = 简体逐字转字形`);
  }
}
// 描述类各语言必须真翻译（不等于英文原文）；主题名专名同形单独在 §6b 处理
{
  const readVal = (l, k) => {
    const m = new RegExp(`^\\s{2}${k}:\\s*'([^']*)'`, 'm').exec(read(`src/i18n/parts/shell.${l}.js`));
    return m ? m[1] : null;
  };
  for (const k of ['themeDescForest', 'themeDescLatte', 'themeDescAqua', 'themeDescDusk']) {
    const en = readVal('en', k);
    for (const l of LANGS.filter(x => !['en', 'zh-CN', 'zh-TW'].includes(x))) {
      const v = readVal(l, k);
      ok(!!v && v !== en, `★ shell.${l}.js 的 ${k} 不是英文原文残留`);
    }
  }
  // 主题名：非拉丁语系（ja/ko/ru/ar）必须有本地字形，同英文即漏译
  for (const k of ['themeForest', 'themeLatte', 'themeAqua']) {
    const en = readVal('en', k);
    for (const l of ['ja', 'ko', 'ru', 'ar']) {
      ok(readVal(l, k) !== en, `★ shell.${l}.js 的 ${k} 有本地字形（非英文原文）`);
    }
  }
}
// 说明页：f10Title 保持九套、f10Body 保留 Morandi 标记 + 三套新主题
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
  ok(seg.includes(DUSK_MARK[l]), `★ guide.${l}.js 的 f10Body 保留 Morandi 标记`);
  ok(!/Bamboo|Sandalwood|竹青|檀褐|青空|بامبو/.test(seg), `★ guide.${l}.js 的 f10Body 不再列旧三套`);
}
ok(
  /f10Title:\s*'九套外观主题'/.test(read('src/i18n/parts/guide.zh-CN.js')),
  '★ guide.zh-CN.js f10Title 为「九套外观主题」（Beta.426 删 rainblue 后 9 套）'
);
{
  const gz = (await import(`file://${path.join(root, 'src/i18n/parts/guide.zh-CN.js')}`)).default;
  const gt = (await import(`file://${path.join(root, 'src/i18n/parts/guide.zh-TW.js')}`)).default;
  ok(gt.f10Body === toTw(gz.f10Body), '★ guide.f10Body 繁体 = 简体逐字转字形');
}

/* ══════ 7. 对外文档 / electron 侧 / 既有契约口径 ══════ */
section('7. 对外文档、electron 侧映射与既有契约口径');

const readme = read('README.md');
const themeLine = readme.split('\n').find(l => l.includes('9 套主题') && l.includes('`light`')) || '';
{
  /* 逐处核对：README 里每一处「N 套主题」都必须是 9。只测「存在一处 9」会被
     「改回一行 10」骗过（M7 变异实测假绿），故取全部计数再判。 */
  const counts = [...readme.matchAll(/(\d+)\s*套主题/g)].map(m => m[1]);
  ok(counts.length >= 2 && counts.every(n => n === '9'), `★ README 每处主题数都是 9（实得 ${counts.join('/') || '无'}）`);
}
for (const t of NEW_LIGHT) ok(themeLine.includes(`\`${t}\``), `★ README 外观清单列出 ${t}`);
for (const t of REMOVED) ok(!themeLine.includes(`\`${t}\``), `★ README 外观清单不再列 ${t}`);
ok(/dusk/.test(readme) && /蓝调黄昏/.test(readme), '★ README 仍列 dusk 蓝调黄昏·莫兰迪');
{
  const counts = [...read('AGENTS.md').matchAll(/(\d+)\s*套主题/g)].map(m => m[1]);
  ok(counts.length >= 1 && counts.every(n => n === '9'), `★ AGENTS.md 每处主题数都是 9（实得 ${counts.join('/') || '无'}）`);
}
ok(/九套主题/.test(JSON.parse(read('package.json')).description), '★ package.json description 为九套主题');

const trayBg = /const TRAY_BG = \{([\s\S]*?)\n\}/.exec(read('electron/window.js'));
const traySeg = trayBg ? trayBg[1] : '';
for (const t of [...NEW_LIGHT, 'dusk']) ok(new RegExp(`\\b${t}:`).test(traySeg), `★ TRAY_BG 含 ${t} 首帧背景色`);
for (const t of REMOVED) ok(!new RegExp(`\\b${t}:`).test(traySeg), `★ TRAY_BG 不再有 ${t}`);
const shots = read('electron/shots.js');
for (const t of NEW_LIGHT) ok(shots.includes(`'${t}'`), `★ shots.js 截图名单含 ${t}`);
for (const t of REMOVED) ok(!shots.includes(`'${t}'`), `★ shots.js 截图名单不再有 ${t}`);
const sticky = read('electron/verify/sticky-head.check.cjs');
ok(!/['"]bamboo['"]/.test(sticky), '★ sticky-head.check.cjs 的 THEMES 不再用已删除的 bamboo');

const sst = read('electron/verify/theme-single-source.test.mjs');
ok(
  /INDEPENDENT_LIGHT\s*=\s*\[[^\]]*'forest'[^\]]*'latte'[^\]]*'aqua'/.test(sst),
  '★ theme-single-source 契约已区分「独立莫兰迪浅色层」'
);
ok(/不得逐字重复/.test(sst), '★ theme-single-source 契约锁三套语义色不得逐字重复');
ok(/cardDecls\.length === 9/.test(sst), '★ theme-single-source 预览卡计数仍为 9');
const std = read('electron/verify/standardize.test.mjs');
ok(/=== 9/.test(std.split('\n').find(l => l.includes('--ok-weak:/g')) || ''), '★ standardize --ok-weak 计数仍为 9');
ok(
  /=== 9/.test(std.split('\n').find(l => l.includes('--danger-weak:/g')) || ''),
  '★ standardize --danger-weak 计数仍为 9'
);
ok(read('scripts/run-tests.mjs').includes('beta361-theme-roster.test.mjs'), '★ 本契约已注册进 npm test 编排器');

done();
