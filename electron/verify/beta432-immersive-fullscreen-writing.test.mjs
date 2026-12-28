/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.432 · 新建契约：沉浸模式＝整窗写作
 *
 * 【用户原话】「沉浸模式按钮位置有问题，且写作框应当铺满整个窗口，不要有任何边框与标题信息卡片，
 *   工具栏变为吸顶栏」（附三张图：现状两张 + 手绘目标布局一张：标题栏 / 工具栏 / 写作区 三层）
 *
 * 【本轮要守住的三件事】
 *   ① 沉浸态不再有「卡片」痕迹：元信息卡、字段侧栏不出现，书写卡去边框/圆角/底色/内边距；
 *   ② 工具栏成为贴顶全宽条，且它在滚动容器**之外** —— 正文再长也滚不走（吸顶的本质）；
 *   ③ 沉浸按钮回到工具栏行内，不再 absolute 锚在卡片右上角（用户报的「位置有问题」）。
 *
 * 【为什么这些必须用契约守】
 *   三者都是「静态能过、跑起来才看得出」的布局：
 *     · 少一条 `padding:0` 就多出 16px 白边，但界面仍"能编辑"，肉眼不复盘就漏；
 *     · 按钮改回 absolute 不影响功能，只影响观感与命中区；
 *     · 隐藏元信息卡后 `.card + .card` 仍会给书写卡 16px 顶距（display:none 照样参与相邻选择器）——
 *       这条最隐蔽，本轮的 probe 实测 y=60 而非 44 才暴露。
 *
 * 运行：node electron/verify/beta432-immersive-fullscreen-writing.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const pvRaw = read('src/pages/PostView.vue');
const pv = stripComments(pvRaw);
const tpl = pv.slice(0, pv.indexOf('<script setup>'));
const base = stripComments(read('src/styles/base.css'));

/* 取某选择器的规则体；选择器须整行匹配（行首锚定），避免被沉浸态派生规则抢命中 */
const rule = (sel) => {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp('^' + esc + '\\s*\\{([\\s\\S]*?)\\}', 'm').exec(base);
  return m ? m[1] : '';
};

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.432 · §1 结构断言：两者必须同属 .editor-bar 且中间无夹层 */
section('1. 结构：工具栏与沉浸按钮同属 .editor-bar（按钮不再浮在卡片上）');
{
  const barAt = tpl.indexOf('<div class="editor-bar">');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 工具栏节点加 ref="tbRef"（溢出测量），前缀匹配 */
  const toolbarAt = tpl.indexOf('<div class="editor-toolbar"');
  const immAt = tpl.indexOf('<div class="editor-immersive-bar">');
  ok(barAt >= 0, '★ 书写卡内有 .editor-bar 容器（工具栏行）');
  ok(toolbarAt > barAt, '.editor-toolbar 在 .editor-bar 内');
  ok(immAt > toolbarAt, '★ .editor-immersive-bar 在 .editor-bar 内、且排在工具栏之后（Tab 序：先工具后退出）');
  /* 两者之间只能隔注释与空白，不能夹别的元素 —— 否则"同一行"不成立 */
  const between = tpl.slice(toolbarAt, immAt);
  const opens = (between.match(/<div\b/g) || []).length;
  const closes = (between.match(/<\/div>/g) || []).length;
  ok(opens === closes, `★ 工具栏与沉浸按钮之间没有夹层容器（开 ${opens} / 闭 ${closes}）`);
  /* 书写卡用类而不是内联 padding（沉浸态要归零，内联样式压不住） */
  ok(/<div class="card editor-shell">/.test(pv), '★ 书写卡用 .editor-shell 承载内边距（不再写内联 style）');
  ok(!/<div class="card" style="padding: 16px">/.test(tpl), '★ 已无内联 padding 的书写卡（否则沉浸态留白压不掉）');
}

