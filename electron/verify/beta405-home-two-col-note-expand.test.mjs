/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.408 · ③节随「取消放大图标，改为点击空白处放大」需求改写：note-expand/maximize 反守 + 整卡 @click 放大
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 本契约本体：守两列/自然高度/放大按钮/模型名与型号留痕
 *
 * Beta.405：首页改回左右两列（日程在便签上方）+ 便签放大入口 + 空态自然高度
 *
 * 用户原话（附图，2026-11-19）：
 *   「这个排版就是在瞎搞」；选定方向：「左右两列，日程排在便签上面，
 *    而且便签并不能点开放大，我怀疑有没有做」。
 *
 * 三个真实缺陷/诉求：
 *   ① Beta.362 用 display:contents + 三列 + align-items:stretch 强行把
 *      「最近文档 / 日程 / 便签」拉成同一行等高。副作用：日程空态与便签
 *      「+ 便签」被 flex:1/grid-auto-rows:1fr 拉成巨型虚线框，一行字悬在正中。
 *      用户要的是恢复**两列**：左「最近文档」，右「日程在上、便签在下」。
 *   ② NoteReader 放大浮窗 Beta.362 已实现，但 <textarea flex:1 @click.stop>
 *      铺满整卡，把卡片根 @click="openReader(n)" 的入口吞掉，只剩 10px padding
 *      能点中 —— 功能做了却点不到。需给一个明确的放大按钮入口。
 *   ③ 取消等高后，日程空态与便签网格不再需要 flex:1 撑满，改回自然高度。
 *
 * 本契约只守这三条「新行为的结构性前提」；历史语义（日程在便签上方的 DOM 顺序、
 * gap 走 --card-gap、限高/排序/浮层等）由 beta398/399/362-reader 继续守。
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
const styleOf = p => (/<style[\s\S]*<\/style>/.exec(read(p)) || [''])[0];

/* ══════════ ① 布局：两列，日程在便签上方 ══════════ */
section('① 首页回到左右两列（日程在上、便签在下）');

const homeRaw = read('src/pages/Home.vue');
const homeSrc = stripComments(homeRaw);
/* 样式判据一律基于剥注释后的 CSS —— 注释里会写「不再用 display:contents」这类说明，
 * 不剥会把「提到旧写法」误判成「仍在用旧写法」（假红）。 */
const homeStyle = stripComments(styleOf('src/pages/Home.vue'));

/* 结构：日程与便签仍同在 .home-right 列，且日程在前（保留 Beta.398 语义） */
const rightAt = homeSrc.indexOf('class="home-right"');
const schAt = homeSrc.indexOf('<ScheduleCard');
const notesAt = homeSrc.indexOf('<NotesBoard');
ok(rightAt >= 0 && schAt > rightAt && notesAt > schAt, '★ 日程与便签同在右列，日程在上、便签在下（DOM 顺序）');

/* 根因根除：不再用 display:contents 拆包装层、不再三列、不再 stretch 等高 */
ok(!/display:\s*contents/.test(homeStyle), '★ 不再用 display:contents 拆包装层（三列并排的根因）');
ok(!/align-items:\s*stretch/.test(homeStyle), '★ 不再用 align-items:stretch 强行等高（巨型虚线框的根因）');
const colsBase = cssBlock(homeStyle, '.home-cols');
const baseDef = (/grid-template-columns:\s*([^;]+)/.exec(colsBase) || [])[1] || '';
const baseParts = baseDef.trim().split(/\s+(?![^()]*\))/).filter(Boolean);
ok(baseParts.length === 2, `★ 基础 .home-cols 是两列（实得 ${baseParts.length} 列）`);
ok(
  /minmax\(0,\s*1\.4fr\)/.test(baseDef) && /minmax\(300px,\s*1fr\)/.test(baseDef),
  '★ 两列 = 左文档 minmax(0,1.4fr) + 右列 minmax(300px,1fr)（可收缩，不撑破）'
);
const rightCss = cssBlock(homeStyle, '.home-right');
ok(/flex-direction:\s*column/.test(rightCss), '★ 右列纵向排列（日程上、便签下）');
ok(/gap:\s*var\(--card-gap\)/.test(rightCss), '右列间距走 --card-gap（不另发明数值）');

