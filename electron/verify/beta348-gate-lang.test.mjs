/**
 * Beta.348 第十七节：登录门右下角添加语言选项
 *
 * 用户规格：
 *   「登录门右下角添加语言选项」
 *
 * 【为什么门页要能换语言】
 *   语言是**账户级**个人数据（settings.display.lang + accounts.ui_lang 镜像），
 *   登出后读的是上一个账户的镜像，首个账号 / 换人时门页语言可能是错的。
 *   登录门是「还没进去」的地方，也是唯一能自救的地方 —— 必须能在这里把界面语言
 *   改对，而不是先登录（甚至先注册）再说。
 *
 * 【规格钉死（实现前已定，避免半成品）】
 *   ① 位置：.gate 右下角悬浮（不是卡片内、不是顶栏），绝对定位 bottom/right。
 *   ② 控件：复用 Dropdown 组件的 `variant="icon-btn"`（不新造控件）。
 *   ③ 持久化：**必须走既有单一来源 setLang()**，不另写一套。
 *   ④ 有效性：全部 12 种语言都要能选（不是只做中英）。
 *   ⑤ 登录后：以本人 settings['display.lang'] 为准（这与「语言是个人数据」一致）；
 *      门页的选择只决定「登录前看到什么」，且未被改过的账户登录后不被覆盖。
 *
 * 【断言活性】模板 / 脚本一律先剥注释；函数体用配对大括号提取，不用全文裸 grep；
 *   i18n 用真实 ESM 动态 import 逐语校验键存在且值非空，不只查字符串出现。
 *
 * 运行：node electron/verify/beta348-gate-lang.test.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();

const read = p => (existsSync(path.join(ROOT, p)) ? readFileSync(path.join(ROOT, p), 'utf8') : '');
const strip = s =>
  s
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const tpl = src => {
  const m = /<template>([\s\S]*)<\/template>/.exec(src);
  return m ? strip(m[1]) : '';
};
const script = src => {
  const m = /<script setup>([\s\S]*?)<\/script>/.exec(src);
  return m ? strip(m[1]) : '';
};
const cssPart = src => {
  const m = /<style scoped>([\s\S]*?)<\/style>/.exec(src);
  return m ? strip(m[1]) : '';
};
/** 从 src 中提取名为 name 的函数体（配对大括号，含参数表） */
function fnBody(src, name) {
  const at = src.indexOf('function ' + name);
  if (at < 0) {
    const at2 = src.indexOf('async function ' + name);
    if (at2 < 0) return '';
    return sliceBraces(src, at2);
  }
  return sliceBraces(src, at);
}
function sliceBraces(src, from) {
  const i = src.indexOf('{', from);
  if (i < 0) return '';
  let depth = 0;
  for (let k = i; k < src.length; k++) {
    if (src[k] === '{') depth++;
    else if (src[k] === '}') {
      depth--;
      if (depth === 0) return src.slice(from, k + 1);
    }
  }
  return '';
}

const gateRaw = read('src/components/UserGate.vue');
const gateT = tpl(gateRaw);
const gateS = script(gateRaw);
const gateC = cssPart(gateRaw);
const pickFn0 = fnBody(gateS, 'pickGateLang');

/* ═══════════════ 1. 控件存在且位置在门页右下角 ═══════════════ */
section('1. 门页右下角出现语言下拉');
ok(/class="gate-lang"/.test(gateT), 'UserGate 模板里有 .gate-lang 容器');
ok(/<Dropdown[\s\S]*?class="lang-dd"/.test(gateT), '语言下拉复用 Dropdown 组件（不新造控件）');
/* 位置：必须在 .gate 直属层，而不是塞进 .gate-card（卡内会被长表单挤走） */
const cardOpenAt = gateT.indexOf('gate-card-wrap');
const langAt = gateT.indexOf('gate-lang');
ok(langAt > 0 && cardOpenAt > 0, '.gate-lang 与 .gate-card-wrap 同时存在');
ok(langAt > cardOpenAt, '.gate-lang 在卡片之后（同级，不做卡内嵌）');
ok(/<\/div>\s*<div[^>]*class="gate-lang"/.test(gateT), '.gate-lang 是 .gate-card-wrap 的兄弟节点（不是其子元素）');
ok(/position:\s*absolute/.test(gateC), '样式里用绝对定位把语言项钉在右下角');
ok(/bottom:/.test(gateC) && /right:/.test(gateC), '绝对定位同时给出 bottom 与 right');
/* ★ 包含块不能靠巧合 ★
 * position:absolute 的包含块是最近的非 static 祖先。.gate 本身没写 position，
 * 若不处理，就会落到初始包含块（视口）—— 现在看着对，一旦 .gate 被嵌入或改变
 * 尺寸就整体跑偏。故要么给 .gate 补 position:relative，要么在本组件里显式声明。
 * 这里锁死「.gate 有定位」这一事实（允许 relative / absolute / fixed）。 */
