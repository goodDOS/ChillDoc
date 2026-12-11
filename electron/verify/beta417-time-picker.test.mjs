/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 新建契约：原生 time 输入改为自建主题化 TimePicker。
 *
 * Beta.417 契约：时间下拉不再原生
 *
 * 根因：原生 <input type="time"> 的输入框能被 CSS 染色，但弹出的时间滚轮
 *   由 Chromium/OS 绘制，主题管不到（截图实证）。与项目里「原生 <select>
 *   弹出面板管不了，所以自建 Dropdown」同源 —— 不是配色漏改，是控件选错。
 *
 * 全局解：新建 TimePicker，复用 DatePicker 已验证的 Teleport + 透明遮罩 +
 *   computeFixedPosition + pop 动画机制；列表从 24/60 范围派生，输出恒定 HH:MM。
 *   层级/尺寸/配色全走已有 token，不另造一套样式体系。
 */
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';
/* 「代码里还有没有原生控件」是代码事实，注释里提到它不算 —— 复用 stripCmt 单一实现剥注释后再断言 */
import { stripCmt } from './_attribution.mjs';

const { ok, section, done } = createHarness();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
const read = p => readFileSync(path.join(ROOT, p), 'utf8');

section('1. 原生 time 控件已根除（同类排查：全仓仅此一处）');
{
  const dialog = stripCmt(read('src/components/ReminderDialog.vue'));
  ok(!/type="time"/.test(dialog), '★ 提醒弹窗不再有原生 <input type="time">');
  ok(/<TimePicker\s+v-model="time"/.test(dialog), '★ 提醒弹窗改用自建 TimePicker 绑定 time');
  ok(/import TimePicker from '\.\/TimePicker\.vue'/.test(dialog), 'TimePicker 已 import');
  ok(!/\.rm-time\b/.test(dialog), '原生 .rm-time 专用样式已清除（不留死代码）');
}

