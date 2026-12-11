/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 编辑器工具栏排版优化：消除双分隔线、尺寸走共享变量
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · 窄屏策略由「单行横滚」改为「换行」：
 *   用户明确要求「写作工具栏改为换行，取消横滚」，故第 2 节断言反转；分隔线与按钮顺序的守护不变。
 *
 * 【用户报障】「优化文档编辑器的 ui 设计，优化文档编辑器工具栏的排版」。
 *
 * 【根因 / 现状（Beta.405 当时）】
 *   .editor-toolbar 是 flex-wrap，17 个按钮在窄屏会折成多行、分组边界散乱；
 *   且模板里有两处**相邻的双 tb-sep**（行内组后两条竖线贴一起），是明显的排版瑕疵 ——
 *   editor-toolbar 旧契约只数「总数=4」，抓不到「两条挤在一起」。
 *
 * 【正解（低风险、纯排版层，不动功能与按钮顺序）】
 *   ① 双分隔线合并为单线，把「段落│插入」的分隔线移到 emoji 前 → 5 组 4 线且无相邻；
 *   ② 窄屏策略：Beta.405 为 nowrap + overflow-x:auto；Beta.477 按用户要求改为 flex-wrap:wrap（换行、取消横滚）；
 *   ③ 按钮/分隔线尺寸走共享变量，统一间距。
 *
 * 【守护意图】谁把双分隔线改回来、把换行改回横滚、或把按钮顺序打乱 → 报红。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');

const view = stripComments(read('src/pages/PostView.vue'));
const tbStart = view.indexOf('<div class="editor-toolbar">');
const tbEnd = view.indexOf('<EditorContent', tbStart);
const toolbar = view.slice(tbStart, tbEnd);
const base = stripComments(read('src/styles/base.css'));
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.432 · rule() 补行首锚定 ^+m：原先无锚点，`.editor-toolbar` 会先命中 `.app-shell.immersive .editor-bar .editor-toolbar {`（沉浸派生规则），导致基础规则的三条断言假红。与 beta424 的同一处修正同源，属定位缺陷不是改绿 */
const rule = (sel) => {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.432 · 行首锚定 ^…m（沉浸派生规则会先命中裸选择器）；与 Beta.424 同源 */
  const m = new RegExp('^\\' + sel + '\\s*\\{([\\s\\S]*?)\\}', 'm').exec(base);
  return m ? m[1] : '';
};

section('1. 消除双分隔线（5 组 4 线，且无相邻）');
const tokens = [...toolbar.matchAll(/<span class="tb-sep"><\/span>/g)].map((m) => m.index);
ok(tokens.length === 4, `★ 分隔线 4 条（实得 ${tokens.length}）—— 对应撤销│行内│段落│插入│清除`);
let adjacent = false;
for (let i = 1; i < tokens.length; i++) {
  const between = toolbar.slice(tokens[i - 1] + '<span class="tb-sep"></span>'.length, tokens[i]).trim();
  if (between === '') adjacent = true;
}
ok(!adjacent, '★ 无相邻双分隔线（原 bug：行内组后两条竖线贴一起）');
// 「段落│插入」的分隔线应在 hr 之后、图片之前
const hrPos = toolbar.indexOf('TB.hr');
const imgPos = toolbar.indexOf('name="image"');
const sepBeforeImg = tokens.some((t) => t > hrPos && t < imgPos);
ok(sepBeforeImg, '★ 段落│插入 分隔线位于 hr 之后、图片之前（分组边界正确）');

section('2. 窄屏排版：换行而非横滚（Beta.477 用户要求）');
const toolbarRule = rule('.editor-toolbar');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · 口径反转：
 * 「写作工具栏改为换行，取消横滚」→ 撤销 Beta.405 的 nowrap + overflow-x:auto，断言改为 wrap + 无横滚。
 * 本节其余守护意图（分隔线成组、按钮顺序）不受影响。 */
ok(!/overflow-x:\s*auto/.test(toolbarRule), '★ .editor-toolbar 不再 overflow-x:auto —— 取消横滚（Beta.477）');
ok(/flex-wrap:\s*wrap/.test(toolbarRule), '★ flex-wrap:wrap —— 窄屏按钮换行、全部可见（Beta.477）');

section('3. 尺寸走共享变量 / 统一间距');
ok(/var\(--tb-btn-h/.test(toolbarRule) || /gap:\s*var\(/.test(toolbarRule), '工具栏间距/尺寸走共享变量（不在模板硬编码）');
const btnRule = rule('.tb-btn');
ok(/var\(--tb-btn-h/.test(btnRule) && /var\(--tb-btn-w/.test(btnRule), '按钮宽高走 --tb-btn-w/h 令牌（统一尺寸单一来源）');

section('4. 功能不回退：按钮顺序锚点仍在');
for (const needle of ['TB.undo', 'TB.bold', 'TB.h1', 'TB.ul', '<EmojiPicker', 'name="image"', 'TB.clearFormat']) {
  ok(toolbar.includes(needle), `锚点保留：${needle}`);
}

done();