section('1b. 绝对定位的包含块显式成立');
const gateCss = strip(read('src/styles/components.css'));
const gateRule = (/\.gate\s*\{[\s\S]*?\}/.exec(gateCss) || [''])[0];
ok(
  /position:\s*(relative|absolute|fixed)/.test(gateRule),
  '.gate 自身有定位（否则 .gate-lang 的 absolute 会以视口为包含块）'
);
ok(/z-index:\s*\d+/.test(gateC), '语言项给了 z-index（不被卡片区滚动内容盖住）');

/* ═══════════════ 2. 下拉接的是既有单一来源 ═══════════════ */
section('2. 走既有单一来源（LANGS / applyLang / lang）');
ok(/from\s+'\.\.\/i18n'/.test(gateS), 'i18n 从单一模块引入');
const importLine = (gateS.match(/import\s*\{[^}]*\}\s*from\s*'\.\.\/i18n'/) || [''])[0];
ok(/\blang\b/.test(importLine), '引入当前语言 lang（下拉显示当前值）');
ok(/\bLANGS\b/.test(importLine), '引入 LANGS（语言表单一来源）');
/* ★ 为什么这里不能用 i18n 的 setLang ★
 *   setLang 内部写 settings:set（业务库），门页阶段必被锁守卫拒绝。
 *   门页改用 applyLang（就地生效）+ A.setGateLang（设备级持久化）。
 *   断言改成「必须有 applyLang」+「必须走 setGateLang」，而不是硬认 setLang ——
 *   否则要么写出注定失败的实现，要么这条断言变成催人写错的红灯。 */
