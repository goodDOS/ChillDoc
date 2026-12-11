/**
 * CloseBook.442：把「同一职责两处实现」再清一遍
 *
 * 用户原话：「检查还有哪里两份规则、把数值抄成一样」
 *
 * 【这一轮找到的三类重复（都是「看起来各写一份没事，改一处就分叉」）】
 *   ① 菜单浮层行为三份：ContextMenu / NavPopupMenu / UserMenu 各写一遍
 *      moveHighlight + onDocKey + onDocMouseDown + wheel/resize + 四个监听器注册注销。
 *      已经分叉：只有右键菜单对 Tab 调 preventDefault；跳过判据也各写一遍。
 *      → 抽 src/composables/usePopupMenu.js，差异（isSelectable / preventTab / isInside）变显式参数。
 *   ② 控件浮层皮肤四份：ColorPicker / DatePicker / TimePicker / EmojiPicker 各写一遍
 *      逐字相同的 7 条（底 / 字色 / 描边 / 圆角 / 阴影 / 不可选中 / 变换原点），
 *      外加三份相同的 wire 方角特例。
 *      → 抽 components.css 的 .pop-sheet 一档，四处只挂类。
 *   ③ 代码推导两份：CopyTargetDialog 的占位提示与 lanshare 的生成算法各写一遍
 *      （连注释都在承诺「与后端一致」）。一旦一处改口径，用户看到的提示就是假的。
 *      → 规则（正则 / 截断长度 / 兜底值）上收 shared/doc-code-rules.json，两端读同一份。
 *
 * 本契约锁三件事：
 *   A. 三份菜单行为已合一：公共实现有全套键与监听，三个组件都接上且自己不再写一份
 *   B. 四个控件浮层只挂 .pop-sheet：皮肤与 wire 方角全站各只有一处定义
 *   C. 代码推导规则只有一个 JSON：两端都读它，源码里不再出现旧字面量
 *
 * 运行：node electron/verify/beta442-duplicate-rules.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 直接 import 抽出的纯函数，用用例证明行为（不只查字符串）
import { nextMenuIndex } from '../../src/composables/menuIndex.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
const stripHtml = (s) => s.replace(/<!--[\s\S]*?-->/g, '');

const popupMenu = strip(read('src/composables/usePopupMenu.js'));
const ctxMenu = read('src/components/ContextMenu.vue');
const navPopup = read('src/components/NavPopupMenu.vue');
const userMenu = read('src/components/UserMenu.vue');
const componentsCss = read('src/styles/components.css');

const PICKERS = [
  ['src/components/ColorPicker.vue', 'cp-popup'],
  ['src/components/DatePicker.vue', 'dp-popup'],
  ['src/components/TimePicker.vue', 'tp-popup'],
  ['src/components/post/EmojiPicker.vue', 'emoji-popup']
];

/* ============ A. 菜单浮层行为：三份 → 一份 ============ */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 本节守「公共实现有全套键与监听 + 三个组件只接线不自写」 */
section('A. 菜单键盘 / 关闭行为只有一份（usePopupMenu）');

ok(/export function usePopupMenu/.test(popupMenu), '公共实现导出 usePopupMenu');
/* 只看 onKey 函数体：全文查字符串会被同函数里的其它 Escape（如 preventDefault 的条件）满足 ——
   变异实测过：删掉「Escape 关闭」分支后，preventDefault 那行仍让全文断言为真。 */
const onKeyBody = (/function onKey\(e\)\s*\{[\s\S]*?\n {2}\}/.exec(popupMenu) || [''])[0];
ok(onKeyBody !== '', '找到 onKey 函数体');
for (const key of ['ArrowDown', 'ArrowUp', 'Enter']) {
  ok(new RegExp(`e\\.key === '${key}'`).test(onKeyBody), `onKey 处理 ${key}`);
}
ok(
  /e\.key === 'Escape' \|\| e\.key === 'Tab'\)\s*\{[\s\S]{0,240}onClose\(\)/.test(onKeyBody),
  '★ Esc / Tab 走同一关闭分支，且分支体里真的调 onClose'
);
ok(/function move\(delta\)/.test(popupMenu), '公共实现有高亮移动');
ok(/nextMenuIndex\(items\(\), highlight\.value, delta, isSelectable\)/.test(popupMenu), '★ 移动走纯函数 nextMenuIndex，判据由调用方给');

