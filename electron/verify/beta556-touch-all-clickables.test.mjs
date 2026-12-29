/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.556 · 新建契约：
 *   用户「所有可点击都要适配触摸屏」。
 *   ① 触屏判定补 `any-pointer: coarse`（带触摸屏的笔记本主指针仍为鼠标，pointer 仍 fine）；
 *   ② 原生可点/可输入控件 blanket 最小高度 44（不再逐个漏，新控件自动纳入）；
 *   ③ 非原生可点容器（div/span/li，@click）逐个补最小高度；图标型/窄控件补最小宽度 44；
 *   ④ 密集网格（色板 / 表情 / 日历）放宽列数或格径；分页点用 padding+background-clip 保视觉小点；
 *   ⑤ 开关用伪元素扩热区不改视觉尺寸；标签栏高度随 44px 标签抬到 48。
 *
 * 概念对齐（concept-web-align）：
 *   触屏判定用 CSS 媒体特性（pointer / any-pointer）而非屏幕尺寸（web.dev/learn/design/interaction）；
 *   目标 44px（Apple HIG 44pt / WCAG 2.5.5），下限 WCAG 2.5.8 AA 24px。
 *
 * 运行：node electron/verify/beta556-touch-all-clickables.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.556 · 断言夹具（ok/section/done） */
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const base = read('src/styles/base.css');
const themes = read('src/styles/themes.css');

/* 取触屏媒体查询块全文（到与之匹配的右花括号；用「下一个 @media 或文件尾前最后规则」简化：截取起始到块尾） */
const start = base.indexOf('@media (any-pointer: coarse), (pointer: coarse), (max-width: 768px) {');
let touch = '';
if (start >= 0) {
  let depth = 0, i = base.indexOf('{', start);
  for (let j = i; j < base.length; j++) {
    if (base[j] === '{') depth++;
    else if (base[j] === '}') {
      depth--;
      if (depth === 0) { touch = base.slice(start, j + 1); break; }
    }
  }
}

/* ============ 1. 触屏判定与令牌 ============ */
section('1. 触屏媒体查询（any-pointer）与 44px 令牌');
{
  ok(start >= 0, '★ 触屏媒体查询含 any-pointer: coarse + pointer: coarse（带触摸屏的笔记本也命中）');
  ok(touch.length > 500, '触屏块已取到（取不到会假绿）');
  ok(/--touch-min:\s*44px/.test(themes), ':root 定义 --touch-min: 44px');
}

/* ============ 2. 原生可点/可输入 blanket ============ */
section('2. 原生语义控件 blanket（新控件自动纳入）');
{
  ok(/a, button, summary, select, input, textarea, label,\s*\n\s*\[role='button'\], \[role='menuitem'\], \[role='tab'\], \[role='option'\]/.test(touch), '★ 原生/角色控件统一 touch-action: manipulation');
  ok(/button, \[role='button'\], \[role='menuitem'\], \[role='tab'\], \[role='option'\],\s*\n\s*select, input:not\(\[type='checkbox'\]\):not\(\[type='radio'\]\):not\(\[type='hidden'\]\)/.test(touch), '★ button/[role]/select/input/textarea 统一 min-height');
  ok(/min-height:\s*var\(--touch-min\)\s*!important/.test(touch), '★ 最小高度走 --touch-min 且 !important 压过组件 scoped 固定高度');
  ok(/touch-action:\s*manipulation/.test(touch), 'touch-action: manipulation 已设');
}

