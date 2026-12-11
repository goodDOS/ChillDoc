/**
 * Beta.375 契约：皮肤浮层「点击展开后必须真的可见」
 *
 * 【为什么要有这一场】
 *   用户反馈：导航栏「皮肤」按钮点击后浮层不显示（点了没反应）。
 *
 *   【根因】
 *   `.skin-mask` 基础样式无条件写死 `visibility: hidden; opacity: 0`（收起不可交互，
 *   这是 beta364 §3 明确锁住的，正确）。但**整个组件没有任何"展开态翻成 visible"的规则**：
 *   open 时只靠 v-show 把 display 解开，而 visibility:hidden 是硬性隐藏——即使 opacity:1
 *   也看不到；enter 动画 sk-pop 只动 opacity，结束后 opacity 还会落回基础的 0。
 *   结果：无论怎么点，浮层永远被 `.skin-mask` 的 hidden 压死，从不可见。
 *
 *   beta364 §3 锁了"基础态 hidden"（天平的一端），却漏了另一端（"展开态必须 visible"），
 *   所以"点击不显示"漏过了测试。本场补上另一端。
 *
 * 【这一场锁什么】
 *   ① 模板根节点在 open 时挂一个展开态类（如 sk-open）；
 *   ② 该展开态类必须把 `.skin-mask` 翻成 `visibility: visible` + `opacity: 1`，
 *      且优先级压过 `.skin-mask` 基础规则（用 `.skin-mask.sk-open` 复合选择器）；
 *   ③ 不得破坏 beta364 §3 已锁的"基础态 hidden"（收起仍不可交互）。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = rel => readFileSync(path.join(root, rel), 'utf8');

/** 取 SFC 中全部 style 块合并（本组件第一段 scoped，第二段全局动画） */
function allStyles(sfc) {
  return [...sfc.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
}

section('1. 点击展开后浮层必须可见（基础 hidden 的天平另一端）');

{
  const sfc = read('src/components/SkinPopup.vue');
  const css = allStyles(sfc);
  const tpl = (/<template>([\s\S]*?)<\/template>/.exec(sfc) || ['', ''])[1];

  // ① 模板根节点在 open 时挂一个展开态类
  ok(
    /:class=[\s\S]{0,160}sk-open/.test(tpl),
    '★ 模板根节点按 open 挂展开态类 sk-open（:class 绑定里出现 sk-open）'
  );

  // ② 展开态把 .skin-mask 翻成 visible + opacity:1，且用复合选择器压过基础规则
  ok(
    /\.skin-mask\.sk-open\s*\{[^}]*visibility:\s*visible/.test(css),
    '★ 展开态 .skin-mask.sk-open 必须 visibility:visible（否则永远被基础 .skin-mask 的 hidden 压住）'
  );
  ok(
    /\.skin-mask\.sk-open\s*\{[^}]*opacity:\s*1\b/.test(css),
    '★ 展开态 .skin-mask.sk-open 必须 opacity:1（enter 动画结束后不落回 0）'
  );

  // ③ 不得破坏 beta364 §3 已锁的"基础态 hidden"——本场只追加展开态，不删基础态
  ok(
    /\.skin-mask\s*\{[^}]*visibility:\s*hidden/.test(css),
    '★ 基础态仍 visibility:hidden（收起不可交互，保留 beta364 §3 锁）'
  );

  // 优先级自检：复合选择器 (.skin-mask.sk-open) 必须压过基础 (.skin-mask)
  ok(
    /\.skin-mask\.sk-open/.test(css) && /\.skin-mask\s*\{/.test(css),
    '★ 既存在基础 .skin-mask 又存在复合 .skin-mask.sk-open（复合选择器特异性更高，展开态必胜）'
  );
}

done();
