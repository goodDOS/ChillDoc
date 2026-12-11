/**
 * Beta.351 共享抽屉「我的共享」标题右边界与下方卡片对齐契约（先红后绿，需经变异验证）
 *
 * 【用户报障】「我的共享字段没与下方卡片 y 轴对齐」（截图：标题贴到最右，卡片右侧明显短一截）。
 *
 * 【根因，实测坐实，不是猜测】
 *   .sp-body 在 base.css 的 `scrollbar-gutter: stable` 显式清单里（连同 .main/.fl-body/...），
 *   会【恒定】预留 8px 右侧滚动条槽位（无滚动条时也预留）—— base.css:75 自己写着
 *   「对【左右布局】的容器表现为右边界内缩 8px」。
 *   .sp-head 不在清单里，不预留。两者虽共用 `--sp-pad: 18px`：
 *     · 头部标题右边界 = 抽屉右 − 18
 *     · 下方卡片右边界 = 抽屉右 − 18 − 8
 *   ⇒ 右边界恒定差 8px，左边界（gapLeft）本来就对齐。
 *   无头 Chromium 复现（420px 抽屉 / 18px padding / 8px 滚动条）：
 *     gutter=stable → gapRight:8, gapLeft:0, bodyClientWidth:412(420−8), bodyOffsetWidth:420
 *     gutter=auto   → gapRight:0, gapLeft:0
 *   与截图像素（标题右缘 ≈479 / 卡片右缘 ≈470，差 9px 含圆角 1px）吻合。
 *
 * ★ Beta.348 第 223 行断言「.sp-head 与 .sp-body 都引用 --sp-pad → 左右边缘对齐」是【假绿】：
 *   它只比 padding 字符串，没算 gutter 占宽。这正是本问题漏网两轮的原因，
 *   本轮必须如实改写（见第 6 节元断言），不能只删掉让它变绿。
 *
 * 【正解】把「滚动条槽宽」抽成单一来源 --scrollbar-w（值与 ::-webkit-scrollbar 的 8px 同源），
 *   .sp-head 右侧 padding 用 calc(var(--sp-pad) + var(--scrollbar-w)) 补偿一个槽宽，
 *   左侧仍 var(--sp-pad)，.sp-body 一个字不动。几何上：
 *     head 右 = W − pad − gutter；body 卡片右 = W − pad − gutter ⇒ 相等。
 *   ★ 不用被证伪的歪招（base.css:97 实测证伪）：display:none 隐藏滚动条、
 *     overflow:overlay（Chromium 124 并入 auto 仍占 8px）、把 .sp-body 从 gutter 清单删掉
 *     （会退回「滚动条出现/消失内容盒跳 8px」的 Beta.164 老 bug）、给 .sp-head 加 gutter
 *     （标题栏会出现滚动条槽、且清单语义是「会滚动的容器」）。
 *
 * 【举一反三排查结论】（本轮只动用户点名的 SharePanel，其余如实记录，不擅自扩大视觉改动）
 *   · .fl-head/.fl-body/.fl-foot（FloatLog）：body 也在 gutter 清单，但 body 内容是
 *     LogView 纯日志文本（padding 10px 0，无卡片/边框右边界参照物），不构成可见的
 *     「标题与卡片右边界对齐」诉求；用户未报障，本轮不动，记为待实机比对。
 *   · .modal-head/.modal-body：modal-body 是 overflow:hidden、不在 gutter 清单，
 *     standardize 断言锁其无左右内边距；不是同形态。
 *   · .pv-head/.pv-scroll：pv-head 只有 padding-bottom，pv-sheet 自带 padding，
 *     两者不共用同一水平 padding 基准；不是同形态。
 *   · .wiz-body：无并列固定 head；不是同形态。
 *   ⇒ 抽出的 --scrollbar-w 是全局单一来源，后续任一组件要补偿可直接复用，不必再写 8px。
 *
 * 运行：node electron/verify/beta351-share-head-align.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');

/** 剥 CSS/JS 块注释 + HTML 注释 + // 行注释（负向断言必须跑在剥注释文本上） */
const strip = s =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^\s*\/\/.*$/gm, '');
/** 取 <style scoped> 内容并剥注释 */
const styleOf = src => {
  const m = /<style scoped>([\s\S]*?)<\/style>/.exec(src);
  return m ? strip(m[1]) : '';
};
/** 精确匹配「独立成条」的规则，避免 .sp-head 命中 .sp-head h2 之类 */
const ownRule = (css, cls) => {
  const esc = cls.replace(/[-]/g, '\\-');
  const m = new RegExp('(?:^|\\n)[ \\t]*\\.' + esc + '[ \\t]*\\{([^}]*)\\}', 'm').exec(css);
  return m ? m[1] : '';
};
/** 抓 base.css 里以 .main 开头、块体含 scrollbar-gutter: stable 的选择器段 */
const gutterSelectors = base => {
  const m = /\.main[^{]*\{[^{}]*scrollbar-gutter:\s*stable[^{}]*\}/.exec(base);
  return m ? m[0].slice(0, m[0].indexOf('{')) : '';
};

const base = strip(read('src/styles/base.css'));
const themes = strip(read('src/styles/themes.css'));
const shareRaw = read('src/components/SharePanel.vue');
const shareCss = styleOf(shareRaw);
const drawer = ownRule(shareCss, 'sp-drawer');
const head = ownRule(shareCss, 'sp-head');
const body = ownRule(shareCss, 'sp-body');

/* ============ 1. 根因证据：gutter 清单与现状（这些是既有事实，应恒绿） ============ */
section('1. 根因证据：.sp-body 恒定内缩 8px，.sp-head 不内缩');
{
  ok(gutterSelectors(base).length > 0, '★ base.css 存在 scrollbar-gutter: stable 显式清单（断言前提）');
  ok(
    /\.sp-body\b/.test(gutterSelectors(base)),
    '★ .sp-body 在 gutter 清单里 → 内容盒恒定预留 8px 右侧槽位（本问题的根因）'
  );
  ok(!/\.sp-head\b/.test(gutterSelectors(base)), '★ .sp-head 不在 gutter 清单里 → 不预留槽位，右边界比卡片多伸 8px');
  ok(/--sp-pad\s*:\s*18px\s*;/.test(drawer), '★ .sp-drawer 定义 --sp-pad: 18px（头部/内容区共用水平内边距）');
  /* ★ CloseBook.401：本断言原先连**纵向**的 16px 一起钉死。抽屉重设计把内容区
   *   纵向收到 16px / 下 20px（更接近阅读节奏），横向 var(--sp-pad) 一字未动 ——
   *   「对齐」是**水平**几何问题，断言只该对水平下结论，否则任何纵向微调都会误报。 */
  ok(
    /padding:\s*[\d.]+px\s+var\(--sp-pad\)(\s+[\d.]+px)?\s*;/.test(body),
    '★ .sp-body 水平内边距仍是 var(--sp-pad)：本轮不动内容区横向（不删 gutter、不改 padding 去凑对齐）'
  );
  ok(
    /width:\s*420px/.test(drawer) && /max-width:\s*92vw/.test(drawer),
    '★ .sp-drawer 仍 420px / 92vw（反向：不靠收窄抽屉来「对齐」，同 Beta.348 用户选择）'
  );
}

/* ============ 2. 单一来源：--scrollbar-w = 滚动条实占宽度 = gutter 槽宽 ============ */
section('2. 滚动条槽宽抽成 --scrollbar-w 单一来源');
{
  const defined = [...themes.matchAll(/(--scrollbar-w)\s*:\s*(\d+)px\s*;/g)].map(m => m[2]);
  ok(defined.length === 1, `★ themes.css 的 :root 且仅一处定义 --scrollbar-w（实得 ${defined.length} 处）`);
  ok(
    !/--scrollbar-w\s*:/.test(base),
    '★ base.css 不重复定义 --scrollbar-w（token 定义层只在 themes.css，避免两处 8px 各自漂移）'
  );
  ok(defined[0] === '8', `★ --scrollbar-w 值为 8px（与 ::-webkit-scrollbar 实占宽度同源；实得 ${defined[0]}px）`);

  const sbRule = /::-webkit-scrollbar\s*\{([^}]*)\}/.exec(base)?.[1] || '';
  ok(
    /width:\s*var\(--scrollbar-w\)\s*;/.test(sbRule) && /height:\s*var\(--scrollbar-w\)\s*;/.test(sbRule),
    '★ ::-webkit-scrollbar 的 width/height 都引用 var(--scrollbar-w)，不再裸写 8px（改宽度只改一处）'
  );
  ok(
    !/width:\s*8px/.test(sbRule) && !/height:\s*8px/.test(sbRule),
    '★ ::-webkit-scrollbar 规则内不得残留 8px 字面量（否则变量改了滚动条宽度不变）'
  );
  // 单一来源的意义：组件补偿与滚动条定义引用同一个变量，不另写一份 8px。
  // 统计必须跑在剥注释文本上，否则注释里提到 var(--scrollbar-w) 会虚增计数造成假绿。
  const usedCount =
    (base.match(/var\(--scrollbar-w\)/g) || []).length + (shareCss.match(/var\(--scrollbar-w\)/g) || []).length;
  ok(usedCount >= 3, `★ --scrollbar-w 被 ≥3 处引用（滚动条 width/height + 组件补偿，实得 ${usedCount}）`);
}