/* ============ 3. 非原生可点容器（div/span/li）覆盖 ============ */
section('3. 非原生可点容器覆盖（div/span/li 上挂 @click 的类）');
{
  const need = [
    'acct-row', 'user-row', 'note-card', 'r-item', 'pc', 'panel', 'theme-card', 'tool-card',
    'backlink-item', 'sch-row', 'sch-all-row', 'plp-item', 'dd-option', 'ctx-item', 'chip',
    'seg-btn', 'nav-item', 'sec-nav-item', 'tab', 'tabbar-btn', 'tabbar-list-item',
    'tabbar-menu-item', 'tc-tag', 'sh-chip', 'glass-row', 'tax-tab', 'verify-tab',
    'sb-user', 'sp-link', 'sp-region', 'src-head', 'src-region', 'tm-item', 'um-item',
    'np-item', 'outline-trigger', 'outline-option', 'share-option', 'drop', 'row-click',
    'dp-day', 'dp-month', 'dp-year', 'emoji-cell', 'emoji-tab', 'fp-item', 'dt-check', 'dt-exp',
    'ss-check', 'ss-pv-file', 'skip-toggle', 'fav-gone', 'draft-item', 'draft-toggle'
  ];
  /* 第 ④ 组规则体（min-height !important 那条） */
  const rule4 = (/\.acct-row,[\s\S]*?\{\s*\n\s*min-height:\s*var\(--touch-min\)\s*!important;/.exec(touch) || [''])[0];
  const miss = need.filter(c => !rule4.includes('.' + c));
  ok(rule4.length > 100, '④ 非原生可点容器规则存在');
  ok(miss.length === 0, `★ 非原生可点容器全部纳入触控最小高度${miss.length ? '（缺 ' + miss.join(',') + '）' : ''}`);
  ok(/\.row-click td\s*\{[\s\S]*?padding-top:\s*12px/.test(touch), 'tr 行可点用 td 上下内距撑高（tr 上 min-height 无效）');
}

/* ============ 4. 图标型/窄控件最小宽度 44 ============ */
section('4. 图标型/窄控件最小宽度 44');
{
  const needW = ['btn-icon', 'icon-btn', 'tb-btn', 'modal-close', 'tab-close', 'pwd-eye', 'dp-nav',
    'cp-trigger', 'note-del', 'note-remind-btn', 'note-color-btn', 'dash-navbtn', 'win-btn', 'sh-clear', 'sf-c-plus'];
  const rule3 = (/\.btn-icon, \.icon-btn,[\s\S]*?\{\s*\n\s*min-width:\s*var\(--touch-min\)\s*!important;/.exec(touch) || [''])[0];
  const miss = needW.filter(c => !rule3.includes('.' + c));
  ok(rule3.length > 100, '③ 最小宽度规则存在');
  ok(miss.length === 0, `★ 图标/窄控件全部纳入最小宽度 44${miss.length ? '（缺 ' + miss.join(',') + '）' : ''}`);
}

/* ============ 5. 密集网格与特殊控件 ============ */
section('5. 密集网格 / 开关 / 分页点 / 标签栏高度');
{
  ok(/\.color-pop\s*\{[\s\S]*?grid-template-columns:\s*repeat\(3,\s*var\(--touch-min\)\)/.test(touch), '★ 色板面板列宽改 44（每格可点）');
  ok(/\.color-pop \.d\s*\{[\s\S]*?width:\s*var\(--touch-min\)\s*!important/.test(touch), '★ 色板色点 44×44');
  ok(/\.emoji-grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(6,\s*minmax\(0,\s*1fr\)\)/.test(touch), '★ 表情网格 9 列→6 列（每格≥44 不撑破面板）');
  ok(/\.dp-popup\s*\{[\s\S]*?width:\s*332px/.test(touch), '★ 日期弹窗加宽到 332（7 列每格≈44）');
  ok(/\.switch::after\s*\{[\s\S]*?width:\s*var\(--touch-min\)/.test(touch), '★ 开关用伪元素扩命中区到 44（不改 32×18 视觉）');
  ok(/\.dash-dot\s*\{[\s\S]*?padding:\s*16px\s*!important[\s\S]*?background-clip:\s*content-box/.test(touch), '★ 分页点保持 8px 视觉圆点，命中区撑到 44');
  ok(/\.app-shell\s*\{\s*\n\s*--tabbar-h:\s*48px/.test(touch), '★ 标签栏高度抬到 48（容纳 44px 标签）');
}

/* ============ 6. 回归边界：553 既有规则不动 ============ */
section('6. Beta.553 既有触屏规则保留');
{
  ok(/\.tb-btn\s*\{[\s\S]{0,80}height:\s*var\(--touch-min\)/.test(touch), 'Beta.553 的 .tb-btn 规则保留');
  ok(/\.ctx-item,\s*\n\s*\.tb-more-item\s*\{/.test(touch), 'Beta.553 的菜单项规则保留');
}

done();
