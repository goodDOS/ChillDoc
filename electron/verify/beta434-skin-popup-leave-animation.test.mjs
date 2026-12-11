/**
 * Beta.434 皮肤浮窗「收起没有动画」——退场由 CSS 自己收尾（不再靠 JS 定时器）
 * （先红后绿，需经活性变异验证）
 *
 * 【用户需求】
 *   截图 + 一句「皮肤浮窗没有收起动画」。
 *
 * 【根因（源码已核实 + Chromium 实测复现，不是猜测）】
 *   Beta.364 把 SkinPopup 从 v-if 改成 v-show + 预合成（首帧模糊同步），收起时 DOM 不卸载，
 *   于是「收起后要彻底不可见」交给了一段 JS 收尾：
 *     watch(open) → false 分支：150~160ms 定时器 → hiddenAfterLeave = true → 根节点挂 sk-hidden
 *   .sk-hidden 的语义是 visibility:hidden。这段收尾有两个结构性缺陷：
 *     ① 定时器与「再次打开」竞态：用户常在 160ms 内又把浮层点开，打开分支虽然会
 *        clearTimeout + 复位，但只要复位没赶上（同一 tick 内先收起后打开、或打开发生在
 *        定时器回调之后），sk-hidden 就留在根上；
 *     ② 一旦残留，下次收起时 sk-open（撤掉）与 sk-hidden（还在）会同时生效于根节点，
 *        visibility 立刻变 hidden —— 退场动画一帧都播不出来。用户看到的就是「啪」地消失。
 *   实测（Chromium，真实样式段 + 真实类切换时序）：修复前收起那一刻 vis=hidden。
 *
 * 【正解：让 CSS 自己收尾，不依赖任何时钟】
 *   ① 退场关键帧的**末帧**同时写 visibility:hidden，填充模式 forwards ——
 *      动画播到最后一帧就停在「不可见」，由浏览器自己兑现，与 JS 时序彻底解耦；
 *   ② 安全网 .skin-mask:not(.sk-open):not(.sk-leave-active) { visibility:hidden }
 *      —— leave 类被撤掉之后（Vue 在 animationend 后撤）任何「既非展开、也非离场」的态都隐藏；
 *   ③ prefers-reduced-motion 下动画被禁用，forwards 无从生效 → 该分支直接落 hidden，
 *      退化路径也不能留一块看不见却可点的面板。
 *   删掉 hiddenAfterLeave / hideTimer 之后，「快速开合」不再有任何状态需要复位 ——
 *   这类 bug 在结构上无法再出现（改的是模型，不是补丁）。
 *
 * 【活性变异（本契约的每条断言都做过，见验收清单）】
 *   M1 填充模式 forwards→both          → §2 报红
 *   M2 末帧 invisible 改回 visible      → §2 报红
 *   M3 删安全网 + 基态改可见            → §3 报红
 *   M4 reduced-motion 分支删 hidden     → §4 报红
 *   M5 把 hiddenAfterLeave 那套加回来   → §1 报红
 *
 * 运行：node electron/verify/beta434-skin-popup-leave-animation.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');

/** 剥注释（负向断言必须跑在剥注释文本上，否则自己写的说明会把断言骗绿） */
const strip = s =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^\s*\/\/.*$/gm, '');
/** 合并全部 <style> 块（SkinPopup 的 Transition 动画在非 scoped 第二块） */
const styleOf = src =>
  strip([...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n'));
/** 取 <script setup> 体 */
const scriptOf = src => {
  const m = /<script setup>([\s\S]*?)<\/script>/.exec(src);
  return m ? strip(m[1]) : '';
};
/** 取 @keyframes 体（配对大括号） */
function keyframesBody(css, name) {
  const re = new RegExp(`@keyframes\\s+${name}\\s*\\{`);
  const m = re.exec(css);
  if (!m) return '';
  const start = css.indexOf('{', m.index);
  let depth = 0;
  for (let i = start; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(start, i + 1);
    }
  }
  return '';
}
/** 取某段 media / 选择器块体（从 selector 起配对到对应 '}'） */
function blockAfter(css, needle) {
  const at = css.indexOf(needle);
  if (at < 0) return '';
  const start = css.indexOf('{', at);
  if (start < 0) return '';
  let depth = 0;
  for (let i = start; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(start, i + 1);
    }
  }
  return '';
}

