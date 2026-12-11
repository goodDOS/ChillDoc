/**
 * CloseBook.440：两把尺子各行其道 + 导出卡片与「更多」浮层同源
 *
 * 用户原话（两条，同一轮）：
 *   「为什么文档内容还是收窄在中间？」
 *   「导出卡片应当使用更多浮窗同一样式」
 *
 * 【第一条（Beta.445 已改口径）：收窄整体取消，两态都铺满】
 *   431 为查看态正文定了阅读行宽（--reading-measure = 72ch，排版学 60–75ch 最易读），
 *   438 又把它套到写作态。用户两次反馈「正文收窄到中间」，明确要求铺满
 *   ⇒ Beta.445 取消全部收窄：查看态改 width:100%、删 --reading-measure 变量，
 *     写作态保持 437 的 flex 列铺满。两态都不再有任何阅读行宽上限。
 *   保留的结构守卫：两态不得合并成同一条规则（防「一把尺子管两态」复发）。
 *
 * 【第二条：不是「数值抄成一样」，是不许有第二份】
 *   435 把五项数值抄进共同出处、437 按形态分档 —— 两次都还是「两份规则、数值相同」。
 *   440 让导出面板直接挂 .ctx-menu / .ctx-item（「更多」浮层、右键菜单、用户菜单用的同一对类），
 *   第二份规则被删除。本契约锁的是「同源」的可见证据：
 *     导出面板不许自带 background / backdrop-filter；菜单项的几何必须与「更多」浮层同值。
 *
 * 运行：node electron/verify/beta440-measure-and-menu-skin.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

const base = read('src/styles/base.css');
const componentsCss = read('src/styles/components.css');
const themes = read('src/styles/themes.css');
const shareMenu = read('src/components/post/ShareMenu.vue');
const navPopup = read('src/components/NavPopupMenu.vue');
const ctxMenu = read('src/components/ContextMenu.vue');

const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

/** 取一条规则体。锚点用「选择器 + 空格 + {」，避免 .share-option 命中 .share-option > span。 */
function ruleBody(src, selector) {
  const i = src.indexOf(selector);
  if (i < 0) return '';
  const b = src.indexOf('{', i);
  const e = src.indexOf('\n}', b);
  return b < 0 || e < 0 ? '' : src.slice(b + 1, e);
}

/* ══════════════════════════════════════════════════════════════
   1. 两把尺子：阅读态窄、写作态宽
   ══════════════════════════════════════════════════════════════ */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.445 · 需求口径反转：用户两次反馈「正文收窄到中间」。Beta.440 原设计「查看态窄 / 写作态宽」被推翻——现在两态都铺满。查看态删 --reading-measure 收窄、改 width:100%；写作态仍是 437 的 flex 列铺满。保留「两态不共用一条规则」的结构守卫（防一把尺子管两态复发）。 */
section('1. 查看态与写作态都铺满（Beta.445 取消收窄）');

const proseBody = ruleBody(strip(base), '.post-main .prose-main .post-content {');
ok(proseBody !== '', '取到查看态正文规则体（取不到时下面会假绿）');
ok(
  /width:\s*100%/.test(proseBody) && !/max-width/.test(proseBody) && !/margin-inline:\s*auto/.test(proseBody),
  '★★ 查看态正文铺满（width:100%，无 max-width、无居中）—— Beta.445 收窄彻底取消'
);

const layoutBody = ruleBody(strip(base), '.app-shell.immersive .edit-layout {');
ok(layoutBody !== '', '取到沉浸态编辑布局规则体');
ok(
  /display:\s*flex/.test(layoutBody) && /flex-direction:\s*column/.test(layoutBody),
  '★★ 沉浸写作态是纵向 flex 列铺满（437 语义，回退 438 的居中列 / 440 的 max-width:none）'
);
ok(
  !/var\(--reading-measure\)/.test(layoutBody) && !/max-width:\s*72ch/.test(layoutBody),
  '★★ 写作态不引阅读行宽（437 本就不引，438 曾误用）'
);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · 历史契约反转：高度链改由 .main/.post-root flex 传递，
 * .edit-layout 用 flex:1 + height:auto 撑满（height:100% 在旧父级 auto 高度下失效，Beta.498 根治）。 */
ok(
  /height:\s*(100%|auto)/.test(layoutBody) && (/flex:\s*1/.test(layoutBody) || /height:\s*100%/.test(layoutBody)),
  '★ 沉浸布局撑满高度（498：flex:1 + height:auto；历史 height:100% 兼容）'
);

/* 结构守卫：两把尺子必须落在两条不同的规则里。若有人把两个选择器合成一组，
   组内只能有一个 max-width —— 必然又是一态压另一态。 */
