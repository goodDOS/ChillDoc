/**
 * Beta.393：导航工具栏图标与标签栏标签卡是否在同一水平线。
 *
 * 用户原话：「确定导航工具栏的图标与标签栏的卡片处于同一水平线了吗」
 *
 * 【实测答案：没有，差 14.5px，工具栏偏低】
 *   Vite dev + Playwright 用真实 .app-shell 栅格（TitleBar / Sidebar / TabBar）实测：
 *     .tabbar 行顶 44、高 36、下边框 1 → 内容区 35，标签卡 30 居中 → top 46.5、
 *     bottom 76.5、中线 **61.5**；
 *     .nav-toolbar 按钮 top 61、bottom 91、中线 **76**。
 *   偏差 = 76 − 61.5 = **14.5px**。截图里肉眼就能看出左边低一截。
 *
 * 【根因：两者根本不共用布局基准，而没人算过】
 *   · 标签栏 `.tabbar` 占 `.app-shell` 栅格第 2 行，卡在行内居中；
 *   · 导航工具栏 `.nav-toolbar` 是 `.sidebar` 的第一个子元素，而 `.sidebar` 跨第 2、3 行，
 *     它从「侧栏顶边 + padding-top(10) + 工具栏 padding-top(7)」往下排。
 *   两条基准彼此独立，凑不凑得上纯属巧合。**Beta.389 只核对了横向**
 *   （首图标左缘 = 24px = 标签栏 padding-left；该基线已在 Beta.395 让位给
 *   「工具栏与菜单项等宽」，见 beta395），纵向从头到尾没有任何断言 ——
 *   于是这个偏差一直存在，测试全绿。
 *
 * 【这一场锁什么】
 *   ① 算式与真实布局同构：拿源码里解析出的真实数字喂给纯函数，算出偏差必须为 0；
 *      并且刻意改一个数字再算一遍，确认算式是活的（否则「常数 0」也能假绿）；
 *   ② 源码里确实存在那个补偿量，且值等于算式解出来的值（不是随手写个数字）；
 *   ③ 补偿只作用于工具栏这一行，不许去动侧栏 padding（那会把整列内容一起平移）；
 *   ④ 既有的两条不变量不被破坏：工具栏上下 padding 仍相等、横向对齐仍成立。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';
import { LAYOUT, tabCenterY, toolbarBtnCenterY, centerOffset, toolbarAlignOffsetY } from '../../src/utils/layoutBaseline.js';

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
const tabsCss = stripComments(read('src/styles/tabs.css'));
const navToolbar = stripComments(read('src/components/NavToolbar.vue'));

const shellRule = ruleBody(baseCss, '.app-shell {');
const sidebarRule = ruleBody(baseCss, '.sidebar {');
const tabbarRule = ruleBody(tabsCss, '.tabbar {');
const tabRule = ruleBody(tabsCss, '.tab {');
const toolbarRule = ruleBody(navToolbar, '.nav-toolbar {');

/* ───────────────── ① 从源码解析真实数字 ───────────────── */
section('① 从源码解析布局数字（不从常量兜底）');

const num = (re, src, label) => {
  const m = re.exec(src);
  ok(!!m, `源码里解析到 ${label}`);
  return m ? parseFloat(m[1]) : NaN;
};

const titleRowH = num(/grid-template-rows:\s*([\d.]+)px/, shellRule, '栅格第 1 行高（.app-shell grid-template-rows 首值）');
const tabbarVar = (/--tabbar-h:\s*([\d.]+)px/.exec(shellRule) || [])[1];
ok(!!tabbarVar, '源码里解析到 --tabbar-h');
const tabbarH = parseFloat(tabbarVar);

/* ★ 必须考虑「单独的 padding-top 覆盖简写」：
 *   `.sidebar { padding: 10px 10px 12px; padding-top: 6px }` 里真正生效的是 6px，
 *   但只解析简写会读到 10 —— 于是「有人改小了侧栏上内边距」这种真改动被漏过
 *   （活性变异实测漏过一次）。规则：单独属性写在简写之后时以它为准。 */
const sidebarPad =
  (/padding:\s*([\d.]+)px\s+[\d.]+px\s+([\d.]+)px/.exec(sidebarRule) || [])[1] ||
  (/padding:\s*([\d.]+)px/.exec(sidebarRule) || [])[1];
