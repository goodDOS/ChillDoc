/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.472 · 新建契约：MCP 模式滤镜重作为极客风 + 懒加载占位改为框架式骨架屏
 *
 * 【用户诉求】
 *   「重做 mcp 模式滤镜（极客风），懒加载要框架式占位」
 *
 * 【联网对齐（概念联网对齐规矩，先定义后实现）】
 *   - 极客风 Terminal / hacker（designforai.dev「terminal-hacker」、indexstyle.org「terminal-ui」）：
 *     黑底 + 单一荧光色 + 扫描线 + CRT 暗角 + 等宽字；不做成整套终端界面重写，而是模态叠加态。
 *   - 框架式占位 = 骨架屏 skeleton screen（ux-components.com / hci.top E6.07.1）：
 *     按真实内容结构排低对比线框 + 微光动画（左→右为惯例）+ 超时/失败给错误出口；
 *     形状须匹配真实内容（44×44 缩略图），对读屏另给状态，不假设色块被读到。
 *
 * 【本契约守什么】
 *   1. MCP 极客风滤镜：grayscale+contrast 压背景、扫描线、荧光绿 tint、CRT 暗角、浮窗在上不被盖、token 跨主题一致。
 *   2. 骨架占位：方框 + 山/日符号预演图片结构、左→右微光、失败虚线框+扩展名出口、读屏 title/aria-busy。
 *   3. 微光动画在全局 animations.css 定义并纳入 reduced-motion 收口（单一来源）。
 *   4. 能力联动点：thumbState 单一驱动三态；thumbTitle 一处供 title/aria-label；i18n 复用既有 key。
 *   5. 护栏：不破坏原 .app-shell.mcp-active .main 锚点、浮窗 fixed 定位、既有懒加载队列。
 *
 * 运行：node electron/verify/beta472-geek-filter-skeleton.test.mjs
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.472 · 新建契约：MCP 极客风滤镜 + 框架式骨架占位 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const base = stripComments(read('src/styles/base.css'));
const anim = stripComments(read('src/styles/animations.css'));
const invRaw = read('src/components/settings/ImageInventory.vue');
const inv = stripComments(invRaw);

