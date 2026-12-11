/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · ①②节随首页两列布局更新（根除三列并排/display:contents/stretch/flex:1 撑满），③④⑤拖拽与浮窗断言原样保留
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 自定义导航拖拽改 pointer 事件，②节 DnD 断言同步为新口径（onGroupDrop → onPointerUp）
 *
 * Beta.362：首页窄屏三块并排等高 + 自定义导航拖拽无死区 + 浮窗说明文移除
 *
 * 用户原话（附图两张）：
 *   「排版仍然有问题。自定义导航依旧无法拖动，去掉自定义导航浮窗的说明文」
 *
 * 这是 Beta.399 之后的第二次修正。Beta.399 声称已把最近文档与日程、便签「并排」，
 * 但实现上是「.home-cols 整页单列 + .home-right 内部两列」——
 * 最近文档独占一行、日程便签挤在下行，形成三级阶梯，正是用户截图里的样子。
 * 本次把两个包装层用 display:contents 拆开，三块成为同一网格的三个项，才能真正并排。
 *
 * 拖拽这一侧同样不是「没写」，而是**落点有死区**：
 *   ① 指针从行的 <div> 移到子 <span> 会派发 dragleave，旧实现据此清掉落点，
 *      随后的 drop 因落点为空被丢弃；
 *   ② 指针落在行底边缘 1~3px 时，浏览器只派发 dragenter→dragleave，**不派发 drop**。
 * 于是「拖了没反应」在多个位置稳定复现。修法见下方两条断言。
 *
 * 与 Beta.399 契约的分工：
 *   · beta398/399 管「断点同源、日程在便签上方、标签标题回落」等既有语义，本次只按其新行为更新；
 *   · 本文件专门守「并排等高的结构性前提」与「拖拽落点无死区」，回退任一条都会立刻报红。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

function stripComments(src) {
  return src
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/** 取某选择器的样式块（花括号配平） */
function cssBlock(src, selector) {
  const code = stripComments(src);
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`(?:^|[\\s>{};,"])\\s*${esc}\\s*\\{`).exec(code);
  if (!m) return '';
  let i = m.index + m[0].length;
  let depth = 1;
  const start = i;
  while (i < code.length && depth > 0) {
    if (code[i] === '{') depth++;
    else if (code[i] === '}') depth--;
    i++;
  }
  return code.slice(start, i - 1);
}

/** 取某个 max-width 断点的 media 块（取第一个匹配的） */
function mediaBlock(src, bp) {
  const code = stripComments(src);
  const re = new RegExp(`@media\\s*\\(\\s*max-width\\s*:\\s*${bp}px\\s*\\)\\s*\\{`);
  const m = re.exec(code);
  if (!m) return '';
  let i = m.index + m[0].length;
  let depth = 1;
  const start = i;
  while (i < code.length && depth > 0) {
    if (code[i] === '{') depth++;
    else if (code[i] === '}') depth--;
    i++;
  }
  return code.slice(start, i - 1);
}

/* ══════════════ ① 首页两列（Beta.405：根除三列并排 + display:contents + stretch）══════════════ */
section('① 首页两列：文档 |（日程上 + 便签下），不再三列并排等高');

const homeSrc = read('src/pages/Home.vue');
const homeStyle = (/<style[\s\S]*<\/style>/.exec(homeSrc) || [''])[0];
const homeStyleNoCmt = stripComments(homeStyle);

/* 保留两个包装层：Beta.405 继续用 .home-left / .home-right，只是不再靠 contents 拆层 */
ok(/class="home-left"/.test(homeSrc) && /class="home-right"/.test(homeSrc), '保留 .home-left / .home-right 两个包装层');

/* Beta.405：用户否掉三列等高，恢复「左右两列」，不再分窄屏档（窗口最小 960px，两列恒成立）。
 * 反守：不许再出现 ≤1280 / ≤1080 的 .home-cols 断点把布局拆成三列或整页单列。 */
const narrow = mediaBlock(homeStyle, 1280);
ok(narrow === '' || !/\.home-cols/.test(narrow), '★ ≤1280 断点不再重定义 .home-cols（Beta.405 两列恒成立）');
const narrow2 = mediaBlock(homeStyle, 1080);
ok(narrow2 === '' || !/\.home-cols/.test(narrow2), '★ ≤1080 断点不再重定义 .home-cols（不再高低档切换）');

/* 基础 .home-cols 就是两列，各列 minmax(0,X) 可收缩（裸 1fr 会撑破文档列） */
const cols = cssBlock(homeStyle, '.home-cols');
const colDef = (/grid-template-columns:\s*([^;]+)/.exec(cols) || [])[1] || '';
const parts = colDef
  .trim()
  .split(/\s+(?![^()]*\))/)
  .filter(Boolean);
