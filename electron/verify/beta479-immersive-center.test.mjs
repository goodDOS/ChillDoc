/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.479 · 沉浸工具栏居中与按钮水平对齐
 *
 * 【用户报障】「沉浸模式工具栏没居中  沉浸模式按钮也没水平对齐」（附两张截图）。
 *
 * 【根因（高保真复刻实测）】
 *   PostView scoped 的 `.edit-layout` 带 `align-items: start`（grid 两列时代用于行内垂直对齐）。
 *   沉浸态 base.css 把它改成 flex column，但只覆盖了 display/flex-direction/height/padding/gap，**没重置 align-items**。
 *   在 flex column 里 `align-items:start` 变成「交叉轴（水平）左对齐 + 不拉伸」，于是
 *   `.card-stack` / `.editor-shell` 收缩到内容宽：1080 窗口下实测 .editor-shell 仅 619px、胶囊 left=14／right=475。
 *   ⇒ 胶囊贴左（不居中）、工具栏被挤成两行、退出按钮位置看起来也没对齐 —— 三个现象同一根因。
 *
 * 【修法】沉浸态 .edit-layout 显式 `align-items: stretch`，子项吃满宽度；
 *   胶囊自身仍是 `width:fit-content` + `margin:auto`，因此宽屏贴合内容并居中。
 *   实测修复后：.editor-shell 1080、胶囊 left=231／right=231、工具栏单行、退出按钮与首按钮同行。
 *
 * 【守护意图】谁删掉 align-items:stretch，或把胶囊居中链路改回 absolute/固定宽度 → 报红。
 *
 * 运行：node electron/verify/beta479-immersive-center.test.mjs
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
const rule = (sel) => {
  const m = new RegExp('^\\' + sel + '\\s*\\{([\\s\\S]*?)\\}', 'm').exec(base);
  return m ? m[1] : '';
};

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.479 · 第 1 节：根因修复断言 */
section('1. 沉浸 edit-layout 必须重置 align-items（否则子项收缩、胶囊贴左）');
{
  const lay = rule('.app-shell.immersive .edit-layout');
  ok(!!lay, '★ 沉浸 edit-layout 规则存在');
  ok(/display:\s*flex/.test(lay) && /flex-direction:\s*column/.test(lay), '★ 仍是纵向 flex（Beta.432 语义不变）');
  ok(/align-items:\s*stretch/.test(lay), '★★ align-items:stretch —— 重置 scoped 的 start，子项吃满宽度');
  ok(!/align-items:\s*(start|flex-start|center)/.test(lay), '★★ 不得回到 start/flex-start/center（会让 card-stack/editor-shell 收缩）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · 历史契约反转：高度链改 flex:1 + height:auto
   * （height:100% 在父级 auto 高度下失效），padding:0 不变。 */
  ok(/height:\s*(100%|auto)/.test(lay) && /padding:\s*0/.test(lay), '★ 高度撑满、无内边距（Beta.498：flex:1 + height:auto）');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.479 · 第 2 节：scoped 源规则仍在，说明为什么必须重置 */
section('2. scoped .edit-layout 的 align-items:start 仍在（重置的依据）');
{
  const pv = read('src/pages/PostView.vue');
  const m = /\.edit-layout\s*\{([\s\S]*?)\}/.exec(pv);
  ok(!!m, '★ PostView 有 .edit-layout 基础规则');
  ok(/align-items:\s*start/.test(m ? m[1] : ''), '★ scoped 基础规则确为 align-items:start（沉浸态必须显式覆盖，不能靠继承）');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.479 · 第 3 节：胶囊居中链路完整 */
section('3. 胶囊居中链路：fit-content + 限宽 + auto 外边距');
{
  const bar = rule('.app-shell.immersive .editor-bar');
  ok(!!bar, '★ 沉浸胶囊规则存在');
  ok(/width:\s*fit-content/.test(bar), '★★ fit-content —— 宽屏贴合内容');
  ok(/max-width:\s*calc\(100% - 28px\)/.test(bar), '★ 限宽留 14px 呼吸');
  ok(/margin:[^;]*auto/.test(bar), '★★ margin 水平 auto —— 块级/flex 子项居中的实现');
  ok(/flex:\s*none/.test(bar), '★ 不被 flex 列压扁/拉伸（高度随换行行数）');
  ok(/flex-wrap:\s*wrap/.test(bar), '★ 允许换行（Beta.477 语义）');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.479 · 第 4 节：退出按钮与工具栏同行 */
section('4. 退出沉浸按钮与工具按钮同一水平线');
{
  const imm = rule('.app-shell.immersive .editor-bar .editor-immersive-bar');
  ok(!!imm, '★ 退出按钮条规则存在');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.499 · 反转：flex-start → center。
   * Beta.479 这条只回答「落在一行里」，没校验「是否与同行按钮同一水平线」—— 父级 align-items:center 而自身 flex-start，
   * 退出按钮贴行顶，深度探针实测中心比工具栏按钮高约 2.6px；用户第二轮截图仍在同一位置圈红「没有水平对齐」。
   * Beta.499 把尺寸令牌提到 .editor-bar（退出条与工具栏按钮同高 28px）后，两侧统一 center 才真正同轴。 */
  ok(/align-self:\s*center/.test(imm), '★★ align-self:center —— 与父级 align-items 一致，与同行按钮同一水平线（Beta.499 反转 477/479）');
  ok(!/align-self:\s*flex-start/.test(imm), '★★ 不再 flex-start（贴行顶，中心比同行按钮高约 2.6px）');
  ok(/flex:\s*none/.test(imm), '★ 不参与拉伸');
  ok(!/position:\s*absolute/.test(imm), '★ 不是 absolute（Beta.432 已改流内，位置由 flex 决定）');
}

done();