/* ============ 3. 正解：.sp-head 右侧恰好补偿一个槽宽，左侧不动 ============ */
section('3. .sp-head 右边界补偿一个 gutter 槽宽');
{
  ok(
    /padding:\s*[\d.]+px\s+calc\(var\(--sp-pad\)\s*\+\s*var\(--scrollbar-w\)\)\s+[\d.]+px\s+var\(--sp-pad\)\s*;/.test(
      head
    ),
    '★ .sp-head 右侧 = calc(--sp-pad + --scrollbar-w)，左侧仍 --sp-pad（几何上 head 右 = W−pad−gutter = 卡片右）'
  );
  ok(
    !/padding:\s*[\d.]+px\s+var\(--sp-pad\)\s*;/.test(head),
    '★ 反向：.sp-head 不得再是左右都 var(--sp-pad)（那是本 bug 的现状，会差 8px）'
  );
  ok(!/padding-left\s*:\s*calc\(/.test(head), '★ 反向：左侧不得也补偿（左边界 gapLeft 本来就是 0，补了反而错开）');
  ok(
    !/margin-right\s*:\s*-/.test(head) && !/margin-left\s*:\s*-/.test(head),
    '★ 反向：不得用负 margin 硬拉对齐（会越过滚动条槽、破坏头部通栏边框）'
  );
  ok(
    (head.match(/var\(--scrollbar-w\)/g) || []).length === 1,
    '★ .sp-head 只补偿恰好一个槽宽（补偿 0 次不对齐、2 次过头）'
  );
}

/* ============ 4. 反向锁：不许用被证伪的歪招消除内缩 ============ */
section('4. 反向锁：禁用四种被证伪的「消除缩进」做法');
{
  ok(
    !/scrollbar-gutter\s*:\s*auto/.test(base) && !/scrollbar-gutter\s*:\s*unset/.test(base),
    '★ 不得把清单改成 auto/unset（会退回 Beta.164「滚动条出现/消失内容盒跳 8px」）'
  );
  ok(/\.sp-body\b/.test(gutterSelectors(base)), '★ .sp-body 必须仍在 gutter 清单里（不许靠删登记来「对齐」）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · 判据收窄：本条语义是「内容滚动区不得隐藏滚动条，
   * 否则丢失下方内容提示」。Beta.475 隐藏的是沉浸胶囊「工具栏横滚条」（按钮全可见、仅溢出约 5%，无内容可读提示），
   * 语义不同，用负向先行排除 .editor-bar::-webkit-scrollbar，避免全局正则误伤局部工具栏。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · 豁免回退为严格：
   * 用户改为「写作工具栏换行、取消横滚」，胶囊的横滚能力与隐藏滚动条规则一并删除（已无规则可豁免），
   * 本条恢复原意「任何 ::-webkit-scrollbar display:none 一律禁止」，不再保留豁免口子。 */
  const hiddenSbRules = [...base.matchAll(/[^{}]*::-webkit-scrollbar[^{]*\{[^}]*display\s*:\s*none[^}]*\}/g)].map(m => m[0].trim());
  ok(
    hiddenSbRules.length === 0,
    '★ 任何位置都不得 display:none 隐藏滚动条（base.css:97 实测证伪：丢失「下方还有内容」提示；Beta.477 豁免已回退）'
  );
  ok(!/overflow\s*:\s*overlay/.test(base), '★ 不得用 overflow:overlay（Chromium 124 已并入 auto，仍占 8px）');
  ok(
    !/\.sp-head\b/.test(gutterSelectors(base)),
    '★ 不得给 .sp-head 也加 gutter 来凑齐（清单语义是「会滚动的容器」，且标题栏不该出现滚动槽）'
  );
}

/* ============ 5. 举一反三：同类「固定 head + 带 gutter 滚动体」排查结论 ============ */
section('5. 举一反三排查：只有 SharePanel 有可见右边界对齐诉求');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · .fl-body 规则已收敛到 FloatShell.vue（两窗共用皮肤） */
  const floatRaw = read('src/components/FloatShell.vue');
  const floatCss = styleOf(floatRaw);
  const modalBody = ownRule(base, 'modal-body');
  const pvHead = ownRule(styleOf(read('src/pages/PostView.vue')), 'pv-head');
  const logView = read('src/components/LogView.vue');

  ok(
    /\.fl-body\b/.test(gutterSelectors(base)) && /padding:\s*8px\s+10px/.test(ownRule(floatCss, 'fl-body')),
    '（依据）FloatLog 的 .fl-body 同样在 gutter 清单里：已识别为同形态，未静默漏掉'
  );
  ok(
    /padding:\s*10px\s+0/.test(logView) && !/border(-right)?\s*:/.test(strip(logView)),
    '（依据）FloatLog 内容是无右边界/无卡片的纯日志文本 → 无可见「标题 vs 卡片右边界」参照物，本轮不动'
  );
  ok(
    /overflow-y:\s*auto/.test(modalBody) && !/padding-left|padding-right/.test(modalBody),
    '（依据）Beta.352 起 .modal-body 为 overflow-y:auto（弹窗长表单可滚），仍无左右内边距、不在 gutter 清单 → 与 Beta.351 的「列表 vs 卡片」对齐不是同形态'
  );
  ok(
    /padding-bottom:\s*12px/.test(pvHead) && !/padding-left|padding-right/.test(pvHead),
    '（依据）.pv-head 只有 padding-bottom，与 .pv-scroll 不共用水平 padding 基准 → 不是同形态'
  );
  ok(
    /:root\s*\{[^}]*--scrollbar-w\s*:/.test(themes),
    '★ --scrollbar-w 定义在 themes.css 的 :root（全项目唯一 token 定义层），后续任一组件要补偿可直接复用'
  );
}

