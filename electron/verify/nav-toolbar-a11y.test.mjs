/**
 * 导航栏皮肤按钮 + 皮肤浮层：无障碍文字与「单一切换入口」（Beta.347 改写，Beta.348 再改）。
 *
 * 【本场测试的前身】
 *   Beta.325 时这里锁的是「导航栏主题快捷切换」：四个纯图标按钮的 aria-label 齐备、
 *   主题按钮 tooltip 带具体主题名、cycleTheme 两分支 toast 都带主题名。
 *
 * 【为什么整体改写】
 *   用户 2026-11-05：「导航栏的皮肤切换按钮改为『皮肤』按钮，点击弹出皮肤浮层，
 *   把设置页的这个皮肤页面样式搬进去就行」。改造后结构变了，旧断言**不可能**继续成立：
 *     · 主题按钮不再循环切换 → cycleTheme / CYCLE / themeSwitchLabel 全部删除；
 *     · 按钮不再是纯图标 → 有可见文字「皮肤」，aria 口径从「切换主题（当前：X）」
 *       变为「打开皮肤选择器」；
 *     · 主题选择落到浮层里（点哪张卡就是哪套）→ 「切完提示当前主题名」的职责
 *       转移到 composables/useThemeActions，本场测试改为锁那个单一来源。
 *
 * 【Beta.348 再次改写：文字取消，回到纯图标】
 *   用户 2026-11-06：「导航栏的皮肤按钮用衣服图标，取消文字」。
 *   于是第①节的口径**反过来**锁：可见文字必须不在（连 `.tb-skin-text` 那条样式也不能留），
 *   图标必须是 `palette`，且 title / aria-label / aria-expanded / aria-haspopup 四项全在 ——
 *   纯图标按钮没有任何可见文字兜底，这四项就是唯一的读屏与悬停线索。
 *   旧断言「按钮显示文字走 t('shell.navSkin')」直接删掉而不是改成恒真：
 *   它锁的实现已被用户否决，留着只会变成一条永远不会红的空断言。
 *
 * 【图标为什么从 shirt 又换回 palette】
 *   用户 2026-11-06 看实机后：「有没有可爱圆润一点的衣服图标？如果没有的话，还是用回调色盘吧」。
 *   lucide-static 1.61.0 的衣物类图标只有 shirt 一个（另有 ribbon / crown，语义不对），
 *   而 shirt 尖领 + 直角袖口 + 方下摆，风格锐利、与本项目圆角线性图标不搭。
 *   既然库里没有更圆润的替代，就按用户给的第二选项换回 palette，**不自创衣物图形**。
 *   第①节因此同时锁「用 palette」与「不得再用 shirt」—— 防的是改回一半、两个图标同时留着。
 *
 * 【改写时坚持的不变量（没有因为改测试而放水）】
 *   1. **四类控件全部有可读线索**：四个按钮现在**都是纯图标**，均须 aria-label + title 齐备且走 i18n；
 *      皮肤按钮另外须声明 aria-expanded / aria-haspopup ——
 *      它是「展开浮层」的按钮，不声明的话读屏用户不知道点了会发生什么。
 *   2. **不出现硬编码字符串 aria-label**（必须走 t()）。
 *   3. **主题切换只有一个实现**：NavToolbar 不得再留第二份 setTheme 调用，
 *      切换动作统一由 useThemeActions 提供；浮层里的卡片直接复用设置页那一个组件。
 *   4. **浮层复用而非复制**：SkinPopup 必须引用 ThemeSection（flat），
 *      不得自己重画一套皮肤卡片 —— 这是用户原话「把设置页的这个皮肤页面样式搬进去」的字面要求。
 *
 * 运行：node electron/verify/nav-toolbar-a11y.test.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();

const read = p => readFileSync(path.join(root, p), 'utf8');
const NAV = 'src/components/NavToolbar.vue';
const POPUP = 'src/components/SkinPopup.vue';
const ACTIONS = 'src/composables/useThemeActions.js';
const SECTION = 'src/components/settings/ThemeSection.vue';
const SETTINGS = 'src/pages/SettingsPage.vue';

/** 取出 .vue 的 <template> 段 */
function tpl(src) {
  const m = /<template>([\s\S]*)<\/template>/.exec(src);
  return m ? m[1] : '';
}
/** 取出 .vue 的 <script setup> 段 */
function script(src) {
  const m = /<script setup>([\s\S]*)<\/script>/.exec(src);
  return m ? m[1] : '';
}
/** 剥掉行注释与块注释（静态断言只看代码，不看注释里的说明文字） */
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