ok(parts.length === 2, `★ 基础 .home-cols 两列（实得 ${parts.length} 列）`);
ok(
  parts.every(p => /^minmax\(/.test(p)),
  `★ 每列都是 minmax(X,Y) 可收缩写法（实得 ${parts.join(' | ')}）—— 裸 1fr 会把文档列撑破`
);
ok(
  /minmax\(0,\s*1\.4fr\)/.test(colDef) && /minmax\(300px,\s*1fr\)/.test(colDef),
  '★ 文档列 1.4fr 宽于右列 minmax(300px,1fr)'
);

/* Beta.405 根因根除：三块不再靠 display:contents 拆层、不再 stretch 等高、卡片不再 height:100% 拉满 */
ok(!/display:\s*contents/.test(homeStyleNoCmt), '★ 不再用 display:contents 拆包装层（三列并排的根因）');
ok(!/align-items:\s*stretch/.test(homeStyleNoCmt), '★ 不再 align-items:stretch 强行等高（巨型虚线框的根因）');
ok(!/height:\s*100%/.test(homeStyleNoCmt), '★ 卡片不再 height:100% 拉满行高');

/* 右列恢复纵向 flex：日程上、便签下 */
const rightCss = cssBlock(homeStyle, '.home-right');
ok(/flex-direction:\s*column/.test(rightCss), '★ 右列纵向 flex（日程上、便签下）');
ok(/gap:\s*var\(--card-gap\)/.test(rightCss), '右列间距走 --card-gap');

/* ══════════════ ② 空态回自然高度（Beta.405：取消 flex:1 撑满）══════════════ */
section('② 取消等高后，空态与便签网格回自然高度');

const schSrc = read('src/components/home/ScheduleCard.vue');
const schStyle = (/<style[\s\S]*<\/style>/.exec(schSrc) || [''])[0];
const schEmpty = cssBlock(schStyle, '.sch-empty');
ok(!/flex:\s*1/.test(schEmpty), '★ 日程空态不再 flex:1 撑满（否则虚线框被拉成巨型框）');
ok(/min-height:/.test(schEmpty), '★ 日程空态用 min-height 给自然下限');
ok(/align-items:\s*center/.test(schEmpty), '日程空态内容垂直居中');

const notesSrc = read('src/components/home/NotesBoard.vue');
const notesStyle = (/<style[\s\S]*<\/style>/.exec(notesSrc) || [''])[0];
ok(/class="nb-root"/.test(notesSrc), '★ 便签板根容器有类名（不再靠 :has() 跨组件劫持父级样式）');
const nbRoot = cssBlock(notesStyle, '.nb-root');
ok(/display:\s*flex/.test(nbRoot) && /flex-direction:\s*column/.test(nbRoot), '便签板根容器是弹性列');
const notesGrid = cssBlock(notesStyle, '.notes');
ok(!/flex:\s*1/.test(notesGrid), '★ 便签网格不再 flex:1 撑满');
const autoRows = (/grid-auto-rows:\s*([^;]+)/.exec(notesGrid) || [])[1] || '';
ok(!/1fr/.test(autoRows), `★ 网格行高不再用 1fr 分配（实得 ${autoRows || '未设'}）—— 自然高度让「+便签」保持原尺寸`);

/* ══════════════ ③ 拖拽：落点无死区 ══════════════ */
section('③ 自定义导航拖拽：落点无死区');

const modal = stripComments(read('src/components/CustomNavModal.vue'));

/* ① 不再用 dragleave 清落点：指针移进子元素会误触发 dragleave */
ok(
  !/@dragleave/.test(modal) && !/function onRowLeave/.test(modal),
  '★ 不再监听 dragleave（指针移进行的子元素会误派发，清掉落点后 drop 被丢弃）'
);

/* ② ★ Beta.405：拖拽改为 pointer 事件，落点由 pointerup 用坐标反算
 *   （原「组容器接 drop」已被 WorkBuddy 式 pointer 方案替代，新口径见 beta405-nav-pointer-drag）。 */
ok(/function onPointerUp/.test(modal), '★ pointerup 提交落点（替代旧 onGroupDrop，webview 可靠）');
ok(!/@drop\.prevent/.test(modal), '★ 不再依赖 HTML5 drop（行底 1~3px 不派发 drop 的老坑根除）');
ok(
  /querySelectorAll\('\.cm-row'\)/.test(modal) && /e\.clientY/.test(modal),
  '★ 用指针 y 反算落点行（行内 / 行间空隙 / 组末空白都能落到）'
);

/* ③ 落点必须真的产生位移：插到原位时按方向补一位 */
ok(/sameOrder/.test(modal), '★ 插入结果与原顺序相同时补一位（否则「拖了没反应」）');
ok(/originGroup === groupKey/.test(modal), '★ 补位只在同组内进行（不允许借补位绕过跨组不变量）');

/* ④ 不变量：首页不可移动、更多入口不可进浮层 —— UI 与纯函数两侧都夹 */
ok(/moveToSlot/.test(modal), '★ UI 通过 moveToSlot 落点（纯函数里夹不变量）');
const navSrc = read('src/store/modules/navPrefs.js');
ok(/export function moveToSlot/.test(navSrc), '★ navPrefs 导出 moveToSlot');
ok(/id === LOCKED_FIRST\) return cur/.test(navSrc.replace(/\s+/g, ' ')), '★ 纯函数拒绝移动首页');
ok(/id === MORE_ID && toGroup === 'more'\) return cur/.test(navSrc.replace(/\s+/g, ' ')), '★ 纯函数拒绝把「更多」入口藏进更多组');
ok(/group === 'primary' && at === 0\) at = 1/.test(navSrc.replace(/\s+/g, ' ')), '★ 任何落点都不许插到首页之前');