ok(
  !/\.post-main \.prose-main \.post-content\s*,\s*\n?\s*\.app-shell\.immersive \.edit-layout/.test(strip(base)) &&
    !/\.app-shell\.immersive \.edit-layout\s*,\s*\n?\s*\.post-main \.prose-main \.post-content/.test(strip(base)),
  '★ 查看态与写作态没有合并成同一条规则（合并即意味着一把尺子管两态）'
);

/* ══════════════════════════════════════════════════════════════
   2. 导出面板：没有自己的皮肤（连 backdrop-filter 都不许有）
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 导出面板零皮肤：不写 background / backdrop-filter / 玻璃变量
section('2. 导出面板零皮肤：底 / 模糊 / 档位都来自 .ctx-menu');

const styleBlock = (/<style>([\s\S]*?)<\/style>/.exec(shareMenu) || ['', ''])[1];
const styleCode = strip(styleBlock);
ok(styleCode !== '', '取到 ShareMenu 的非 scoped 样式块');
ok(!/backdrop-filter/.test(styleCode), '★★ 导出面板不写 backdrop-filter（写了就是 Backdrop Root，且与 .ctx-menu 分叉）');
ok(
  !/(?:^|\n)\s*(background|border|border-radius|box-shadow|padding)\s*:/.test(styleCode),
  '★★ 导出面板不写皮肤五项（皮肤只有 .ctx-menu 一份）'
);
ok(!/var\(--glass-fill/.test(styleCode), '★★ 导出面板不碰玻璃填充变量（档位由 .ctx-menu 决定，不在组件里选档）');

/* components.css：不得再有 .share-popup 规则体 */
ok(
  !/^\.share-popup\s*\{/m.test(strip(componentsCss)),
  '★ components.css 里没有 .share-popup 规则体（第二份皮肤已删）'
);

/* themes.css：不得有任何 .share-popup 选择器 */
const themesCode = strip(themes);
const shareSels = [...themesCode.matchAll(/([^{}]+)\{/g)]
  .map(m => m[1].replace(/\s+/g, ' ').trim())
  .filter(sel => /\.share-popup\b/.test(sel));
ok(shareSels.length === 0, `★ themes.css 里没有 .share-popup 选择器（多出 ${shareSels.length} 处）`);

/* ══════════════════════════════════════════════════════════════
   3. 「同一样式」的可见证据：菜单项几何逐项同值
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 菜单项几何同值：gap 9 / 图标 14 / 行高来自 .ctx-item / 高亮走 .highlight
section('3. 导出项与「更多」浮层项：几何逐项同值');

const shareOpt = ruleBody(styleCode, '.ctx-menu .share-option {');
ok(shareOpt !== '', '取到导出项的布局规则体');
const navItem = ruleBody(strip(navPopup), '.ctx-menu .ctx-item.np-item {');
ok(navItem !== '', '取到「更多」浮层项的布局规则体');

const gapOf = body => (body.match(/gap:\s*([0-9.]+px)/) || [])[1];
ok(gapOf(shareOpt) === '9px', `★ 导出项图标间距 9px（实得 ${gapOf(shareOpt) || '未声明'}）`);
ok(gapOf(shareOpt) === gapOf(navItem), `★ 与「更多」浮层同值（${gapOf(shareOpt)} / ${gapOf(navItem)}）`);

const iconSizes = [...shareMenu.matchAll(/<Icon[^>]*:size="(\d+)"/g)].map(m => m[1]);
ok(iconSizes.length > 0 && iconSizes.every(v => v === '14'), `★ 导出项图标 14px（实得 ${iconSizes.join(',') || '无'}）`);

/* 行高与内距由 .ctx-item 给：导出项自己不得再写 padding 撑高（那会把 30px 顶成 42px） */
ok(!/(?:^|\n)\s*padding\s*:/.test(shareOpt), '★ 导出项不再自己写 padding（行高 30 由 .ctx-item 给）');
const ctxItemBody = ruleBody(strip(ctxMenu), '.ctx-item {');
ok(/height:\s*30px\s*;/.test(ctxItemBody), '（依据）.ctx-item 行高 30px');

/* 高亮：与「更多」浮层一样由 .highlight 类驱动，不用 :hover 另写一份 */
ok(/:class="\{ highlight:/.test(shareMenu), '★ 导出项用 .highlight 类驱动高亮（与「更多」浮层同一套）');
ok(!/\.share-option:hover/.test(styleCode), '★ 不再用 :hover 另写一份高亮（与 .ctx-item.highlight 重复）');

/* ══════════════════════════════════════════════════════════════
   4. 元断言：本契约已注册进 npm test
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 元断言：本契约必须已注册进 npm test
section('4. 元断言：本契约已注册进 npm test');
const runner = read('scripts/run-tests.mjs');
ok(runner.includes("'electron/verify/beta440-measure-and-menu-skin.test.mjs'"), '★ run-tests.mjs 已注册本契约');

done();
