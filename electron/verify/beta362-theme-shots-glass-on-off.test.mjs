/**
 * Beta.362 契约：新主题截图「毛玻璃开 / 关」皆有
 *
 * 【为什么要有这一场】
 *   Beta.361 把主题阵容落地为 light/dark/wire/cs16/halflife/dusk/forest/latte/aqua，
 *   但截图脚本 shots.js 只把玻璃开专项组里的旧三套名换成 forest/latte/aqua，遗漏有三：
 *     ① 玻璃开专项的主题循环仍缺 dusk（名单只有 8 套，与 9 套阵容不同源）；
 *     ② 默认 13 张组（毛玻璃关）的主题首页只截 dark/wire，四套新主题一张都没有；
 *     ③ 默认组从未显式 applyGlass(false) ——「毛玻璃关」这一态根本不可控：
 *        皮肤浮层段 skin-02 开过玻璃后没还原，后续 11/12/13、09/10 全带着 on 态，
 *        于是「关」截图名不副实。用户点名「新主题截图，毛玻璃开/关皆有」。
 *
 * 【本场锁什么】（全部静态读源码，不启动 Electron、不做实机截图）
 *   1. NEW_THEME_KEYS 单一来源 = dusk/forest/latte/aqua，且与 theme.js THEME_KEYS 同源；
 *      旧三套 bamboo/sandalwood/sky 在 shots.js 零残留（含注释）。
 *   2. 成对矩阵函数：遍历单一来源，每套主题显式 applyGlass(false) 拍 -glass-off、
 *      applyGlass(true) 拍 -glass-on，两次 capturePage 都在切状态之后；
 *      拍完 applyGlass(false) 还原状态；只改 <html data-glass>，绝不写设备级偏好。
 *   3. 默认组（毛玻璃关）在 app.quit() 之前调用成对函数 ——「关」态截图可产出。
 *   4. 玻璃开专项组主题循环补 dusk，且新命名不撞既有 glass-01..14。
 *   5. 既有产物防回归：13 张中文名、09/10、glass-01..14、skin 三张、
 *      SHOT_DIR / SHOT_GLASS / SHOT_ONLY 三开关全部一字不动。
 *   6. 注册进 npm test 编排器。
 *
 * 运行：node electron/verify/beta362-theme-shots-glass-on-off.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = rel => readFileSync(path.join(root, rel), 'utf8');

const shots = read('electron/shots.js');
const themeJs = read('src/store/modules/theme.js');
const runTests = read('scripts/run-tests.mjs');

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 删除 rainblue：玻璃开截图名单回到四套 */
const NEW = ['dusk', 'forest', 'latte', 'aqua'];
const OLD = ['bamboo', 'sandalwood', 'sky'];

/* 模板字符串 ${...} 会干扰花括号配平，等长掩码后再取函数体（长度不变，区间可复用）。 */
function mask(s) {
  return s.replace(/\$\{[^}]*\}/g, m => 'X'.repeat(m.length));
}
function fnBody(src, sigRe) {
  const m = sigRe.exec(mask(src));
  if (!m) return '';
  const open = src.indexOf('{', m.index);
  if (open < 0) return '';
  const masked = mask(src);
  let d = 0;
  for (let j = open; j < masked.length; j++) {
    if (masked[j] === '{') d++;
    else if (masked[j] === '}') {
      d--;
      if (d === 0) return src.slice(open + 1, j);
    }
  }
  return '';
}

/* ============ 1. 单一来源与阵容同源 ============ */
section('1. NEW_THEME_KEYS 单一来源 = 四套新主题，且与主题注册同源');

const keysDecl = /const NEW_THEME_KEYS\s*=\s*\[([^\]]*)\]/.exec(shots);
const declared = keysDecl ? [...keysDecl[1].matchAll(/'([^']+)'/g)].map(m => m[1]) : [];
ok(!!keysDecl, '★ shots.js 定义 NEW_THEME_KEYS 单一来源常量');
ok(
  declared.length === NEW.length && NEW.every(k => declared.includes(k)),
  `★ NEW_THEME_KEYS 恰为 dusk/forest/latte/aqua（实得 ${declared.join(',') || '空'}）`
);

