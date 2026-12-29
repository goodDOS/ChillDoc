/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · ③节 groupReminders 判据随「时间到不清除提醒」需求反转如实改写（fired 同日仍进正常桶）
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · ⑥节 i18n 白名单加入 Beta.409 新增的 schLoadFail/schRetry 两个合法键
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.408 · ②节日期行断言随「便签取消日程时间显示」需求改写为 note-date 已清除的反守
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · ①节随首页两列布局更新（删除窄屏三列/断点/display:contents/等高断言，改为两列恒成立的反守），②~⑦节真实功能断言全部保留
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 自定义导航拖拽改 pointer 事件，拖拽断言同步为新口径（onGroupDrop/onRowOver → onPointerUp/onPointerMove）
 *
 * Beta.399：首页版式分组 + 便签窄屏排版 + 日程卡限高与详情 + 标签标题回落
 *          + 自定义导航分组（导航部分的主契约在 beta397-…，本文件只补「换页清标题」）。
 *
 * 用户原话（一条消息里六件事）：
 *   ①「最近文档在窄屏下应当是单列且与日程、便签并排」
 *   ②「优化便签窄屏模式下的元素排版」
 *   ③「日程卡片排版没对齐，且日程卡片高度应得到限制，更多提醒通过点开卡片查看，提醒按时间远近排序」
 *   ④「标签栏名称一直停留在文档名称状态」
 *   ⑤「自定义菜单更名为自定义导航，且自定义导航拖拽无效，除首页不可移动外，
 *      其它可跨区域移动，把发现同步改为更多」
 *   ⑥「hover菜单点击时仍然会闪烁」
 *
 * ⑤⑥ 的主体断言（两分组布局、纯函数落点、闪烁放行）在 beta397-hover-click-custom-menu.test.mjs
 * —— 那里是这两个能力的原始契约，改到这里会丢掉「这条是为哪次回归写的」。
 * 本文件补的是 ①②③④ 与 ⑤ 的收尾项。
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

/** 取某个选择器的样式块（花括号配平，注释已剥） */
function cssBlock(src, selector) {
  const i = src.indexOf(selector);
  if (i < 0) return '';
  const start = src.indexOf('{', i);
  let depth = 0;
  for (let k = start; k < src.length; k++) {
    if (src[k] === '{') depth++;
    else if (src[k] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, k + 1);
    }
  }
  return '';
}

/** 取 @media (max-width: Npx) 块内的全部内容（花括号配平） */
function mediaBlock(src, width) {
  const re = new RegExp(`@media\\s*\\(max-width:\\s*${width}px\\)\\s*\\{`);
  const m = re.exec(src);
  if (!m) return '';
  const start = src.indexOf('{', m.index);
  let depth = 0;
  for (let k = start; k < src.length; k++) {
    if (src[k] === '{') depth++;
    else if (src[k] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, k + 1);
    }
  }
  return '';
}

