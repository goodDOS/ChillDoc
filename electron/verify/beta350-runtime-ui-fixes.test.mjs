/**
 * Beta.350 四项运行时 / UI 修复契约（先红后绿，需经变异验证 + 独立只读评审）
 *
 * 用户四项问题（第 1 项带运行时堆栈，第 2/3 项用户说「依旧」，按 debug-fix 规矩回根因重查）：
 *
 *  ① 全局搜索窗口打开失败：
 *     `popup.setWindowOpenHandler is not a function`（window.js:560）。
 *     setWindowOpenHandler 是 webContents 的方法，不是 BrowserWindow 实例的。
 *     主窗口 window.js:433 写法正确（wc.setWindowOpenHandler），独立搜索窗引错了对象。
 *     ★ 既有 beta348-search-window-appearance.test.mjs:145 只 grep `/setWindowOpenHandler/`
 *       字符串，错误写法照样能过 —— 必须收紧为「挂在 webContents 上」+ 反向锁。
 *
 *  ② 输入框边框线依旧没与底色边对齐（用户澄清：**只有毛玻璃主题才有，对齐非毛玻璃**）：
 *     真根因不是 border 盒模型（那样所有主题都会错），而是 themes.css 把
 *     .input/.select/textarea.input 留在 `html[data-glass='on']` 玻璃组里，
 *     改成半透明 --glass-fill-2 + backdrop-filter。半透明底色透出背后流光，
 *     不透明的 1px border 仍是实线，圆角处两者错开 —— 就是截图那圈「层叠弧线」。
 *     该文件 1473 行自己写着「控件类（需要精确点击 + 有文字）不做玻璃」，
 *     按钮已在 Beta.346 摘出，输入框漏了（举一反三没做干净）。
 *     带 #app 层叠上下文的复现：非毛玻璃内部 (255,255,255)、毛玻璃现状 (241,246,249)、
 *     摘出玻璃组后 (255,255,255) —— 与非毛玻璃逐像素一致。
 *
 *  ③ 共享抽屉关闭按钮无法点击：
 *     Beta.348 把 × 换到左上角（row-reverse），抽屉 height:100% 贴视口顶，
 *     × 落在 44px 标题栏 -webkit-app-region: drag 区，Electron 吞掉点击。
 *     WindowControls.vue / .gate-card-wrap 都显式挂了 no-drag，三类遮罩全没有。
 *     Modal 的 × 在弹窗中部不在 drag 区，故只有抽屉中招。
 *     正解：共用 Mask.vue 的 .mask 基类挂 no-drag，一处覆盖三类（举一反三）。
 *
 *  ④ 虚焦浮窗改为双击空白处方可关闭（用户选「三类虚焦遮罩全覆盖」）：
 *     Beta.348 统一禁掉点空白关闭；本轮改成**双击**空白才关，单击仍禁。
 *     Mask.vue 遮罩本体 + 看图器 .iv-stage 各挂 @dblclick.self="requestClose"，
 *     .self 天然排除图片/内容；右上 × 与 Esc 保留，退场时序不变。
 *     ★ 既有 table-scroll-mask-dismiss.test.mjs 锁的是「禁止任何 .self 点击」，
 *       需如实改写为「禁单击 / 正向要求双击」，不能只删断言让它变绿。
 *
 * 【断言活性】
 *   · 负向断言一律跑在剥注释文本上（文件头注释会写旧写法，不剥会恒真/恒假）；
 *   · CSS 只认独立成条的规则（ownRule），避免 .input 命中 .input:focus 之类；
 *   · 玻璃规则检查扫「所有 html[data-glass=on] 规则的选择器段」，玻璃组与
 *     prefers-reduced-transparency 降级组一并覆盖，只改一处仍会报红；
 *   · 既有测试的改写用「元断言」锁住，防止实现改了、旧断言还锁着旧规格。
 *
 * 运行：node electron/verify/beta350-runtime-ui-fixes.test.mjs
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
/** 取 <template> 内容（贪婪，嵌套 <template v-if> 不截断），并剥注释 */
const tpl = src => {
  const m = /<template>([\s\S]*)<\/template>/.exec(src);
  return m ? strip(m[1]) : '';
};
/** 取 <script setup> 内容并剥注释 */
const scriptOf = src => {
  const m = /<script setup>([\s\S]*?)<\/script>/.exec(src);
  return m ? strip(m[1]) : '';
};
/** 取 <style scoped> 内容并剥注释 */
const styleOf = src => {
  const m = /<style[^>]*>([\s\S]*?)<\/style>/.exec(src);
  return m ? strip(m[1]) : '';
};
/** 只认「独立成条」的规则：行首空白 + .cls + 可选空白 + {，不匹配 .cls-xxx / 前缀选择器 */
const ownRule = (css, cls) => {
  const esc = cls.replace(/[-]/g, '\\-');
  const m = new RegExp('(?:^|\\n)[ \\t]*\\.' + esc + '[ \\t]*\\{([^}]*)\\}', 'm').exec(css);
  return m ? m[1] : '';
};