section('2. 沉浸态：没有任何卡片痕迹（无边框 / 无圆角 / 无底色 / 无内边距）');
{
  const shell = rule('.app-shell.immersive .edit-layout .card.editor-shell');
  ok(!!shell, '★ 沉浸态书写卡有专属规则');
  ok(/border:\s*0/.test(shell), '★ 去边框');
  ok(/border-radius:\s*0/.test(shell), '★ 去圆角');
  ok(/background:\s*transparent/.test(shell), '★ 去底色（与窗口同平面）');
  ok(/box-shadow:\s*none/.test(shell), '★ 去阴影');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 回退 438：恢复 437 语义 —— editor-shell 是 flex 列容器、padding:0（内边距会垫高贴顶工具栏）；438 改成 block + padding:64px 0 96px 给悬浮条让位，随 438 整轮回退 */
  ok(/padding:\s*0/.test(shell), '★ 书写卡 padding:0（437：flex 列，留白交给 editor-area 的 clamp 内边距）');
  /* 元信息卡与字段侧栏：沉浸态不显示。字段侧栏用语义类 .fields-side 定位 —— 旧的结构选择器 .card-stack + .card-stack 选不中 FieldRenderer（其根是 .card），实测字段卡在沉浸态仍显示（Beta.446 修复） */
  const hide = base.slice(base.indexOf('.app-shell.immersive .edit-layout > .card-stack > .meta-card'));
  ok(/display:\s*none/.test(hide.slice(0, 200)), '★ 沉浸态隐藏元信息卡（标题/分区/分类/标签/编号卡）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.446 · 字段卡隐藏断言改用 .fields-side 语义类（旧 .card-stack + .card-stack 选不中 FieldRenderer 的 .card 根，实测漏隐藏） */
  ok(/\.fields-side/.test(hide.slice(0, 200)) && /display:\s*none/.test(hide.slice(0, 200)), '★★ 沉浸态用 .fields-side 语义类隐藏字段卡（不再靠脆弱的兄弟结构）');
  /* 隐藏后仍占相邻兄弟位：卡片间距必须归零，否则工具栏离顶 16px */
  const gapZero = rule('.app-shell.immersive .edit-layout > .card-stack > .card + .card');
  ok(/margin-top:\s*0/.test(gapZero), '★★ 沉浸态卡片间距归零（display:none 的元信息卡仍参与 .card + .card，不减就是 16px 顶缝）');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.446 · 第 3 节改为悬浮胶囊条（用户拍板）：工具栏从 437 的贴顶实底通栏条改为圆角+阴影+居中的悬浮胶囊，absolute 相对书写卡定位、脱离 flex 流，写作区从顶部铺满、用 padding-top 让位 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · 第 3 节口径改写：
 *   用户「写作工具栏改为换行，取消横滚」→ 胶囊必须回到文档流（absolute + 固定 padding 让位无法跟随换行后的高度）。
 *   断言由「absolute + left:50% + 999px + calc(100% - 28px) + margin:0」反转为
 *   「流内 + fit-content + max-width:calc(100% - 28px) + --radius-lg + margin:auto」；视觉特征（阴影/描边/无下分隔线）保留。 */
section('3. 工具栏：居中胶囊条（Beta.477 改流内，支持换行）');
{
  const bar = rule('.app-shell.immersive .editor-bar');
  ok(!!bar, '★ 沉浸态工具栏有专属规则');
  ok(!/position:\s*absolute/.test(bar), '★★ 不再是 absolute —— 换行高度不定，脱离流会压住正文（Beta.477）');
  ok(/width:\s*fit-content/.test(bar) && /max-width:\s*calc\(100% - 28px\)/.test(bar),
    '★★ 宽屏贴合内容、窄屏占满可用宽并留 14px 呼吸（fit-content + max-width:calc(100% - 28px)，Beta.477）');
  ok(/margin:[^;]*auto/.test(bar), '★★ 块级 margin:auto 水平居中（取代 left:50% + translateX，Beta.477）');
  ok(/border-radius:\s*var\(--radius-lg\)/.test(bar), '★ 圆角走 --radius-lg（999px 在两行时会拉成椭圆，Beta.477）');
  ok(/box-shadow:\s*var\(--shadow-lg\)/.test(bar), '★ 阴影浮起，且用主题令牌 --shadow-lg（线框主题自动 none，不硬编码颜色）');
  ok(/border:\s*1px solid var\(--border\)/.test(bar), '★ 胶囊描边随主题');
  ok(!/overflow-x:\s*auto/.test(bar), '★ 无横滚兜底（Beta.477 取消横滚）');
  ok(/flex-wrap:\s*wrap/.test(bar), '★ 胶囊自身允许换行（Beta.477）');
  ok(/border-bottom:\s*1px solid/.test(bar) === false, '★ 无贴顶通栏下分隔线（不是实底条）');
  /* 437：.edit-layout 是纵向 flex 列容器 */
  const layout = rule('.app-shell.immersive .edit-layout');
  ok(/display:\s*flex/.test(layout), '★ 编辑布局是纵向 flex 列（437 语义，回退 438 的居中列）');
  ok(/flex-direction:\s*column/.test(layout), '★ flex 列方向');
  ok(!/reading-measure/.test(layout), '★★ 写作态不引阅读行宽（437 本就不引，438 曾误用）');
  /* 这条原则没变：工具栏不在滚动容器内 */
  const areaAt = tpl.indexOf('class="editor-area"');
  ok(areaAt > 0 && tpl.lastIndexOf('</div>', areaAt) > 0, '（依据）.editor-area 在模板中可定位');
  ok(!/editor-area[\s\S]{0,200}editor-bar/.test(tpl), '★ .editor-bar 不是 .editor-area 的后代（工具栏与正文是两个节点）');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.446 · 第 4 节：写作区底色改 var(--surface)（与非沉浸一致，用户拍板），顶部 padding 加大给悬浮胶囊让位；仍自己滚、无边框圆角 */
section('4. 写作区：flex 撑满、无边框、纸色底、自己滚');
{
  const ea = rule('.app-shell.immersive .editor-area');
  ok(!!ea, '★ 沉浸态写作区有专属规则');
  ok(/min-height:\s*0/.test(ea), '★ 解除常态 360px 的 min-height');
  ok(/max-height:\s*none/.test(ea), '★ 解除常态的 max-height');
  ok(/height:\s*auto/.test(ea), '★ 高度随内容，不再写死');
  ok(/overflow-y:\s*auto/.test(ea), '★★ 写作区自己滚（滚动框在 editor-area，非 .main）');
  ok(/border:\s*0/.test(ea), '★ 无边框');
  ok(/border-radius:\s*0/.test(ea), '★ 无圆角');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.446 · 写作区底色断言由 transparent 改为 var(--surface)：用户拍板「与非沉浸模式一致」，非沉浸 .editor-area 底色是 var(--surface) */
  ok(/background:\s*var\(--surface\)/.test(ea), '★★ 纸色底 var(--surface)，与非沉浸写作区一致（不再透明露渐变）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · 顶部让位 72px → 8px：胶囊改流内后高度自适应，无需魔法数字 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.499 · 反转：顶部让位 8px → ≥32px。
   * 原断言只保证「不再是 72px 魔法数」；但 8px 时胶囊的 --shadow-lg（32px）投影压进写作区裁切边界，正文第一行上半被切。
   * 改为断言「顶部让位 ≥ 投影半径 32px」——校验的是不遮挡这条语义，而不是某个具体数字。 */
  {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.499 · 取顶部 padding 数值，校验「≥ 投影半径」而非具体数字 */
    const top = (/padding:\s*(\d+)px\s+clamp\(/.exec(ea) || [])[1];
    ok(top !== undefined && Number(top) >= 32, `★★ 顶部让位 ${top}px ≥ 胶囊投影半径 32px（正文第一行不被阴影压住，Beta.499）`);
    ok(!/padding:\s*72px/.test(ea), '★ 仍非 72px 魔法数（按投影实际半径取值，不回到旧固定值）');
  }
  ok(!/reading-measure/.test(ea), '★ 沉浸写作区自身不设阅读行宽');
}

section('5. 沉浸按钮位置：不再 absolute');
{
  /* 判据改「声明式」：按钮所在的每条沉浸规则都不得写 position:absolute。
     原先只查 `.app-shell.immersive .editor-immersive-bar {` —— 那是我凭空假设的旧选择器，
     实际规则叫 `.app-shell.immersive .editor-bar .editor-immersive-bar`，
     于是「把按钮改回 absolute」的变异照样全绿（本条活性测试当场抓到，属假断言）。 */
  const btnRules = [...base.matchAll(/([^{}]*\.editor-immersive-bar[^{}]*)\{([^}]*)\}/g)];
  ok(btnRules.length > 0, '★ 能找到沉浸按钮相关规则（否则下一条是空转）');
  ok(
    btnRules.every(([, , body]) => !/position:\s*absolute/.test(body)),
    '★★ 沉浸按钮的任何一条规则都不再 absolute（改为 .editor-bar 末位 flex 项）'
  );
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.446 · 悬浮胶囊条需要定位参照：书写卡恢复 position:relative（悬浮条 absolute 相对它定位）；按钮自身仍 static（浮在胶囊内，不单独 absolute） */
  ok(/\.app-shell\.immersive \.edit-layout \.card\.editor-shell\s*\{[^}]*position:\s*relative/.test(base.replace(/\n+/g, ' ').replace(/\s+/g, ' ').replace(/ ?\{ ?/g, ' {')), '★★ 书写卡带 position:relative（悬浮胶囊条的定位参照）');
  const imm = rule('.app-shell.immersive .editor-bar .editor-immersive-bar');
  ok(/position:\s*static/.test(imm), '★ 按钮条显式声明 position:static（不靠"没写"来保持静态流）');
  ok(/flex:\s*none/.test(imm), '★ 按钮条 flex:none（固定宽度，贴右端）');
  ok(/margin:\s*0/.test(imm), '★ 按钮条无边距（原先 margin-bottom 会把工具栏行撑高）');
  const toolbar = rule('.app-shell.immersive .editor-bar .editor-toolbar');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 判据依据随「书写胶囊显示错误」修复改写：
   * 旧 flex:1 + min-width:0 在 width:max-content 父级里塌缩为 0（按钮全被裁），故改 flex:none 自然撑开；
   * 断言从「flex:1 吃满」改为「flex:none 不塌缩」，是如实反映新行为，不是放水。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · 再次反转为 flex:1 + min-width:0：
   * Beta.464 的塌缩根因是父级 width:max-content；Beta.477 父级已改 width:fit-content + max-width:100%（不再按 max-content 收缩），
   * 塌缩前提消失；而换行必须让子工具栏可收缩，故恢复 flex:1 + min-width:0。两条历史注释共存，避免以后误判为回退。 */
  ok(/flex:\s*1/.test(toolbar) && /min-width:\s*0/.test(toolbar),
    '★ 工具栏 flex:1 + min-width:0（可收缩以触发换行；Beta.477 父级已非 max-content，无 464 的塌缩前提）');
  /* 常态也同一条基线：按钮条不再是独立一行 */
  const normalBar = rule('.editor-bar');
  ok(/display:\s*flex/.test(normalBar) && /align-items:\s*center/.test(normalBar), '★ 常态工具栏行同为一列 flex（两态结构一致，按钮不跳位）');
  ok(/margin-bottom:\s*8px/.test(normalBar), '常态工具栏行保留与正文的 8px 间距');
  const normalTb = rule('.editor-toolbar');
  ok(/margin-bottom:\s*0/.test(normalTb), '★ 工具栏自身 margin 归零（间距由 .editor-bar 统一给，避免两处叠加）');
}

section('6. 不回退：常态仍是卡片式，功能锚点全在');
{
  ok(/\.editor-shell\s*\{[^}]*padding:\s*16px/.test(base), '★ 常态书写卡仍有 16px 内边距（卡片式外观不变）');
  ok(/<div class="editor-toolbar"/.test(pv), '工具栏 DOM 未变（沉浸只是换容器与样式）');
  ok(/@click="toggleImmersive"/.test(tpl), '沉浸入口仍接线 toggleImmersive');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.447 · 退出图标换 minimize（四角向内收），与进入 maximize（四角向外扩）成对 */
  ok(/name="minimize"/.test(tpl) || /'minimize'/.test(tpl), '退出图标 minimize 在（四角向内）');
  ok(/class="img-size-bar"/.test(tpl), '图片尺寸条仍在（沉浸态改为贴底条）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 回退 438：恢复 437 语义 —— 尺寸条是贴底通栏条（去外框、只留上分隔线、无圆角、背景 surface-2），438 的悬浮胶囊随整轮回退 */
  const isb = rule('.app-shell.immersive .editor-shell .img-size-bar');
  ok(/border-top:\s*1px solid/.test(isb), '★ 沉浸态尺寸条贴底通栏（上分隔线，437 语义）');
  ok(/border-radius:\s*0/.test(isb), '★ 无圆角（通栏条，回退 438 的胶囊）');
  ok(/background:\s*var\(--surface-2\)/.test(isb), '★ 通栏底色 surface-2');
}

done();
