/**
 * 主题单一来源契约（Beta.337 新增，Beta.361 按「两类浅色主题」架构重写）。
 *
 * 【为什么要有这一场】
 *   「同一个值在多个主题里重复写一遍」是这套主题系统最主要的腐化来源 —— 它不是语法错误，
 *   任何 lint 都不会报，代价在**下一次调色**时才兑现：
 *
 *   · 旧阵容里四套浅色主题把 14 个语义多色逐字重复了 4 遍（共 56 行），改一次要改四处，
 *     漏一处就是「四套里有一套颜色不对」。Beta.361 已清掉三套同质浅色主题，
 *     共用高饱和语义层收窄为**只服务 light**。
 *   · 新增的 forest / latte / aqua 是**独立莫兰迪浅色层**：它们不共用高饱和语义色，
 *     而是各自在主题块内定义 14 个低饱和 --c-*。这里的风险反过来了 ——
 *     若为了省事把同一份值抄三遍，就会退回「一套值抄 N 遍」的老腐化，
 *     所以本场锁「三套之间同一 --c-* 不得逐字重复」。
 *   · 主题预览卡曾另有 31 个 --tp-* 字面量，把各主题的 bg/surface/border 又抄了一遍。
 *   · halflife 的 7 个语义色里 6 个是同一种橙的不同亮度，统计卡顶上七条一样颜色的条。
 *
 * 【本条测试锁什么】
 *   1. 两类浅色主题：共用层 :is() 只服务 light（块内不得再出现 --c-*）；
 *      forest / latte / aqua 各自在块内自带 14 个独立 --c-*。
 *   1b. 三套独立浅色的 14 个 --c-* 不得逐字重复（防「一套值抄三遍」回退）。
 *   2. 共用层覆盖全部 7 组 14 个变量。
 *   3. 深色主题与三套独立浅色的 7 个语义主色互不相同（防塌缩，wire 有意豁免）。
 *   4. 预览卡不再抄主题色：--tp-* 只允许 card / block 两类；9 套预览卡都声明 color-scheme。
 *   5. 徽标变体走变量，不再逐个主题写选择器。
 *   6. 每条声明都必须真的被用到（不许留「暂时保留」的死变量）。
 *
 * 运行：node electron/verify/theme-single-source.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();

const read = rel => readFileSync(path.join(root, rel), 'utf8');
const themes = read('src/styles/themes.css');
const baseCss = read('src/styles/base.css');

/** 取某个 [data-theme='x'] 主题块的完整内容（块内可能嵌套 @media，故用括号配平而非正则收尾） */
function themeBlock(name) {
  const head = `[data-theme='${name}'] {`;
  const i = themes.indexOf(head);
  if (i < 0) return null;
  let depth = 0;
  for (let j = i + head.length - 1; j < themes.length; j++) {
    if (themes[j] === '{') depth++;
    else if (themes[j] === '}') {
      depth--;
      if (depth === 0) return themes.slice(i + head.length, j);
    }
  }
  return null;
}
/** 取某主题块内某个 --* 自定义属性的值 */
function varOf(name, key) {
  const m = new RegExp(`--${key}\\s*:\\s*([^;}]+)`).exec(themeBlock(name) || '');
  return m ? m[1].trim() : null;
}

/* 两类浅色主题：共用高饱和层只服务 light，三套莫兰迪浅色各自独立 */
const SHARED_LIGHT = ['light'];
const INDEPENDENT_LIGHT = ['forest', 'latte', 'aqua'];
const DARK_THEMES = ['dark', 'wire', 'cs16', 'halflife', 'dusk'];
const FINAL = [...SHARED_LIGHT, ...DARK_THEMES, ...INDEPENDENT_LIGHT];
const KEYS = ['blue', 'green', 'orange', 'purple', 'teal', 'pink', 'indigo'];

section('1. 两类浅色主题：共用层只服务 light，三套独立浅色各自带 14 个语义色');

/* light 是 [data-theme='light'] 与 :root 成对声明（:root, [data-theme='light'] {…}），
 * 单取 data-theme 块即可代表它的主题专属部分。共用层的 --c-* 不该再抄进块内。 */