const raw = read('src/components/SkinPopup.vue');
const css = styleOf(raw);
const script = scriptOf(raw);
const tplM = /<template>([\s\S]*)<\/template>/.exec(raw);
const tpl = tplM ? tplM[1] : '';

/* ============ 1. 收起路径不得再依赖 JS 定时器 / 残留类 ============ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 第 1 节：退场状态不得再依赖 JS 定时器或残留类
section('1. 退场状态：不靠 JS 定时器，根节点不再挂 sk-hidden');
{
  ok(
    !/hiddenAfterLeave/.test(script),
    '★ 脚本里不再有 hiddenAfterLeave（那套「收起后 160ms 再挂类」的退场状态是竞态根源，已整体删除）'
  );
  ok(
    !/hideTimer/.test(script),
    '★ 脚本里不再有 hideTimer（没有定时器就没有「定时器没赶上复位」的时序 bug）'
  );
  ok(
    !/sk-hidden/.test(css) && !/sk-hidden/.test(strip(tpl)),
    '★ 样式与模板里都不再有 sk-hidden 这个类（旧实现的产物，留着就还有「同时挂着 hidden」的可能）'
  );
  const openBranch = /if\s*\(v\)\s*\{([\s\S]*?)\}\s*else\s*\{/.exec(script);
  ok(Boolean(openBranch), '★ 能找到 watch(open) 的「打开」分支（否则下面两条是空转）');
  ok(
    Boolean(openBranch) && !/hidden/i.test(openBranch[1]),
    '★ 打开分支不再需要「复位某个隐藏标记」—— 状态模型里已没有需要复位的隐藏位'
  );
  const leaveM = script.match(/\}\s*else\s*\{([\s\S]*?)\}\s*\)\s*;/);
  const leaveBranch = leaveM ? leaveM[1] : '';
  ok(
    !/setTimeout/.test(leaveBranch),
    '★ 收起分支里没有 setTimeout（visibility 的收尾已交给 CSS 填充模式，不再有任何时钟）'
  );
}

/* ============ 2. 退场关键帧：末帧落 hidden + forwards ============ */
section('2. 退场动画：末帧写 visibility:hidden，填充模式 forwards');
{
  const leaveRule = blockAfter(css, '.sk-leave-active');
  ok(Boolean(leaveRule), '★ 存在 .sk-leave-active 规则');
  ok(
    /animation:\s*sk-fade-out\b/.test(leaveRule),
    '★ .sk-leave-active 使用自有退场关键帧 sk-fade-out（要写末帧 visibility，通用 ax-fade-out 做不到）'
  );
  ok(
    /forwards/.test(leaveRule) && !/\bboth\b/.test(leaveRule),
    '★ 填充模式是 forwards 而不是 both —— 末帧状态必须被保持到动画结束（both 会回落到「未指定」语义）'
  );
  const kf = keyframesBody(css, 'sk-fade-out');
  ok(Boolean(kf), '★ 关键帧 sk-fade-out 有定义（否则 animation 名落空，退场等于没动画）');
  ok(
    /\bto\s*\{[^}]*visibility:\s*hidden/.test(kf),
    '★ sk-fade-out 的 to 帧写了 visibility:hidden（这一条才是「收起后彻底不可见」的真正落地点）'
  );
  ok(
    /\bto\s*\{[^}]*opacity:\s*0/.test(kf),
    '★ sk-fade-out 的 to 帧仍是 opacity:0（淡出本身保留，不能为了 hidden 丢掉可见的退场过程）'
  );
  const popupLeave = blockAfter(css, '.sk-leave-active .sk-popup');
  ok(
    /animation:\s*ax-rise-out\b/.test(popupLeave) && /forwards/.test(popupLeave),
    '★ 内层浮层仍走 ax-rise-out（位移 + 微缩放给收起方向感），同样 forwards 收尾'
  );
}