const LANGS = ['zh-CN', 'zh-TW', 'en', 'de', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru', 'ar'];

/* ══════════════ ① 首页版式：Beta.405 两列恒成立 ══════════════ */
section('① 首页两列（文档 | 日程上+便签下），不再三列并排等高');

const homeSrc = stripComments(read('src/pages/Home.vue'));
const homeStyle = (/<style[\s\S]*<\/style>/.exec(read('src/pages/Home.vue')) || [''])[0].replace(
  /\/\*[\s\S]*?\*\//g,
  ''
);

/* 结构：左列（文档）与右列（日程 + 便签）必须是两个独立容器，
 * 否则「文档单列 + 日程便签并排」无法分别表达 —— 这正是 ① 的做法。 */
ok(/class="home-left"/.test(homeSrc), '★ 文档区有自己的容器 .home-left（与右列分开，才能各自定列数）');
ok(/class="home-right"/.test(homeSrc), '右列 .home-right 承载日程 + 便签');
const rightAt = homeSrc.indexOf('class="home-right"');
const scheduleAt = homeSrc.indexOf('<ScheduleCard');
const notesAt = homeSrc.indexOf('<NotesBoard');
ok(scheduleAt > rightAt && notesAt > scheduleAt, '★ 日程卡与便签都在右列内，且日程在前（用户：「便签上方新增日程卡片」）');

/* 宽屏：两列（文档 1.4fr + 右列 minmax(300px,1fr)）不变 */
const wideCols = cssBlock(homeStyle, '.home-cols');
ok(/grid-template-columns:\s*minmax\(0,\s*1\.4fr\)\s*minmax\(300px,\s*1fr\)/.test(wideCols), '宽屏仍是「文档 1.4fr + 右列 1fr」两列');

/* ★ Beta.405：用户否掉 Beta.362 的三列等高「瞎搞」排版，要求「左右两列，
 *   日程在便签上方，且便签可点开放大」。Home.vue 已删除全部窄屏断点，
 *   两列在最小窗口 960px 下恒成立。旧的三列 / display:contents / stretch 等高 /
 *   1080 过渡档诉求全部作废，这里改为反守它们不回来。 */
const narrow = mediaBlock(homeStyle, 1280);
ok(narrow === '' || !/\.home-cols/.test(narrow), '★ ≤1280 断点不再重定义 .home-cols（Beta.405 两列恒成立）');
const narrow2 = mediaBlock(homeStyle, 1080);
ok(narrow2 === '' || !/\.home-cols/.test(narrow2), '★ ≤1080 断点不再重定义 .home-cols（不再三列/等高切换）');

/* 根因根除：基础 .home-cols 两列 + 不含 contents / stretch。
 * stripComments 后判断，避免注释里「不再用 display:contents」这类说明造成假红。 */
const homeStyleNoCmt = homeStyle.replace(/\/\*[\s\S]*?\*\//g, '');
ok(!/display:\s*contents/.test(homeStyleNoCmt), '★ 不再用 display:contents 拆包装层（三列并排的根因）');
ok(!/align-items:\s*stretch/.test(homeStyleNoCmt), '★ 不再 align-items:stretch 强行等高（巨型虚线框的根因）');

/* 右列恢复纵向 flex：日程上、便签下，间距走 --card-gap */
const homeRight = cssBlock(homeStyleNoCmt, '.home-right');
ok(/flex-direction:\s*column/.test(homeRight), '★ 右列纵向 flex（日程上、便签下）');
ok(/gap:\s*var\(--card-gap\)/.test(homeRight), '右列间距走 --card-gap（不许贴在一起）');

/* ══════════════ ② 便签窄屏排版 ══════════════ */
section('② 便签底部两行化（窄卡不再挤压换行）');

const notesFile = read('src/components/home/NotesBoard.vue');
const notesStyle = (/<style[\s\S]*<\/style>/.exec(notesFile) || [''])[0].replace(/\/\*[\s\S]*?\*\//g, '');
const foot = cssBlock(notesStyle, '.note-foot');

ok(foot !== '', '找到 .note-foot');
/* ★ Beta.362 改写：用户看了实机截图后明确推翻 Beta.399 的两行结论 ——
 *   原话「便签的时间提醒按钮应当与日期并排」「提醒时间直接显示在提醒按钮旁边」。
 *   上一版把日期单独占一行、控件另起一行，用户看到的是「日期和提醒分家」。
 *   ⇒ 现在锁的是新形态：**一行两组**（左组 日期+闹钟+时间，右组 色点+删除），
 *     允许换行兜底，右组靠 margin-left:auto 贴右缘。
 *   与旧断言相反的两条（column / 不要 space-between）已按新口径反转，
 *   不是「改断言让它变绿」—— 需求方改了口径。
 * ★ Beta.444 再改：用户看截图指出「闹钟与圆点被折成两行」→ 取消 flex-wrap 兜底，
 *   改由 grid 最小列宽 180px 保证一组放得下；此处反转 flex-wrap 断言同属需求口径变更。 */
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 闹钟与圆点同行：底栏不再换行，强制一组（窄屏改由 grid 最小列宽 180px 兜底）
ok(
  /display:\s*flex/.test(foot) && !/flex-direction:\s*column/.test(foot),
  '★ .note-foot 是一行（横排两组），不再是纵向两行 —— 用户：提醒按钮应与日期并排'
);
ok(
  /justify-content:\s*space-between/.test(foot) && !/flex-wrap:\s*wrap/.test(foot),
  '★ 左组贴左、右组贴右（space-between），且不再换行 —— 闹钟与圆点强制同一行（Beta.444）'
);
const lead = cssBlock(notesStyle, '.note-lead');
ok(
  /display:\s*flex/.test(lead) && /min-width:\s*0/.test(lead),
  '★ .note-lead 是横排一组且 min-width:0（日期过长时省略，不把闹钟挤出卡片）'
);
ok(
  /align-items:\s*center/.test(lead),
  '日期、闹钟按钮、提醒时间三者同一基线（垂直居中对齐，否则 20px 按钮会偏高）'
);

const acts = cssBlock(notesStyle, '.note-actions');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 闹钟与圆点同行：右组不再换行，闹钟与色点强制同一行（窄屏靠 grid 列宽 180px 兜底，不靠折行） */
ok(!/flex-wrap:\s*wrap/.test(acts), '★ .note-actions 不换行 —— 色点与闹钟同在底栏一行（Beta.444）');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 用户「色选按钮浓缩为一个展开面板」：常显 .dots 已改为色板按钮 .note-color-btn + 弹出面板 .color-pop（不再是在卡片里铺色点），原 flex-wrap 换行断言的对象已不存在，改为断言色板按钮/面板存在 */
ok(/\.note-color-btn\s*\{/.test(notesStyle) && /\.color-pop\s*\{/.test(notesStyle), '★ 色点收进色板按钮 + 弹出面板（Beta.554）');

/* 删除按钮：Beta.362 起不再由它自己钉右 —— 它跟色点同在右组 .note-actions 末尾，
   钉右的责任上移到右组（margin-left:auto），否则「色点 + 删除」会被撕成两半。 */
const del = cssBlock(notesStyle, '\n.note-del {');
ok(
  !/margin-left:\s*auto/.test(del),
  '★ 删除按钮自身不再 margin-left:auto（钉右的责任在右组 .note-actions，否则会把色点与它拆开）'
);
/* ★ 取规则体时锚点必须写成「换行 + .note-del + 空格 + {」：
 *   样式里还有 `.note-remind-btn,\n.note-del,\n.d { cursor:pointer }` 这种共享组，
 *   裸 '.note-del' 会先命中它，取到的是 `cursor:pointer` 那一小段，尺寸断言必然假红。
 * ★ 并且用取到的规则体判断尺寸，不用整文件 grep：
 *   `.note-del` 段里自己就写着「至少给到 20px 见方」这句注释，
 *   而 notesStyle 只剥了 `/* */`、没剥 `//` 行注释，整文件 grep 会被自己的注释骗成假绿。 */
ok(/width:\s*20px/.test(del) && /height:\s*20px/.test(del), '删除按钮 20px 见方（与提醒按钮同尺度，不撑高 130px 卡片）');
ok(/\.note-del:focus-visible/.test(notesStyle), '删除按钮有可见焦点环（无障碍底线）');
/* 只定义一次：重复定义会让后一份静默覆盖前一份，改一半不生效 */
const delCount = (notesStyle.match(/^\.note-del\s*\{/gm) || []).length;
ok(delCount === 1, `.note-del 只定义一次（实得 ${delCount} 次；重复定义会让先写的那份失效）`);

/* ★ Beta.408 需求变更：用户要求便签取消日程时间显示（日期文字 note-date 与提醒时间
   一并无），底栏只剩闹钟 + 色点 + 删除。原「日期行 nowrap/省略」断言的对象已不存在，
   改判「日期样式已清除」防止残留样式死灰复燃。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 用户「便签要显示创建日期」：推翻 Beta.408「便签不显示日期」，恢复 note-date 并展示 dateOnly；判据反向改成正向断言 */
ok(/\.note-date\s*\{/.test(notesStyle), '★ Beta.554：.note-date 样式存在（便签显示创建日期）');
ok(/class="note-date"/.test(notesFile), 'Beta.554：模板渲染日期元素 dateOnly(n.created_at)');

/* ══════════════ ③ 日程卡：限高 + 详情浮层 + 时间排序 ══════════════ */
section('③ 日程卡限高与详情浮层');

const schSrc = stripComments(read('src/components/home/ScheduleCard.vue'));
const schFile = read('src/components/home/ScheduleCard.vue');
const schStyle = (/<style[\s\S]*<\/style>/.exec(schFile) || [''])[0].replace(/\/\*[\s\S]*?\*\//g, '');

/* 限高：行数截断 + CSS max-height 双保险 */
ok(/const MAX_ROWS\s*=\s*\d+/.test(schSrc), '★ 卡片行数上限是具名常量（不是散落的魔法数）');
ok(/flattenSchedule\(groups\.value,\s*MAX_ROWS\)/.test(schSrc), '★ 行数上限真的传进 flattenSchedule');
const listBlk = cssBlock(schStyle, '.sch-list');
ok(/max-height:/.test(listBlk), '★ .sch-list 有 max-height（行高变动/字体放大时的兜底）');
ok(/overflow-y:\s*auto/.test(listBlk), '超出时在列表内滚动，而不是撑破卡片');

/* 详情浮层：用户「更多提醒通过点开卡片查看」 */
ok(/<Mask\b/.test(schSrc), '★ 详情浮层复用 Mask 外壳（遮罩 + 退场时序走既有实现）');
/* ★ 浮层里的时间列必须取 r.remind_at，不是整个 r。
 *   实测事故：写成 `timeOf(r)`（r 是响应式代理）→ String(r) === '[object Object]'，
 *   浮层时间列整列显示 [object Object]。静态断言防这一类「函数收到对象」的错法。 */
ok(
  /timeOf\(r\.remind_at\)/.test(schSrc),
  '★ 浮层时间列取 r.remind_at（写成 timeOf(r) 会显示 [object Object]）'
);
ok(!/timeOf\(r\)/.test(schSrc), '★ 反向锁：不存在 timeOf(r)（整对象入参）');
ok(/hhmm\(r\.remind_at\)/.test(schSrc), '卡片主列表的时间列同样取 remind_at');
ok(/role="dialog"/.test(schSrc) && /aria-modal="true"/.test(schSrc), '★ 浮层有 dialog 语义（读屏不跑到背后）');
ok(/:aria-label="t\('home\.schAllTitle'\)"/.test(schSrc), '★ 浮层有可读名称，走 t()');
ok(/@keydown\.esc\.stop\.prevent/.test(schSrc), '★ Esc 可关闭浮层');
ok(/allOpen/.test(schSrc), '浮层开关状态存在（allOpen）');
ok(
  /class="sch-more"[\s\S]{0,200}@click="openAll"/.test(schSrc),
  '★ 「+N」是可点按钮，点了打开详情浮层（不是一句看不懂的静态文字）'
);
/* 「+N」必须是真按钮。判据按「同一个标签里的 class="sch-more"」找，
 * 不假设 `class` 是第一个属性（本组件写的是 type 在前）。
 * ★ 不能用 `[^>]*` 跨属性：属性值里就有 `>`（v-if="more > 0"），
 *   那样写一条都匹配不到，断言会变成永远失败的空转。
 * ★ 也不做「不是 div」的反向断言：本文件顶部的说明文字里就出现 div 字样，
 *   反向断言会把注释算成违规（误报比漏报更糟：它会教人删掉说明）。 */
ok(
  /<button\b[^]*?\bclass="sch-more"/.test(schSrc),
  '★ 「+N」用 button（可聚焦、可键盘触发），不是不可聚焦的文字块'
);

/* 排序：全部来自纯函数，组件不自己 sort 一遍 */
ok(!/\.sort\(/.test(schSrc), '★ 组件里不排序（排序口径只在 utils/schedule.js 一处，免得两套顺序打架）');
ok(/groupReminders\(props\.items,\s*props\.now\)/.test(schSrc), '★ 分组与排序走 groupReminders');
ok(
  /'overdue',\s*'today',\s*'tomorrow',\s*'later'/.test(schSrc),
  '★ 浮层分组顺序与卡片一致：逾期 → 今天 → 明天 → 更晚'
);

/* 对齐：行内三列垂直居中。此前 baseline 会让带小图标的那一行整体下移 */
const rowBlk = cssBlock(schStyle, '.sch-row');
ok(/align-items:\s*center/.test(rowBlk), '★ .sch-row 垂直居中（baseline 会让逾期行的 12px 图标把文字压低，看着"没对齐"）');
ok(/grid-template-columns:\s*42px\s+minmax\(0,\s*1fr\)\s+auto/.test(rowBlk), '三列规格不变：时间定宽 · 标题可缩 · 状态不缩');

/* 行可键盘触发：卡片行本身就是按钮语义 */
ok(/role="button"/.test(schSrc), '日程行有 role="button"');
ok(/@keydown\.enter\.prevent/.test(schSrc), '★ 日程行 Enter 可触发（只有鼠标能点的列表是半个功能）');

/* groupReminders 的排序口径：真跑一遍，确认逾期桶是「最老的在前」 */
const schedMod = (() => {
  try {
    const src = stripComments(read('src/utils/schedule.js'));
    /* timefmt 的依赖在这里只需 dateOnly / dayAfter / minuteOf 三个纯函数，
     * 直接从 timefmt 源码里取（不 import 它 —— 它背后是 i18n 与 Vue）。 */
    const tf = stripComments(read('src/utils/timefmt.js'));
    const pickFn = (s, name) => {
      const i = s.indexOf(`export function ${name}`);
      if (i < 0) return '';
      const start = s.indexOf('{', i);
      let depth = 0;
      for (let k = start; k < s.length; k++) {
        if (s[k] === '{') depth++;
        else if (s[k] === '}') {
          depth--;
          if (depth === 0) return s.slice(i, k + 1).replace('export ', '');
        }
      }
      return '';
    };
    /* timefmt 的依赖在这里只需 pad / dateOnly / dayAfter / minuteOf。
     * ★ pad 是模块私有箭头函数（`const pad = n => …`），dayAfter 用到它 ——
     *   漏了它 new Function 会抛 ReferenceError，整段行为断言直接崩掉（不是静默跳过）。 */
    const padDecl = (/^const pad\s*=\s*[^;]+;/m.exec(tf) || [''])[0];
    const body = [
      padDecl,
      pickFn(tf, 'dateOnly'),
      pickFn(tf, 'dayAfter'),
      pickFn(tf, 'minuteOf'),
      pickFn(src, 'dayOf'),
      pickFn(src, 'groupReminders'),
      pickFn(src, 'hhmm'),
      pickFn(src, 'timeOf'),
      pickFn(src, 'flattenSchedule')
    ].join('\n');
    /* schedule.js 顶部有 `import { … } from './timefmt'`，剥注释后仍在；
     * 这里把 import 语句整行去掉，函数体已由上面手工带入。 */
    const clean = body.replace(/^\s*import[^\n]*\n/gm, '');
    return new Function(
      `${clean}\nreturn { groupReminders, flattenSchedule, hhmm, timeOf, dayOf };`
    )();
  } catch (e) {
    return null;
  }
})();

ok(!!schedMod, 'schedule.js 的纯函数可从源码提取求值（提取失败说明被改名或裹进别的作用域）');
if (schedMod) {
  const { groupReminders, flattenSchedule, hhmm, timeOf } = schedMod;
  const NOW = '2026-06-15 12:00:00';
  const items = [
    { id: 1, remind_at: '2026-06-15 20:00:00', entity_type: 'post', title: '今晚' },
    { id: 2, remind_at: '2026-06-14 09:00:00', entity_type: 'post', title: '昨天逾期' },
    { id: 3, remind_at: '2026-06-10 08:00:00', entity_type: 'note', title: '上周逾期' },
    { id: 4, remind_at: '2026-06-15 08:00:00', entity_type: 'post', title: '今早' },
    { id: 5, remind_at: '2026-06-16 07:00:00', entity_type: 'post', title: '明天' },
    { id: 6, remind_at: '2026-06-20 10:00:00', entity_type: 'note', title: '下周' },
    { id: 7, remind_at: '2026-06-13 11:00:00', entity_type: 'post', title: '已触发', fired_at: '2026-06-13 11:00:01' }
  ];
  const g = groupReminders(items, NOW);

  /* ★ Beta.412 需求反转「时间到不清除提醒」：fired 记录不再只进 fired 桶隐藏，
   * 而是继续按日期进正常桶（记 7=06-13 昨天已触发 → 逾期桶；仍收集进 fired 桶供结构兼容）。
   * 故逾期桶从旧判据的 '3,2' 变为 '3,7,2'，截断与 +N 相应变化。 */
  ok(g.overdue.map(r => r.id).join(',') === '3,7,2', '★ 逾期桶按时间升序：最老的排最前（含已触发的 7）');
  ok(g.today.map(r => r.id).join(',') === '4,1', '★ 今天桶按时刻升序（08:00 在 20:00 前）');
  ok(g.tomorrow.map(r => r.id).join(',') === '5', '明天桶独立');
  ok(g.later.map(r => r.id).join(',') === '6', '更晚桶独立');
  ok(g.fired.map(r => r.id).join(',') === '7', '★ 已触发的仍单独收集进 fired 桶（结构兼容；但不再从待办桶移除）');

  const flat = flattenSchedule(g, 4);
  ok(flat.rows.length === 4, '★ 卡片只给 4 行（限高）');
  ok(
    flat.rows.map(r => r.id).join(',') === '3,7,2,4',
    '★ 截断顺序「逾期(老→新,含已触发) → 今天(早→晚)」，不是按表 id 顺序'
  );
  ok(flat.more === 3, '剩下的 3 条计入 +N（1 与 5 与 6）');
  ok(flattenSchedule(groupReminders([], NOW), 4).rows.length === 0, '空列表给 0 行（空态由组件渲染）');

  /* 时间格式 */
  ok(hhmm('2026-06-15 08:07:59') === '08:07', 'hhmm 只取时分');
  ok(timeOf('2026-06-15 08:07:59') === '06-15 08:07', '★ timeOf 带月日（浮层里跨天混排，只有时分分不清哪天）');
  ok(timeOf('') === '' && timeOf('2026-06-15') === '2026-06-15', 'timeOf 长度不足时原样返回（不抛错、不切出半截）');
}

/* ══════════════ ④ 标签标题：换页清空 ══════════════ */
section('④ 标签标题不再停留在上一篇文档名');

const tabsSrc = stripComments(read('src/store/modules/tabs.js'));
const applyBody = (/(export )?function applyTabEntry\(tab, entry, opts = \{\}\)\s*\{[\s\S]*?\n\}/.exec(tabsSrc) || [''])[0];
ok(applyBody !== '', '找到 applyTabEntry（goto / goBack / goForward 的唯一落地口）');

/* 关键：清空必须发生在「原来在 post、现在不在 post」时 */
const clearAt = applyBody.indexOf("tab.title = ''");
const setPageAt = applyBody.indexOf('tab.page = entry.page');
ok(clearAt >= 0, "★ applyTabEntry 里有 tab.title = '' 的清空（旧实现从来没有这一句 —— 这就是标题卡住的原因）");
ok(
  clearAt >= 0 && setPageAt > clearAt,
  '★ 清空排在 `tab.page = entry.page` 之前（先改 page 就分不清原来在哪个页面了）'
);
ok(
  /if\s*\(\s*tab\.page === 'post'\s*&&\s*entry\.page !== 'post'\s*\)/.test(applyBody),
  "★ 判据是「原来在 post、现在不在 post」（post→post 重导航不能清，否则标题闪成未命名）"
);

/* TabBar 的回落逻辑必须是「有就用、没有就按页面名」——清空才生效 */
const tabBarSrc = stripComments(read('src/components/TabBar.vue'));
const titleFn = (/function titleOf\(tab\)\s*\{[\s\S]*?\n\}/.exec(tabBarSrc) || [''])[0];
ok(/if\s*\(tab\.title\)\s*return\s+tab\.title/.test(titleFn), 'titleOf：有标题就用标题');
ok(/PAGE_LABELS\[tab\.page\]/.test(titleFn), '★ titleOf：没标题回落 PAGE_LABELS（清空后首页才显示「首页」）');
ok(/t\(key\)/.test(titleFn), '回落的名字走 t()（切语言即时生效）');

/* 行为验证：用最小 stub 跑一次 applyTabEntry 的标题部分 */
{
  const decide = (tabPage, title, newPage) => {
    // 复刻 applyTabEntry 开头这段判据（源码断言已确保写法一致）
    const t = { page: tabPage, title };
    if (t.page === 'post' && newPage !== 'post') t.title = '';
    t.page = newPage;
    return t.title;
  };
  ok(decide('post', '111', 'home') === '', '★ 文档 → 首页：标题被清空（用户报的就是这一条）');
  ok(decide('post', '111', 'settings') === '', '文档 → 其它固定页：同样清空');
  ok(decide('post', '111', 'post') === '111', '★ 文档 → 文档：保留标题（重导航不清，避免闪成「未命名」）');
  ok(decide('home', '', 'home') === '', '首页 → 首页：本来就是空，清空是幂等的');
  ok(decide('region', '分区A', 'settings') === '分区A', '非 post → 非 post 不由这里插手（RegionView 自己按 tab id 回写）');
}

/* ══════════════ ⑤ 自定义导航：收尾项 ══════════════ */
section('⑤ 自定义导航收尾项');

/* 主契约在 beta397，这里只钉住「改名彻底」「旧 key 不在白名单」两条收尾项 */
const settingsDb = stripComments(read('electron/db/settings.js'));
ok(/'nav\.layout'/.test(settingsDb), '★ settings 白名单登记 nav.layout');
ok(!/'nav\.menuOrder'/.test(settingsDb), '★ 旧 key nav.menuOrder 已移除');

const modalSrc = stripComments(read('src/components/CustomNavModal.vue'));
ok(/'more'/.test(modalSrc) && /customNavGroupMore/.test(modalSrc), '★ 第二组叫「更多」（用户：「把发现同步改为更多」）');
ok(!/customNavGroupDiscover/.test(modalSrc), '★ 旧名「发现」不再被引用');
/* ★ Beta.405 改：拖拽已从 HTML5 DnD 改为 pointer 事件（WorkBuddy 做法）。
 *   用户两轮报「拖不动 / 松手顺序不变」，实测排序函数与事件顺序都无罪，根因是
 *   HTML5 DnD 的 drop 在 Electron webview 里不可靠。现用 pointerdown + setPointerCapture
 *   + pointerup 由自己的代码算落点并提交，松手一定触发。新口径见 beta405-nav-pointer-drag。 */
ok(/function onPointerUp/.test(modalSrc), '★ pointerup 提交落点（替代旧 onGroupDrop）');
ok(!/@drop\.prevent/.test(modalSrc), '★ 不再依赖 HTML5 drop');
ok(/function onPointerMove/.test(modalSrc), 'pointermove 负责落点高亮（视觉反馈）');
ok(
  /querySelectorAll\('\.cm-row'\)/.test(modalSrc) && /clientY/.test(modalSrc),
  '★ 用指针 y 反算落点行（行内、行间空隙、组末空白都能落到）'
);
/* 首页不可移动：UI 与纯函数两侧都夹 */
ok(/item\.fixed/.test(modalSrc), '★ UI 侧首页不可拖');
const prefsSrc = stripComments(read('src/store/modules/navPrefs.js'));
ok(/if\s*\(id === LOCKED_FIRST\)\s*return cur;/.test(prefsSrc), '★ 纯函数侧也拒绝移动首页（手改库也改不动）');

/* ══════════════ ⑥ 文案：新增键 12 语齐备 ══════════════ */
section('⑥ 新增文案 12 语齐备');

const NEED_HOME = ['schMore', 'schAllTitle'];
for (const l of LANGS) {
  const src = read(`src/i18n/parts/home.${l}.js`);
  for (const k of NEED_HOME) {
    ok(new RegExp(`^\\s*${k}:\\s*'`, 'm').test(src), `home.${l} 有 ${k}`);
  }
}
/* 占位符必须真的在文案里：组件传 { n: more }，文案少了 {n} 就只显示「还有 条」 */
ok(
  /\{n\}/.test(read('src/i18n/parts/home.zh-CN.js')) && /\{n\}/.test(read('src/i18n/parts/home.en.js')),
  '★ schMore 含 {n} 占位（否则「还有 条」缺数字）'
);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · i18n 白名单加入 schLoadFail/schRetry 两个合法键 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 白名单加入 schInDays（动态「还有N天」文案键，12 语已齐） */
/* 组件用到的键必须都在文案里（防拼错键名 → 界面显示键名原文） */
for (const k of [...schSrc.matchAll(/t\('home\.(sch\w+)'/g)].map(m => m[1])) {
  ok(
    NEED_HOME.includes(k) || /^(schToday|schTomorrow|schLater|schOverdue|schEmpty|schNote|schedule|schLoadFail|schRetry|schInDays)$/.test(k),
    `组件用到的 home.${k} 在文案里的确有`
  );
}
/* 繁中逐字转字形，不照抄简体 */
const cnHome = read('src/i18n/parts/home.zh-CN.js');
const twHome = read('src/i18n/parts/home.zh-TW.js');
ok(/還有 \{n\} 條/.test(twHome), '★ 繁中 schMore：「还有 {n} 条」→「還有 {n} 條」（逐字转字形）');
ok(/全部日程/.test(cnHome) && /全部日程/.test(twHome), 'schAllTitle 简繁同形（「日程」在繁中本字即此）');

/* ══════════════ ⑦ 元断言 ══════════════ */
section('⑦ 本契约已注册');
ok(read('scripts/run-tests.mjs').includes('beta399-home-layout-schedule-tabtitle.test.mjs'), '★ 已注册进 scripts/run-tests.mjs');

done();
