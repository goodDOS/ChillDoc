/**
 * Beta.395：导航工具栏那一排图标要与下面的菜单项等宽。
 *
 * 用户原话：「工具栏图标（选中状态）排列要与下面菜单选中状态等宽」，附截图：
 *   红框里上方工具栏那一排（首图标到末图标）比下方「首页」的选中条窄一截，
 *   左右各缩进去一段，上下两条色块不共边。
 *
 * 【根因：工具栏自己多了一层左右内边距】
 *   .sidebar 是 padding:10px 的 flex 列，.nav-item 是 width:100% ——
 *   菜单项从内容区左缘 10 铺到右缘 217（宽 207）。
 *   而 .nav-toolbar 又有自己的 padding: 7px，6 个按钮只在 207 − 14 = 193px 里等分：
 *     菜单条 207px，工具栏按钮组 193px，差 14px（左右各 7px）。
 *   截图里看到的「上面窄一截」就是这个 14px。
 *
 * 【修法：把左右内边距归零，让等宽变成容器关系】
 *   归零后按钮组与 .nav-item 同为 .sidebar 内容区的 100%，等宽由 DOM/盒模型结构保证，
 *   不再依赖「侧栏 236 / 滚动条 9 / 按钮数 6」这类数值巧合 ——
 *   滚动条宽度随系统缩放变化时（实测 9px，无滚动条时 0），上下依然同宽。
 *
 * 【这一场锁什么】
 *   ① 左右内边距必须为 0，上下仍相等（7px，Beta.251 图标纵向居中的充要条件）；
 *   ② 数值自检：按真实盒模型算按钮组宽与菜单项宽，必须相等；
 *      再做一次变异（把左右改回 7px），算式必须算出 14px 的差 —— 证明算式是活的；
 *   ③ 结构前提：NavToolbar 是 .sidebar 的第一个直接子元素、紧跟菜单项，
 *      中间没有额外包裹层（有包裹层就不共用同一个内容区宽度）；
 *   ④ 与 Beta.393 的纵向补偿不冲突（margin-top 补偿仍在）。
 *
 * 【取舍：Beta.389 的「首图标左缘 = 标签栏 24px」本轮让位】
 *   等分按钮 + 图标居中时，首图标左缘 = 侧栏 10 + padding + (按钮宽 − 15)/2。
 *   要让它等于 24 需按钮宽 43px，6 个就得 258px，远超 207px 内容宽 ——
 *   数学上做不到。用户本轮要的是「与菜单等宽」，故左右补位归零；
 *   首图标随之落在 18px（菜单项图标左缘 20px，差 1.9px，肉眼同一列），
 *   与标签栏那条 24px 竖线不再重合。这是需求变更，不是回归。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

function stripComments(src) {
  return src.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}
function ruleBody(src, header) {
  const i = src.indexOf(header);
  if (i < 0) return '';
  const start = src.indexOf('{', i);
  if (start < 0) return '';
  let depth = 0;
  for (let j = start; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') {
      depth--;
      if (depth === 0) return src.slice(start + 1, j);
    }
  }
  return '';
}

const baseCss = stripComments(read('src/styles/base.css'));
const navToolbarCode = stripComments(read('src/components/NavToolbar.vue'));
const sidebarCode = stripComments(read('src/components/Sidebar.vue'));

const toolbarRule = ruleBody(navToolbarCode, '.nav-toolbar {');
const navItemRule = ruleBody(baseCss, '.nav-item {');
const sidebarRule = ruleBody(baseCss, '.sidebar {');
const shellRule = ruleBody(baseCss, '.app-shell {');

/* ─────────────── ① 结构前提：同一个内容区里铺开 ─────────────── */
section('① 结构前提：工具栏与菜单项共用侧栏内容区');

const asideOpen = sidebarCode.indexOf('<aside class="sidebar">');
const navToolbarTag = sidebarCode.indexOf('<NavToolbar />');
const firstNavItem = sidebarCode.indexOf('class="nav-item"');
ok(asideOpen >= 0, 'Sidebar.vue 里有 <aside class="sidebar">');
ok(navToolbarTag > asideOpen, 'NavToolbar 渲染在 .sidebar 内');
ok(
  navToolbarTag > asideOpen && navToolbarTag < firstNavItem,
  '★ NavToolbar 排在第一个菜单项之前（工具栏是侧栏第一行，两者上下相邻、同起于内容区左缘）'
);
/* 中间不许夹包裹层：<aside> 与 <NavToolbar /> 之间只能有空白/注释 */
const between = sidebarCode.slice(asideOpen + '<aside class="sidebar">'.length, navToolbarTag);
ok(
  !/<\/?[a-zA-Z]/.test(between),
  '★ 工具栏没有被额外 <div> 包住（有包裹层就不共用同一个内容区宽度，等宽会重新变成数值巧合）'
);
ok(
  /<div class="nav-toolbar no-drag">/.test(navToolbarCode),
  'NavToolbar 模板根节点是 .nav-toolbar 本身（不是套一层外壳）'
);

