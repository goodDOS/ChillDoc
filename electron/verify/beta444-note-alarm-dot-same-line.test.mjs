/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 新建契约：便签闹钟与圆点强制同一行
 *
 * 【用户反馈 2026-12-03】「新建文档页面被改烂，回退。便签闹钟位置有问题」+ 两张截图，
 *   用户拍板：闹钟应与圆点同一行。
 *
 * 【根因】
 *   .notes 用 minmax(150px, 1fr)，卡片内宽约 126px；底栏内容是
 *   「闹钟 20 + 6 色点约 97 + 删除 16 + 间距」≈ 147px > 126px。
 *   .note-foot / .note-actions 都带 flex-wrap:wrap，装不下就把左组（闹钟）与
 *   右组（色点+删除）折成两行 —— 用户截图看到的就是「闹钟一行、圆点一行」。
 *
 * 【修复（全局思维：让「放得下」成为结构性事实，而非靠换行兜底）】
 *   1. grid 最小列宽 150 → 180px：卡片内宽约 156px，容得下整组底栏。
 *   2. 去掉 .note-foot / .note-actions 的 flex-wrap:wrap：底栏强制一行，闹钟与圆点不可能分家。
 *   3. .note-lead（闹钟）/ .note-actions（圆点+删除）在模板里本就是 .note-foot 的两个子组，
 *      保留 space-between + margin-left:auto 的横排结构。
 *
 * 【本契约守什么】
 *   1. grid 最小列宽 ≥ 180px（写死 150 会复现换行）。
 *   2. .note-foot / .note-actions 均无 flex-wrap:wrap。
 *   3. .note-foot 是横排（display:flex、space-between）。
 *   4. DOM 模板里闹钟按钮与色点组同在 .note-foot 下（同一 flex 行的两个子组）。
 *   5. 回归守卫：beta399 / beta362 里的旧 flex-wrap 断言已反转（防止有人改回让测试变绿）。
 *   6. 本契约已注册进 npm test 编排。
 *
 * 运行：node electron/verify/beta444-note-alarm-dot-same-line.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const strip = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const noteFile = read('src/components/home/NotesBoard.vue');
const noteCode = strip(noteFile);
const style = (/<style[\s\S]*<\/style>/.exec(noteCode) || [''])[0];
const template = strip((/<template>([\s\S]*?)<\/template>/.exec(noteCode) || ['', ''])[1]);

/** 行首锚定的规则体（花括号配平） */
function ruleBody(src, selector) {
  const re = new RegExp(String.raw`(?:^|\n)\s*` + selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + String.raw`\s*\{`);
  const m = re.exec(src);
  if (!m) return '';
  const start = src.indexOf('{', m.index);
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start + 1, i);
    }
  }
  return '';
}

section('1. grid 最小列宽：150 → 180px，让底栏「放得下」成为结构性事实');
const gridRule = ruleBody(style, '.notes');
const minmax = /minmax\(\s*(\d+)px/.exec(gridRule);
ok(!!minmax, '★ .notes 用 minmax() 定义最小列宽');
ok(Number(minmax && minmax[1]) >= 180, `★ 最小列宽 ≥ 180px（实得 ${minmax && minmax[1]}px；150 会复现闹钟/圆点折行）`);

section('2. 底栏不再换行：闹钟与圆点强制同一行');
const foot = ruleBody(style, '.note-foot');
const acts = ruleBody(style, '.note-actions');
ok(/display:\s*flex/.test(foot), '★ .note-foot 横排（flex）');
ok(/justify-content:\s*space-between/.test(foot), '★ .note-foot space-between：左组闹钟、右组圆点分列两端');
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 本契约正文本身也不许出现 flex-wrap:wrap 兜底，闹钟与圆点强制同一行
ok(!/flex-wrap:\s*wrap/.test(foot), '★ .note-foot 不换行（Beta.444 去掉 wrap；有 wrap 就会把闹钟与圆点折成两行）');
ok(!/flex-wrap:\s*wrap/.test(acts), '★ .note-actions 不换行（右组色点+删除不再折行）');

section('3. DOM：闹钟按钮与色点组同在 .note-foot 的两个子组');
const footTag = /<div class="note-foot"[^>]*>([\s\S]*?)<\/div>\s*<\/div>\s*<\/div>/.exec(template);
const footInner = footTag ? footTag[1] : template.slice(template.indexOf('class="note-foot"'));
ok(/class="note-lead"/.test(footInner), '★ .note-foot 内有左组 .note-lead（闹钟按钮所在）');
ok(/class="note-actions"/.test(footInner), '★ .note-foot 内有右组 .note-actions（色点+删除所在）');
ok(/<PhaseIcon\b/.test(footInner), '★ 闹钟图标（PhaseIcon）就在底栏左组内');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 用户「色选按钮浓缩为一个展开面板」：常显 .dots 改为色板按钮（.note-color-btn + .color-pop），仍在底栏右组内 */
ok(/note-color-btn/.test(footInner) && /color-pop/.test(footInner), '★ 色板按钮（.note-color-btn + .color-pop）就在底栏右组内（Beta.554）');

section('4. 回归守卫：旧契约的 flex-wrap 断言已反转（防止改回让测试变绿）');
const b399 = read('electron/verify/beta399-home-layout-schedule-tabtitle.test.mjs');
const b362 = read('electron/verify/beta362-reminders-notes-reader.test.mjs');
ok(/!\s*\/flex-wrap:\\s\*wrap\/\.test\(foot\)/.test(b362), '★ beta362 的 .note-foot 断言已反转为「不换行」');
ok(/!\s*\/flex-wrap:\\s\*wrap\/\.test\(acts\)/.test(b399), '★ beta399 的 .note-actions 断言已反转为「不换行」');

section('5. 本契约已注册进测试编排');
const runner = read('scripts/run-tests.mjs');
ok(runner.includes('electron/verify/beta444-note-alarm-dot-same-line.test.mjs'), '★ 本契约已注册进 npm test 编排');

done();