/* 窄屏不再有「三列并排」的断点覆盖；允许保留两列微调，但不许再出现 display:contents / 三列 stretch */
const narrow1280 = (() => {
  const m = /@media[^{]*max-width:\s*1280px\s*\)[^{]*\{/.exec(stripComments(homeStyle));
  if (!m) return '';
  const start = m.index + m[0].length;
  let depth = 1, i = start;
  while (i < homeStyle.length && depth > 0) {
    if (homeStyle[i] === '{') depth++;
    else if (homeStyle[i] === '}') depth--;
    i++;
  }
  return homeStyle.slice(start, i - 1);
})();
ok(!/display:\s*contents/.test(narrow1280), '★ ≤1280 断点内不再用 display:contents');
ok(!/grid-template-columns:[^;]*minmax\([^;]*minmax\([^;]*minmax\(/.test(narrow1280), '★ ≤1280 断点内不再出现三列定义');

/* ══════════ ② 空态自然高度（取消 flex:1 巨型虚线框）══════════ */
section('② 空态与便签网格改回自然高度');

const schStyle = styleOf('src/components/home/ScheduleCard.vue');
const schEmpty = cssBlock(schStyle, '.sch-empty');
ok(!/flex:\s*1/.test(schEmpty), '★ 日程空态不再 flex:1 撑满（否则虚线框被拉成巨型框）');
ok(/min-height:/.test(schEmpty), '日程空态用 min-height 给一个自然下限即可');

const notesStyle = stripComments(styleOf('src/components/home/NotesBoard.vue'));
const notesGrid = cssBlock(notesStyle, '.notes');
ok(!/flex:\s*1/.test(notesGrid), '★ 便签网格不再 flex:1 撑满');
/* 只看 grid-auto-rows（行高），不看 grid-template-columns（列定义里的 minmax(150px,1fr) 合法） */
const autoRows = (/grid-auto-rows:\s*([^;]+)/.exec(notesGrid) || [])[1] || '';
ok(!/1fr/.test(autoRows), `★ 便签网格行高不再用 1fr（实得 ${autoRows || '未设'}）—— 用 auto 让「+便签」保持自然高度`);

/* ══════════ ③ 便签放大入口：Beta.408 改为「点空白处放大」══════════ */
section('③ 便签放大入口（Beta.408：去按钮，整卡点空白处放大）');

const notesSrc = stripComments(read('src/components/home/NotesBoard.vue'));
/* 放大浮窗本身已实现且保留 */
ok(fs.existsSync(path.join(ROOT, 'src/components/home/NoteReader.vue')), 'NoteReader 放大浮窗仍在（功能本身已实现）');
ok(/<NoteReader\b/.test(notesSrc), '便签板挂载了 <NoteReader>');
ok(/openReader\(n\)/.test(notesSrc), 'openReader 打开浮窗的逻辑仍在');
/* ★ Beta.408 需求变更：用户明确「取消放大图标（改为点击空白处放大）」。
 * 原 .note-expand 独立按钮已删除，改回整卡 role=button + @click 打开浮窗；
 * 这是需求反向（删按钮），如实改写判据而非绕过。 */
ok(!/class="note-expand"/.test(notesSrc), '★ Beta.408：独立放大按钮 .note-expand 已删除');
ok(!/name="maximize"/.test(notesSrc), 'Beta.408：便签卡 maximize 图标已随之移除');
const cardTagBeta408 = (/<div[\s\S]*?class="note-card"[\s\S]*?>/.exec(notesSrc) || [''])[0];
ok(/@click="openReader\(n\)"/.test(cardTagBeta408), '★ Beta.408：整卡 @click 打开浮窗（点卡片空白处放大）');
ok(/role="button"/.test(cardTagBeta408) && /tabindex="0"/.test(cardTagBeta408), '整卡可聚焦且语义 button（键盘用户能放大）');
/* textarea 的 .stop 仍保留：打字不误触发放大 */
const taTag = (/<textarea[\s\S]*?>/.exec(notesSrc) || [''])[0];
ok(/@click\.stop/.test(taTag), 'textarea 点击仍 .stop（点进去是打字）');
ok(/@keydown\.stop/.test(taTag), 'textarea 按键仍 .stop（空格/回车不被卡片抢走）');

/* ══════════ ④ 模型名 + 具体型号留痕 ══════════ */
section('④ 改动文件留有模型名与具体型号（可追溯）');
const MODEL = 'Tencent Hunyuan Hy';
const MODEL_ID = 'hy4flash-free'; // 具体型号 = 环境变量 CODEBUDDY_CURRENT_MODEL_ID
for (const f of ['src/pages/Home.vue', 'src/components/home/ScheduleCard.vue', 'src/components/home/NotesBoard.vue']) {
  ok(read(f).includes(MODEL), `★ ${f} 注释含模型名 ${MODEL}（用户要求每次改动留名追溯）`);
  ok(read(f).includes(MODEL_ID), `★ ${f} 注释含具体型号 ${MODEL_ID}（用户要求留下具体型号）`);
}

/* ══════════ ⑤ 元断言 ══════════ */
section('⑤ 本契约已注册');
ok(read('scripts/run-tests.mjs').includes('beta405-home-two-col-note-expand.test.mjs'), '★ 已注册进 scripts/run-tests.mjs');

done();