const navSrc = read(NAV);
const navTpl = tpl(navSrc);
const navScript = stripComments(script(navSrc));

/* ── ① 皮肤按钮：纯图标（Beta.348），无障碍声明必须齐全 ──
 * ★ Beta.348 用户要求「导航栏的皮肤按钮用衣服图标，取消文字」。
 *   按钮从「图标 + 文字」回到纯图标，于是它和另外三个按钮一样，
 *   **title 与 aria-label 成为唯一可读线索**（见无障碍规矩：纯图标按钮二者缺一不可）。
 *   本节因此把口径反过来锁：文字必须不在，声明必须全在。 */
section('① 皮肤按钮：纯图标 + 完整无障碍声明');

// 按钮本体：抓 <button ...class="tb-btn tb-btn-skin"...> 到配对 > 之间的属性串
const skinBtnTag = (/<button\b[^>]*tb-btn-skin[\s\S]*?>/.exec(navTpl) || [''])[0];
ok(!!skinBtnTag, '找到皮肤按钮（class 含 tb-btn-skin）');

// 按钮内部内容（标签结束到配对 </button>）
const skinBtnInner = (() => {
  const i = navTpl.indexOf(skinBtnTag);
  if (!skinBtnTag || i < 0) return '';
  const j = navTpl.indexOf('</button>', i);
  return j > 0 ? navTpl.slice(i + skinBtnTag.length, j) : '';
})();