const themeKeys = /export const THEME_KEYS\s*=\s*\[([^\]]*)\]/.exec(themeJs);
const registered = themeKeys ? [...themeKeys[1].matchAll(/'([^']+)'/g)].map(m => m[1]) : [];
for (const k of NEW) ok(registered.includes(k), `★ ${k} 在 theme.js 的 THEME_KEYS 里注册（阵容同源）`);
const shotsNoComments = shots.replace(/\/\*[\s\S]*?\*\//g, '');
for (const k of OLD) ok(!new RegExp(`'${k}'`).test(shotsNoComments), `★ shots.js 代码里不再出现旧主题 key '${k}'`);
for (const k of OLD) ok(!new RegExp(k, 'i').test(shots), `★ shots.js 含注释全文件也不残留 ${k}`);

/* ============ 2. 成对矩阵函数：开/关显式可控 ============ */
section('2. 成对矩阵函数：每套新主题显式切 glass off/on 各拍一张');

const matrix = fnBody(shots, /async function shootThemeGlassPairs\s*\(/);
ok(matrix.length > 0, '★ 存在 shootThemeGlassPairs 成对截图函数');
ok(
  /for\s*\(\s*const\s+\w+\s+of\s+NEW_THEME_KEYS\s*\)/.test(matrix),
  '★ 函数遍历 NEW_THEME_KEYS 单一来源（不另抄一份名单）'
);
ok(/applyGlass\(false\)/.test(matrix), '★ 函数内显式 applyGlass(false)（毛玻璃关）');
ok(/applyGlass\(true\)/.test(matrix), '★ 函数内显式 applyGlass(true)（毛玻璃开）');
ok(/-glass-off/.test(matrix) && /-glass-on/.test(matrix), '★ 函数产出 -glass-off 与 -glass-on 成对文件命名');
ok(/capturePage\(\)/.test(matrix), '★ 函数用 capturePage 出图');
ok(/writeFileSync/.test(matrix), '★ 函数把 PNG 落盘（SHOT_DIR 产物空间）');
ok(/e2e:goto',\s*'theme:'/.test(matrix), "★ 函数按主题切 e2e:goto 'theme:'+key");
ok(/e2e:goto',\s*'home'/.test(matrix), "★ 函数每态回到 'home' 首页再截");

/* 顺序：每种状态的 applyGlass 必须在它那次 capturePage 之前，且 off 在 on 之前。 */
const iOff = matrix.indexOf('applyGlass(false)');
const iOn = matrix.indexOf('applyGlass(true)');
const iOffCap = matrix.indexOf('capturePage()');
const iOnCap = matrix.indexOf('capturePage()', iOffCap + 1);
ok(iOff >= 0 && iOn > iOff, '★ 先关后开：applyGlass(false) 在 applyGlass(true) 之前');
ok(iOffCap > iOff && iOnCap > iOn && iOnCap > iOffCap, '★ 两次 capturePage 都在各自切状态之后（状态先落、后出图）');

/* 拍完还原：函数体尾部（第二次 capturePage 之后）必须还有一次 applyGlass(false)。 */
ok(/applyGlass\(false\)/.test(matrix.slice(iOnCap)), '★ 拍完还原 applyGlass(false)，不带 on 态进入后续流程');
ok(!/setGlassMode|getGlassMode|\.accounts\./.test(matrix), '★ 成对函数不写设备级偏好（不调 setGlassMode / accounts）');

/* applyGlass 本身必须是纯 dataset 实现（守 shots.js 既有约定）。 */
const applyGlassBody = fnBody(shots, /async function applyGlass\s*\(/);
ok(/dataset\.glass\s*=/.test(applyGlassBody), '★ applyGlass 只改 document.documentElement.dataset.glass（不写库）');
ok(
  !/setGlassMode|accounts|ipcRenderer/.test(applyGlassBody),
  '★ applyGlass 不落盘设备级偏好，避免「截个图把设置改了」'
);

/* 新 8 张命名不含中文，且不含旧三套字样（避开 standardize CJK 白名单与阵容漂移）。 */
const nameTpl = /`theme-\$\{[^}]+\}-\$\{[^}]+\}`|`theme-\$\{[^}]+\}-glass-(?:off|on)`/.test(matrix);
ok(
  nameTpl ||
    (/theme-/.test(matrix) &&
      !/[\u4e00-\u9fa5]/.test(
        matrix
          .split('\n')
          .filter(l => /theme-/.test(l))
          .join('\n')
      )),
  '★ 新截图命名走 theme-<key>-glass-<on|off> 模板，无中文、无硬编码主题名'
);

/* ============ 3. 默认组（毛玻璃关）接入 ============ */
section('3. 默认组在退出前调用成对函数，「关」态新主题截图可产出');

ok(/await shootThemeGlassPairs\(dir\)/.test(shots), '★ 默认组调用 shootThemeGlassPairs(dir)');
const callAt = shots.indexOf('await shootThemeGlassPairs(dir)');
const lastQuit = shots.lastIndexOf("require('electron').app.quit()");
ok(callAt > 0 && lastQuit > callAt, '★ 调用点在默认组 app.quit() 之前（保证会执行到）');
/* 成对函数只应由默认组调用一次；glass 组是开态专项，靠 Section 4 的 dusk 补齐。 */
ok(
  (shots.match(/await shootThemeGlassPairs\(dir\)/g) || []).length === 1,
  '★ 成对函数只在默认组调用一次（开态专项组不重复调用）'
);

/* ============ 4. 玻璃开专项组补 dusk、命名不撞车 ============ */
section('4. 玻璃开专项组主题名单补 dusk，与 10 套阵容对齐');

/* 抓「各主题各截一张首页」那个 for 的名单数组（含 forest 的那个）。 */
const themeLoopArr = /for\s*\(const\s*\[theme,\s*name\]\s*of\s*\[([\s\S]*?)\]\s*\)/.exec(shots);
const loopSrc = themeLoopArr ? themeLoopArr[1] : '';
const loopThemes = [...loopSrc.matchAll(/\['([^']+)',\s*'([^']+)'\]/g)].map(m => [m[1], m[2]]);
ok(loopThemes.length > 0, '★ 玻璃开专项组存在主题首页循环名单');
const loopKeys = loopThemes.map(t => t[0]);
for (const k of NEW) ok(loopKeys.includes(k), `★ 玻璃开专项组主题名单含 ${k}`);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 删除 rainblue：循环名单回到 8 套（+ list 里的 light = 9 套齐全） */
ok(loopKeys.length === 8, `★ 循环名单 8 套（+ list 里的 light = 9 套齐全，实得 ${loopKeys.length}）`);
for (const k of OLD) ok(!loopKeys.includes(k), `★ 玻璃开专项组不再有 ${k}`);

/* dusk 用全新编号，不撞既有 glass-01..14。 */
const duskEntry = loopThemes.find(t => t[0] === 'dusk');
ok(
  !!duskEntry && /^glass-15-home-dusk$/.test(duskEntry[1]),
  `★ dusk 用未占用的 glass-15-home-dusk（实得 ${duskEntry ? duskEntry[1] : '缺失'}）`
);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 删除 rainblue：glass-16 编号随主题撤下，编号区间回到 glass-15 止 */
ok(!loopThemes.some(t => t[0] === 'rainblue'), '★ 玻璃开专项组不再有 rainblue');
const glassNames = [...shots.matchAll(/'(glass-[^']+)'/g)].map(m => m[1]);
const dupGlass = glassNames.filter((n, i) => glassNames.indexOf(n) !== i);
ok(dupGlass.length === 0, `★ 所有 glass-* 产物名互不重复（重复：${[...new Set(dupGlass)].join(',') || '无'}）`);

/* ============ 5. 既有产物与开关一字不动（防回归） ============ */
section('5. 既有 13 张 / 09-10 / glass-01..14 / skin 三张 / 三开关全部保留');

const LEGACY_13 = [
  '01-首页-商务明亮',
  '02-分区-字段统计',
  '03-文档查看',
  '04-文档编辑器',
  '05-聚合管理',
  '06-搜索高亮',
  '07-设置',
  '08-关于',
  '11-设置-数据加密',
  '12-设置-操作日志-审计链',
  '13-设置-运行日志',
  '09-首页-商务暗黑',
  '10-首页-黑白线框'
];
for (const n of LEGACY_13) ok(shots.includes(n), `★ 既有产物名保留：${n}`);

const LEGACY_GLASS = [
  'glass-01-home-light',
  'glass-02-settings',
  'glass-about-light',
  'glass-region-light',
  'glass-post-light',
  'glass-03-home-dark',
  'glass-04-home-wire',
  'glass-05-home-forest',
  'glass-06-tray',
  'glass-07-home-cs16',
  'glass-08-home-halflife',
  'glass-09-home-latte',
  'glass-10-home-aqua',
  'glass-11-post-scrolled',
  'glass-12-post-sticky',
  'glass-13-region-dark',
  'glass-14-region-wire'
];
for (const n of LEGACY_GLASS)
  ok(shots.includes(`'${n}'`) || shots.includes(`${n}.png`), `★ 玻璃开专项既有产物保留：${n}`);
for (const n of ['skin-01-popup-light', 'skin-02-popup-glass', 'skin-03-popup-wire'])
  ok(shots.includes(n), `★ 皮肤浮层专项保留：${n}`);
for (const sw of ['SHOT_DIR', 'SHOT_GLASS', 'SHOT_ONLY']) ok(shots.includes(sw), `★ 截图开关保留：${sw}`);
ok(/ensureLoggedIn\(\)/.test(shots), '★ 登录门流程保留（截图不落在登录页）');
ok(
  /getSearchWindow\(\)/.test(shots) && /showSearchWindow\(\{ q:/.test(shots),
  '★ 搜索窗截图仍走独立窗口（不破坏 Beta.348 口径）'
);
ok(/capturePage\(\)/.test(shots), '★ 出图仍走 capturePage 管线');

/* ============ 6. 注册编排 ============ */
section('6. 注册进 npm test 编排器');
ok(runTests.includes('beta362-theme-shots-glass-on-off.test.mjs'), '★ scripts/run-tests.mjs 已注册本契约');

done();