/* ============ 6. 元断言：假绿断言已改写 + 新测试已注册 ============ */
section('6. 元断言：既有假绿断言改写与本测试注册');
{
  const beta348 = read('electron/verify/beta348-ui-polish.test.mjs');
  // ★ 必须跑在剥注释文本上：改写后的注释里也写着 --scrollbar-w / gutter，
  //   原文匹配会恒真（Beta.350 独立评审 Minor 4 的同类假绿：只查描述文字不锁断言体）。
  //   剥掉注释后仍出现，才是「ok() 断言体真的改了」，而不是「注释里提了一嘴」。
  const beta348Code = strip(beta348);
  ok(
    !/★ \.sp-head 与 \.sp-body 都引用 --sp-pad → × 与标题边界与下方卡片左右边缘对齐/.test(beta348Code),
    '★ Beta.348 第 223 行假绿断言（「都引用 --sp-pad 即对齐」）已被改写，不再锁着错误规格'
  );
  ok(
    /--scrollbar-w/.test(beta348Code) && /gutter/.test(beta348Code),
    '★ Beta.348 该节的 ok() 断言体已改为承认 gutter 补偿（剥注释后仍锁 --scrollbar-w 与 gutter，描述+断言体双锁）'
  );
  const runner = read('scripts/run-tests.mjs');
  ok(
    /beta351-share-head-align\.test\.mjs/.test(runner),
    '★ 本契约测试已注册进 scripts/run-tests.mjs（npm test 会执行它）'
  );
}

done();