ok(
  /<Icon\s+name="palette"/.test(skinBtnInner),
  '★ 皮肤按钮用调色盘图标（Icon name="palette"，Lucide 调色盘本义）'
);
ok(
  !/name="shirt"/.test(skinBtnInner),
  '★ 不用衣服图标（Lucide 的 shirt 是尖领方下摆，风格锐利；库里没有更圆润的衣物类替代，已按用户指示换回调色盘）'
);
ok(
  !/tb-skin-text/.test(skinBtnInner) && !/\{\{\s*t\(/.test(skinBtnInner),
  '★ 按钮内不再有可见文字（无 .tb-skin-text、无插值文案）'
);

if (skinBtnTag) {
  ok(/:title="skinLabel"/.test(skinBtnTag), '★ 皮肤按钮 title 绑 skinLabel（悬停可见）');
  ok(
    /:aria-label="skinLabel"/.test(skinBtnTag),
    '★ 皮肤按钮 aria-label 绑 skinLabel（纯图标按钮的唯一读屏线索）'
  );
  ok(
    /:aria-expanded="skinOpen"/.test(skinBtnTag),
    '★ 声明 aria-expanded（浮层开合状态；纯图标按钮不声明的话读屏不知道现在是否已展开）'
  );
  ok(
    /aria-haspopup="dialog"/.test(skinBtnTag),
    '★ 声明 aria-haspopup="dialog"（告诉读屏「按下会出浮层」而不是「会就地切换」）'
  );
  ok(/@click="toggleSkin"/.test(skinBtnTag), '★ 点击是开/关浮层，不再是循环切主题');
}

// skinLabel 单一来源：一条 computed，title 与 aria-label 共用（不各写一句）
ok(
  /const skinLabel = computed\(\(\) => t\('shell\.navSkin'\)\)/.test(navScript),
  '★ skinLabel 是单一 computed（title 与 aria-label 同源，不各写一句）'
);

/* 去掉文字后，为「塞文字」而存在的那套样式必须一起消失，不留死 CSS */
const navStyle = (/<style[^>]*>([\s\S]*)<\/style>/.exec(navSrc) || ['', ''])[1];
ok(
  !/\.tb-skin-text\s*\{/.test(navStyle),
  '★ 不再残留 .tb-skin-text 样式（没有文字了，那块 CSS 就是死代码）'
);
ok(
  !/\.tb-btn-skin\s*\{[^}]*(min-width|grid-auto-flow)/.test(navStyle),
  '★ 皮肤按钮不再有 min-width / grid-auto-flow 覆盖（它现在与其它三个按钮同规格等分）'
);
ok(
  /\.tb-btn-skin\.on,[\s\S]{0,80}\.tb-btn-skin\[aria-expanded='true'\]/.test(navStyle),
  '★ 浮层打开时的高亮态保留（.on / [aria-expanded=true]），不随文字一起去掉'
);

/* ── ② 循环切换时代的残留必须清干净 ── */
section('② 不留「循环切主题」的残留实现');

for (const [name, re] of [
  ['cycleTheme', /function cycleTheme\s*\(/],
  ['CYCLE 常量', /const CYCLE\s*=/],
  ['THEME_ICONS', /const THEME_ICONS\s*=/],
  ['themeIconName', /const themeIconName\s*=/]
]) {
  ok(!re.test(navScript), `★ NavToolbar 不再保留 ${name}（按钮已改为打开浮层，不是状态循环）`);
}
ok(
  !/\bsetTheme\s*\(/.test(navScript),
  '★ NavToolbar 不直接调 setTheme（主题切换单一入口是 useThemeActions，避免第二份实现）'
);

/* ── ③ 其余三个纯图标按钮：aria-label + title 齐备 ── */
section('③ 三个纯图标按钮 aria-label / title 齐备');

const btnCount = (navTpl.match(/<button\b/g) || []).length;
const ariaCount = (navTpl.match(/:aria-label=/g) || []).length;
/* ★ Beta.380：工具栏从 4 个按钮变 5 个（新增全局搜索，从侧栏 nav-item 搬来）。
   这里锁的仍是「每个按钮都有 aria-label」这条不变量，故改成「数量相等」而不是写死 4 ——
   写死数字的断言每次加按钮都要改一遍，改的时候容易顺手放宽成 `>=`，那就再也拦不住漏写。 */
ok(
  btnCount >= 4 && btnCount === ariaCount,
  `每个工具栏按钮都绑定 :aria-label（button=${btnCount}, aria-label=${ariaCount}）`
);

// 负向查值：:aria-label="xxx" 是动态绑定（前面带冒号），只有裸 aria-label="字面量" 才算硬编码
const staticAria = /(?<!:)\baria-label="[^"]+"/.exec(navTpl);
ok(
  !staticAria,
  '无硬编码字符串 aria-label（全部走 t()）' + (staticAria ? ' → ' + staticAria[0] : '')
);

for (const [name, computedName] of [
  ['后退', 'backLabel'],
  ['前进', 'forwardLabel']
]) {
  ok(
    new RegExp(`const ${computedName} = computed`).test(navScript),
    `${name}按钮定义 ${computedName} computed（title/aria-label 单一来源）`
  );
  const titleBind = new RegExp(`:title="${computedName}"`).test(navTpl);
  const ariaBind = new RegExp(`:aria-label="${computedName}"`).test(navTpl);
  ok(titleBind && ariaBind, `${name}按钮 title 与 aria-label 同绑 ${computedName}`);
}
ok(
  /:title="t\('shell\.navRefresh'\)"[\s\S]*?:aria-label="t\('shell\.navRefresh'\)"/.test(navTpl) ||
    /:aria-label="t\('shell\.navRefresh'\)"[\s\S]*?:title="t\('shell\.navRefresh'\)"/.test(navTpl),
  "刷新按钮 title 与 aria-label 同为 t('shell.navRefresh')"
);

/* ── ④ 皮肤浮层：复用设置页那一张卡，不复制样式 ── */
section('④ 皮肤浮层复用 ThemeSection（用户原话：搬进去就行）');

ok(existsSync(path.join(root, POPUP)), 'SkinPopup.vue 存在');
const popSrc = read(POPUP);
const popTpl = tpl(popSrc);
const popScript = stripComments(script(popSrc));

ok(
  /import ThemeSection from '\.\/settings\/ThemeSection\.vue'/.test(popScript),
  '★ 浮层 import 的正是设置页那张卡（ThemeSection），不是另写一套'
);
ok(/<ThemeSection\b/.test(popTpl), '★ 模板里渲染 ThemeSection');
ok(/\bflat\b/.test(popTpl), '★ 以 flat 模式渲染（去掉卡片底，浮层里不再套一张卡）');
ok(
  /:themes="THEME_META"/.test(popTpl),
  '★ 主题清单来自 THEME_META（单一数据源，与设置页同一份，不内联硬编码主题清单）'
);
ok(
  /@choose="applyTheme"/.test(popTpl) && /@toggle-glass="toggleGlassMode"/.test(popTpl),
  '★ 切换动作接 useThemeActions（applyTheme / toggleGlassMode），浮层不自写 setTheme + toast'
);

// 浮层不得自己重画皮肤卡：出现 .theme-card 级别的样式即视为复制
// ★ 注意要剥注释：本文件的注释里就写着「没有复制 .theme-card / .t-preview」，
//   不剥的话运行说明会把断言自己证伪（这类"注释自证"是静态测试最常见的假警报）。
const popStyleRaw = (/<style[\s\S]*?>([\s\S]*?)<\/style>/.exec(popSrc) || ['', ''])[1];
const popStyle = stripComments(popStyleRaw).replace(/<!--[\s\S]*?-->/g, '');
ok(
  !/\.theme-card\s*\{/.test(popStyle) && !/\.t-preview\s*\{/.test(popStyle),
  '★ 浮层没有复制 .theme-card / .t-preview 皮肤卡样式（复用而非拷贝）'
);

// 无障碍：浮层是对话框语义，且有关闭按钮；Esc 与点外部都能收
ok(/role="dialog"/.test(popTpl), '★ 浮层 role="dialog"');
ok(/:aria-label="t\('shell\.skinPopupTitle'\)"/.test(popTpl), '★ 浮层有 aria-label（走 i18n）');
ok(
  /:title="t\('common\.close'\)"[\s\S]*?:aria-label="t\('common\.close'\)"/.test(popTpl),
  '★ 关闭按钮 title 与 aria-label 同源（走 i18n，无硬编码）'
);
ok(/e\.key === 'Escape'/.test(popScript), '★ Esc 可收起浮层');
ok(
  /document\.addEventListener\('mousedown', onDocMouseDown\)/.test(popScript) &&
    /if \(root && root\.contains\(e\.target\)\) return;/.test(popScript),
  '★ 点浮层外部收起（document 级 mousedown，且浮层内部点击不误伤）'
);
ok(
  /computeFixedPosition/.test(popScript),
  '★ 定位复用 utils/positionPopup（与 Dropdown 同一算法，不另写一份 getBoundingClientRect 计算）'
);
/* ★ 只查 .skin-mask 这一条规则块，不查整个 <style>。
 *   浮层自己的 .sk-popup 在 themes.css 里**应该**有 blur（浮层档），
 *   查全文会把那条正常规则也判成违规 —— 断言要落在「遮罩」这个具体对象上。 */
const maskRule = (/\.skin-mask\s*\{[^}]*\}/.exec(popStyle) || [''])[0];
ok(!!maskRule, '找到 .skin-mask 规则块');
ok(
  !/backdrop-filter/.test(maskRule),
  '★ 背板（.skin-mask）不带 backdrop-filter —— 带滤镜的祖先会成为 Backdrop Root，浮层自己的厚模糊会失效'
);

/* ── ⑤ 单一来源：切换动作只有一份实现 ── */
section('⑤ 主题切换动作单一来源');

ok(existsSync(path.join(root, ACTIONS)), 'useThemeActions.js 存在');
const actSrc = read(ACTIONS);
ok(/export async function applyTheme\s*\(/.test(actSrc), '★ 导出 applyTheme');
ok(/export async function toggleGlassMode\s*\(/.test(actSrc), '★ 导出 toggleGlassMode');
ok(
  /THEME_META\.find/.test(actSrc) && /t\(meta\.nameKey\)/.test(actSrc),
  '★ applyTheme 的 toast 带具体主题名（查 THEME_META.nameKey，不写死「自定义」）'
);

// 设置页改为引用，不再各写一份 setTheme + toast
const setSrc = read(SETTINGS);
const setScript = stripComments(script(setSrc));
ok(
  /const chooseTheme = applyTheme/.test(setScript) && /const toggleGlass = toggleGlassMode/.test(setScript),
  '★ 设置页复用 useThemeActions（同一份实现，两处入口不会各改一半）'
);
ok(
  !/await setTheme\(/.test(setScript) && !/await setGlassMode\(/.test(setScript),
  '★ 设置页不再保留自己的 setTheme / setGlassMode 调用（重复实现已删）'
);

/* ── ⑥ 字典：新 key 12 语言齐备 ── */
section('⑥ i18n：navSkin / skinPopupTitle 全语言齐备');

const LANGS = ['zh-CN', 'zh-TW', 'en', 'de', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru', 'ar'];
for (const l of LANGS) {
  const f = `src/i18n/parts/shell.${l}.js`;
  const v = read(f);
  ok(
    /^\s*navSkin:\s*'/m.test(v) && /^\s*skinPopupTitle:\s*'/m.test(v),
    `shell.${l} 有 navSkin 与 skinPopupTitle`
  );
  ok(!/^\s*navSwitchTheme:/m.test(v), `shell.${l} 已删除废弃的 navSwitchTheme（按钮不再是「切换主题」）`);
}

// 主题清单仍能被皮肤卡片完整覆盖（THEME_KEYS ⊆ THEME_LABEL_KEYS 的对称检查）
const themeSrc = read('src/store/modules/theme.js');
const themeKeysBody = /export const THEME_KEYS = \[([\s\S]*?)\]/.exec(themeSrc);
const metaBody = /const THEME_META = \[([\s\S]*?)\n\]/.exec(themeSrc);
ok(!!themeKeysBody && !!metaBody, 'theme.js 导出 THEME_KEYS 与 THEME_META');
if (themeKeysBody && metaBody) {
  const keys = [...themeKeysBody[1].matchAll(/'([^']+)'/g)].map(x => x[1]);
  const metaKeys = [...metaBody[1].matchAll(/key:\s*'([^']+)'/g)].map(x => x[1]);
  const miss = keys.filter(k => !metaKeys.includes(k));
  ok(
    miss.length === 0,
    `★ 浮层卡片覆盖全部 ${keys.length} 套主题（THEME_META 无缺）` + (miss.length ? ' → 缺：' + miss.join(',') : '')
  );
}

// 皮肤卡的 flat 分支必须真的去掉了卡片底，否则浮层里是「卡套卡」
const secTpl = tpl(read(SECTION));
ok(
  /:class="flat \? 'skin-flat' : 'card sec'"/.test(secTpl),
  '★ ThemeSection 的 flat 分支不挂 .card（否则浮层里卡片套卡片）'
);

done();
