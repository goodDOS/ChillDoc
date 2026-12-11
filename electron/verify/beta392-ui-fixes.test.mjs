/**
 * Beta.392：三条用户反馈。
 *
 * 用户原话（一条消息里三条）：
 *   「文档标题旁的收藏星标移到右边，页内搜索的左边。导出按钮卡片没blur效果。
 *     更多、导出按钮点击会吞卡片，只能hover展开。」
 *
 * 【三条的根因各不相同，都不是「样式没调好」】
 *   ① 星标位置：Beta.386 把它放在标题右侧（`<h1>` 之后、`spacer` 之前）。
 *      当时对的，现在用户要它进右侧动作组，且**紧贴页内搜索左边**。
 *      位置换了，动作组内的先后顺序也变成契约 —— 光「在右半边」不算达成。
 *   ② 导出面板无 blur：`.share-popup` 的 background 写的是 `var(--surface)` 实底，
 *      而且是**全局样式块里唯一没进 themes.css 浮层档的弹层**。
 *      全站浮层（.dd-popup / .ctx-menu / .nav-pop / .plp-popup / .sk-popup）都在
 *      `html[data-glass='on']` 的浮层档里，只有它漏了 —— 所以开了毛玻璃也看不见效果。
 *   ③ 点击被吞：`useHoverPopup.onEnter()` **不等 130ms 延时就直接 clearTimeout(openTimer)**。
 *      真实指针点击必然是「先 mouseenter、再 mousedown/click」，mouseenter 把待执行的
 *      打开计时器清掉，130ms 后才到的那次点击就看到 `open === false` → 走 openByHover()，
 *      菜单是开了；可指针一直停在按钮上，再点一下才关。于是用户描述的「点了没用、
 *      只有 hover 能展开」其实是**点击把 hover 刚打开的面板又关掉**（落点 vs 抬手之间的
 *      130ms 差值决定看到哪一种）。根因是两套开合意图共用同一个 ref 却不分来源。
 *
 * 【这一场锁什么】
 *   ① 星标在页内搜索按钮之前，且两者相邻；动作组顺序逐项固定；
 *   ② `.share-popup` 进毛玻璃浮层档（元素自身透明 + ::before 垫层持滤镜），
 *      并进 wire 主题的实底回退组 —— 与 .plp-popup 同一套写法；
 *   ③ 「明确意图」（点击/键盘）打开后不被随后的指针移动关掉；
 *      且要**真跑 composable**验证时序，不能只 grep 关键字（那种假绿拦不住时序 bug）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

function stripComments(src) {
  return src.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}
function ruleBody(src, header) {
  const i = src.indexOf(header);
  if (i < 0) return '';
  const start = src.indexOf('{', i);
  if (start < 0) return '';
  let depth = 0;
  for (let j = start; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') {
      depth--;
      if (depth === 0) return src.slice(start + 1, j);
    }
  }
  return '';
}

const postView = read('src/pages/PostView.vue');
const pvTpl = (/<template>([\s\S]*?)<\/template>/.exec(postView) || ['', ''])[1];
const pvTplCode = stripComments(pvTpl);
const shareMenu = read('src/components/post/ShareMenu.vue');
const themes = read('src/styles/themes.css');

/* ══════════════════════════════════════════════════════════════
   ① 收藏星标：进右侧动作组，紧贴页内搜索左侧
   ══════════════════════════════════════════════════════════════ */
section('① 收藏星标移到页内搜索左边');

/* 取查看态页头那一段（.page-head …… 到闭合的 </div> 前一个 <div class="post-layout"），
   编辑态页头另有按钮组，不能混进来一起看顺序。 */
const viewHead = (() => {
  const i = pvTplCode.indexOf('class="page-head sticky-head"');
  if (i < 0) return '';
  const j = pvTplCode.indexOf('class="post-layout"', i);
  return pvTplCode.slice(i, j > 0 ? j : pvTplCode.length);
})();
ok(!!viewHead, '取到查看态页头片段（改版后仍能定位，说明 .page-head.sticky-head 结构没被拆）');