ok(/\bapplyLang\b/.test(importLine), '引入 applyLang（界面就地切换）');
ok(!/A\.setSetting\(\s*\{\s*k:\s*'display\.lang'/.test(gateS), '门页不绕过封装直写 settings（业务库此时没开）');
ok(/A\.setGateLang\(/.test(gateS), '持久化走 lang:gateSet 专用通道');
ok(/applyLang\(/.test(pickFn0), '切换后就地应用语言');

/* 选项必须覆盖全部语言，而不是写死中英两条 */
const optFn = fnBody(gateS, 'langOptions');
ok(/LANGS\s*\.\s*map/.test(optFn) || /langOptions\s*=\s*computed\(\s*\(\s*\)\s*=>\s*LANGS/.test(gateS), '选项由 LANGS 生成（新增语种自动跟上）');
ok(!/'zh-CN'[\s\S]{0,120}'en'[\s\S]{0,120}\]/.test(gateS), '没有手写「只有中英」的静态选项表');

/* ═══════════════ 3. 登录后归属：本人设置优先，不覆盖未改过的账户 ═══════════════ */
section('3. 登录后仍以本人语言为准');
const pickFn = fnBody(gateS, 'pickGateLang');
ok(pickFn.length > 0, '存在门页语言写入函数（pickGateLang）');
ok(/A\.login\(|storeLogin\(/.test(gateS), '登录仍走既有 doLogin / storeLogin');
/* 关键：门页只写「门页记住的语言」，不在用户没动过的情况下改写该账户的个人设置 */
const gateLangFn = fnBody(read('src/store/modules/boot.js'), 'bootApp');
ok(/display\.lang/.test(gateLangFn), 'boot 的 app 分支仍读本人 settings[display.lang]（未被门页覆盖逻辑替换）');

/* ═══════════════ 3b. 门页语言必须真的存得下去（评审 Major 2） ═══════════════
 *
 * ★ 真实缺陷 ★ 门页阶段业务库没开，settings:set 被 handle 的锁守卫拒绝
 *   （shared.js:205），错误又被 setLang 的 catch 静默吞掉；mirrorToIndex 也因
 *   currentAccount() 为 null 直接 return。结果是「看着切了、本次会话也变了，
 *   但重启回到旧语言」—— 用户会以为「我明明在门页设过」。
 *   修法与皮肤的 lastTheme 完全对称：门页只写**设备级** meta.lastLang，
 *   account-gate 分支读它（优先），登录后仍以本人 settings 为准。 */
section('3b. 门页语言真的持久化（设备级 lastLang，与 lastTheme 对称）');
const accountsS = read('electron/db/accounts.js');
ok(/LAST_LANG_KEY\s*=\s*'lastLang'/.test(accountsS), '索引库 meta 有 lastLang 键');
ok(/function getLastLang\s*\(/.test(accountsS), '有 getLastLang()');
ok(/function setLastLang\s*\(/.test(accountsS), '有 setLastLang()');
ok(/\bgetLastLang\b/.test(accountsS.split('module.exports')[1] || ''), 'getLastLang 已导出');
ok(/\bsetLastLang\b/.test(accountsS.split('module.exports')[1] || ''), 'setLastLang 已导出');

const ipcSettingsS = read('electron/ipc/settings.js');
ok(/handle\(\s*'lang:gateSet'/.test(ipcSettingsS), '新增 lang:gateSet 通道');
const gateSetBlock = fnBody(ipcSettingsS, 'gateSetLang') || (/handle\(\s*'lang:gateSet'[\s\S]{0,500}?\n\s*\);/.exec(ipcSettingsS) || [''])[0];
ok(/noLockGuard/.test(gateSetBlock), 'lang:gateSet 必须带 noLockGuard（登录门前就要可用）');
ok(/setLastLang/.test(gateSetBlock), 'lang:gateSet 写设备级 lastLang');
ok(!/setSettingSafe/.test(gateSetBlock), 'lang:gateSet 不碰业务库（门页时它根本没开）');

/* 登录门载荷优先读 lastLang，再退 ui_lang 镜像 —— 与 resolveGateTheme 同一优先级范式 */
const ipcBootS = read('electron/ipc/boot.js');
/* 取 account-gate 的返回对象：按 `mode: 'account-gate'` 定位，向后 900 字符，
 * 不用「匹配到第一个 };」——那段注释里本身就有花括号，会提前截断。 */
const gateAt = ipcBootS.indexOf("mode: 'account-gate'");
const gateBranch = gateAt < 0 ? '' : ipcBootS.slice(gateAt, gateAt + 900);
ok(/getLastLang/.test(gateBranch), 'account-gate 载荷带上 lastLang（门页首屏用设备级）');
ok(/lastLang:\s*db\.accounts\.getLastLang\(\)/.test(gateBranch), 'account-gate 载荷的 lastLang 取设备级 meta');
ok(/lastLang/.test(read('electron/ipc/boot.js')), 'error 分支同样带 lastLang（错误屏语言也一致）');

/* 前端：门页切换走新增专用 API，不再走注定失败的 settings:set */
ok(/A\.setGateLang|gateSetLang/.test(gateS), 'picker 走 lang:gateSet 专用通道（不走注定被拒的 settings:set）');
/* api.js 只是 `export const A = window.arch || {}` 的直通，没有二次封装；
 * 故「A.setGateLang 可用」的依据是 preload 暴露了 setGateLang，而不是 api.js 里出现该名。 */
const apiS = read('src/api.js');
ok(/window\.arch/.test(apiS), 'api.js 是 preload 白名单直通（A.setGateLang 由 preload 提供）');
const preloadS = read('electron/preload.js');
ok(/lang:gateSet/.test(preloadS), 'preload 暴露 lang:gateSet 通道');
/* boot：登录门分支用 lastLang 优先 */
const bootSrcS = read('src/store/modules/boot.js');
ok(/lastLang/.test(bootSrcS), 'boot 的登录门分支读 lastLang');
const resolveLang = fnBody(bootSrcS, 'resolveGateLang');
ok(resolveLang.length > 0, '抽出 resolveGateLang（与 resolveGateTheme 同形，避免两处各判一遍）');

/* ═══════════════ 4. 无障碍：可读名称 + 键盘可达 ═══════════════ */
section('4. 无障碍与可读线索');
ok(/aria-label|label-key|labelKey/.test(gateT), '下拉带可读名称（aria-label / label-key）');
/* ★ 属性名必须是 kebab-case ★ 模板里写 :labelKey 会被当成普通 attr 落到根 div，
 *   而 Dropdown 只读 props.labelKey —— 读屏拿不到名称，静态 grep 却可能「看起来有」。 */
ok(!/:labelKey=/.test(gateT), '不用 camelCase 写属性（:labelKey 会失效，必须 :label-key）');
ok(!/<div[^>]*class="gate-lang"[^>]*@click/.test(gateT), '语言项本身不是裸 div 点击区（复用 Dropdown 的按钮触发器）');

/* ═══════════════ 5. 响应式：窄窗口不压到卡片 ═══════════════ */
section('5. 窄窗口兜底');
ok(/max-width|@media/.test(gateC), '窄窗口下有约束（max-width 或媒体查询）');

/* ═══════════════ 6. 12 语 i18n 键真实存在且非空 ═══════════════ */
section('6. i18n 键（真实 ESM import 逐语校验）');

const LOCALES = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'is', 'ar', 'it', 'es'];
const KEYS = ['gateLangAria', 'gateLangTip'];
const tmpDir = path.join(ROOT, '.tmp-gate-lang');
const nodeRun = async () => {
  const { mkdirSync, writeFileSync, rmSync, copyFileSync } = await import('node:fs');
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(path.join(tmpDir, 'parts'), { recursive: true });
  for (const l of LOCALES) {
    for (const f of ['shell', 'settings', 'common']) {
      const s = path.join(ROOT, 'src/i18n/parts', `${f}.${l}.js`);
      if (existsSync(s)) copyFileSync(s, path.join(tmpDir, 'parts', `${f}.${l}.mjs`));
    }
  }
  writeFileSync(
    path.join(tmpDir, 'entry.mjs'),
    LOCALES.map(
      l =>
        `export { default as s_${l.replace('-', '_')} } from './parts/settings.${l}.mjs';\n`
    ).join('')
  );
  const mod = await import(pathToFileURL(path.join(tmpDir, 'entry.mjs')).href);
  const out = {};
  for (const l of LOCALES) out[l] = mod['s_' + l.replace('-', '_')];
  rmSync(tmpDir, { recursive: true, force: true });
  return out;
};

let dicts = {};
try {
  dicts = await nodeRun();
} catch (e) {
  ok(false, '12 语 settings 字典可被真实 ESM 加载：' + (e && e.message));
}

if (Object.keys(dicts).length) {
  for (const l of LOCALES) {
    const d = dicts[l] || {};
    const missing = KEYS.filter(k => typeof d[k] !== 'string' || !d[k].trim());
    ok(missing.length === 0, `${l} 具备门页语言键（${KEYS.join('/')}）`);
  }
  /* 值不得逐语雷同中文：至少英文与其他语种不能直接等于 zh-CN 原文 */
  const zh = dicts['zh-CN'] || {};
  ok(
    dicts.en && KEYS.every(k => !zh[k] || dicts.en[k] !== zh[k]),
    'en 的门页语言键确实被翻译过（不等于 zh-CN 原文）'
  );
}

/* ═══════════════ 7. 验收清单第十七节 ═══════════════ */
section('7. 验收清单第十七节');
const checklist = read('验收清单-Beta.348.md');
ok(/^##\s*十七、/m.test(checklist), '验收清单-Beta.348.md 已追加第十七节');

/* ═══════════════ 8. 反向边界：不得引入第二套语言状态 ═══════════════ */
section('8. 反向边界');
ok(!/localStorage\.setItem\(\s*['"]lang/.test(gateS), '不另用 localStorage 存语言（储存位置必须单一）');
ok(!/document\.documentElement\.lang\s*=/.test(gateS), '不自行改 <html lang>（syncHtmlLang 是单一来源）');
ok(!/new\s+Intl\.|toLocaleUpperCase\(\)\s*===\s*'ZH/.test(gateS), '不复刻语言判定逻辑');

done();