for (const t of SHARED_LIGHT) {
  const blk = themeBlock(t);
  ok(blk !== null, `存在 [data-theme='${t}'] 主题块`);
  const dup = (blk || '').match(/^\s*--c-[a-z]+(-weak)?\s*:/gm) || [];
  ok(dup.length === 0, `★ ${t} 主题块内不再重复定义 --c-*（值只在浅色共用层，实际 ${dup.length} 条）`);
}
/* 反向：三套独立浅色必须真的各自定义 14 个 --c-*，不能靠共用层兜底 */
for (const t of INDEPENDENT_LIGHT) {
  const blk = themeBlock(t);
  ok(blk !== null, `存在 [data-theme='${t}'] 主题块`);
  const decls = (blk || '').match(/^\s*--c-[a-z]+(-weak)?\s*:/gm) || [];
  ok(decls.length === 14, `★ ${t} 主题块内自带 14 个独立 --c-* 声明（实际 ${decls.length}）`);
}

/* 共用层必须存在，且用 :is() 把选择器只写一次。
 * 定位要抓**规则头**（`:is(` 后紧跟主题列表），不能抓注释里的「浅色共用语义多色层」——
 * 注释里也写着这个词，抓错位置会读到一段不含选择器的文字（本条测试第一版就踩了这个坑）。 */
