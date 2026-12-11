/**
 * Beta.348 第十四节两项 UI 契约（先红后绿，经变异验证 + 独立只读评审补强）
 *
 *  ① 浮层「皮肤卡」选中态：去掉双层高光描边，让线框与白色填充背景对齐（#513）。
 *     旧写法 `.theme-card.on { outline: 2px solid var(--accent); outline-offset: -1px }`
 *     在 1.5px border 内侧再画一圈内缩 2px 描边 —— 两线之间露出卡片白色填充，
 *     放大截图看是「外一条线 + 白缝 + 内一条线」，用户点名的「高光」就是这个
 *     「inset 描边没与填充色背景对齐」。改为单层：同一盒的 border 变色 + 加粗，
 *     不产生第二层线、不夹白缝、不改变内容区尺寸。
 *
 *     ★ 评审 Major 1 补强：wire 主题下 `--border` 与 `--accent` 同为 #111111，
 *     仅靠 `border-color: var(--accent)` 会与未选中卡一模一样 —— 8 张卡边框全同，
 *     选中态退化到只剩「当前」角标。故选中态必须另有一条**不靠色差**的线索：
 *     加粗单线条（border-width 1.5→2.5px），并补偿 padding 12→11px 保持内容区零位移。
 *     加粗仍是「同一盒的单条线」，天然与填充对齐，不引入白缝。
 *
 *  ② tips 小卡片 5 秒后自动消失（#515）。全站悬停提示 .app-tip 原来只在
 *     mouseout / focusout / 滚动 / Esc 时收起 —— 鼠标停着不动就一直挂着。
 *     新增 HIDE_DELAY=5000：show() 起表、hide() 清表，与 SHOW_DELAY 分开两个变量，
 *     互不取消；重新悬停重新计时。用可控时钟真跑时序，不只 grep「5000」字样。
 *
 * 【断言活性】① 负向断言一律在剥注释的 <style> 段上做（注释里会解释旧写法，
 *   不剥会恒真）；② 行为段用打桩 window/document + 假时钟驱动真实 show/hide。
 *
 * ★ 评审 Major 2 / Major 3 补强（本轮第二轮 RED）：
 *   · 重新悬停改到**首轮 5 秒表未到期时**，专门验证「上一轮 5 秒不会提前收掉新一轮」；
 *     旧版把重新悬停排在首轮自然到期之后，恰好漏掉这个场景。
 *   · fakeClearTimeout 记录被 clear 的 id，直接断言 hide() 真的调用了 clearTimeout，
 *     不再靠「表里自然没有」这种恒真判据（旧版 advance 先 delete 再回调）。
 *   · makeEl 的 closest 改为**真实 DOM 语义**：title 被 stripTitle 摘掉后返回 null。
 *     旧桩恒返回 el，掩盖了「显示态 mouseout 静默 return、提示挂满 5 秒才消失」
 *     这个既有缺陷（评审 Major 3）。
 *   · rAF 桩改为可手动触发的队列，覆盖 place()/pos 链路，并验证「新一轮 show 后
 *     旧帧不得用旧 el 写 pos」（评审 Minor）。
 *
 * 运行：node electron/verify/beta348-tip-autohide-card-align.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');

/** 剥 CSS/JS 块注释与 HTML 注释；负向断言必须跑在剥注释文本上 */
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');
/** 再剥 // 行注释（仅用于 JS 源码，避免注释里的旧写法把负向断言骗绿） */
const stripJs = s => strip(s).replace(/^\s*\/\/.*$/gm, '');
/** 取 <template> 内容（贪婪，嵌套 <template v-if> 不截断） */
const tpl = src => {
  const m = /<template>([\s\S]*)<\/template>/.exec(src);
  return m ? strip(m[1]) : '';
};
/** 取 <style> 内容（本组件只有一个 scoped style） */
const styleOf = src => {
  const m = /<style[^>]*>([\s\S]*?)<\/style>/.exec(src);
  return m ? strip(m[1]) : '';
};
/** 取某选择器的规则体（简单块，无嵌套；本测试的两个选择器都不含嵌套规则） */
const cssBlock = (css, selector) => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`(?:^|\\})\\s*${esc}\\s*\\{([^}]*)\\}`, 'm').exec(css);
  return m ? m[1] : null;
};

