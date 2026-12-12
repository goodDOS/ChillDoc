/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.499 · 沉浸模式三处缺陷：正文居中、工具栏阴影遮挡、沉浸按钮水平对齐
 *
 * 【用户要求（附两图）】
 *   1. 「沉浸模式下，文本应该要靠中间方便读写」
 *   2. 「写作工具栏背面有多余遮挡」
 *   3. 「工具栏的沉浸模式按钮没有水平对齐」
 *
 * 【联网对齐（concept-web-align 规矩）】
 *   · 可读行宽：Butterick《Typography for Lawyers》/ Baymard / WCAG 1.4.8（AAA 建议 ≤80 字符）；
 *     成熟写作器（Ulysses、iA Writer、Bear、Typora「Focus/写作模式」）在宽屏下都把正文收成居中窄栏。
 *     → 「沉浸=专注写作」的权威语义包含「限制行长、居中」，不是「铺满全宽」。这不是复古到 Beta.421 的 72ch，
 *       而是只在沉浸态给一个更宽的舒适列宽（见 --prose-col-w），查看态仍按 Beta.445 铺满（beta421 契约不冲突）。
 *   · 工具栏遮挡：Material 3 / Apple HIG 对浮层的要求是「浮层与其投影不得遮挡正文可读区域」——
 *     常见解法是让被覆盖区域成为「自身滚动容器的 padding」，而不是让内容顶进阴影。用户截图红框内文字上半被切，
 *     正是 .editor-area 顶部 padding 仅 8px、而胶囊 --shadow-lg（32px）压在其滚动裁切边界上所致。
 *   · 水平对齐：同一行内的同级控件必须共享同一套尺寸令牌（设计系统 token 要在共同祖先上定义）。
 *     Beta.405 把 --tb-btn-h/--tb-btn-w 定义在 .editor-toolbar 上，Beta.447 让沉浸按钮复用 .tb-btn 类，
 *     但 .editor-immersive-bar 是 .editor-toolbar 的兄弟（不在其子树），继承不到令牌 → height:var(--tb-btn-h) 失效退化 auto。
 *
 * 【根因（真实 DOM 探针，非推测）】
 *   immBtn.h = 22.8 / toolbar.h = 28 / barAlignItems:center 而 immAlignSelf:flex-start
 *   → 沉浸按钮比工具栏按钮矮 5.2px、且贴着顶边，与同行其他按钮中心差约 2–3px（用户截图同步可见）。
 *
 * 【守护意图】谁把下列任一条改回去 → 报红：
 *   · 令牌回落成只定义在 .editor-toolbar（兄弟节点取不到）
 *   · .editor-immersive-bar 的 align-self 与父级 align-items 打架（flex-start vs center）
 *   · 沉浸正文列宽/居中丢失，或把列宽方案套到查看态 .post-content 上（越界）
 *   · .editor-area 顶部让位小于胶囊投影半径（正文第一行又被压住）
 *
 * 运行：node electron/verify/beta499-immersive-write.test.mjs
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
/* 行首锚定：裸 .editor-bar 会先命中沉浸派生规则，必须锚行首才能取到基础规则 */
const rule = (sel) => {
  const m = new RegExp('^\\' + sel + '\\s*\\{([\\s\\S]*?)\\}', 'm').exec(base);
  return m ? m[1] : '';
};

section('1. 问题三：沉浸按钮与工具按钮同高（令牌上提到共同祖先）');
{
  const bar = rule('.editor-bar');
  ok(!!bar, '★ .editor-bar 基础规则存在');
  ok(/--tb-btn-h:\s*28px/.test(bar), '★★ --tb-btn-h 定义在 .editor-bar 上 —— 胶囊里两个子容器（工具栏/沉浸条）都能继承');
  ok(/--tb-btn-w:\s*30px/.test(bar), '★★ --tb-btn-w 同样定义在 .editor-bar 上（同一套尺寸令牌，不再各取一半）');

  const tb = rule('.editor-toolbar');
  ok(!!tb, '★ .editor-toolbar 基础规则存在');
  ok(!/--tb-btn-h:\s*28px/.test(tb), '★★ 令牌不再只定义在 .editor-toolbar 上（兄弟节点继承不到 → 沉浸按钮高度失效）');
  ok(/gap:\s*var\(--tb-gap\)/.test(tb), '★ 工具栏仍消费 --tb-gap（单一来源，只是定义位置换到祖先）');
}