/* 行为用例（不是「源码里有这行」）：跳过分隔线 / 禁用项、回绕、空列表 */
const SEL = (x) => !x.sep && !x.disabled;
const LIST = [{ sep: true }, { k: 1 }, { k: 2, disabled: true }, { k: 3 }];
ok(nextMenuIndex([], 0, 1, SEL) === -1, '空列表 → -1（调用方据此不改高亮）');
ok(nextMenuIndex(LIST, -1, 1, SEL) === 1, '无高亮时向下：跳过首项分隔线');
ok(nextMenuIndex(LIST, 1, 1, SEL) === 3, '向下跳过禁用项');
ok(nextMenuIndex(LIST, 3, 1, SEL) === 1, '到底回绕，并跳过首项分隔线');
ok(nextMenuIndex(LIST, 1, -1, SEL) === 3, '向上从首项回绕到末项');
ok(/addEventListener\('keydown'/.test(popupMenu) && /addEventListener\('mousedown'/.test(popupMenu), '公共实现注册 keydown + mousedown');
ok(/addEventListener\('wheel'/.test(popupMenu) && /addEventListener\('resize'/.test(popupMenu), '公共实现注册 wheel + resize');
ok(/onBeforeUnmount\(\(\) => \{[\s\S]{0,600}removeEventListener\('keydown'/.test(popupMenu), '★ 卸载时注销 keydown（否则死实例继续吃按键）');
ok(/preventTab/.test(popupMenu), 'Tab 是否阻止默认作为显式参数（右键菜单与普通浮层的差异不再靠「谁抄漏了」）');

for (const [path, name] of [
  ['src/components/ContextMenu.vue', '右键菜单'],
  ['src/components/NavPopupMenu.vue', '更多浮层'],
  ['src/components/UserMenu.vue', '用户菜单']
]) {
  const src = strip(read(path));
  ok(/usePopupMenu\(\{/.test(src), `★ ${name}接上公共实现`);
  ok(!/function moveHighlight/.test(src), `★ ${name}不再自写 moveHighlight`);
  ok(!/function onDocKey/.test(src), `★ ${name}不再自写 onDocKey`);
  ok(!/addEventListener\('keydown'/.test(src), `★ ${name}不再自己注册 document keydown`);
}

ok(/preventTab: true/.test(strip(ctxMenu)), '★ 右键菜单显式声明 preventTab: true（编辑器场景）');
ok(
  /isSelectable: \(it\) => !it\.disabled && !it\.sep/.test(strip(ctxMenu)),
  '★ 右键菜单的判据：禁用项与分隔线都不高亮'
);
ok(
  /isInside: \(t\) =>[\s\S]{0,160}anchorEl/.test(strip(navPopup)),
  '★ 更多浮层把触发按钮（anchorEl）作为 isInside 传入（否则 hover 已开 → 按下按钮会闪）'
);

/* ============ B. 控件浮层皮肤：四份 → 一份 ============ */
section('B. 四个控件浮层共用 .pop-sheet（皮肤与 wire 各一份）');

const sheetRule = (() => {
  const m = /\.pop-sheet\s*\{([\s\S]*?)\n\}/.exec(componentsCss);
  return m ? m[1] : '';
})();
ok(sheetRule !== '', 'components.css 定义了 .pop-sheet 一档');
for (const prop of ['background', 'color', 'border:', 'border-radius', 'box-shadow']) {
  ok(new RegExp(`${prop}`).test(sheetRule), `.pop-sheet 含 ${prop.trim()}（皮肤完整）`);
}
ok(/user-select: none/.test(sheetRule), '.pop-sheet 不可选中（色板 / 日历拖动时不选字）');
ok(
  /\[data-theme='wire'\] \.pop-sheet\s*\{[^}]*border-width: 1\.2px[^}]*border-radius: 0/.test(componentsCss),
  '★ wire 方角由 .pop-sheet 一处提供（四个组件不再各写一份）'
);

for (const [path, cls] of PICKERS) {
  const src = read(path);
  const tpl = stripHtml(src);
  const css = strip(src);
  ok(new RegExp(`class="${cls} pop-sheet"`).test(tpl), `★ ${path.split('/').pop()} 浮层挂 pop-sheet`);
  ok(
    !new RegExp(`\\.${cls}\\s*\\{[^}]*background: var\\(--surface\\)`).test(css),
    `★ ${cls} 不再自写皮肤底色（交给 .pop-sheet）`
  );
  ok(
    !new RegExp(`\\[data-theme='wire'\\] \\.${cls}`).test(css),
    `★ ${cls} 不再自写 wire 方角（交给 .pop-sheet）`
  );
}

/* 反证：同一份皮肤不该在别处再出现一次 */
for (const [path, cls] of PICKERS) {
  const css = strip(read(path));
  ok(!/box-shadow: var\(--shadow-lg\)/.test(css), `${cls} 组件内不再出现 --shadow-lg（皮肤只在 .pop-sheet）`);
}

/* ============ C. 代码推导规则：两份 → 一份 JSON ============ */
section('C. 代码推导规则只有一份（shared/doc-code-rules.json）');

const rulesRaw = read('shared/doc-code-rules.json');
const rules = JSON.parse(rulesRaw);
ok(typeof rules.stripPattern === 'string' && rules.stripPattern.length > 0, '规则含 stripPattern');
ok(Number.isInteger(rules.maxLength) && rules.maxLength > 0, '规则含正整数 maxLength');
ok(typeof rules.fallback === 'string' && rules.fallback.length > 0, '规则含 fallback');

const targetDialog = strip(read('src/components/CopyTargetDialog.vue'));
const lanShare = strip(read('electron/ipc/lanshare.js'));

ok(/doc-code-rules\.json/.test(targetDialog), '★ 渲染层占位提示读同一份规则');
ok(/doc-code-rules\.json/.test(lanShare), '★ 主进程生成代码读同一份规则');
ok(/CODE_RULES\.stripPattern/.test(targetDialog) && /CODE_RULES\.stripPattern/.test(lanShare), '两端都用规则里的正则');
ok(/CODE_RULES\.maxLength/.test(targetDialog) && /CODE_RULES\.maxLength/.test(lanShare), '两端都用规则里的截断长度');
ok(/CODE_RULES\.fallback/.test(targetDialog) && /CODE_RULES\.fallback/.test(lanShare), '两端都用规则里的兜底值');

ok(!/slice\(0, 12\)/.test(targetDialog) && !/slice\(0, 12\)/.test(lanShare), '★ 两端都不再硬编码截断长度 12');
ok(!/'LAN'/.test(targetDialog) && !/'LAN'/.test(lanShare), "★ 两端都不再硬编码兜底值 'LAN'");
ok(!/\[\^A-Za-z0-9\]/.test(targetDialog) && !/\[\^A-Za-z0-9\]/.test(lanShare), '★ 两端都不再硬编码正则');

/* 打包必须带上 shared/：否则主进程在安装包里 require 不到 */
const pkg = JSON.parse(read('package.json'));
const files = pkg.build?.files || [];
ok(files.includes('shared/**/*'), '★ electron-builder 的 files 含 shared/**/*（否则打包版主进程崩）');

/* ============ D. 两处「同一组映射」也已合一 ============ */
section('D. 卡片身份与字段类型映射：各只有一份');

const statMeta = read('src/components/home/statMeta.js');
const statCards = strip(read('src/components/home/StatCards.vue'));
const statDetail = strip(read('src/components/home/StatDetail.vue'));
ok(/export const STAT_META/.test(statMeta), 'STAT_META 单独成文件');
for (const k of ['docs', 'usage', 'clean', 'security', 'lan', 'login']) {
  ok(new RegExp(`${k}: \\{ title: 'home\\.`).test(statMeta), `STAT_META 含 ${k}`);
}
ok(/from '\.\/statMeta'/.test(statCards) && /from '\.\/statMeta'/.test(statDetail), '★ 卡片与详情都从同一份取');
ok(!/docs: 'home\.docOverview'/.test(statCards) && !/docs: 'home\.docOverview'/.test(statDetail), '★ 两组件都不再自留映射字面量');
ok(/STAT_META\.docs\.title/.test(statCards) && /STAT_META\[key\]\.title/.test(statCards), '卡片标题来自 STAT_META');
ok(/STAT_META\[props\.dk\]/.test(statDetail), '详情标题与图标来自 STAT_META');

const fieldTypes = read('src/components/taxonomy/fieldTypes.js');
const fieldModal = strip(read('src/components/taxonomy/FieldModal.vue'));
const taxonomyPage = strip(read('src/pages/Taxonomy.vue'));
ok(/export const FIELD_TYPE_KEYS/.test(fieldTypes), 'FIELD_TYPE_KEYS 单独成文件');
for (const k of ['text', 'textarea', 'number', 'date', 'select', 'url']) {
  ok(new RegExp(`${k}: 'taxonomy\\.fieldType`).test(fieldTypes), `FIELD_TYPE_KEYS 含 ${k}`);
}
ok(/from '\.\/fieldTypes'/.test(fieldModal) && /from '\.\.\/components\/taxonomy\/fieldTypes'/.test(taxonomyPage), '★ 弹窗与列表都从同一份取');
ok(!/text: 'taxonomy\.fieldTypeText'/.test(fieldModal) && !/text: 'taxonomy\.fieldTypeText'/.test(taxonomyPage), '★ 两处都不再自留映射字面量');

/* ============ E. 元断言 ============ */
section('D. 契约自身已登记');
const runTests = read('scripts/run-tests.mjs');
ok(runTests.includes('beta442-duplicate-rules.test.mjs'), '已注册进 npm test 编排');
const ledger = read('electron/verify/attribution-ledger.mjs');
ok(/beta442-duplicate-rules\.test\.mjs/.test(ledger), '追溯台账登记了本契约');

done();