const iSpacer = viewHead.indexOf('class="spacer"');
const iFav = viewHead.indexOf('btn-fav');
const iFind = viewHead.indexOf('findOpen');
ok(iSpacer > 0 && iFav > iSpacer, '★ 星标在 .spacer 之后（右侧动作组里，不再跟在标题右边）');
ok(iFav > 0 && iFind > iFav, '★ 星标在页内搜索按钮之前（用户：星标移到页内搜索左边）');
/* 「紧贴」= 两者之间不再插别的控件。取星标按钮**自己的**结束标签位置到搜索按钮所在
   <button> 起点，中间只允许空白 —— 若夹进第三个控件，这段里就会出现新的 class=。
   ★ 三个位置都要用 indexOf 顺推（iFav < iFavBtnEnd < iFind），不能拿 iFind 去 lastIndexOf：
     搜索按钮的起始标签在 `@click="findOpen"` **之前**就已开始（class 属性在它前面），
     lastIndexOf('</button>', iFind) 找不到星标的结束标签，会退回到更早的位置。 */
const iFavBtnEnd = viewHead.indexOf('</button>', iFav);
const iFindBtnStart = viewHead.lastIndexOf('<button', iFind);
const between =
  iFavBtnEnd > iFav && iFindBtnStart > iFavBtnEnd
    ? viewHead.slice(iFavBtnEnd + '</button>'.length, iFindBtnStart)
    : '__slice_failed__';
/* ★ Beta.362 改写：用户新要求「时间提醒图标应当在收藏按钮右边」——
 *   星标不再是「紧贴页内搜索左侧」，中间合法地夹进了提醒按钮。
 *   但「动作组不许无理由塞控件、破坏性操作不许往前挤」这两条语义不变，故断言从
 *   「谁也进不来」改为「① 收藏与搜索互为先后 ② 中间只允许提醒按钮这一个控件
 *   ③ 它带闹钟图标 ④ 破坏性/主操作仍在末尾（由下面的 order 守）」。
 *   这不是把断言改松到能过，而是用户明确改了口径。 */
const midButtons = (between.match(/<button/g) || []).length;
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 判据载体换成 PhaseIcon：439 起闹钟自绘四态，模板里不再有 <Icon name="alarm"> */
ok(midButtons === 1 && /btn-remind/.test(between) && /<PhaseIcon\b/.test(between),
  '★ 收藏与页内搜索之间只允许提醒按钮一个控件，且用闹钟图标（PhaseIcon；Beta.362 新口径：提醒在收藏右边）');

/* ★ 面板是 Teleport 到 body 的浮层，祖先链上除了 #app / body / html 之外没有别的盒子。
 *   只要这条链上有人带 backdrop-filter / filter / opacity<1，它就成了 Backdrop Root，
 *   面板那条模糊**采样不到页面内容**（themes.css 里 P2 / .tabbar 两处已踩过）。
 *   这条断言把「#app 不带滤镜」钉住：将来若为了别的效果给它挂 blur，这里先报红。
 *   ★ 必须先剥注释：base.css 本文件里有大段讲 backdrop-filter 的说明文字，
 *     不剥就会把注释当成声明，得到与事实相反的结论（第一版就是这么误报的）。 */
const baseCode = stripComments(read('src/styles/base.css'));
/* 选择器前置部分不能写 `[^{}\n]`：首字符类排除了换行，与紧邻的 `(^|\n)` 互相打架，
 *   「}\n\n\n.app-shell」这种前面隔着空行的规则永远匹配不到（空行吃掉了唯一的换行）。
 *   写成 `[^\n{]?` 才对：允许空行，只要求不跨行、不含花括号。 */