section('1. MCP 模式滤镜已取消（Beta.475 用户要求，视觉零滤镜）');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · 用户要求「取消 MCP 运行滤镜」：
   *   Beta.464 弱 tint → Beta.472 极客风 CRT 滤镜 → Beta.475 全部撤销。MCP 工作时界面零滤镜、正文不被压暗/染色。
   *   滤镜的产出端是 CSS，消费端是本契约 + beta464 契约 + 台账锚点，逐一改为「已取消」断言，不留断链。
   *   mcp-active class 保留为无害的模式状态标记（beta464/台账/MCP_STATUS 链依赖），但不再派生任何视觉效果。 */
  ok(!/\.app-shell\.mcp-active \.main\s*\{[^}]*filter:/.test(base), '★ .main 无 MCP 滤镜（grayscale/contrast 已移除）');
  ok(!/\.app-shell\.mcp-active::after/.test(base), '★ 无 MCP CRT 覆盖层（扫描线/暗角/tint 已移除）');
  ok(!/repeating-linear-gradient/.test(base), 'base.css 无 CRT 扫描线');
  ok(!/radial-gradient\(ellipse at center, transparent 44%/.test(base), 'base.css 无 CRT 暗角');
  /* 产出端删干净：token 与裸 hex 一并移除（standardize 7e：hex 只在 token 层，token 无消费端则不留） */
  const themes = stripComments(read('src/styles/themes.css'));
  ok(!/--mcp-terminal-green/.test(base + themes), '★ mcp-terminal-green token 已移除（无消费端不留死 token）');
  ok(!/#33ff66/.test(base + themes), 'base/themes 无残留极客绿裸 hex');
  /* 护栏：mcp-active 模式标记仍在（无害状态，不派生视觉），浮窗 fixed 定位不被破坏 */
  ok(/'mcp-active': mcpActive/.test(read('src/App.vue')), 'mcp-active 模式标记保留（仅状态，不派生滤镜）');
}

section('2. 骨架占位 = 框架式（线框 + 微光 + 错误出口）');
{
  ok(/class="ii-thumb-ph" aria-hidden="true"/.test(inv), '占位容器 aria-hidden（纯装饰，读屏走按钮 title）');
  ok(/class="ii-ph-frame"/.test(inv), '骨架方框 DOM 存在');
  ok(/class="ii-ph-shine ax-shine"/.test(inv), '微光条复用全局 .ax-shine 动画类');
  ok(/class="ii-ph-ext"/.test(inv), '错误出口：扩展名 DOM 存在');
  // 三态互斥由 thumbState 单一驱动
  ok(/thumbState\[r\.id\] !== 'err'/.test(inv), '微光条仅非失败态渲染（失败态无微光）');
  ok(/'ii-thumb-loading': thumbState\[r\.id\] === 'loading'/.test(inv), 'loading 态由 thumbState 驱动');
  ok(/'ii-thumb-err': thumbState\[r\.id\] === 'err'/.test(inv), 'err 态由 thumbState 驱动');
  // CSS：方框 + 山/日符号预演 44×44 图片结构
  ok(/\.ii-ph-frame \{/.test(inv) && /border:\s*1px solid var\(--border\)/.test(inv), '骨架方框：1px 弱描边');
  ok(/\.ii-ph-frame::before/.test(inv) && /\.ii-ph-frame::after/.test(inv), '山形折线 + 太阳方点，预演「这里是一张图」');
  // 失败出口样式
  ok(/\.ii-thumb-err \.ii-ph-frame \{\s*border-style:\s*dashed/.test(inv), '失败态：骨架转虚线框');
  ok(/\.ii-thumb-err \.ii-ph-frame::before,[\s\S]{0,120}display:\s*none/.test(inv), '失败态：去掉山/日符号');
  ok(/\.ii-ph-ext \{[\s\S]*?color:\s*var\(--warn\)/.test(inv), '失败态扩展名用 warn 色，如实告知文件类型');
}

section('3. 微光动画单一来源 + reduced-motion 收口');
{
  ok(/@keyframes ax-shine/.test(anim), '微光 keyframes 定义在全局 animations.css');
  ok(/\.ax-shine \{\s*animation:\s*ax-shine 1\.4s linear infinite/.test(anim), '.ax-shine 动画类全局唯一');
  // reduced-motion 块里有 .ax-shine，且组件不再自带动画定义（避免两处收口）
  const rm = /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.ax-shine \{\s*animation:\s*none/.test(
    read('src/styles/animations.css')
  );
  ok(rm, '.ax-shine 纳入全局 reduced-motion 统一收口');
  ok(!/@keyframes\s+ii-ph-shine/.test(inv), '组件内不再自写微光 keyframes（单一来源）');
}

section('4. 功能联动点：状态 → 读屏 → i18n 全链贯通');
{
  // thumbTitle 单一来源供 title / aria-label（文案在使用时求值，切语言即时生效）
  ok(/function thumbTitle\(r\) \{/.test(inv), 'thumbTitle 单一来源函数存在');
  const body = /function thumbTitle\(r\) \{([\s\S]*?)\n\}/.exec(inv);
  ok(!!body && /settings\.imgInvLoading/.test(body[1]), 'loading 态读屏文案用 i18n');
  ok(!!body && /settings\.imgInvGone/.test(body[1]), 'err 态读屏文案用 i18n');
  ok(!!body && /settings\.imgInvView/.test(body[1]), '成功态读屏文案用 i18n');
  ok(/:title="thumbTitle\(r\)"/.test(inv) && /:aria-label="thumbTitle\(r\)"/.test(inv), 'title 与 aria-label 同出于 thumbTitle');
  ok(/:aria-busy="thumbState\[r\.id\] === 'loading'/.test(inv), 'loading 态给 aria-busy，读屏感知进行中');
  ok(/t\('settings\.imgInv(Loading|Gone|View)'\)/.test(inv), 'i18n 文案在使用时求值（非模块加载时固化）');
}

section('5. 护栏：既有能力不回退');
{
  ok(/const thumbState = reactive\(\{\}\);/.test(inv), 'thumbState 状态机仍在（懒加载三态单一来源）');
  ok(/new IntersectionObserver/.test(inv), 'IntersectionObserver 懒加载仍在');
  ok(/thumbQueue = thumbQueue/.test(inv), '串行解码队列仍在');
  ok(/rootMargin:\s*'120px 0px'/.test(inv), '视口外 120px 预加载仍在');
}

done();