/* 纯函数行为：用最小复刻跑一遍关键落点 */
{
  const NAV_IDS = ['home', 'taxonomy', 'posts', 'lanshare', 'more', 'favorites', 'trash'];
  const LOCKED_FIRST = 'home';
  const MORE_ID = 'more';
  const normalize = l => ({ primary: [...l.primary], more: [...l.more] });
  const move = (layout, id, toGroup, slot) => {
    const cur = normalize(layout);
    if (!NAV_IDS.includes(id)) return cur;
    if (id === LOCKED_FIRST) return cur;
    if (id === MORE_ID && toGroup === 'more') return cur;
    const group = toGroup === 'more' ? 'more' : 'primary';
    const fromGroup = cur.primary.includes(id) ? 'primary' : 'more';
    const fromIndex = cur[fromGroup].indexOf(id);
    const next = { primary: cur.primary.filter(x => x !== id), more: cur.more.filter(x => x !== id) };
    const list = next[group];
    let at = Number.isFinite(Number(slot)) ? Math.round(Number(slot)) : list.length;
    if (fromGroup === group && fromIndex >= 0 && fromIndex < at) at -= 1;
    at = Math.max(0, Math.min(at, list.length));
    if (group === 'primary' && at === 0) at = 1;
    list.splice(at, 0, id);
    return next;
  };
  const base = { primary: ['home', 'taxonomy', 'posts', 'lanshare', 'more'], more: ['favorites', 'trash'] };

  ok(
    move(base, 'taxonomy', 'primary', 3).primary.join(',') === 'home,posts,taxonomy,lanshare,more',
    '落在 posts 之后（slot=3）→ taxonomy 排到 posts 后面'
  );
  ok(move(base, 'home', 'primary', 3).primary.join(',') === base.primary.join(','), '★ 首页拖不动');
  ok(
    move(base, 'more', 'more', 0).more.join(',') === 'favorites,trash',
    '★ 「更多」入口拖不进更多组（否则浮层再也打不开）'
  );
  ok(
    move(base, 'favorites', 'primary', 2).primary.join(',') === 'home,taxonomy,favorites,posts,lanshare,more',
    '跨组：收藏夹插到 primary 第 2 位'
  );
  ok(move(base, 'posts', 'more', 0).more[0] === 'posts', '跨组：文档可移入更多组');
}

/* ══════════════ ④ 浮窗说明文已移除 ══════════════ */
section('④ 自定义导航浮窗不再有说明文字');

ok(!/cm-hint/.test(modal), '★ 模板里没有说明文段落');
ok(!/customNavHint/.test(modal), '★ 组件不再引用 customNavHint');
ok(!/\.cm-hint\s*\{/.test(modal), '没有残留的 .cm-hint 样式（死代码）');
const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'is', 'ar', 'it', 'es'];
let hintLeft = 0;
for (const l of LANGS) {
  if (/^\s*customNavHint:/m.test(read(`src/i18n/parts/ui.${l}.js`))) hintLeft++;
}
ok(hintLeft === 0, `★ 12 语里的 customNavHint 全部删除（残留 ${hintLeft} 处）`);

/* 弹窗仍保留两个分组标题与「恢复默认」入口 —— 去掉说明文不能顺手把功能也删了 */
ok(/customNavGroupPrimary/.test(modal) && /customNavGroupMore/.test(modal), '两个分组标题仍在');
ok(/customNavReset/.test(modal), '「恢复默认顺序」仍在');

/* ══════════════ ⑤ 元断言 ══════════════ */
section('⑤ 本契约已注册');
ok(
  read('scripts/run-tests.mjs').includes('beta362-home-schedule-parallel-drag.test.mjs'),
  '★ 已注册进 scripts/run-tests.mjs'
);

done();
