/**
 * Beta.383 契约：交互动画模块单一来源（src/styles/animations.css）
 *
 * 【为什么要有这一场】
 *   本轮之前，每个交互组件都自己手写一份进出场 @keyframes：
 *     · ctx-in/out（ContextMenu）、dd-in/out（Dropdown）、pop-in/out（components.css）
 *       三者逐字相同；
 *     · sk-pop/sk-out（SkinPopup）只差 2px；
 *     · nav-pop-in/out-right/left（NavPopupMenu）是同一套的左右镜像；
 *     · drawer / modal / mask 各自一份；
 *     · arc-spin（components.css）、fl-spin（FloatLog）、ls-spin（LanShare）完全相同。
 *   改一处曲线要改七八个文件，漏一个就「这一个面板手感不对」，而且没人会发现。
 *   Beta.365 已把旋转收敛为全局 .spin-icon 并加了断言，本轮把同一口径扩到全部交互动画。
 *
 * 【这一场锁什么】
 *   ① 模块存在且完整（令牌 + ax-* 关键帧 + 给新组件直接用的 Transition 工具类）；
 *   ② 反向锁：旧本地关键帧必须已从各文件删除（不是「模块建了但旧帧还留着」）；
 *   ③ 活性锁：包装类必须真的指向 ax-*（不是「关键帧躺着没人用」）；
 *   ④ 数值等价：收拢时不得把位移/缩放/遮罩属性改丢（观感不能变）；
 *   ⑤ reduced-motion：新工具类在减弱动效下必须停；
 *   ⑥ 刻意保留项：开屏 app-fade-in 与主题 glass-* 不得被误删。
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = rel => readFileSync(path.join(root, rel), 'utf8');
const exists = rel => existsSync(path.join(root, rel));

// 剥掉 CSS 块注释：注释里常提到选择器名（如「.modal-mask > .modal」「.sp-drawer 的 blur」），
// 不剥会让 indexOf 命中注释、取到错误规则的块内容。
function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** 取 @keyframes name { … } 的块内容（花括号配平，能跨 from/to 嵌套） */
function kf(css, name) {
  css = stripComments(css);
  const m = new RegExp(`@keyframes\\s+${name}\\s*\\{`).exec(css);
  if (!m) return null;
  const start = css.indexOf('{', m.index);
  let depth = 0;
  for (let i = start; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (!depth) return css.slice(start + 1, i);
    }
  }
  return null;
}

/** 取某个选择器块的内容（从 selector 字面量到配对的 }） */
function block(css, selector) {
  css = stripComments(css);
  const i = css.indexOf(selector);
  if (i < 0) return null;
  const start = css.indexOf('{', i);
  if (start < 0) return null;
  if (css.slice(i + selector.length, start).includes('}')) return null;
  let depth = 0;
  for (let k = start; k < css.length; k++) {
    if (css[k] === '{') depth++;
    else if (css[k] === '}') {
      depth--;
      if (!depth) return css.slice(start + 1, k);
    }
  }
  return null;
}

const MODULE = 'src/styles/animations.css';

section('1. 动画模块存在且完整');

{
  ok(exists(MODULE), `${MODULE} 已创建（交互动画唯一来源）`);
  const css = exists(MODULE) ? read(MODULE) : '';

  // 令牌：时长 / 曲线 / 位移 / 缩放
  ok(/--ax-dur-base\s*:\s*0\.14s/.test(css), '定义 --ax-dur-base（统一时长令牌）');
  ok(/--ax-ease-out\s*:\s*cubic-bezier\(0\.2,\s*0\.8,\s*0\.3,\s*1\)/.test(css), '定义 --ax-ease-out（统一曲线令牌）');
  ok(/--ax-shift-sm\s*:\s*4px/.test(css) && /--ax-shift-lg\s*:\s*8px/.test(css), '定义位移令牌 --ax-shift-sm / --ax-shift-lg');
  ok(/--ax-scale\s*:\s*0\.98/.test(css), '定义缩放令牌 --ax-scale');

  // 关键帧齐备
  const names = [
    'ax-fade-in',
    'ax-fade-out',
    'ax-drop-in',
    'ax-pop-in',
    'ax-pop-out',
    'ax-rise-in',
    'ax-rise-out',
    'ax-slide-right-in',
    'ax-slide-right-out',
    'ax-slide-left-in',
    'ax-slide-left-out',
    'ax-drawer-in',
    'ax-drawer-out',
    'ax-modal-in',
    'ax-modal-out',
    'ax-mask-in',
    'ax-mask-out',
    'ax-spin',
    'ax-shake',
    'ax-pulse-ring',
    'ax-pulse-glow',
    'ax-pulse-fade'
  ];
  const missing = names.filter(n => !new RegExp(`@keyframes\\s+${n}\\s*\\{`).test(css));
  ok(missing.length === 0, `${names.length} 条规范关键帧齐备` + (missing.length ? ' → 缺：' + missing.join(', ') : ''));

  // 给新组件直接用的通用 Transition 工具类
  const tnames = ['ax-pop', 'ax-fade', 'ax-rise', 'ax-slide-right', 'ax-slide-left', 'ax-drawer', 'ax-modal'];
  const tmissing = tnames.filter(n => !new RegExp(`\\.${n}-enter-active\\s*\\{`).test(css));
  ok(tmissing.length === 0, '通用 Transition 工具类齐备（新组件写 name="ax-pop" 即可）' + (tmissing.length ? ' → 缺：' + tmissing.join(', ') : ''));
}

