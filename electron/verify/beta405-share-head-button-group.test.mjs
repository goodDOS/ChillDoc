/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 局域共享抽屉头部按钮成组（刷新与 × 不再被 margin 甩到两端）
 *
 * 【用户报障】截图：「局域共享抽屉的按钮位置太诡异了」——
 *   刷新按钮孤零零甩在最左，× 与「我的共享」标题挤在最右，三个元素被拉成两段。
 *
 * 【根因（无头 Chromium 实测坐实）】
 *   .sp-head 是 row-reverse + space-between，DOM 顺序 [h2][×][刷新]。
 *   .sp-refresh{margin-inline-end:auto} 把刷新推到最左孤岛：
 *     实测视觉 左→右：刷新@27 | ×@338 | 标题@369（× 与标题贴在一起、刷新孤立）。
 *
 * 【正解】把自动外边距从刷新移到标题（.sp-head h2{margin-inline-start:auto}），
 *   row-reverse 下标题被推到右端、两个按钮相邻成组在左：
 *     实测视觉 左→右：刷新@27 | ×@81 | 标题@369。
 *   × 仍在左半区（远离窗口右上角系统关闭按钮，保住 Beta.348 防误关约束）。
 *
 * 【守护意图】谁再把 margin:auto 放回刷新（或删掉标题的自动外边距）→ 报红。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');
const rule = (css, sel) => {
  const m = new RegExp(`\\.${sel}\\s*\\{([\\s\\S]*?)\\}`).exec(css);
  return m ? m[1] : '';
};

const src = stripComments(read('src/components/SharePanel.vue'));
const style = (/<style[\s\S]*<\/style>/.exec(src) || [''])[0];
const tpl = (/<template[\s\S]*<\/template>/.exec(src) || [''])[0];

section('1. 根因根除：刷新不再用 margin:auto 甩成孤岛');
const refreshRule = rule(style, 'sp-refresh');
ok(!/margin-inline-end:\s*auto/.test(refreshRule), '★ .sp-refresh 不再 margin-inline-end:auto（这才是刷新被甩到最左的根因）');
ok(!/margin-left:\s*auto/.test(refreshRule), '反向：.sp-refresh 也不得用 margin-left:auto 顶走');

section('2. 正解：标题承担分组推力，两个按钮相邻成组');
const h2Rule = rule(style, 'sp-head h2');
ok(
  /margin-inline-start:\s*auto/.test(h2Rule),
  '★ .sp-head h2 用 margin-inline-start:auto（row-reverse 下把标题推到右端，× 与刷新相邻成组）'
);

section('3. 不破坏既有安全/对齐/无障碍约束');
const headRule = rule(style, 'sp-head');
ok(/flex-direction:\s*row-reverse/.test(headRule), '★ 保住 row-reverse：× 仍在左半区，远离窗口右上角系统关闭按钮（Beta.348 防误关）');
ok(/justify-content:\s*space-between/.test(headRule), '保留 space-between（beta348 契约要求）');
ok(/calc\(var\(--sp-pad\)\s*\+\s*var\(--scrollbar-w\)\)/.test(headRule), '★ 保住 beta351 右边界滚动条槽补偿（标题仍与下方卡片右对齐）');
const headTpl = /<div class="sp-head">([\s\S]*?)<\/div>\s*<div class="sp-body">/.exec(tpl)?.[1] || '';
ok(/<h2>/.test(headTpl) && /name="x"/.test(headTpl), '头部仍含标题与 ×（beta348 契约）');
ok(/class="btn btn-icon sp-refresh"/.test(headTpl), '刷新仍是 btn-icon sp-refresh（beta401 契约）');
ok(
  /:title="t\('common\.refresh'\)"/.test(headTpl) && /:aria-label="t\('common\.refresh'\)"/.test(headTpl),
  '刷新仍双线索 title + aria-label（无障碍硬规矩）'
);

section('4. 举一反三：全仓没有第二处「单按钮 margin:auto 甩出同组」');
ok(!/margin-inline-end:\s*auto/.test(style), 'SharePanel 内不再有 margin-inline-end:auto（本次根因写法全清）');

done();
