/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · 写作工具栏改换行、取消横滚
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 口径更新：用户要求「工具溢出一行后多出的工具改为折叠小浮层菜单」，
 *   基础工具栏由 wrap 换行改为 nowrap + overflow:hidden + 溢出折叠（immersive 胶囊内仍 wrap 兜底，见第 3 节）；横滚仍禁止。
 *
 * 【用户要求】「写作工具栏改为换行，取消横滚」。
 *
 * 【联网对齐（concept-web-align）】
 *   Syncfusion Toolbar 四种溢出模式中，「MultiRow」= 项按可用宽换行、全部可见、高度随行数自适应、
 *   无横向滚动/导航箭头（items wrap to the next row / toolbar height adjusts / no horizontal scrolling）。
 *   Chrome 官方 CSS 布局指南亦明确：只要可能溢出就用 flex-wrap:wrap，不带 overflow 的 nowrap 会在窄视口溢出。
 *   → 换行是有规范依据的合法范式；本轮按用户拍板选 MultiRow，撤销 Beta.475 的「单行横滚 + 隐藏滚动条」。
 *
 * 【结构前提】
 *   沉浸胶囊原为 position:absolute + width:max-content + max-width:calc(100% - 28px)，
 *   靠 .editor-area 的固定 padding-top:72px 让位。换行后胶囊高度不定，固定 padding 必然被压住，
 *   故胶囊必须回到文档流（.editor-shell 是 flex 列、.editor-area 是 flex:1），高度变化自动撑开、
 *   且因滚动发生在 .editor-area 内部，胶囊仍天然吸顶（正文滚不走）。
 *
 * 【守护意图】谁把 nowrap / overflow-x:auto / 绝对定位 / 999px 胶囊圆角改回来，或重新引入隐藏滚动条 → 报红。
 *
 * 运行：node electron/verify/beta477-editor-toolbar-wrap.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');
const base = strip(read('src/styles/base.css'));
/* 行首锚定：裸 .editor-toolbar 会先命中沉浸派生规则（beta432 已踩过同一坑） */
const rule = (sel) => {
  const m = new RegExp('^\\' + sel + '\\s*\\{([\\s\\S]*?)\\}', 'm').exec(base);
  return m ? m[1] : '';
};

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 第 1 节改口径：基础工具栏 = 单行 + 溢出折叠（替代 Beta.477 换行），横滚仍禁止 */
section('1. 基础工具栏：单行 + 溢出折叠（Beta.546 取代换行），仍不横滚');
{
  const tb = rule('.editor-toolbar');
  ok(!!tb, '★ .editor-toolbar 基础规则存在');
  ok(/flex-wrap:\s*nowrap/.test(tb), '★★ flex-wrap:nowrap —— 单行（溢出项收进浮层，不换行不撑高）');
  ok(!/flex-wrap:\s*wrap/.test(tb), '★★ 基础规则不再 wrap（Beta.477 换行已被 Beta.546 折叠取代）');
  ok(/overflow:\s*hidden/.test(tb), '★★ overflow:hidden 兜底裁剪（真正的隐藏由 PostView measureToolbar 决定）');
  ok(!/overflow-x:\s*auto/.test(tb), '★★ 仍无 overflow-x:auto —— 不回归横滚');
  ok(!/scrollbar-width/.test(tb), '★ 不声明 scrollbar-width（无横滚条可调）');
  ok(/flex:\s*1/.test(tb) && /min-width:\s*0/.test(tb), '★ 仍可收缩（flex:1 + min-width:0），窄屏宽度变化触发重算折叠');
  ok(!/row-gap/.test(tb), '★ 单行无需换行行距（row-gap 已随换行一并移除）');
}

section('2. 沉浸胶囊：回到文档流，宽度随内容、超宽换行');
{
  const bar = rule('.app-shell.immersive .editor-bar');
  ok(!!bar, '★ 沉浸胶囊规则存在');
  ok(!/position:\s*absolute/.test(bar), '★★ 不再是 absolute（脱离流会让换行后的高度压住正文）');
  ok(!/left:\s*50%/.test(bar) && !/translateX\(-50%\)/.test(bar), '★★ 去掉 left:50% + translateX 居中（改块级 margin:auto 居中）');
  ok(/width:\s*fit-content/.test(bar), '★★ width:fit-content —— 宽屏贴合内容、窄屏占满可用宽');
  ok(!/width:\s*max-content/.test(bar), '★★ 不再 width:max-content（max-content 永不换行）');
  ok(/max-width:\s*calc\(100% - 28px\)/.test(bar), '★ max-width 留 14px 左右呼吸（流内同样成立，语义不再是绝对定位补偿）');
  ok(/border-radius:\s*var\(--radius-lg\)/.test(bar), '★★ 胶囊圆角改 --radius-lg（999px 在换行变两行时会拉成椭圆）');
  ok(!/border-radius:\s*999px/.test(bar), '★★ 不再 999px 全圆角');
  ok(/flex-wrap:\s*wrap/.test(bar), '★ 胶囊自身允许换行（沉浸按钮可落到第二行）');
  ok(!/overflow-x:\s*auto/.test(bar), '★★ 胶囊不再 overflow-x:auto —— 无横滚');
  ok(!/scrollbar-width/.test(bar), '★ 胶囊不再声明 scrollbar-width');
  ok(/margin:\s*14px auto/.test(bar) || /margin:[^;]*auto/.test(bar), '★ 块级 margin:auto 水平居中');
  ok(/flex:\s*none/.test(bar), '★ flex:none —— 胶囊不被 flex 列压扁（高度由换行行数决定）');
}