const themeSrc = read('src/components/settings/ThemeSection.vue');
const themeCss = styleOf(themeSrc);
const themeTpl = tpl(themeSrc);
const onBlock = cssBlock(themeCss, '.theme-card.on');
const baseBlock = cssBlock(themeCss, '.theme-card');
const themesCss = strip(read('src/styles/themes.css'));

/* ============ 1. 选中描边：单层、与填充背景对齐、wire 下仍可辨 ============ */
section('1. 皮肤卡选中描边单层对齐（去除双层高光 + wire 可辨）');

ok(!!onBlock, '存在 .theme-card.on 选中态规则');
ok(!!baseBlock && /border\s*:/.test(baseBlock), '★ 基础 .theme-card 仍用 border 描边（与填充同盒，天然对齐）');
ok(!!onBlock && !/\boutline\s*:/.test(onBlock), '★ .theme-card.on 不再叠加 outline 第二层描边（否则两线之间露白缝＝高光）');
ok(!!onBlock && !/outline-offset\s*:\s*-/.test(onBlock), '★ .theme-card.on 不再有内缩 outline-offset: -1px（inset 描边没与填充色背景对齐的根因）');
ok(!!onBlock && /border-color\s*:\s*var\(--accent\)/.test(onBlock), '★ 选中态保留 border-color: var(--accent) 作为单层对齐线索（不是把选中态整个删掉）');
ok(!!onBlock && !/inset/.test(onBlock), '★ 选中态不含 inset 阴影/描边（inset 才会与填充背景错位露白缝）');
ok(/badge\s+acc/.test(themeTpl) && /settings\.currentTag/.test(themeTpl), '★ 模板仍渲染「当前」角标（去掉双层描边后选中态仍有可见 + 读屏线索）');
ok(!/outline-offset\s*:\s*-/.test(themeCss), '★ 举一反三：本组件 <style> 内不再有任何负 outline-offset（内缩描边全清）');