const sharedRuleMatch = themes.match(/:is\(\s*\[data-theme='light'\][\s\S]{0,200}?\)\s*\{/);
ok(!!sharedRuleMatch, '★ 存在以 :is() 声明的浅色共用层规则');
const sharedHead = sharedRuleMatch ? sharedRuleMatch[0] : '';
const sharedSeg = sharedRuleMatch ? themes.slice(sharedRuleMatch.index, sharedRuleMatch.index + 2000) : '';
ok(sharedHead.includes("[data-theme='light']"), '★ 共用层 :is() 列表含 light');
for (const t of [...INDEPENDENT_LIGHT, ...DARK_THEMES]) {
  ok(!sharedHead.includes(`[data-theme='${t}']`), `★ 共用层 :is() 不再包含 ${t}（它有独立语义层）`);
}

section('1b. 三套独立莫兰迪浅色的 14 个语义色不得逐字重复（防「一套值抄三遍」回退）');

/* 这类腐化的特征是「同一份色谱在三套主题里逐字复制」：把 light 的高饱和值原样搬来，
 * 或把 forest 的 14 个值整段粘给 latte / aqua。逐键比对，一遍就够 ——
 * 只要任何一个 --c-* 在三套里出现重复值，就说明有人开始抄了。 */
for (const key of KEYS.flatMap(k => [`c-${k}`, `c-${k}-weak`])) {
  const vals = INDEPENDENT_LIGHT.map(t => varOf(t, key));
  ok(
    vals.every(Boolean) && new Set(vals).size === 3,
    `★ --${key} 在 forest/latte/aqua 三套不得逐字重复（实际 ${[...new Set(vals)].length} 种）`
  );
}

section('2. 浅色共用层必须覆盖全部 7 组 14 个变量');

for (const k of KEYS) {
  ok(new RegExp(`--c-${k}\\s*:`).test(sharedSeg), `共用层定义 --c-${k}`);
  ok(new RegExp(`--c-${k}-weak\\s*:`).test(sharedSeg), `共用层定义 --c-${k}-weak`);
}

section('3. 深色与三套独立浅色的 7 个语义主色必须互不相同（防再次塌缩）');

/* halflife 曾经 blue/orange/indigo 三个值都是 #e8910c、purple/teal/pink 是它的变亮变暗，
 * 7 个「语义色」实为一种橙的 6 个亮度 —— 统计卡顶上七条一样颜色的条，用户分不出类别。
 * 这里只锁「值互不相同」，不锁具体色相：审美可以变，塌缩不能回来。
 *
 * ★ 两处不参与本检查，各有明确理由（不是放过）★
 *   · light：值在共用层，主题块里本就不该有（section 1 已锁）。
 *   · wire：前景色按线框语汇**全部归一为墨色**，这正是该主题的定义，
 *     它的差异化由 --c-*-weak 的纹理与 section 5 的徽标规则承担。
 *     若哪天 wire 也要「七色不同」，那才是设计跑偏。 */
const COLLAPSE_EXEMPT = new Set(['wire']);
for (const t of [...DARK_THEMES, ...INDEPENDENT_LIGHT]) {
  if (COLLAPSE_EXEMPT.has(t)) continue;
  const blk = themeBlock(t);
  if (!blk) continue;
  const vals = KEYS.map(k => varOf(t, `c-${k}`));
  const defined = vals.filter(Boolean);
  const uniq = new Set(defined);
  ok(defined.length === KEYS.length, `${t} 主题定义了全部 7 个 --c-*（实际 ${defined.length}）`);
  ok(
    uniq.size === defined.length,
    `★ ${t} 的 7 个语义色互不相同（实际去重后 ${uniq.size} 种：${defined.join(' / ')}）`
  );
}

/* wire 是特例：前景色按线框语汇全部归一为墨色（这是**有意的**，不是塌缩），
 * 所以只断言它的弱底是透明、且这一点有注释说明，不参与上面的一致色相检查。
 *
 * ★ Beta.347（用户 2026-11-05）：「线框主题下除了进度条是斜线填充，其它填充改为空心边框」。
 *   此前 7 个弱底都指向 --fill-line（斜线纹理），于是徽标、标签、开关轨道这些
 *   「块状填充」全铺了斜线，只有进度条该铺却没显出唯一性。
 *   现在弱底一律 transparent：块状元素靠**自身的 1px 描边**成为空心，
 *   与线框主题的语汇一致；斜线只保留给进度条（.pg-fill / .cat-fill / .h-fill / .pbar-seg.db）。
 *   （改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 注释随段类改名同步）
 *   ⇒ 断言从「走斜线纹理」翻转为「不得再有斜线纹理」：
 *     锁的是「唯一填充只属于进度条」这条不变量，而不是某个变量名。 */
const wireBlk = themeBlock('wire') || '';
ok(/--c-blue:\s*#111/.test(wireBlk), 'wire 的 --c-* 前景归一为墨色（线框语汇，有意为之）');
for (const k of KEYS) {
  ok(
    new RegExp(`--c-${k}-weak\\s*:\\s*transparent`).test(wireBlk),
    `★ wire 的 --c-${k}-weak 为 transparent（块状填充改空心边框，斜线只留给进度条）`
  );
}
ok(
  !/--c-[a-z]+-weak:\s*var\(--fill-line\)/.test(wireBlk),
  '★ wire 的弱底不再引用 --fill-line（否则徽标/标签又会铺满斜线，与「只进度条是斜线」冲突）'
);

section('4. 主题预览卡不再抄主题色');

const tpDecls = [...themes.matchAll(/--tp-([a-z0-9]+)-([a-z-]+)\s*:/g)].map(m => ({
  theme: m[1],
  part: m[2]
}));
ok(tpDecls.length > 0, '存在 --tp-* 预览变量');

const ALLOWED_PARTS = new Set(['card', 'block']);
const badParts = tpDecls.filter(d => !ALLOWED_PARTS.has(d.part));
ok(
  badParts.length === 0,
  '★ --tp-* 只允许 card / block 两类（bg/surface/border/accent 一律改读主题真实 token）' +
    (badParts.length ? ' → ' + badParts.map(d => `--tp-${d.theme}-${d.part}`).join(', ') : '')
);

/* ThemeSection 里不得再出现 var(--tp-*-bg|surface|border|accent|line) 这类旧引用 */
const themeSection = read('src/components/settings/ThemeSection.vue');
const legacyRefs = [...themeSection.matchAll(/var\(--tp-[a-z0-9]+-(bg|surface|border|accent|line)\)/g)].map(m => m[0]);
ok(
  legacyRefs.length === 0,
  '★ ThemeSection 不再引用旧的 --tp-*-bg/surface/border/accent/line' +
    (legacyRefs.length ? ' → ' + [...new Set(legacyRefs)].join(', ') : '')
);

/* 预览卡必须给每套主题声明 color-scheme：否则卡片内的 var(--surface) 取的是**当前**主题的值，
 * 深色预览卡会读到浅色 surface，卡片立刻失真。9 套一视同仁。 */
for (const t of FINAL) {
  ok(
    new RegExp(`\\.t-preview\\[data-t='${t}'\\]\\s*\\{[^}]*color-scheme:`).test(themeSection),
    `★ 预览卡 .t-preview[data-t='${t}'] 声明了 color-scheme`
  );
}

section('5. 徽标变体走变量，不再逐个主题写选择器');

/* base.css 里 .badge.ok 等变体必须是「底色 var(--c-xx-weak) + 文字色」的成对写法，
 * 这样 wire 主题改一对变量即可整体换掉该变体（本轮据此删掉了 4 条 [data-theme='wire'] .badge.* 规则）。
 * ★ Beta.420 如实改写：ok/warn/info 字色升级为 var(--*-text, var(--c-*)) —— light 用暗化字色
 *   解决弱底 2:1 对比度硬伤，未定义 *-text 的主题自动回退 c-* 本色（原写法），仍是变量层收敛。
 *   acc 无语义弱底字色问题，保持原样 color: var(--c-blue)。 */
for (const [cls, key, textVar] of [
  ['acc', 'blue', null],
  ['ok', 'green', 'ok-text'],
  ['warn', 'orange', 'warn-text'],
  ['info', 'teal', 'info-text']
]) {
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.420 · 如实改写徽标字色断言：允许 var(--*-text, var(--c-*)) fallback，本色仍是回退值，变量层收敛不变 */
  const colorExpr = textVar ? `var\\(--${textVar},\\s*var\\(--c-${key}\\)\\)` : `var\\(--c-${key}\\)`;
  const re = new RegExp(
    `\\.badge\\.${cls}\\s*\\{[^}]*background:\\s*var\\(--c-${key}-weak\\)[^}]*color:\\s*${colorExpr}`
  );
  ok(re.test(baseCss), `★ .badge.${cls} 底色 --c-${key}-weak + 字色 ${textVar ? `var(--${textVar}, --c-${key})` : `--c-${key}`}`);
}

/* 反向：如果又有人给 wire 写回 `.badge.ok { … }` 这类选择器，说明变量层被绕过了 */
const wireBadgeSelectors = themes.match(/\[data-theme='wire'\]\s+\.badge\.[a-z]+/g) || [];
ok(
  wireBadgeSelectors.length === 0,
  "★ 没有回退成 [data-theme='wire'] .badge.xx 选择器" +
    (wireBadgeSelectors.length ? ' → ' + wireBadgeSelectors.join(', ') : '')
);

section('6. 预览卡色值本身必须与主题底色可区分');

/* 卡面取 --tp-*-card 而不是 --bg，避免整片糊进设置页页面底。
 * 这里只锁「9 套各有卡面」这一条最低要求 —— 具体色值靠 WCAG 计算与肉眼确认，
 * 测试不该替设计定色。 */
const cardDecls = tpDecls.filter(d => d.part === 'card');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 删除 rainblue：预览卡计数回到 9 */
ok(cardDecls.length === 9, `9 套配色主题各有 --tp-*-card（实际 ${cardDecls.length}）`);

section('7. 无死变量');

/* 反向：定义了却没人用的 --tp-* 是「暂时保留」的典型形态。 */
const usedTp = new Set([...themeSection.matchAll(/var\((--tp-[a-z0-9-]+)\)/g)].map(m => m[1]));
const definedTp = new Set(tpDecls.map(d => `--tp-${d.theme}-${d.part}`));
const deadTp = [...definedTp].filter(t => !usedTp.has(t));
ok(deadTp.length === 0, '★ 没有定义了却没人引用的 --tp-*' + (deadTp.length ? ' → ' + deadTp.join(', ') : ''));

done();