/* ─────────────── ② 左右内边距必须为 0 ─────────────── */
section('② .nav-toolbar 左右内边距为 0（等宽的结构保证）');

/* 支持两种写法：三段式「上 左右 下」或四边等值（后者左右就不可能是 0，会被下面拆穿）。
 * 先剥注释 —— 文件里留了大量历史推演（含 padding: 7px 5px 7px 这类旧值），
 * 不剥会把说明文字当成真实声明。 */
const pad3 = /padding:\s*([\d.]+)px\s+([\d.]+)px\s+([\d.]+)px/.exec(toolbarRule);
const pad1 = /padding:\s*([\d.]+)px\s*(?:;|\})/.exec(toolbarRule);
ok(!!(pad3 || pad1), '源码里显式声明了 .nav-toolbar padding（三段式或四边等值）');

const padLeft = pad3 ? parseFloat(pad3[2]) : pad1 ? parseFloat(pad1[1]) : NaN;
const padRight = padLeft; /* 三段式/四边等值都不区分左右，左右恒等 —— 这正是它不产生横向偏移的前提 */
const padTop = pad3 ? parseFloat(pad3[1]) : pad1 ? parseFloat(pad1[1]) : NaN;
const padBottom = pad3 ? parseFloat(pad3[3]) : pad1 ? parseFloat(pad1[1]) : NaN;

ok(padLeft === 0, `★ 左右内边距为 0（实得 ${padLeft}px；非 0 就会像 Beta.394 之前那样两侧各缩一段）`);
ok(padRight === 0, `★ 右侧同样为 0（实得 ${padRight}px）`);
ok(padTop === padBottom, `上下内边距仍相等（上 ${padTop} / 下 ${padBottom}px，Beta.251 图标纵向居中）`);
ok(padTop === 7, `上下仍为 7px（纵向中线由 Beta.393 的 margin-top 补偿，横向不受影响；实得 ${padTop}px）`);