section('2. 问题三：沉浸按钮与工具栏同一水平线（align-self 不与父级 align-items 打架）');
{
  const imm = rule('.app-shell.immersive .editor-bar .editor-immersive-bar');
  ok(!!imm, '★ 沉浸按钮条规则存在');
  ok(/align-self:\s*center/.test(imm), '★★ align-self:center —— 与父级 align-items:center 一致，退回单行时与其他按钮同轴');
  ok(!/align-self:\s*flex-start/.test(imm), '★★ 不再 flex-start（父级 center + 自身 flex-start = 贴顶，按钮中心比同行高 2–3px）');

  const bar = rule('.app-shell.immersive .editor-bar');
  ok(/align-items:\s*center/.test(bar), '★ 胶囊仍 align-items:center（换行时按钮按行居中，不贴行顶）');
  ok(/flex-wrap:\s*wrap/.test(bar), '★ 多行能力保留（Beta.477 的 MultiRow，不在本轮回退）');
}

section('3. 问题二：工具栏投影不再压住正文第一行');
{
  const ea = rule('.app-shell.immersive .editor-area');
  ok(!!ea, '★ 沉浸写作区规则存在');
  /* --shadow-lg 是 32px 大阴影（见 themes.css），投影向下溢出约 32px；
     .editor-area 顶部 padding 若仍为 8px，正文第一行就贴在阴影覆盖带里（用户截图红框内文字上半被切）。 */
  const m = /padding:\s*(\d+)px\s+clamp\(/.exec(ea);
  ok(!!m, '★ 顶部 padding 用「数值 + clamp 左右」写法（保持左右呼吸不变）');
  const top = m ? Number(m[1]) : 0;
  ok(top >= 32, `★★ 顶部让位 ${top}px ≥ 投影半径 32px —— 正文第一行不在阴影覆盖带内`);
  ok(/padding:[^;]*clamp\(/.test(ea), '★ 左右 clamp 留白仍保留（文字不贴窗边）');
  ok(/overflow-y:\s*auto/.test(ea), '★ 写作区仍自己滚（吸顶语义不变）');
}

section('4. 问题一：沉浸态正文居中在可读列宽内');
{
  const pm = rule('.app-shell.immersive .editor-area > .ProseMirror');
  ok(!!pm, '★★ 沉浸正文（.editor-area > .ProseMirror）有专属规则');
  ok(/max-width:\s*var\(--prose-col-w\)/.test(pm), '★★ 列宽走令牌 --prose-col-w（单一来源，不散落魔法数字）');
  ok(/margin-inline:\s*auto/.test(pm), '★★ margin-inline:auto —— 正文在写作区内水平居中');
  ok(/width:\s*100%/.test(pm), '★ width:100% 打底：窄屏时先吃满，再由 max-width 封顶（否则窄屏会被固定列宽截断）');

  const shell = rule('.app-shell.immersive .editor-shell');
  ok(/--prose-col-w:/.test(shell) || /--prose-col-w:/.test(rule('.app-shell.immersive')), '★ --prose-col-w 定义在沉浸容器上（跟着沉浸态开关走，不影响查看态）');
  const decl = /--prose-col-w:\s*([^;]+);/.exec(shell) || /--prose-col-w:\s*([^;]+);/.exec(rule('.app-shell.immersive'));
  ok(!!decl && /^\s*\d+ch\s*$/.test(decl[1]), '★ 列宽用 ch 计（随字号自适应，不写死 px）');

  /* 越界检查：查看态正文按 Beta.445 铺满，本轮不得顺手把它收窄 */
  const postBody = rule('.post-main .prose-main .post-content');
  ok(!!postBody, '★ 查看态正文规则存在');
  ok(!/max-width/.test(postBody), '★★ 查看态 .post-content 仍无 max-width（Beta.445 铺满口径不被本轮越界改动）');
  ok(!/\.post-main \.prose-main \.post-content\s*\{[^}]*max-width/.test(base), '★★ 全表无「查看态正文收窄」的新增规则');
}

section('5. 历史契约已同步反转（不留自相矛盾的断言）');
{
  /* 判据不用「文本里出现 /flex-start/ 吗」——反转后的新断言本身写成 ok(!/align-self:\s*flex-start/…)，
   * 字面量仍在文件里，会让「已反转」误判成「还在断言」。改为按整行正则字面量比对：只认「正向断言 flex-start」这一形态。 */
  const b477 = strip(read('electron/verify/beta477-editor-toolbar-wrap.test.mjs'));
  ok(!/ok\(\/align-self:\\s\*flex-start\/\.test/.test(b477), '★★ beta477 不再正向断言 align-self:flex-start（本轮改为 center）');
  ok(/ok\(\/align-self:\\s\*center\/\.test/.test(b477), '★ beta477 改为正向断言 center（口径同步，不是删断言了事）');

  const b432 = strip(read('electron/verify/beta432-immersive-fullscreen-writing.test.mjs'));
  ok(!/ok\(\/padding:\\s\*8px clamp\/\.test/.test(b432), '★★ beta432 不再正向断言顶部 8px（本轮加高让位避投影）');
  ok(/padding:\\s\*\(\\d\+\)px\\s\+clamp\\\(/.test(b432), '★ beta432 改为断言「顶部 ≥32px + 左右 clamp」（校验遮挡语义，不锁死具体数字）');
}

done();