section('2. 反向锁：组件不得再自写重复关键帧');

{
  const cases = [
    ['src/components/ContextMenu.vue', ['ctx-in', 'ctx-out']],
    ['src/components/Dropdown.vue', ['dd-in', 'dd-out']],
    ['src/styles/components.css', ['pop-in', 'pop-out', 'arc-spin']],
    ['src/components/NavPopupMenu.vue', ['nav-pop-in-right', 'nav-pop-out-right', 'nav-pop-in-left', 'nav-pop-out-left']],
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 从「本地关键帧不得存在」的清单里移除 sk-fade-out：
       它其实是**原本就有的**本地名字（Beta.353 的淡出），Beta.434 给它补的是「末帧 visibility:hidden」，
       属于该名字的本职，不是给通用动画再造一份副本。清单其余三项（sk-fade-in / sk-pop / sk-out）照旧禁止。 */
    ['src/components/SkinPopup.vue', ['sk-fade-in', 'sk-pop', 'sk-out']],
    ['src/components/SharePanel.vue', ['drawer-in', 'drawer-out']],
    ['src/styles/base.css', ['modal-in', 'modal-out', 'mask-in', 'mask-out', 'fadein']],
    ['src/components/FloatLog.vue', ['pulse-dot', 'fl-spin', 'fl-err-shake']],
    ['src/pages/LanShare.vue', ['ls-spin']],
    ['src/components/settings/ImageInventory.vue', ['ii-thumb-breathe']],
    ['src/App.vue', ['pulse-readonly']]
  ];
  const bad = [];
  for (const [file, names] of cases) {
    const src = stripComments(read(file));
    for (const n of names) {
      if (new RegExp(`@keyframes\\s+${n}\\s*\\{`).test(src)) bad.push(`${file} 仍定义 @keyframes ${n}`);
    }
  }
  ok(bad.length === 0, `${cases.length} 处旧本地关键帧已删除（单一来源）` + (bad.length ? ' → ' + bad.join(' | ') : ''));
}

section('3. 活性锁：包装类真的指向 ax-*');