const winJs = strip(read('electron/window.js'));
const themes = strip(read('src/styles/themes.css'));
const baseCss = strip(read('src/styles/base.css'));
const maskSrc = read('src/components/Mask.vue');
const maskTpl = tpl(maskSrc);
const maskScoped = styleOf(maskSrc);
const maskScript = scriptOf(maskSrc);
const lightboxTpl = tpl(read('src/components/post/ImageLightbox.vue'));
const modalTpl = tpl(read('src/components/Modal.vue'));
const shareTpl = tpl(read('src/components/SharePanel.vue'));

/* ============ 1. 搜索窗 setWindowOpenHandler 挂在 webContents 上 ============ */
section('1. 独立搜索窗的 window.open 防护挂对对象（Beta.350 #①）');
{
  ok(
    /\bpopup\.webContents\.setWindowOpenHandler\s*\(/.test(winJs),
    '★ 搜索窗调用 popup.webContents.setWindowOpenHandler（方法属于 webContents，不属于 BrowserWindow）'
  );
  ok(
    !/\bpopup\.setWindowOpenHandler\s*\(/.test(winJs),
    '★ 不再有挂在 BrowserWindow 实例上的 popup.setWindowOpenHandler（这是报错堆栈的直接根因）'
  );
  ok(
    /\bwc\.setWindowOpenHandler\s*\(/.test(winJs),
    '主窗口同源写法 wc.setWindowOpenHandler 仍在（两处防护对齐，不被本机修复误删）'
  );
  // 元断言：既有弱断言必须收紧，否则错误写法照样过
  const searchTest = strip(read('electron/verify/beta348-search-window-appearance.test.mjs'));
  ok(
    /popup\\?\.webContents\\?\.setWindowOpenHandler/.test(searchTest),
    '★ Beta.350：既有搜索窗外观测试已收紧为匹配 popup.webContents.setWindowOpenHandler（不再只 grep 裸字符串）'
  );
  ok(
    /不得再把 handler 挂在 BrowserWindow/.test(searchTest) && searchTest.includes('!/\\bpopup\\.setWindowOpenHandler'),
    '★ Beta.350：既有测试新增了「不得挂在 BrowserWindow 实例」的反向锁（描述 + 断言体双锁）'
  );
}

/* ============ 2. 毛玻璃下输入框对齐非毛玻璃（Beta.350 #②） ============ */
section('2. 毛玻璃输入框回到非毛玻璃实色白 + 单层 border（Beta.350 #②）');
{
  // 扫所有 html[data-glass=on] 规则的选择器段：玻璃组 + 降级组一并覆盖
  const glassSelectors = [...themes.matchAll(/html\[data-glass='on'\][^{]*\{/g)].map(m => m[0]);
  const inputRefs = glassSelectors.filter(s => /\.(?:input|select)\b|textarea\.input\b/.test(s));
  ok(
    inputRefs.length === 0,
    `★ themes.css 里不再有任何 html[data-glass=on] 规则命中 .input/.select/textarea.input（实得 ${inputRefs.length} 条）`
  );

  // base.css 单一来源：输入框仍是实色白 + 单层 1px border，不带任何模糊/双层描边
  // （Beta.352：.select 死样式已从该组选择器删除，原生下拉清零，只剩 .input / textarea.input）
  const inputBase = /(?:^|\n)\.input,\s*textarea\.input\s*\{([^}]*)\}/m.exec(baseCss)?.[1] || '';
  ok(/background:\s*var\(--surface\)/.test(inputBase), '★ .input 单一来源仍是实色 var(--surface)（非半透明玻璃填充）');
  ok(
    /border:\s*1px solid var\(--border\)/.test(inputBase),
    '★ .input 仍是单层 1px border（边框线与底色边同盒，天然对齐）'
  );
  ok(!/backdrop-filter/.test(inputBase), '★ .input 不挂 backdrop-filter（避免半透明底与实线 border 在圆角处错开）');
  // outline: none 是「主动关掉原生焦点环」，不是第二层描边。
  // 先把所有 outline:none 剔除，再查残留的实心 outline / box-shadow ——
  // 不用 /outline\s*:\s*(?!none)/，因为 \s* 可零宽回溯，负向前瞻会在「冒号后、空格前」
  // 钻空子把 outline: none 误判成描边（Beta.350 RED 阶段踩过）。
  const inputBaseNoReset = inputBase.replace(/outline\s*:\s*none\s*;?/g, '');
  ok(
    !/box-shadow|outline\s*:/.test(inputBaseNoReset),
    '★ .input 不叠第二层描边（Beta.348 #513 同类问题举一反三；outline:none 属主动关焦点环，不计）'
  );

  // 反向：不许用高特指度覆盖去「压」玻璃，那样 cs16 的 --input-bg 会被误伤
  ok(
    !/html\[data-glass='on'\][^{]*\.input[^{]*\{[^}]*background/.test(themes),
    '★ 不新增针对 .input 的 glass 覆盖规则（正解是摘出玻璃组，不是叠一层更高特指度的补丁）'
  );

  // 元断言：既有 mustGlass 清单必须如实改写（不能留着 input/select 锁旧规格）
  const themeTest = strip(read('electron/verify/theme-transition.test.mjs'));
  const mustArr = /const mustGlass\s*=\s*\[([\s\S]*?)\];/.exec(themeTest)?.[1] || '';
  ok(
    mustArr.length > 0 && !/['"]input['"]|['"]select['"]/.test(mustArr),
    '★ Beta.350：theme-transition 的 mustGlass 清单已移除 input/select（改写为锁「控件类不做玻璃」新规格）'
  );
  ok(
    /input.*不做玻璃|输入框.*不做玻璃|控件类/.test(themeTest),
    '★ Beta.350：theme-transition 新增了「输入框不做玻璃」的正向/反向断言，不是只删断言了事'
  );
  // 举一反三：第 6 节还有第二份 mustGlassInSec6 清单（glassed.has 判定），
  // 同样必须移除 input/select —— 否则摘出玻璃组后既有测试会红，属活性盲点。
  const sec6Arr = /const mustGlassInSec6\s*=\s*\[([\s\S]*?)\];/.exec(themeTest)?.[1] || '';
  ok(
    sec6Arr.length > 0 && !/['"]input['"]|['"]select['"]/.test(sec6Arr),
    '★ Beta.350：theme-transition 的 mustGlassInSec6 也同步移除 input/select（两份清单一并收敛）'
  );
}

/* ============ 3. 虚焦遮罩 no-drag：一处覆盖三类（Beta.350 #③） ============ */
section('3. 共享抽屉 × 不再被标题栏 drag 区吞点击（Beta.350 #③）');
{
  const maskRule = ownRule(maskScoped, 'mask');
  ok(maskRule.length > 0, '能取到 Mask.vue 里独立成条的 .mask 规则');
  ok(
    /-webkit-app-region:\s*no-drag/.test(maskRule),
    '★ .mask 基类挂 -webkit-app-region: no-drag（三类虚焦遮罩共用的唯一豁免点）'
  );
  ok(
    /position:\s*fixed/.test(maskRule) && /inset:\s*0/.test(maskRule),
    '★ .mask 仍铺满视口（no-drag 覆盖整个遮罩，抽屉贴顶的 × 才落进豁免范围）'
  );
  // 单一来源：三类遮罩各自不得再写 no-drag（否则又散成三份）。
  // 查 template + scoped style 共 6 段 —— 只查模板会漏 <style> 里的 app-region: drag。
  const modalScoped = styleOf(read('src/components/Modal.vue'));
  const shareScoped = styleOf(read('src/components/SharePanel.vue'));
  const lightboxScoped = styleOf(read('src/components/post/ImageLightbox.vue'));
  const dup = [modalTpl, shareTpl, lightboxTpl, modalScoped, shareScoped, lightboxScoped].filter(s =>
    /app-region/.test(s)
  );
  ok(dup.length === 0, '★ 三类虚焦浮层的 template 与 style 均不重复声明 app-region（豁免只在 Mask.vue 一处）');
  // 正向：三类遮罩仍都复用 Mask，× 仍调 requestClose
  ok(
    /<Mask\b/.test(modalTpl) && /<Mask\b/.test(shareTpl) && /<Mask\b/.test(lightboxTpl),
    '★ 三类虚焦浮层仍全部复用 Mask.vue'
  );
  ok(
    /@click="requestClose"/.test(shareTpl),
    '★ 共享抽屉 × 仍 @click="requestClose"（按钮本身没坏，是被 drag 区吞了事件）'
  );
}

/* ============ 4. 双击空白关闭：禁单击、正向要求双击（Beta.350 #④） ============ */
section('4. 虚焦浮窗双击空白才关闭（Beta.350 #④）');
{
  const selfClick = s => /@(?:click|mousedown)\.self\s*=/.test(s);

  ok(
    /@dblclick\.self="requestClose"/.test(maskTpl),
    '★ Mask.vue 遮罩本体挂 @dblclick.self="requestClose"（双击空白才关，.self 排除内容区）'
  );
  ok(!selfClick(maskTpl), '★ Mask.vue 仍禁止 @click.self / @mousedown.self（单击空白不关闭）');

  const stageTag = /<div class="iv-stage"([^>]*)>/.exec(lightboxTpl)?.[1] || '';
  ok(
    /@dblclick\.self="requestClose"/.test(stageTag),
    '★ 看图器 .iv-stage 舞台空白也挂 @dblclick.self（.iv-wrap 铺满遮罩，遮罩本体点不到）'
  );
  // .iv-wrap 有 padding:16px / gap:10px，这些缝隙既不属于 .iv-stage、也不属于被
  // 铺满遮住的 .mask —— 不补这一处会留下「双击空白无响应」的盲区（独立评审 Minor 2）。
  const wrapTag = /<div class="iv-wrap"([^>]*)>/.exec(lightboxTpl)?.[1] || '';
  ok(
    /@dblclick\.self="requestClose"/.test(wrapTag),
    '★ 看图器 .iv-wrap 的 padding / gap 缝隙也支持双击空白关闭（补齐三类全覆盖盲区）'
  );
  ok(!selfClick(lightboxTpl), '★ 看图器仍禁止单击 .self 关闭');
  ok(!selfClick(modalTpl) && !selfClick(shareTpl), '★ Modal / SharePanel 模板也不把单击关闭搬进去（同类排查）');

  // 保留既有明确关闭入口与退场时序
  ok(/@click\.stop="requestClose"/.test(lightboxTpl), '★ 看图器右上 × 仍调 requestClose');
  ok(/@click="requestClose"/.test(modalTpl), '★ Modal 头部 × 仍调 requestClose');
  ok(/@click="requestClose"/.test(shareTpl), '★ 共享抽屉关闭按钮仍调 requestClose');
  ok(/e\.key === 'Escape'/.test(scriptOf(read('src/components/post/ImageLightbox.vue'))), '★ Esc 关闭路径仍保留');
  ok(
    /function finish\s*\(/.test(maskScript) &&
      /emit\('close'\)/.test(maskScript) &&
      /leaving\.value\s*=\s*true/.test(maskScript),
    '★ requestClose 退场时序不变（先播动画、emit close，非注释恒真）'
  );
  ok(/defineExpose\(\{\s*requestClose\s*\}\)/.test(maskScript), '★ Mask 仍 defineExpose requestClose');

  // 元断言：既有 table-scroll-mask-dismiss 测试如实改写为「禁单击 + 要求双击」
  const dismissTest = strip(read('electron/verify/table-scroll-mask-dismiss.test.mjs'));
  ok(
    /@dblclick\\\.self/.test(dismissTest),
    '★ Beta.350：既有遮罩测试新增了 @dblclick.self 正向断言（不是只删掉「禁止 .self」了事）'
  );
  ok(
    /selfBind/.test(dismissTest) && /@\(\?:click\|mousedown\)\\\.self/.test(dismissTest),
    '★ Beta.350：既有测试仍保留「禁止单击 .self」的反向锁（双击与单击两条边界都锁）'
  );
}

/* ============ 5. 新契约已注册进测试编排 ============ */
section('5. 测试注册');
{
  const runner = strip(read('scripts/run-tests.mjs'));
  ok(
    /beta350-runtime-ui-fixes\.test\.mjs/.test(runner),
    '★ 新契约测试已注册进 scripts/run-tests.mjs（npm test 会执行它）'
  );
}

done();