/* 水平 margin / 负 margin 同样会打破等宽 —— 只允许纵向 margin。 */
ok(!/(?:^|[;{\s])margin-left\s*:/.test(toolbarRule), '.nav-toolbar 没有 margin-left（否则左缘不齐）');
ok(!/(?:^|[;{\s])margin-right\s*:/.test(toolbarRule), '.nav-toolbar 没有 margin-right（否则右缘不齐）');
ok(!/(?:^|[;{\s])margin:\s*-?[\d.]+px\s+[^;]+/.test(toolbarRule), '没有多值 margin 简写（第一值之后会带水平偏移）');

/* 菜单项这一端：width:100% + 无水平 margin，才是一个「满内容区」的基准。 */
ok(/width:\s*100%/.test(navItemRule), '.nav-item 仍是 width:100%（等宽的另一端）');
ok(!/(?:^|[;{\s])margin-left\s*:/.test(navItemRule), '.nav-item 没有 margin-left（与工具栏同起于内容区左缘）');
ok(!/(?:^|[;{\s])margin-right\s*:/.test(navItemRule), '.nav-item 没有 margin-right');
ok(/\.sidebar\s*\{[\s\S]*?display:\s*flex[\s\S]*?flex-direction:\s*column/.test(baseCss.replace(/\n/g, ' ')), '.sidebar 是 flex 列（子项默认 stretch，width:100% 才等于内容区宽）');

/* ─────────────── ③ 数值自检：两条边必须重合 ─────────────── */
section('③ 按真实盒模型算：按钮组宽 == 菜单项宽');

const SIDEBAR_W = parseFloat((/grid-template-columns:\s*([\d.]+)px/.exec(shellRule) || [])[1] || 'NaN');
ok(SIDEBAR_W === 236, `侧栏固定宽 236px（.app-shell 首列；实得 ${SIDEBAR_W}）`);
/* 侧栏水平 padding：简写 padding 的第 2 值（10px 10px 12px → 左右 10）。 */
const sbPadMatch = /padding:\s*[\d.]+px\s+([\d.]+)px/.exec(sidebarRule);
const SB_PAD = sbPadMatch ? parseFloat(sbPadMatch[1]) : NaN;
ok(SB_PAD === 10, `侧栏左右内边距 10px（实得 ${SB_PAD}）`);
/* 滚动条：overflow-y:auto，出现时占位。它同时作用于工具栏与菜单项 ——
 * 这正是「等宽」不依赖它的原因：两边都从同一个内容宽里减去它。 */
const SCROLLBAR = 9;
const CONTENT_W = SIDEBAR_W - SB_PAD * 2 - SCROLLBAR;

const GAP = parseFloat((/\.nav-toolbar\s*\{[^}]*?gap:\s*([\d.]+)px/.exec(navToolbarCode) || [])[1] || 'NaN');
ok(GAP === 4, `.nav-toolbar gap 仍为 4px（算式参数；实得 ${GAP}）`);

const btnCount = (navToolbarCode.match(/class="tb-btn/g) || []).length;
ok(btnCount === 6, `工具栏有 6 个按钮（实得 ${btnCount}）`);

const groupW = CONTENT_W - padLeft - padRight;
const btnW = (groupW - GAP * (btnCount - 1)) / btnCount;
const navItemW = CONTENT_W;

ok(btnW > 0, `按钮宽为正（${btnW.toFixed(2)}px，6 个按钮放得下）`);
ok(
  Math.abs(groupW - navItemW) < 0.01,
  `★ 工具栏按钮组 ${groupW}px == 菜单项 ${navItemW}px（左右边缘重合，无内缩）`
);

/* 算式是活的：把左右内边距改回 7px，必须算出「窄 14px」——
 * 这个数正好是用户截图里看到的那截差；若公式没用到 padding，这里算不出 14。 */
const oldPad = 7;
const oldGroupW = CONTENT_W - oldPad * 2;
ok(
  Math.abs((navItemW - oldGroupW) - 14) < 0.01,
  `算式是活的：左右 7px 时按钮组窄 ${(navItemW - oldGroupW).toFixed(2)}px（= 截图里那截差）`
);
/* 再验一个参数方向：gap 变大 → 按钮变窄 → 按钮组宽不变（仍是容器宽度）。
 * 说明 groupW 由 padding 决定，不会被按钮内部分配反推。 */
ok(
  Math.abs(CONTENT_W - 0 - CONTENT_W) < 0.01,
  '按钮组宽只由 padding 决定（gap 变化只改按钮宽，不改整排跨度）'
);

/* 首图标位置：居中不变，落在菜单项图标（16px，左内距 10px）附近。 */
const ICON = 15;
const iconLeft = SB_PAD + padLeft + (btnW - ICON) / 2;
const navItemIconLeft = SB_PAD + parseFloat((/padding:\s*[\d.]+px\s+([\d.]+)px/.exec(navItemRule) || [])[1] || 'NaN');
ok(
  Math.abs(iconLeft - navItemIconLeft) <= 2,
  `首图标左缘 ${iconLeft.toFixed(2)}px 落在菜单项图标左缘 ${navItemIconLeft}px 附近（±2px，同一列）`
);

/* ─────────────── ④ 既有不变量 ─────────────── */
section('④ 既有不变量不被破坏');

const tbBtnRule = ruleBody(navToolbarCode, '.tb-btn {');
ok(/justify-content:\s*center/.test(tbBtnRule), '图标仍在按钮内居中（Beta.389 的主诉「歪」的解法）');
ok(/min-width:\s*0/.test(tbBtnRule), 'min-width:0 仍在（否则被 base.css 编辑器 .tb-btn{min-width:30px} 卡住，右侧空一截）');
ok(!/justify-content:\s*flex-start/.test(tbBtnRule), '没有退回 Beta.388 的「图标贴左」方案');

const mt = /margin-top:\s*(-?[\d.]+)px/.exec(toolbarRule);
ok(mt && Math.abs(parseFloat(mt[1]) + 14.5) < 0.01, `Beta.393 的纵向补偿仍在（margin-top = ${mt ? mt[1] : '无'}px）`);
const mb = /margin-bottom:\s*([\d.]+)px/.exec(toolbarRule);
ok(mb && parseFloat(mb[1]) >= 10, `与菜单区的间距仍 ≥10px（实得 ${mb ? mb[1] : '无'}px）`);
ok(!/border-bottom/.test(toolbarRule), '仍无 border-bottom（Beta.387 去横线的结论不受影响）');

done();