{
  const ctx = read('src/components/ContextMenu.vue');
  const ctxIn = block(ctx, '.ctx-enter-active');
  const ctxOut = block(ctx, '.ctx-leave-active');
  ok(ctxIn && /ax-pop-in/.test(ctxIn), 'ContextMenu 的 .ctx-enter-active → ax-pop-in');
  ok(ctxOut && /ax-pop-out/.test(ctxOut), 'ContextMenu 的 .ctx-leave-active → ax-pop-out');

  const dd = read('src/components/Dropdown.vue');
  ok(/ax-pop-in/.test(block(dd, '.dd-enter-active') || ''), 'Dropdown 的 .dd-enter-active → ax-pop-in');
  ok(/ax-pop-out/.test(block(dd, '.dd-leave-active') || ''), 'Dropdown 的 .dd-leave-active → ax-pop-out');

  const comp = read('src/styles/components.css');
  ok(/ax-pop-in/.test(block(comp, '.pop-enter-active') || ''), 'components.css 的 .pop-enter-active → ax-pop-in');
  ok(/ax-spin/.test(block(comp, '.spin-icon') || ''), 'components.css 的 .spin-icon → ax-spin');

  const nav = read('src/components/NavPopupMenu.vue');
  ok(/ax-slide-right-in/.test(block(nav, '.ctx-menu.nav-pop.nav-pop-right.ctx-enter-active') || ''), 'NavPopupMenu 右侧入场 → ax-slide-right-in');
  ok(/ax-slide-right-out/.test(block(nav, '.ctx-menu.nav-pop.nav-pop-right.ctx-leave-active') || ''), 'NavPopupMenu 右侧退场 → ax-slide-right-out');
  ok(/ax-slide-left-in/.test(block(nav, '.ctx-menu.nav-pop.nav-pop-left.ctx-enter-active') || ''), 'NavPopupMenu 左侧入场 → ax-slide-left-in');

  const sk = read('src/components/SkinPopup.vue');
  ok(/ax-fade-in/.test(block(sk, '.sk-enter-active') || ''), 'SkinPopup 外层显隐 → ax-fade-in');
  ok(/ax-rise-in/.test(block(sk, '.sk-enter-active .sk-popup') || ''), 'SkinPopup 内层浮起 → ax-rise-in');

  const sp = read('src/components/SharePanel.vue');
  ok(/ax-drawer-in/.test(block(sp, '.sp-drawer') || ''), 'SharePanel 抽屉入场 → ax-drawer-in');
  ok(/ax-drawer-out/.test(block(sp, '.sp-mask.is-leaving .sp-drawer') || ''), 'SharePanel 抽屉退场 → ax-drawer-out');
  /* ★ Beta.429 如实改写：.sp-mask::before 随遮罩样式迁到 base.css（遮罩根节点 Teleport 到 body，
     使用方 scoped 规则不再命中），断言改读 base.css 的同名规则块，语义仍是「抽屉遮罩入场走 ax-mask-in」。 */
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.429 · 断言改读 base.css 的 .sp-mask::before（样式随迁，语义不变）
  ok(/ax-mask-in/.test(block(read('src/styles/base.css'), '.sp-mask::before') || ''), 'SharePanel 遮罩入场 → ax-mask-in');

  const base = read('src/styles/base.css');
  // .modal 有两条规则（布局 + 动画），必须精确到「animation: ax-modal-in」那条
  ok(/\.modal\s*\{\s*animation:\s*ax-modal-in/.test(stripComments(base)), 'base.css 弹窗入场 → ax-modal-in');
  ok(/ax-modal-out/.test(block(base, '.modal-mask.is-leaving .modal') || ''), 'base.css 弹窗退场 → ax-modal-out');
  ok(/ax-mask-in/.test(block(base, '.modal-mask::before,\n.iv-mask::before') || ''), 'base.css 遮罩入场 → ax-mask-in');
  ok(/ax-drop-in/.test(block(base, '.toast {') || ''), 'base.css 提示条 → ax-drop-in（保留 -6px 下落）');

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · .fl-dot.live 已随皮肤收敛到 FloatShell.vue */
  ok(/ax-pulse-ring/.test(block(read('src/components/FloatShell.vue'), '.fl-dot.live') || ''), 'FloatLog 活点呼吸 → ax-pulse-ring');
  ok(/ax-spin/.test(block(read('src/components/FloatLog.vue'), '.fl-btn.spin') || ''), 'FloatLog 刷新旋转 → ax-spin');
  ok(/ax-shake/.test(block(read('src/components/FloatLog.vue'), '.fl-btn.err') || ''), 'FloatLog 失败抖动 → ax-shake');

  ok(/ax-spin/.test(block(read('src/pages/LanShare.vue'), '.spin') || ''), 'LanShare 旋转 → ax-spin');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.472 · 缩略图加载动效升级为框架式骨架 + 左→右微光，
   * 从 ax-pulse-fade 呼吸改为 ax-shine 扫描（仍走全局动画模块，意图不变：加载可感知、动效单一来源）。 */
  ok(/ax-shine/.test(read('src/components/settings/ImageInventory.vue')), 'ImageInventory 缩略图骨架微光 → ax-shine');
  ok(/ax-pulse-glow/.test(read('src/App.vue')), 'App.vue 只读告警辉光 → ax-pulse-glow');
}

section('4. 数值等价：收拢不得改丢观感');

{
  const css = exists(MODULE) ? read(MODULE) : '';

  const drop = kf(css, 'ax-drop-in');
  ok(drop && /translateY\(-6px\)/.test(drop) && !/scale/.test(drop), 'ax-drop-in 保留 -6px 下落且不加缩放（toast 原观感）');

  const popIn = kf(css, 'ax-pop-in');
  ok(popIn && /translateY\(-4px\)/.test(popIn) && /scale\(\.?0?\.98\)/.test(popIn), 'ax-pop-in = translateY(-4px) scale(.98)（与 ctx/dd/pop 原值一致）');
  ok(popIn && /transform:\s*none/.test(popIn), 'ax-pop-in 终帧回到 none');
  ok(popIn && !/from\s*\{[^}]*opacity:\s*1/.test(popIn), 'ax-pop-in 起帧是透明态（from/to 不同，防「同帧等于没动画」）');

  const popOut = kf(css, 'ax-pop-out');
  ok(popOut && /translateY\(-4px\)/.test(popOut), 'ax-pop-out 退场位移与入场对称');

  const rise = kf(css, 'ax-rise-in');
  ok(rise && /translateY\(-6px\)/.test(rise) && /scale\(\.?0?\.97\)/.test(rise), 'ax-rise-in = -6px/.97（保留 SkinPopup 的克制幅度）');

  const sr = kf(css, 'ax-slide-right-in');
  ok(sr && /translateX\(-8px\)/.test(sr), 'ax-slide-right-in 从左侧 8px 滑入（贴按钮右缘）');
  const sl = kf(css, 'ax-slide-left-in');
  ok(sl && /translateX\(8px\)/.test(sl), 'ax-slide-left-in 从右侧 8px 滑入（翻边方向相反）');

  const dr = kf(css, 'ax-drawer-in');
  ok(dr && /translateX\(24px\)/.test(dr), 'ax-drawer-in 侧滑 24px（抽屉方向感）');

  const mi = kf(css, 'ax-modal-in');
  ok(mi && /translateY\(8px\)/.test(mi), 'ax-modal-in 入 8px');
  const mo = kf(css, 'ax-modal-out');
  ok(mo && /translateY\(6px\)/.test(mo), 'ax-modal-out 出 6px（与入不对称，原设计如此）');

  const mask = kf(css, 'ax-mask-in');
  ok(mask && /background-color/.test(mask) && /backdrop-filter/.test(mask), 'ax-mask-in 同时保留压暗与模糊（缺一即错）');

  const spin = kf(css, 'ax-spin');
  ok(spin && /rotate\(360deg\)/.test(spin), 'ax-spin = rotate(360deg)');

  const shake = kf(css, 'ax-shake');
  ok(shake && /translateX\(-2px\)/.test(shake) && /translateX\(2px\)/.test(shake), 'ax-shake 保留 ±2px');

  // 三条 pulse 动画属性不同，必须各留一条
  ok(/box-shadow/.test(kf(css, 'ax-pulse-ring') || ''), 'ax-pulse-ring 动 box-shadow（不是 opacity）');
  ok(/box-shadow/.test(kf(css, 'ax-pulse-glow') || ''), 'ax-pulse-glow 动 box-shadow（不是 opacity）');
  ok(/opacity/.test(kf(css, 'ax-pulse-fade') || ''), 'ax-pulse-fade 动 opacity（三条不得合三为一）');
}

section('5. reduced-motion：新工具类必须可停');

{
  const css = exists(MODULE) ? read(MODULE) : '';
  const i = css.indexOf('prefers-reduced-motion');
  ok(i >= 0, '模块内有 prefers-reduced-motion 降级块');
  const rm = i >= 0 ? css.slice(i) : '';
  const need = [
    '.ax-pop-enter-active',
    '.ax-pop-leave-active',
    '.ax-fade-enter-active',
    '.ax-rise-enter-active',
    '.ax-slide-right-enter-active',
    '.ax-slide-left-enter-active',
    '.ax-drawer-enter-active',
    '.ax-modal-enter-active',
    '.ax-spin',
    '.ax-shake'
  ];
  const miss = need.filter(n => !rm.includes(n));
  ok(miss.length === 0, '降级块覆盖全部进出场与工具类' + (miss.length ? ' → 缺：' + miss.join(', ') : ''));
  ok(/animation:\s*none/.test(rm), '降级手段是 animation: none（语义态仍由 aria/disabled 表达）');
}

section('6. 全局入口与刻意保留项');

{
  const main = read('src/main.js');
  ok(/import\s+['"]\.\/styles\/animations\.css['"]/.test(main), 'main.js 引入 animations.css（主窗/托盘/搜索窗共用入口）');

  // 开屏淡入是 backwards + 起始 0.72 的特例，不属于通用交互动画，不得被误删
  const base = read('src/styles/base.css');
  ok(/@keyframes\s+app-fade-in\s*\{/.test(base), '刻意保留：开屏 app-fade-in（backwards + 0.72 特例）');
  ok(/animation:\s*app-fade-in/.test(base), '刻意保留：.app-shell 仍引用 app-fade-in');

  // 主题材质光斑不是交互动效，不得被误删
  const themes = read('src/styles/themes.css');
  ok(/@keyframes\s+glass-flow\s*\{/.test(themes) && /@keyframes\s+glass-drift\s*\{/.test(themes), '刻意保留：主题 glass-flow / glass-drift（材质非交互动效）');
}

done();