section('2. TimePicker 架构：复用已有单一机制，不重复造轮子');
{
  const tp = read('src/components/TimePicker.vue');
  ok(/<Teleport to="body">/.test(tp), '★ 弹层 Teleport 到 body（与 DatePicker 同款，避免被弹窗 containing block 困住）');
  ok(/class="pop-mask"/.test(tp) && /name="pop"/.test(tp), '复用 components.css 的遮罩与 pop 动画，不另写一套');
  ok(/computeFixedPosition\(/.test(tp), '★ 定位调用 computeFixedPosition 单一算法');
  ok(!/Math\.(max|min)\(/.test(tp), '不内联视口翻转/夹紧逻辑（算法只在 positionPopup.js 一处）');
  ok(
    /Array\.from\(\{ length: 24 \}/.test(tp) && /Array\.from\(\{ length: 60 \}/.test(tp),
    '★ 小时/分钟列表从范围派生，不手抄 24 / 60 个数字'
  );
  ok(/import \{ padTime \} from '\.\.\/utils\/timefmt'/.test(tp), '★ 补零复用 timefmt 单一来源，不在组件内联');
  ok(!/padStart\(/.test(tp), '组件内无 padStart（standardize 铁律：时间格式唯一来源）');
}

section('3. 主题一致性（控件风格与 DatePicker 同源）');
{
  const tp = read('src/components/TimePicker.vue');
  ok(/height:\s*var\(--ctrl-h\)/.test(tp), '★ 触发器高度走 --ctrl-h（Beta.413 控件几何统一）');
  ok(/background:\s*var\(--surface\)/.test(tp), '触发器底色 var(--surface)，与搜索框/日期框同源');
  ok(/border-radius:\s*var\(--radius-sm\)/.test(tp), '触发器圆角 --radius-sm');
  ok(/z-index:\s*var\(--z-dropdown\)/.test(tp), '★ 弹层用全局刻度 --z-dropdown（与 .dp-popup 同级）');
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · wire 方角从「组件内各写一份」上收到 .pop-sheet 一处，本条改查「挂上该档 + 该档有 wire 规则」
  ok(
    /class="tp-popup pop-sheet"/.test(tp) && /\[data-theme='wire'\] \.pop-sheet/.test(read('src/styles/components.css')),
    '★ wire 主题方角加粗边框：时间浮层挂 .pop-sheet，规则只在浮层档一处'
  );
  ok(/\.tp-item\.on\s*\{[^}]*background:\s*var\(--accent\)/.test(tp), '选中项主题色高亮');
  ok(/prefers-reduced-motion/.test(tp), '减弱动效适配');
}

section('4. 交互不变量');
{
  const tp = read('src/components/TimePicker.vue');
  ok(
    tp.includes("emit('update:modelValue', `${h}:${minute.value || '00'}`)"),
    '★ 选小时后分钟缺省补 00，输出仍是 HH:MM'
  );
  ok(
    tp.includes("emit('update:modelValue', `${hour.value || '00'}:${m}`)"),
    '★ 选分钟后小时缺省补 00，输出仍是 HH:MM'
  );
  ok(/@mousedown\.self="open = false"/.test(tp), '点透明遮罩关闭弹层');
  ok(/e\.key === 'Escape'/.test(tp), 'Esc 关闭');
  ok(/split\(':'\)/.test(tp), '分量从单一 modelValue 拆出，不另存副本');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.427 · 新增第 6 节：时间弹层漏进毛玻璃浮层档（用户「时间卡片没毛玻璃」），并顺手做全浮层同类排查 */
section('6. 毛玻璃：时间弹层进浮层档（与 .dp-popup / .cp-popup 同档）');
{
  const themes = read('src/styles/themes.css');
  const tp = read('src/components/TimePicker.vue');

  /* ★ 判据必须落在「真实生效的 CSS」上，不能落在注释里。
     themes.css 的说明注释里逐条列着 `.dd-popup / .tp-popup …` 这些类名，
     直接用 indexOf 找选择器会先撞到注释 → 变异时把真实选择器删掉、注释还在，
     断言照样绿（本契约第一版就踩了，7 条变异漏 4 条）。
     做法：剥注释后再找，且**按整行锚定**（`^选择器,$`），不按子串。 */
  const css = stripCmt(themes);
  /* 取以 `head` 开头的那一组选择器（到该组规则体的 `{` 为止），返回选择器文本 */
  const groupSel = head => {
    const i = css.indexOf(head);
    if (i < 0) return '';
    const brace = css.indexOf('{', i);
    return brace < 0 ? '' : css.slice(i, brace);
  };
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · A 档组首行改为 .dd-popup（.sk-popup 已归面板档），锚点跟随
  const tierA = groupSel("html[data-glass='on'] .dd-popup,");
  const wireGroup = groupSel("html[data-theme='wire'] .dd-popup,");
  ok(tierA !== '' && wireGroup !== '', '★ 能定位到浮层档 A / wire 实底组（定位失败说明分组被改名）');

  ok(/\.tp-popup\s*,/.test(tierA), '★ .tp-popup 已进毛玻璃浮层档 A（否则实底 var(--surface) 把 blur 全挡住）');
  ok(/\.dp-popup\s*,/.test(tierA) && /\.cp-popup\s*,/.test(tierA), '同档的日期 / 取色浮层仍在（没有顺手挤掉）');

  /* 同一份类名清单还承担 wire 实底回退与「降低透明度」降级两处，
     一处漏配就会出现「毛玻璃开了仍是实底」或「降级后还是半透明」——
     三处必须同时包含，用同一份断言守住，避免下次新增浮层只补一处。 */
  ok(/\.tp-popup\s*,/.test(wireGroup), '★ wire 主题实底回退组里也有 .tp-popup');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 判据改为「选择器列表里有它」：440 删掉 .share-popup 后 .emoji-popup 成为组内末项（承接规则体，后面没有逗号），原「必须带逗号」的写法只是依赖了「它后面还有人」这一巧合 */
  ok(/\.emoji-popup\b/.test(wireGroup), '★ 同类排查：.emoji-popup 补进 wire 实底回退组（此前漏配）');

  /* 降级组：`@media` 里第一个 `{` 是 `html[data-glass='on'] { … }` 的变量复位块，
     不是选择器列表 —— 必须锚到**带 .card 的那一组**（= 退回实底的主组）再取选择器区。 */
  const dqStart = css.indexOf('@media (prefers-reduced-transparency: reduce)');
  const dqBlock = dqStart < 0 ? '' : css.slice(dqStart);
  const dqAnchor = dqBlock.indexOf("html[data-glass='on'] .card,");
  const dqSel = dqAnchor < 0 ? '' : dqBlock.slice(dqAnchor, dqBlock.indexOf('{', dqAnchor));
  ok(dqSel !== '', '★ 能定位到降级组的实底回退选择器列表（定位失败说明分组被改名）');
  ok(/html\[data-glass='on'\] \.tp-popup\s*,/.test(dqSel),
    '★ 「降低透明度」降级组里也有 .tp-popup');

  /* 组件侧：非毛玻璃态必须是**真实底**。
     ★ CloseBook.430 改写原因：Beta.427 写的是 `var(--glass-fill-float, var(--surface))`，
     当时以为 `--glass-fill-float` 只在 `html[data-glass='on']` 下有值；但 Beta.349
     已把它提升到 `:root`，fallback 永远不会触发 —— 关掉毛玻璃时弹层仍是 22% 半透明
     且没有 blur（用户看到「透明塑料片」）。现在直接给 `var(--surface)`，
     毛玻璃态由 themes.css 的浮层档 A 覆盖（0-2-1 > 0-1-0）。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 断言随修复翻转：非玻璃态改纯实底，且不得再出现 glass-fill-float */
  ok(/background:\s*var\(--surface\);/.test(tp) && !/background:\s*var\(--glass-fill-float/.test(tp),
    '★ 组件底色写实底 var(--surface)：非毛玻璃态不透明（毛玻璃态由浮层档 A 覆盖）');
  ok(!/(?:^|\n)\s*(?:-webkit-)?backdrop-filter/.test(tp),
    '★ 组件自身不写 backdrop-filter（一旦自带滤镜它就是 Backdrop Root，后代滤镜全失效）');
}

done();