section('3. 沉浸子工具栏：可收缩、跟着父级换行');
{
  const tb = rule('.app-shell.immersive .editor-bar .editor-toolbar');
  ok(!!tb, '★ 沉浸子工具栏覆盖规则存在');
  ok(/flex:\s*1/.test(tb) && !/flex:\s*none/.test(tb), '★★ flex:1 —— 可收缩，父级限宽后才会换行（原 flex:none 会顶出去）');
  ok(/min-width:\s*0/.test(tb), '★★ min-width:0 —— 允许收缩到内容宽以下（否则撑破胶囊）');
  ok(!/width:\s*max-content/.test(tb), '★★ 不再 width:max-content（Beta.469 的固定内容宽，永不换行）');
  ok(!/overflow-x:\s*auto/.test(tb), '★ 不引入横滚');
  const imm = rule('.app-shell.immersive .editor-bar .editor-immersive-bar');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.499 · 反转：align-self flex-start → center。
   * 原断言「两行时仍贴第一行右端」的顾虑，在 Beta.499 把尺寸令牌上提到 .editor-bar 后消失 ——
   * 退出条与工具栏按钮同高（28px）、父级 align-items:center，两侧都 center 才在同一水平线；flex-start 会贴行顶差 2–3px。 */
  ok(/align-self:\s*center/.test(imm), '★★ 退出按钮 align-self:center —— 与父级 align-items 一致，与同行按钮同轴（Beta.499 反转 477）');
  ok(!/align-self:\s*flex-start/.test(imm), '★★ 不再 flex-start（贴行顶，中心比同行高 2–3px）');
}

section('4. 隐藏滚动条的两条规则已随横滚一起删除');
{
  ok(!/\.app-shell\.immersive \.editor-bar::-webkit-scrollbar/.test(base),
    '★★ ::-webkit-scrollbar display:none 规则已删除（无横滚条可隐藏）');
  ok(!/scrollbar-width:\s*none/.test(base), '★★ 全域无 scrollbar-width:none');
  ok(!/scrollbar-width:\s*thin/.test(base), '★ 全域无 scrollbar-width:thin');
}

section('5. 写作区：不再用固定 72px 给悬浮条让位');
{
  const ea = rule('.app-shell.immersive .editor-area');
  ok(!!ea, '★ 沉浸写作区规则存在');
  ok(!/padding:\s*72px/.test(ea), '★★ 固定 72px 让位已收回（胶囊在流内，高度自适应，不会再压正文）');
  ok(/padding:[^;]*clamp\(/.test(ea), '★ 仍保留左右 clamp 留白（文字不贴窗边）');
  ok(/overflow-y:\s*auto/.test(ea), '★ 写作区仍自己滚（吸顶语义不变：滚的是 .editor-area，不是整窗）');
}

section('6. 被本轮撤销/改写的契约已同步');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · beta405 第 2 节口径已同步为 nowrap + 溢出折叠 */
  const b405 = strip(read('electron/verify/beta405-editor-toolbar-layout.test.mjs'));
  ok(/溢出折叠/.test(b405) && /flex-wrap:\\s\*nowrap/.test(b405), '★ beta405 第 2 节口径已改为单行 + 溢出折叠（Beta.546）');

  const b432 = strip(read('electron/verify/beta432-immersive-fullscreen-writing.test.mjs'));
  ok(!/ok\(\/position:\\s\*absolute\/\.test\(bar\)/.test(b432), '★★ beta432 不再断言胶囊 absolute');
  ok(!/ok\(\/border-radius:\\s\*999px\/\.test\(bar\)/.test(b432), '★★ beta432 不再断言 999px 圆角');

  const b469 = strip(read('electron/verify/beta469-guide-polish.test.mjs'));
  ok(!/ok\(\/width:\\s\*max-content\/\.test\(b\)/.test(b469), '★★ beta469 不再断言 width:max-content');

  const b475 = strip(read('electron/verify/beta475-ui-fixes.test.mjs'));
  ok(!/保留 overflow-x:auto/.test(b475), '★★ beta475 第 7 节「保留横滚」已撤销');
  ok(/换行/.test(b475), '★ beta475 第 7 节改为换行口径');
}

done();