/* --- 评审 Major 1：wire 下 --border == --accent，仅靠变色会退化 --- */
const wireBlock = /\[data-theme=['"]wire['"]\]\s*\{([^}]*)\}/.exec(themesCss);
const wireBorder = (wireBlock && /--border:\s*([^;]+);/.exec(wireBlock[1]) || [])[1];
const wireAccent = (wireBlock && /--accent:\s*([^;]+);/.exec(wireBlock[1]) || [])[1];
ok(!!wireBorder && !!wireAccent, '★ 能从 themes.css 读出 wire 的 --border / --accent（把约束显式化，不靠记忆）');
const wireSame = !!wireBorder && !!wireAccent && wireBorder.trim() === wireAccent.trim();
ok(!wireSame || (!!onBlock && /border-width\s*:/.test(onBlock)),
  '★ wire 的 --border/--accent 同色时，选中态必须另有非颜色线索（加粗单线条），否则 8 张卡边框全同、选中态退化到只剩角标');
ok(!!onBlock && /border-width\s*:\s*2\.5px/.test(onBlock),
  '★ 选中态用「加粗单线条」表达（border-width 1.5→2.5px），不依赖 accent 与 border 的色差');
ok(!!onBlock && /padding\s*:\s*11px/.test(onBlock),
  '★ border 加粗 1px 后补偿 padding 12→11px：box-sizing:border-box 下内容区零位移，选中时文字不跳');

/* ============ 2. tips 5 秒自动消失：静态契约 + 真行为（可控时钟） ============ */
section('2. tips 悬停提示 5 秒后自动消失（行为）');

const ttSrc = stripJs(read('src/composables/useTooltip.js'));
const hideBody = ttSrc.slice(ttSrc.indexOf('function hide()'), ttSrc.indexOf('function show(el)'));
const showBody = ttSrc.slice(ttSrc.indexOf('function show(el)'), ttSrc.indexOf('function onOver'));
const outBody = ttSrc.slice(ttSrc.indexOf('function onOut'), ttSrc.indexOf('function onFocusIn'));

/* --- 静态契约：常量、独立变量、起表/清表落点、原有收起路径不变 --- */
ok(/const\s+HIDE_DELAY\s*=\s*5000\b/.test(ttSrc), '★ 定义 HIDE_DELAY = 5000（用户明确要 5 秒）');
ok(/const\s+SHOW_DELAY\s*=\s*380\b/.test(ttSrc), '★ SHOW_DELAY 仍 380ms（悬停体验不因本需求改动）');
ok(/let\s+showTimer\b/.test(ttSrc) && /let\s+hideTimer\b/.test(ttSrc), '★ showTimer 与 hideTimer 是两个独立变量（复用同一个会互相取消：380ms 显示表会清掉 5 秒隐藏表）');
ok(/hideTimer\s*=\s*window\.setTimeout/.test(showBody), '★ show() 里给 hideTimer 起表（不是只声明不用）');
ok(/setTimeout\(\(\)\s*=>\s*hide\(\)\s*,\s*HIDE_DELAY\)/.test(showBody), '★ 自动隐藏表到点调用 hide()（走同一条退场路径 + 归还 title + 清表）');
ok(!/clearTimeout\(hideTimer\)/.test(showBody),
  '★ show() 内不再有冗余 clearTimeout(hideTimer)：入 show 前必经 hide()，清表口径只留一处，静态断言才不恒绿');
ok(/clearTimeout\(hideTimer\)/.test(hideBody), '★ hide() 里清掉 hideTimer（移开/滚动/Esc/重新悬停都不得残留旧表）');
ok(/hideTimer\s*=\s*0/.test(hideBody), '★ hide() 里把 hideTimer 归零（幂等；只查全文会被 let hideTimer = 0 的声明骗绿，故只扫 hide 函数体）');
ok(/showTimer\s*=\s*0/.test(showBody), '★ show() 内 showTimer 也归零（与 hideTimer 幂等口径一致，不留野指针 id）');
ok(/function\s+onAnyScroll[\s\S]{0,160}?hide\(\)/.test(ttSrc) && /e\.key\s*===\s*'Escape'\)\s*hide\(\)/.test(ttSrc), '★ 滚动 / Esc 立即收起的原有路径保留（5 秒是兜底上限，不是替代）');

/* --- 评审 Major 3 / Minor：真实 DOM 与 rAF 链路 --- */
ok(/const\s+el\s*=\s*currentEl\s*\|\|/.test(outBody),
  '★ onOut 以 currentEl 兜底定位：show() 摘掉 title 后 closest("[title]") 返回 null，否则显示态 mouseout 静默 return、提示挂满 5 秒才消失');
ok(/el\s*!==\s*currentEl/.test(showBody),
  '★ rAF 回调校验 el === currentEl：新一轮 show 后旧帧不得用旧 el 写 pos 造成定位错位');

/* --- 真行为：打桩 window/document + 假时钟，驱动 useTooltip 的真实 show/hide --- */
let now = 0;
let seq = 0;
const timers = new Map();
const cleared = [];
const listeners = {};
const rafQueue = [];
const fakeSetTimeout = (fn, ms) => {
  const id = ++seq;
  timers.set(id, { at: now + (Number(ms) || 0), fn });
  return id;
};
/* 记录被 clear 的 id：直接核对 hide() 真的调用了 clearTimeout，而不是等表自然到点 */
const fakeClearTimeout = id => { cleared.push(id); timers.delete(id); };
const advance = ms => {
  now += ms;
  for (const [id, t] of [...timers]) {
    if (t.at <= now) {
      timers.delete(id);
      t.fn();
    }
  }
};
const timerIdAt = at => [...timers].find(([, t]) => t.at === at)?.[0] ?? null;
const fire = (type, el, extra = {}) =>
  (listeners[type] || []).forEach(fn => fn({ target: el, ...extra }));
/** 手动执行 rAF 帧；onlyFirst 只跑最早一帧，用于构造「旧帧落到新一轮 show 之后」 */
const flushRaf = (onlyFirst = false) => {
  const q = onlyFirst ? rafQueue.splice(0, 1) : rafQueue.splice(0);
  q.forEach(fn => fn());
};
const makeEl = (left = 50) => {
  const attrs = { title: '演示提示' };
  const el = {
    nodeType: 1,
    /* ★ Beta.354 桩补齐：restoreTitle 的 hover 门控读 matches(':hover')，
     * 巡检归还读 isConnected；桩以标志位模拟真实悬停（默认不在悬停态） */
    hovered: false,
    isConnected: true,
    /* ★ 真实 DOM 语义：closest('[title],[data-tip]') 只在自身/祖先带这两个属性时命中。
     * show() 会 removeAttribute('title')，摘掉后即返回 null —— 正是评审 Major 3 的
     * 真实缺陷来源。旧桩恒返回 el 把「显示态 mouseout 静默 return」掩盖了。 */
    closest: sel => (String(sel).includes('off') ? null : ('title' in attrs || 'data-tip' in attrs ? el : null)),
    getAttribute: k => (k in attrs ? attrs[k] : null),
    setAttribute: (k, v) => { attrs[k] = v; },
    removeAttribute: k => { delete attrs[k]; },
    hasAttribute: k => k in attrs,
    contains: () => false,
    matches: sel => (sel === ':hover' ? el.hovered : false),
    getBoundingClientRect: () => ({ top: 100, bottom: 120, left, right: left + 40, width: 40, height: 20 })
  };
  return el;
};

const fakeWindow = {
  innerWidth: 1280,
  innerHeight: 800,
  setTimeout: fakeSetTimeout,
  clearTimeout: fakeClearTimeout,
  /* ★ Beta.354 桩补齐：bind() 起巡检 interval、unbind() 清之；假时钟只登记不驱动
   * （本测试只覆盖 setTimeout 时序，interval 语义由 beta354-native-tip-leak 假时钟覆盖） */
  setInterval: (fn, ms) => ++seq,
  clearInterval: () => {},
  addEventListener: () => {},
  removeEventListener: () => {}
};
const fakeDoc = {
  addEventListener: (t, fn) => { (listeners[t] ||= []).push(fn); },
  removeEventListener: () => {},
  getElementById: () => ({ offsetWidth: 120, offsetHeight: 40 }),
  /* ★ Beta.354 桩补齐：巡检 tick 的重排探测；返回 null = 鼠标下无可提示元素 */
  elementFromPoint: () => null
};

/* ★ 打桩必须在 import 之后 ★
 * useTooltip.js 顶层 `import { ref, onBeforeUnmount } from 'vue'`：vue 的 runtime-dom
 * 在**模块加载时**就会读 `document.createElement`。若先把残缺的 fakeDoc 挂到全局，
 * vue 直接抛 `doc.createElement is not a function` 崩在加载阶段。
 * 与 lanshare-autorefresh 同一口径：先让 vue 在「无 DOM」环境正常加载，再挂桩；
 * useTooltip 只在函数体内访问 window/document，加载期不碰，故这个顺序是安全的。 */
const origWarn = console.warn;
console.warn = () => {}; // vue 的 onBeforeUnmount 在 setup 外调用会 warn（测试环境属预期）
const { useTooltip } = await import('../../src/composables/useTooltip.js');

globalThis.window = fakeWindow;
globalThis.document = fakeDoc;
globalThis.setTimeout = fakeSetTimeout;
globalThis.clearTimeout = fakeClearTimeout;
/* ★ Beta.354 桩补齐：unbind 裸调 clearInterval；stripTitle 会 new MutationObserver
 * （Node 无此 DOM 全局，最小桩即可——本测试不验证写回拦截，那是 beta354 的职责） */
globalThis.setInterval = (fn, ms) => ++seq;
globalThis.clearInterval = () => {};
globalThis.MutationObserver = class {
  observe() {}
  disconnect() {}
};
globalThis.requestAnimationFrame = fn => { rafQueue.push(fn); return rafQueue.length; };

const tip = useTooltip();
tip.bind();
console.warn = origWarn;

/* ---- 首轮悬停：380ms 出现 + 5 秒表 ---- */
const el1 = makeEl(50);
fire('mouseover', el1);
ok(tip.visible.value === false, '刚悬停、未到 380ms 时提示未出现（不抢跑）');
advance(380);
const firstDue = 380 + 5000;
ok(tip.visible.value === true && tip.text.value === '演示提示', '★ 悬停 380ms 后提示出现（show 路径没被新定时器破坏）');
ok([...timers.values()].some(t => t.at === firstDue), '★ 显示当场挂了一个「5 秒后到期」的自动隐藏表（不是只写了常量没接线）');
const firstTimerId = timerIdAt(firstDue);
ok(rafQueue.length === 1, '★ show() 排了一个 rAF 定位帧（桩改成队列后可真正执行，不再被 ()=>0 吞掉）');

/* ---- 评审 Major 2：首轮 5 秒表**未到期**时就重新悬停 ---- */
advance(2000); // now = 2380，firstDue = 5380 还差 3000ms
ok(tip.visible.value === true, '★ 未到 5 秒仍显示（不是一弹出来就没）');

const el2 = makeEl(500); // 与 el1 不同的 left，便于区分 rAF 帧写入的 pos
fire('mouseover', el2);   // onOver 先 hide()，再排新的 380ms 显示表
ok(firstTimerId !== null && cleared.includes(firstTimerId),
  '★ 重新悬停时 hide() 真的 clearTimeout 了首轮 5 秒表（不是等它自己到点；旧版靠 timers.delete 恒真）');
ok(tip.visible.value === false, '★ 重新悬停先收起旧提示（onOver 的 hide() 生效，不被省略）');

advance(380); // now = 2760，第二轮 show(el2)
const secondDue = 2760 + 5000;
ok(tip.visible.value === true, '★ 再次悬停能重新显示（上一轮 hide 清表后没有残留锁死）');
ok([...timers.values()].some(t => t.at === secondDue), '★ 第二轮也重新挂了 5 秒表（重新计时，不是沿用旧表）');
ok(rafQueue.length === 2, '★ 第二轮 show 又排了一个定位帧（队列里此刻有「旧帧 + 新帧」）');

advance(firstDue - 2760); // now = 5380，恰好跨过首轮 5 秒表的原到期点
ok(tip.visible.value === true,
  '★ 首轮 5 秒表没提前收掉新一轮提示（旧版把重新悬停排在自然到期之后，恰好漏掉这个场景）');

/* ---- 评审 Minor：rAF 旧帧防护 + place()/pos 链路真覆盖 ---- */
const posBefore = tip.pos.value.left;
flushRaf(true); // 只跑 el1 的旧帧；此刻 visible=true（el2 显示中），只能靠 el!==currentEl 挡住
ok(tip.pos.value.left === posBefore,
  '★ 新一轮 show 后旧帧被 el!==currentEl 挡住，没用旧 el 写 pos（否则定位错位）');
flushRaf();     // 跑 el2 的新帧
ok(tip.pos.value.left !== posBefore && Number.isFinite(tip.pos.value.left),
  '★ 新帧真的写入了 pos（place() 链路被覆盖，不再零覆盖）');

/* ---- 评审 Major 3：显示态移开（title 已被摘掉）仍立即收起 ---- */
fire('mouseout', el2, { relatedTarget: null });
ok(tip.visible.value === false,
  '★ 显示态鼠标移开仍立即收起（title 被摘掉后 closest 返回 null，onOut 必须用 currentEl 兜底，不能挂满 5 秒）');
ok(![...timers.values()].some(t => t.at === secondDue),
  '★ 移开当场清掉自动隐藏表（hide 真的 clearTimeout，不是等它到点自己跑）');
advance(6000);
ok(tip.visible.value === false, '★ 移开后再等 6 秒也不会被残留表二次收起 / 复活');

tip.unbind();

/* ============ 3. 退场动画与接线 ============ */
section('3. 退场动画与接线');

const appTip = read('src/components/AppTooltip.vue');
const baseCss = strip(read('src/styles/base.css'));
ok(/<Transition\s+name="app-tip"/.test(appTip), '★ 自动消失仍走 AppTooltip.vue 的 <Transition> 退场淡出（交互带动画，不硬跳变）');
const appTipBlock = cssBlock(baseCss, '.app-tip');
ok(!!appTipBlock && /pointer-events\s*:\s*none/.test(appTipBlock), '★ .app-tip 仍 pointer-events:none（自动消失不引入命中测试问题）');

done();