/* ============ 3. 安全网：非展开且非离场 ⇒ 隐藏 ============ */
section('3. 安全网：撤掉 leave 类之后（v-show 已 display:none）仍钉一道 hidden');
{
  ok(
    /\.skin-mask:not\(\.sk-open\):not\(\.sk-leave-active\)\s*\{[^}]*visibility:\s*hidden/.test(css),
    '★ 存在 .skin-mask:not(.sk-open):not(.sk-leave-active) { visibility:hidden } 安全网'
  );
  const base = blockAfter(css, '.skin-mask ');
  ok(/visibility:\s*hidden/.test(base), '★ .skin-mask 基础态仍 hidden（beta364 锁的「收起不可交互」不回退）');
  ok(
    /\.skin-mask\.sk-open\s*\{[^}]*visibility:\s*visible/.test(css),
    '★ .skin-mask.sk-open 仍显式 visible（否则安全网会把展开态一起藏掉）'
  );
  ok(
    !/\.skin-mask\.sk-hidden/.test(css),
    '★ 没有 .skin-mask.sk-hidden 这类旧选择器残留（旧实现的痕迹必须清干净，否则后来者会以为它还生效）'
  );
}

/* ============ 4. 无障碍退化路径：reduced-motion 下必须立刻隐藏 ============ */
section('4. prefers-reduced-motion：动画禁用时退场直接落 hidden');
{
  const rmAt = css.indexOf('prefers-reduced-motion');
  ok(rmAt >= 0, '★ 存在 prefers-reduced-motion 媒体查询');
  const rmBlock = rmAt >= 0 ? blockAfter(css.slice(rmAt), 'prefers-reduced-motion') : '';
  ok(/animation:\s*none/.test(rmBlock), '★ reduced-motion 下入退场动画一并禁用（无障碍口径，beta353 已锁）');
  ok(
    /\.skin-mask\.sk-leave-active\s*\{[^}]*visibility:\s*hidden/.test(rmBlock),
    '★ reduced-motion 下 .skin-mask.sk-leave-active 直接 visibility:hidden（动画被禁 → forwards 无从生效，必须显式落隐藏）'
  );
}

/* ============ 4.5 CSS 块里不得出现 // 注释（会静默吞掉其后的规则） ============ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 第 4.5 节：锁住本轮实测踩到的 CSS 静默失效形态
section('4.5 CSS 块里不得出现 // 注释（浏览器会把它当成规则的一部分，把后续整条规则吞掉）');
{
  /* Beta.434 实测：把一条「// 改动追溯：…」写在 <style> 块里，紧跟其后的
     .sk-leave-active 规则被浏览器静默丢弃（CSSOM 里根本查不到该条），退场当场失效。
     这类失效 IDE 不报错、lint 不报错、看源码也「明明写了」，只能靠断言守住。 */
  const rawCss = [...raw.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
  const slashLines = rawCss.split('\n').filter(l => /^\s*\/\//.test(l));
  ok(
    slashLines.length === 0,
    '★ <style> 块里没有 // 行注释' + (slashLines.length ? '（实得 ' + slashLines.length + ' 行，首行：' + slashLines[0].trim().slice(0, 40) + '）' : '')
  );
  /* 反向守卫：块注释必须配平 —— 少一个终止符会把后面的规则一起吞进注释 */
  let depth = 0;
  let stray = 0;
  for (let i = 0; i < rawCss.length - 1; i++) {
    if (rawCss[i] === '/' && rawCss[i + 1] === '*') {
      depth++;
      i++;
    } else if (rawCss[i] === '*' && rawCss[i + 1] === '/') {
      if (depth === 0) stray++;
      else depth--;
      i++;
    }
  }
  ok(depth === 0 && stray === 0, `★ 块注释配平（未闭合 ${depth} / 多余终止符 ${stray}）`);
}

/* ============ 5. 元断言：本契约已注册进 npm test ============ */
section('5. 元断言：本契约已注册进 npm test');
{
  const registry = read('scripts/run-tests.mjs');
  ok(
    /beta434-skin-popup-leave-animation\.test\.mjs/.test(registry),
    '★ scripts/run-tests.mjs 已注册本契约（否则它只是躺在目录里的死文件）'
  );
}

section('6. 元断言：改动追溯已在人读时可见处登记（model-attribution 门禁同口径）');
{
  ok(
    /改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4\.1-flash）· Beta\.434/.test(raw),
    '★ SkinPopup.vue 留有 Beta.434 的改动追溯行'
  );
}

done();
