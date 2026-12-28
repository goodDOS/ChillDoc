/**
 * Beta.526 契约：标签栏关闭按钮坍塌修复（显式列定位）
 *
 * 用户原话（2026-12-17）：「标签栏关闭按钮坍塌，没固定在最右边」（附图：仅「首页 ✕」，
 *   ✕ 紧跟标题、右侧留出一条空列）。
 *
 * 概念对齐（concept-web-align，MDN Auto-placement in CSS grid layout）：
 *   「If you don't give the items placement information, they automatically position themselves on
 *    the grid, placing one grid item in each grid cell... in source-code order」；
 *   「The first thing grid will do is place any items that have a position... then auto-place items
 *    in the spaces」。据此决策：.tab 的三列轨道里第 2 列（保存态图标）是 v-if 可选的，
 *   靠自动放置会让 .tab-close 在「首页」等无状态标签里补位到第 2 列；改为给三个子元素显式
 *   grid-column: 1 / 2 / 3，使关闭按钮位置与可选图标是否存在解耦，保留三列关闭塌缩过渡。
 *
 * 验证点：
 *   1. tabs.css 给 .tab-title / .tab-state / .tab-close 显式列 1 / 2 / 3
 *   2. .tab 仍是三列 grid，.tab-leave-to 关闭塌缩过渡未被破坏（Beta.384 契约兼容）
 *   3. 基于 CSS 解析出的 grid-column 模拟 2 子元素（首页）与 3 子元素（编辑态文档）两种布局，
 *      .tab-close 均固定在第 3 列
 *   4. TabBar.vue 仍用 v-if="stateOf(tab)"（未把图标永久渲染成占位补丁）
 *   5. R526 台账并入 LEDGER；规格/验收清单存在
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => existsSync(path.join(ROOT, p));
const { ok, section, done } = createHarness();

const css = read('src/styles/tabs.css');
const cssNoComment = css.replace(/\/\*[\s\S]*?\*\//g, '');
const tabbar = read('src/components/TabBar.vue');
const ledger = read('electron/verify/attribution-ledger.mjs');

/** 取某选择器的规则体（从剥注释后的 CSS 中按首个精确选择器匹配） */
function ruleBody(selector) {
  const re = new RegExp(
    `(?:^|\\})\\s*${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`,
    'm'
  );
  const m = cssNoComment.match(re);
  return m ? m[1] : '';
}

/** 模拟 CSS Grid 放置：先放显式列，再按 DOM 顺序把自动项填进剩余列 */
function placeItems(selectorCol, present, autoPlaced) {
  const out = {};
  for (const name of present) {
    const c = selectorCol[name];
    if (c) out[name] = c;
  }
  let next = 1;
  for (const name of present) {
    if (out[name]) continue;
    while (Object.values(out).includes(next)) next += 1;
    out[name] = next;
    next += 1;
  }
  return out;
}

section('1. 根因修复：显式 grid-column 定位（MDN Auto-placement 对齐）');

const titleBody = ruleBody('.tab-title');
const stateBody = ruleBody('.tab-state');
const closeBody = ruleBody('.tab-close');
const tabBody = ruleBody('.tab');

ok(
  /grid-template-columns:\s*minmax\(0,\s*1fr\)\s*auto\s*20px/.test(tabBody),
  '★ .tab 保持三列栅格：标题(1fr) / 保存态(auto) / 关闭(20px)'
);
ok(/grid-column:\s*1;/.test(titleBody), '★ .tab-title 显式绑定第 1 列');
ok(/grid-column:\s*2;/.test(stateBody), '★ .tab-state 显式绑定第 2 列');
ok(/grid-column:\s*3;/.test(closeBody), '★ .tab-close 显式绑定第 3 列（不随可选图标漂移）');
ok(
  new RegExp(`/\\* 改动追溯：[^\\n]*Beta\\.526[^\\n]*\\*/\\s*\\.tab-title`).test(css),
  '.tab-title 上方有 Beta.526 就近追溯'
);
ok(
  new RegExp(`/\\* 改动追溯：[^\\n]*Beta\\.526[^\\n]*\\*/\\s*\\.tab-state`).test(css),
  '.tab-state 上方有 Beta.526 就近追溯'
);
ok(
  new RegExp(`/\\* 改动追溯：[^\\n]*Beta\\.526[^\\n]*\\*/\\s*\\.tab-close`).test(css),
  '.tab-close 上方有 Beta.526 就近追溯'
);

section('2. 两种标签形态的布局模拟（基于实际 CSS 解析值）');

const selectorCol = {
  'tab-title': Number((titleBody.match(/grid-column:\s*(\d+)/) || [])[1]),
  'tab-state': Number((stateBody.match(/grid-column:\s*(\d+)/) || [])[1]),
  'tab-close': Number((closeBody.match(/grid-column:\s*(\d+)/) || [])[1])
};

const home = placeItems(selectorCol, ['tab-title', 'tab-close']);
const editing = placeItems(selectorCol, ['tab-title', 'tab-state', 'tab-close']);

ok(selectorCol['tab-close'] === 3, '★ 从 CSS 解析出 .tab-close 列为 3');
ok(home['tab-close'] === 3, '★ 「首页」（无保存态图标）关闭按钮仍在第 3 列（最右）');
ok(editing['tab-close'] === 3, '★ 编辑态文档（有保存态图标）关闭按钮在第 3 列（最右）');
ok(editing['tab-state'] === 2, '编辑态保存态图标仍紧跟标题右边（第 2 列）');
ok(
  /grid-template-columns:\s*0\s+minmax\(0,\s*0fr\)\s*0/.test(ruleBody('.tab-leave-to')),
  '三列关闭塌缩动画保持原样（Beta.384 契约兼容）'
);
ok(
  /transition:[\s\S]{0,200}grid-template-columns/.test(ruleBody('.tab-leave-active')),
  '关闭塌缩仍走属性过渡（无 @keyframes）'
);

section('3. 模板与联动点未回退');

ok(/v-if="stateOf\(tab\)"/.test(tabbar), '保存态图标仍为 v-if 编辑态门（未用永久占位补丁）');
ok(/class="tab-title"/.test(tabbar) && /class="tab-close"/.test(tabbar), '主列表标题/关闭钮类名未变');
ok(/class="tab-state"/.test(tabbar), '主列表与溢出列表仍共用 .tab-state 容器');
ok(!/margin-left:\s*auto/.test(closeBody), '未用 margin-left:auto 之类的补丁式对齐');

section('4. 台账与文档');

ok(/526:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 526');
ok(/const R526 = \[/.test(ledger), 'R526 段存在');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.527 · R526 之后并入 R527：把「必须是最后一段」放宽为「R525 之后已并入 R526」 */
ok(/\.\.\.R525,\s*\n\s*\.\.\.R526\b/.test(ledger), 'R526 并入 LEDGER');
ok(
  exists('docs/规格-CloseBook.526-标签栏关闭按钮贴右.md') &&
    exists('验收清单-CloseBook.526-标签栏关闭按钮贴右.md'),
  '规格与验收清单齐备'
);

done();