const appShellRules = [...baseCode.matchAll(/(^|\n)([^\n{][^{}]*\.app-shell[^{}]*)\{([^}]*)\}/g)];
ok(appShellRules.length > 0, '.app-shell 有样式规则（浮动层的真实宿主盒子）');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.438 · 判据收窄：原正则把「.app-shell.immersive .editor-bar {...}」这类**后代**规则也算成 .app-shell 自身，438 给沉浸态工具栏加了 backdrop-filter，于是假红。Backdrop Root 只取决于宿主元素自己，故只看「选择器最后一段就是 .app-shell」（允许尾随的 .readonly / .immersive 等状态类）。 */
const appSelfRules = appShellRules.filter(([, , sel]) =>
  /(^|[\s>])?\.app-shell\b[^\s>]*(\.[\w-]+)*\s*$/.test(sel.trim())
);
const appFiltered = appSelfRules.filter(m => /backdrop-filter|(?<!-)filter:|opacity:\s*0?\.\d/.test(m[3]));
ok(appFiltered.length === 0, '★ .app-shell 自身不带 backdrop-filter / filter / 半透明 opacity（否则它是 Backdrop Root，Teleport 出去的浮层全部糊不到页面）');

/* 动作组顺序：星标 → 页内搜索 → 导出 → 版本 → 删除 → 编辑。
   顺序是契约不是巧合：星标紧贴搜索，删除与编辑始终在最后（破坏性/主操作靠右）。 */
/* ★ Beta.362：btn-remind 插进 btn-fav 与 findOpen 之间（用户：提醒在收藏右边）。 */
const order = ['btn-fav', 'btn-remind', 'findOpen', 'ShareMenu', 'showVersions', 'btn-danger', 'btn-primary'];
const idx = order.map(k => viewHead.indexOf(k));
ok(idx.every((v, i) => v > 0 && (i === 0 || v > idx[i - 1])), `★ 右侧动作组顺序固定：${order.join(' → ')}`);

/* 标题本身不再被星标打断：<h1> 到 .spacer 之间只剩草稿徽章这一类状态标签。 */
const headLeft = viewHead.slice(viewHead.indexOf('<h1'), iSpacer);
ok(!/btn-fav/.test(headLeft), '标题与 spacer 之间不再有星标（左侧只剩标题与状态徽章）');
ok(/badge/.test(headLeft) && /post\.status === 'draft'/.test(headLeft), '草稿徽章仍在标题侧（状态标签不跟着动作组走）');

/* 星标自身语义不变：改位置不该顺手改掉 aria-pressed / title 同源。 */
const favBtn = viewHead.slice(iFav - 120, iFav + 520);
ok(/aria-pressed/.test(favBtn) && /aria-label/.test(favBtn) && /:title=/.test(favBtn), '星标的 aria-pressed / aria-label / title 三者仍在');

/* ══════════════════════════════════════════════════════════════
   ② 导出面板补毛玻璃
   ══════════════════════════════════════════════════════════════ */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 整节重写：判据从「它的配方对不对」改为「它确实没有自己的配方」
section('② 导出面板（.share-popup）与「更多」浮层同档毛玻璃');

/* ★ CloseBook.440 重写（用户原话：「导出卡片应当使用更多浮窗同一样式」）★
 *
 * 【为什么整段换了判据，而不是继续调数值】
 *   392 / 430 / 435 / 437 四轮都在同一个坑里打转：把 .share-popup 当成一个**独立浮层**，
 *   于是它必然拥有「自己的一档」——22% 太透、72% 又和别的浮层不一样，
 *   每一轮都要为它单独辩论一次配方。用户看到的却是「这个卡片跟那个不一样」。
 *   根因不是数值，是**它不该有自己的一档**。
 *
 * 【现在的结构】导出面板挂 `.ctx-menu`（右键菜单 / 「更多」浮层 / 用户菜单的同一个类），
 *   于是它就是菜单档本身：底 / 描边 / 圆角 / 内距 / 项高 / 高亮 / 毛玻璃 / wire / 降级，
 *   全部由 ContextMenu.vue 与 themes.css 里 `.ctx-menu` 那一份给出。
 *   ⇒ 本段断言从「它的配方对不对」改为「它确实没有自己的配方」——
 *     后者才是不会随下次调色而失效的判据。
 */