const sidebarPadTopOnly = /(?:^|[;{\s])padding-top:\s*([\d.]+)px/.exec(sidebarRule);
const sidebarPadTop = parseFloat(sidebarPadTopOnly ? sidebarPadTopOnly[1] : sidebarPad);
ok(Number.isFinite(sidebarPadTop), `源码里解析到 .sidebar padding-top（${sidebarPadTop}px${sidebarPadTopOnly ? '，来自单独声明' : ''}）`);

const toolbarPad3 = /padding:\s*([\d.]+)px\s+[\d.]+px\s+([\d.]+)px/.exec(toolbarRule);
const toolbarPad1 = /padding:\s*([\d.]+)px\s*(?:;|$)/m.exec(toolbarRule);
const toolbarPadTop = parseFloat(toolbarPad3 ? toolbarPad3[1] : toolbarPad1 ? toolbarPad1[1] : NaN);
ok(Number.isFinite(toolbarPadTop), `源码里解析到 .nav-toolbar padding-top（${toolbarPadTop}px）`);

const tbBtnH = num(/\.tb-btn\s*\{[^}]*?height:\s*([\d.]+)px/, navToolbar, '.tb-btn 高');
const tabH = num(/height:\s*([\d.]+)px/.exec(tabRule) ? /height:\s*([\d.]+)px/ : /$^/, tabRule, '.tab 高');
const tabbarBorder = /border-bottom:\s*([\d.]+)px/.exec(tabbarRule);
const tabbarBorderBottom = tabbarBorder ? parseFloat(tabbarBorder[1]) : 0;
ok(!!tabbarBorder, '源码里解析到 .tabbar border-bottom 宽（border-box 下它要占内容区高度）');
ok(/^\*?\s*\{[^}]*box-sizing:\s*border-box/.test(baseCss.trim().slice(0, 80)) || /(^|\n)\*\s*\{[^}]*box-sizing:\s*border-box/.test(baseCss),
  '全局 box-sizing 是 border-box（决定上面那条边框要扣掉）');

const REAL = {
  titleRowH,
  tabbarH,
  sidebarPadTop,
  toolbarPadTop,
  tbBtnH,
  tabH,
  tabbarBorderBottom
};

/* 默认常量必须与源码一致：否则「改 CSS 忘了改常量」时，算式仍在为旧布局背书。 */
section('② 常量与源码同源（改 CSS 必须同步改 LAYOUT）');
for (const k of Object.keys(REAL)) {
  ok(REAL[k] === LAYOUT[k], `LAYOUT.${k} = ${LAYOUT[k]} 与源码一致（源码 ${REAL[k]}）`);
}

/* ───────────────── ③ 算式必须算出「对齐」 ───────────────── */
section('③ 用源码数字算：中线偏差为 0');

const realOffset = centerOffset({ ...LAYOUT, ...REAL });
ok(
  Math.abs(realOffset) < 0.01,
  `★ 工具栏按钮中线与标签卡中线重合（实算偏差 ${realOffset}px，要求 0）`
);
ok(Math.abs(tabCenterY({ ...LAYOUT, ...REAL }) - (REAL.titleRowH + (REAL.tabbarH - REAL.tabbarBorderBottom - REAL.tabH) / 2 + REAL.tabH / 2)) < 0.01,
  '标签卡中线 = 行顶 + (内容区高−卡高)/2 + 卡高/2（用内容区，不是声明高度）');

/* 算式是活的：改一个数字，偏差必须**相对当前基准**跟着变 —— 否则上面的「0」
   可能只是碰巧（或公式里根本没有那几个变量）。
   注意预期值是 `当前偏差 + 该改动的净影响`，不是孤立的 ±3 / −4：
   对齐之后当前偏差已是 0，这里仍这么写是为了让断言与「对齐前/后」两种状态都成立。 */
const base = centerOffset({ ...LAYOUT, ...REAL });
const mut1 = centerOffset({ ...LAYOUT, ...REAL, sidebarPadTop: REAL.sidebarPadTop + 3 });
ok(Math.abs(mut1 - (base + 3)) < 0.01, `算式是活的：侧栏 padding-top +3 → 偏差 +3（${base} → ${mut1}）`);
/* 标签栏变高 8：内容区 +8，卡片在其中居中 → 中线 +4，故偏差 −4。 */
const mut2 = centerOffset({ ...LAYOUT, ...REAL, tabbarH: REAL.tabbarH + 8 });
ok(Math.abs(mut2 - (base - 4)) < 0.01, `算式是活的：标签栏高 +8 → 偏差 −4（${base} → ${mut2}）`);

/* ───────────────── ④ 源码里真有那个补偿量 ───────────────── */
section('④ 工具栏承担补偿量（不是靠侧栏整体平移）');

const need = toolbarAlignOffsetY({ ...LAYOUT, ...REAL });
ok(need < 0, `补偿量应为负（工具栏天生偏低，需上提）：${need}px`);

const mtMatch = /margin-top:\s*(-?[\d.]+)px/.exec(toolbarRule);
ok(!!mtMatch, '★ .nav-toolbar 显式声明 margin-top（补偿量落在这里）');
const mtVal = mtMatch ? parseFloat(mtMatch[1]) : NaN;
ok(Math.abs(mtVal - need) < 0.01, `★ margin-top 等于算式解出的 ${need}px（实得 ${mtVal}px）—— 不是随手写的数字`);

/* 不许用负的内边距「骗」过去：padding 为负是无效值，浏览器会整条忽略。 */
ok(!/padding[^;]*-\d/.test(toolbarRule), '工具栏没有用负 padding（负值非法，会被整条忽略）');

/* 侧栏 padding-top 保持原值：动它会把导航项/分区列表/用户区一起平移。 */
ok(Math.abs(sidebarPadTop - 10) < 0.01, '★ .sidebar padding-top 仍是 10px（对齐只调工具栏，不整体平移侧栏）');

/* ───────────────── ⑤ 既有不变量不被破坏 ───────────────── */
section('⑤ 既有不变量');

const upDown = toolbarPad3
  ? { up: parseFloat(toolbarPad3[1]), down: parseFloat(toolbarPad3[2]) }
  : toolbarPad1
    ? { up: parseFloat(toolbarPad1[1]), down: parseFloat(toolbarPad1[1]) }
    : null;
ok(upDown && upDown.up === upDown.down, `工具栏上下 padding 仍相等（${JSON.stringify(upDown)}，Beta.251 图标居中）`);
ok(!/border-bottom/.test(toolbarRule), '工具栏仍无 border-bottom（Beta.387 去横线的结论不受影响）');
const mb = /margin-bottom:\s*([\d.]+)px/.exec(toolbarRule);
ok(mb && parseFloat(mb[1]) >= 10, `工具栏与导航菜单间距仍 ≥10px（实得 ${mb ? mb[1] : '无'}px）`);
/* ★ Beta.395：横向的左右 7px 补位已改为 0（用户要求工具栏与菜单项等宽），
 *   本条不再为横向背书 —— 只守纵向算式要用的「上下 7px」。 */
ok(upDown && upDown.up === 7 && upDown.down === 7, '上下 padding 仍为 7px（纵向中线算式的一端）');

/* 补偿量只作用于工具栏：校验它不是写在 .sidebar 或 .tb-btn 上。 */
ok(!/margin-top:\s*-/.test(sidebarRule), '.sidebar 没有负 margin-top');
ok(!/\.tb-btn\s*\{[^}]*margin-top:\s*-/.test(navToolbar), '.tb-btn 没有负 margin-top（按钮本身不歪）');

/* ───────────────── ⑥ 纯函数自身的边界 ───────────────── */
section('⑥ 纯函数自洽');
/* toolbarAlignOffsetY 与 centerOffset 的关系是「补偿前 / 补偿后」：
 *   toolbarAlignOffsetY = 不补偿时的偏差取反 = 需要补的那个量；
 *   centerOffset        = 补上之后剩余偏差（应为 0）。
 * 两者不是简单反号 —— 早前那条断言写成 +centerOffset()===0 是错的，
 * 它把「已经补过」当成「还没补」，只能在本轮未实现时蒙对。 */
ok(
  Math.abs(toolbarAlignOffsetY() + centerOffset({ ...LAYOUT, toolbarOffsetY: 0 })) < 1e-9,
  'toolbarAlignOffsetY = −（未补偿时的偏差）：同一个数的两种说法'
);
ok(Math.abs(tabCenterY() - toolbarBtnCenterY()) < 1e-9, '中心线确实重合：tabCenterY === toolbarBtnCenterY');
/* 退化：所有「让两者分开」的因素都置零（无内边距、行高=卡高=按钮高、无边框），
   中线应当重合。若公式里藏了常数项，这里会露出来。 */
const degenerate = centerOffset({
  titleRowH: 0,
  tabbarH: 30,
  tabbarBorderBottom: 0,
  sidebarPadTop: 0,
  toolbarPadTop: 0,
  tbBtnH: 30,
  tabH: 30
});
ok(Math.abs(degenerate) < 0.01, `退化场景偏差为 0（实得 ${degenerate}，说明公式没有隐含常数项）`);

done();