const shareTplClass = (/class="([^"]*share-popup[^"]*)"/.exec(shareMenu) || ['', ''])[1];
ok(/\bctx-menu\b/.test(shareTplClass), '★ 导出面板同时挂 .ctx-menu（这就是「与更多浮层同一样式」的落地方式）');

/* 反向守卫：themes.css 里不得再出现任何 `.share-popup` 选择器。
   出现即意味着又给它开了一档 —— 无论配方抄得多一致，都是第二份来源。 */
const themesNoCmt = stripComments(themes);
const shareSel = [...themesNoCmt.matchAll(/([^{}]+)\{/g)]
  .map(m => m[1].replace(/\s+/g, ' ').trim())
  .filter(sel => /\.share-popup\b/.test(sel));
ok(shareSel.length === 0,
  `★ themes.css 里没有 .share-popup 的选择器（多出 ${shareSel.length} 处：${shareSel.join(' | ') || '无'}）—— 靠 .ctx-menu 继承，不另开档`);

/* A 档（22% + blur-float）必须真的收着 .ctx-menu，否则「挂类」只是挂了个空名。 */
const aTierBlock = (() => {
  const i = themesNoCmt.indexOf("html[data-glass='on'] .dd-popup");
  if (i < 0) return '';
  const end = themesNoCmt.indexOf('\n}', i);
  return end > i ? themesNoCmt.slice(i, end + 2) : '';
})();
ok(aTierBlock !== '', '取到浮层档 A 的选择器组（取不到时下面几条会假绿）');
ok(/\.ctx-menu/.test(aTierBlock), '★ 浮层档 A 的组里含 .ctx-menu（导出面板经它进档）');
ok(/var\(--glass-fill-float\)/.test(aTierBlock), 'A 档给半透明填充 --glass-fill-float（22%，与「更多」浮层同值）');
ok(/var\(--glass-blur-float\)/.test(aTierBlock), 'A 档给模糊 --glass-blur-float（10px，与「更多」浮层同值）');

/* wire：线框语汇靠实底。导出面板随 .ctx-menu 进同一组，不再单独登记。 */
const wireBlock = (() => {
  const i = themesNoCmt.indexOf("html[data-theme='wire'] .dd-popup");
  if (i < 0) return '';
  const end = themesNoCmt.indexOf('\n}', i);
  return end > i ? themesNoCmt.slice(i, end + 2) : '';
})();
ok(/\.ctx-menu/.test(wireBlock), '★ wire 实底组含 .ctx-menu（导出面板自动跟随，不再单独列一行）');
ok(/background:\s*var\(--surface\)/.test(wireBlock), 'wire 下走实底 --surface（线框主题不用半透明分层）');

/* 降级组：prefers-reduced-transparency 下回实底 —— .ctx-menu 在其中即够。 */
const dqIdx = themesNoCmt.indexOf('@media (prefers-reduced-transparency: reduce)');
ok(dqIdx > 0, '存在 prefers-reduced-transparency 降级组');
ok(dqIdx > 0 && /html\[data-glass='on'\] \.ctx-menu/.test(themesNoCmt.slice(dqIdx, dqIdx + 8000)),
  '★ 降级组里有 .ctx-menu（关掉透明度时面板回实底，不靠 .share-popup 单独登记）');

/* 非 scoped：面板 Teleport 到 body，scoped 属性不会过去。 */
ok((shareMenu.match(/<style>/g) || []).length === 1 && !/<style scoped>\s*\n\.ctx-menu/.test(shareMenu),
  '.ctx-menu .share-option 布局仍在非 scoped 块（Teleport 到 body 后 scoped 属性不生效）');

/* ★ 悬停能不能「从按钮滑进面板」取决于面板贴不贴按钮：
 *   面板与触发器之间若有 4px 以上空隙，指针穿过缝隙时两个 mouseleave 都到过了，
 *   CLOSE_GRACE(180ms) 内滑不过去就是「菜单一离开按钮就没了」。
 *   本组件自己算坐标（不走 computeFixedPosition），故这里直接锁两件事：
 *   ① 间距 4px（= 宽限能覆盖的距离），② 面板宽度与定位用的 200 常量同源。 */
ok(/const margin = 4;/.test(stripComments(shareMenu)), '★ 面板与按钮间距 4px（悬停滑入能跨过，超过就只能靠点击）');
ok(/const r = triggerRef\.value\.getBoundingClientRect\(\)/.test(shareMenu), '面板坐标取自触发按钮实测矩形（不吃滚动/缩放误差）');
ok(/let left = r\.right - 200;/.test(stripComments(shareMenu)) && /width: '200px'/.test(shareMenu),
  '定位用的 200 与写进样式的 width 是同一个值（右对齐才不会左飘）');

/* ══════════════════════════════════════════════════════════════
   ③ 点击不被 hover 吞掉 —— 真跑 composable 验时序
   ══════════════════════════════════════════════════════════════ */
section('③ 明确意图（点击）打开后，指针移动不应把它关掉');

/* 直接 import 真实的 useHoverPopup。它只依赖 vue 的 ref/onBeforeUnmount，
   在 Node 里没有组件实例时 onBeforeUnmount 会告警但不会抛 —— 可接受。 */
const { useHoverPopup } = await import('../../src/composables/useHoverPopup.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ★ 时序用例必须让「悬停」这条分支真的可走：Node 里没有全局 window（或它的
   matchMedia 判定为无悬停），useHoverPopup 的 hasHover() 会直接 return，
   hover 相关断言就变成「什么都没发生所以没报错」—— 那是假绿。
   这里显式声明一台有悬停能力的桌面设备，用例结束再还原。 */
const savedWindow = global.window;
Object.defineProperty(global, 'window', {
  value: { matchMedia: () => ({ matches: true }) },
  writable: true,
  configurable: true,
  enumerable: true
});

{
  /* 现场复原用户的操作序列（真实指针点击必然先 mouseenter）：
   *   mouseenter → （用户手快，130ms 内按下）click → 指针仍停在按钮上
   * 旧实现的结局：click 时 open 还是 false → openByHover() 打开；
   * 随后若指针微动/移开再回来，onEnter 又清计时器……但真正坏的是另一支：
   *   mouseenter 先清掉 openTimer，click 走 openByHover() 打开，
   *   紧接着 openTimer 已被清 → 无异常；
   * 而在「已打开后再次响应 hover」这一支里，onEnter 会把「用户点开的面板」当成
   *   「悬停想打开」再走一遍延时 —— 面板刚点开就被 follow-up 的 leave 关掉。
   * 故这里锁定的是**可观察的行为约定**，而不是某一行写法：
   *   ① 点开后，指针离开再回来（hover 的 enter/leave）不得造成额外开合；
   *   ② 点开后立刻 mouseleave，必须仍有一段宽限（CLOSE_GRACE）才关。 */
  const p = useHoverPopup({ onOpen: () => {}, onClose: () => {} });
  p.openNow();
  const openedByClick = p.open.value;
  p.onEnter(); // 指针仍停在按钮上：mouseenter 可能因重绘再次派发
  await sleep(200); // 越过 OPEN_DELAY
  ok(openedByClick && p.open.value, '★ 点击打开后，随后的 mouseenter 不得把它关掉（用户说的「点了被吞」）');
  p.close();
  ok(!p.open.value, 'close() 仍能正常收起（修开合不能把关闭弄坏）');
}

{
  /* 「点开 → 指针移开」：明确意图打开后，**指针离开不排收起**（Beta.392 起）。
   * 这一条是本轮的核心行为变更，与上面的「200ms 后仍开着」互为印证：
   *   旧实现：点开 → 指针移开 → 180ms 后面板消失（用户看到的就是「被吞」）。
   *   新实现：点开 = 明确意图，只有 close()（Esc / 选中 / 点外面）能关。
   *
   * ★ 为什么要连 lastCloseReason 一起断言，而不是只看 open 是否还 true：
   *   造一条「点开 → 指针必然先进过触发器」的用例会把 close 排在最前，
   *   于是即便判据被删掉，open 也已经是 false、看不出差别。让关闭原因留痕，
   *   才能把「有没有排收起」这件事本身变成可断言的事实（活性变异靠它拦）。 */
  const p = useHoverPopup({});
  p.openNow();
  p.onEnter();
  p.onPanelEnter();
  p.onPanelLeave();
  await sleep(300);
  ok(p.open.value, '★ 点开的面板：指针擦出面板边缘后仍保持打开（旧实现会在这里被收起）');
  ok(p.lastCloseReason !== 'panel-leave' && p.lastCloseReason !== 'trigger-leave',
    '★ 点开的面板：指针离开**根本没有排过**收起（不是「排了但没来得及关」）');
  p.close();
  ok(!p.open.value && p.lastCloseReason === 'manual', 'Esc / 选中一项 / 点面板外仍能真的关掉（关闭原因=manual）');
}

{
  /* 反向：**悬停开的**面板必须保持原有手感（指针离开就收起，先给宽限）。
   * 否则修「点开被吞」会把「移开自动收」一起弄坏 —— 这类连带回归最容易被漏。 */
  const p = useHoverPopup({});
  p.onEnter();
  /* 等够 OPEN_DELAY(130ms) 再断言，但不要卡得太死：机器忙时 200ms 的定时器可能
     更晚才醒，读早了会把「已打开」误判成「没打开」。给到 400ms 留足余量。 */
  await sleep(400);
  const openedByHover = p.open.value;
  p.onLeave();
  /* 宽限期是 180ms。这里必须落在它**之内**才能证明「不是立刻关」：
     读太早（0ms）没意义，读太晚（>180ms）会读到已关。
     取 90ms —— 正好在窗口中央，机器抖动 ±80ms 都不会翻车（先前取 60ms 偶发误红）。 */
  await sleep(90);
  const stillWithinGrace = p.open.value;
  await sleep(260);
  ok(openedByHover, '悬停 130ms 后自动打开（原有行为）');
  ok(stillWithinGrace, '指针刚离开时仍在宽限期内（不立刻关，指针才能滑进面板）');
  ok(!p.open.value, '★ 悬停打开的面板：越过宽限后自动收起（原有手感不能被修坏）');
  /* 由指针离开这条路径收起即可 —— 具体是 'trigger-leave' 还是 'pointer'
     取决于 close 是经 onLeave 还是 scheduleClose 默认值进来的，两者都算对。
     这里不该锁死某一个字面量：字面量是实现细节，行为（指针关的、不是程序关的）才是契约。 */
  ok(
    p.lastCloseReason === 'trigger-leave' || p.lastCloseReason === 'pointer',
    `它是由「指针离开」这条路径收起的（实际 "${p.lastCloseReason}"），不是被程序/其它原因关掉`
  );
}

{
  /* 触摸设备（无 hover）：hover 回调必须完全不动 open，
   * 否则第一下 tap 被「悬停打开」吃掉，用户第二下才轮到 click（老问题，别回退）。 */
  const outerWindow = global.window;
  global.window = { matchMedia: () => ({ matches: false }) };
  let openedByHoverOnTouch;
  let stillOpen;
  try {
    const p = useHoverPopup({});
    p.onEnter();
    await sleep(200);
    openedByHoverOnTouch = p.open.value;
    p.openNow();
    p.onLeave();
    await sleep(300);
    stillOpen = p.open.value;
  } finally {
    /* 用 delete 回到「没有全局 window」的原状（Node 环境下本来就没有），
       而不是赋 undefined —— 赋 undefined 会让 `typeof window` 变成 'undefined' 之外的值，
       后续用例里其他库的判断会走岔。 */
    global.window = outerWindow;
  }
  ok(!openedByHoverOnTouch, '★ 粗指针设备上悬停不打开面板（否则第一次 tap 被吃掉）');
  ok(stillOpen, '★ 粗指针设备上点击打开后，mouseleave 不会立即收起（同样要能停住看菜单）');
}

/* 还原成用例开始前的状态：本文件是 Node 脚本，不该给后续文件留下假的 window。 */
if (savedWindow === undefined) delete global.window;
else global.window = savedWindow;

done();
