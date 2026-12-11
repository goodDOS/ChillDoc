/**
 * 自建悬停提示层（Beta.324，#437）。
 *
 * ---------- 为什么不用原生 title ----------
 *   · 延迟固定约 1s，改不了；连续划过一排工具栏按钮时体验很碎。
 *   · 样式由系统绘制，CSS 碰不到 —— 各主题下它是唯一的「系统灰」，暗色主题尤刺眼。
 *   · 不跟随主题变量，无法做圆角/阴影/动效，与全站视觉语言脱节。
 *
 * ---------- 为什么保留 title 不删 ----------
 *  ★ 这是本模块最重要的设计约束 ★
 *   仓库里有 15+ 处断言要求「纯图标按钮必须有 aria-label 与 title」
 *   （见 standardize / nav-toolbar-a11y / editor-head-buttons 等）。
 *   那个规矩的理由是「读屏与悬停各有一条线索」，而不是「必须用原生气泡」。
 *   自绘层出现后如果删掉 title：
 *     · 断言全红，且改断言等于降低无障碍基线（规矩明确禁止为变绿而改断言）；
 *     · 触屏设备长按、读屏的部分实现仍依赖 title 作为后备名。
 *   所以 title 是**无障碍语义层**，自绘层是**视觉呈现层**，两者并存不冲突：
 *   原生气泡会紧跟在自绘层之后弹出，因此自绘层出现时主动移除 title 属性，
 *   鼠标离开再原样恢复 —— 用户只看到自绘层，语义与测试都不动。
 *
 * ---------- 为什么用事件委托而不是 v-tooltip 指令 ----------
 *   142 处 :title 分布在 40 个组件里。加指令要逐个改模板，改动面大且容易漏；
 *   委托只需在 App.vue 挂一个空的 #app-tip 容器，全站自动生效，
 *   连以后新写的 title 也自动获得自绘层，不需要记得「加提示」这件事。
 *
 * ---------- 触发方式（用户已确认：hover + focus）----------
 *   键盘 Tab 到按钮同样要能看到提示，否则纯图标按钮对键盘用户不可用。
 *   读屏仍走 aria-label（不动），提示层标 role="tooltip" 仅作视觉补充。
 *
 * ---------- 自动消失（Beta.348：显示满 5 秒收起）----------
 *   原来只有「移开 / 失焦 / 滚动 / Esc」才收起：鼠标停在按钮上不动，提示就一直挂着。
 *   现在 show() 额外挂一支 5 秒表，到点走同一条 hide()（退场动画 + 归还 title + 清表）。
 *   它是**显示时长的上限**，不替代上面任何一条立即收起路径。
 *   showTimer（380ms 悬停防误触）与 hideTimer（5 秒自动消失）必须是两支独立的表：
 *   复用同一支会互相取消——hide() 清 showTimer 时把 5 秒表也清掉，或反之。
 *   重新悬停会先 hide() 清掉旧表再重新计时，不会出现「上一轮的 5 秒提前收掉这一轮」；
 *   这个「重新计时」的真因是 onOver() 里的 hide()，不是 show() 里的 clear ——
 *   所以 show() 内不再重复 clearTimeout(hideTimer)，清表口径只留 hide() 一处。
 *
 * ---------- 摘 title 带来的两个连带处理（独立只读评审补强）----------
 *   show() 会临时摘掉目标元素的 title（防原生气泡抢跑），于是：
 *   ① 显示态 mouseout 时 `closest('[title],[data-tip]')` 找不到目标、返回 null，
 *      onOut 若直接 return，鼠标移开时提示就不收起，只能干等 5 秒表兜底。
 *      → onOut 改用 currentEl 兜底定位（尚未显示的等待态才退回 closest）。
 *   ② 快速「移开→悬停别的元素」时，上一轮排的 rAF 定位帧可能落到新一轮显示之后
 *      才执行，那时 visible 已重新为 true，旧帧会拿旧元素的 rect 写 pos 造成错位。
 *      → rAF 回调除判 visible 外，还要判 `el === currentEl`，只认本轮的元素。
 *
 * ---------- 原生气泡偷跑封堵（Beta.354，用户反馈「原生 tips 有时会偷跑出来」）----------
 *   「摘 title / 归还 title」有三个时机漏风，原生气泡仍会弹出：
 *   A. 自动消失（5 秒表）/ 滚动 / Esc / focusout 收起时走 hide() → restoreTitle
 *      无条件写回 title —— 而鼠标此刻可能仍悬停在元素上（自动消失的设计场景就是
 *      「鼠标停着不动」）。Chromium 检测到 title 恢复，约 1 秒后原生气泡弹出。
 *      → restoreTitle 加 hover 门控：仍悬停则记入 pendingRestore 暂不归还，
 *        由巡检 tick 在鼠标真正离开后归还（doRestore）。
 *      延迟归还期间用 data-app-tip-stash 兜底 tipTextOf：此时重新悬停同一元素
 *      读不到 title，没有 stash 的话自绘层文本会断供。
 *   B. 悬停会话中 Vue patch 把动态 :title 写回（busy / 置顶 / 禁用态等响应式变化）。
 *      → stripTitle 时挂 MutationObserver(attributeFilter:['title'])，会话中
 *        发现写回就再摘，并把 stripped 更新为最新文案 —— 会话结束归还的是
 *        运行期新文案，与「避免覆盖运行期更新的文案」既有语义一致；hide 时断开。
 *   C. 刷新 / 翻页 / 抽屉开合把带 title 的元素移到鼠标正下方，用户静止不动 →
 *      不产生 mouseover，title 一直挂在鼠标下方 → 约 1 秒后偷跑。
 *      → mousemove 只记坐标（passive），400ms 巡检表用 elementFromPoint 探测
 *        鼠标下带 title/data-tip 的元素，走与 onOver 同一条 arm 流程
 *        （380ms 防误触后摘 title）；unbind 清巡检表并强制归还 pending。
 */
import { ref, onBeforeUnmount } from 'vue';

/* 提示层出现前的悬停停留时间。原生约 1000ms，这里取 380ms：
 * 足够避开「鼠标顺手划过」的误触，又不至于像原生那样等得让人以为没有提示。 */
const SHOW_DELAY = 380;

/* 提示层自动消失时长：显示满 5 秒即收起（鼠标停着不动也会消失）。
 * 到点走 hide()，退场动画 / 归还 title / 清表都在同一条路径上。 */
const HIDE_DELAY = 5000;

/* 原生气泡巡检间隔（Beta.354）。原生气泡约 1 秒悬停后才弹，400ms 探测一次
 * 足够在它计时完成前把 title 摘掉，同时开销可忽略（一次 elementFromPoint）。 */
const WATCH_DELAY = 400;

/* 距视口边缘的最小留白，防止提示贴边或被裁 */
const EDGE = 8;
/* 与目标元素的间距 */
const GAP = 8;

/** 取元素的提示文本：优先 title，其次 data-tip（给「不想有原生 title」的场景留口子）；
 * 最后兜底 data-app-tip-stash（Beta.354 延迟归还期间 title 已摘，文本从这里续上） */
function tipTextOf(el) {
  if (!el) return '';
  const raw =
    el.getAttribute('title') || el.getAttribute('data-tip') || el.getAttribute('data-app-tip-stash') || '';
  // title 里常见 \n 分隔（如「用户 张三\n点击切换」），提示层只显示首行太亏，保留换行由 CSS 处理
  return raw.trim();
}

/** 元素是否真的可交互（避免给纯装饰元素加提示） */
function isTippable(el) {
  if (!el || el.nodeType !== 1) return false;
  // 屏蔽提示的场景：显式声明、以及弹窗/菜单内部（那里空间紧张，提示层容易盖住内容）
  if (el.closest('[data-tip="off"]')) return false;
  return true;
}

export function useTooltip() {
  const visible = ref(false);
  const text = ref('');
  const pos = ref({ left: 0, top: 0, placement: 'top' });

  /* 两支表各自独立：showTimer 管 380ms 悬停防误触，hideTimer 管 5 秒自动消失。
   * 绝不能合并成一支 —— hide() 清 showTimer 时会把没到点的隐藏表一起清掉。 */
  let showTimer = 0;
  let hideTimer = 0;
  let currentEl = null;
  /* 被临时摘掉的 title 原文：mouseleave 时原样放回。
   * 用属性而非变量存，是因为中途可能有别的代码改过 title（如按钮进入 busy 态）。 */
  const stripped = new WeakMap();
  /* ---- Beta.354 偷跑封堵状态 ---- */
  /* 悬停中暂缓归还的元素：hide() 时鼠标若仍悬停，写回 title 等于让原生气泡开始计时，
   * 先记账，由巡检 tick 在鼠标真正离开后归还。 */
  const pendingRestore = new Set();
  /* 写回拦截 observer：跟随着当前悬停会话（stripTitle 挂 / hide 摘），不常驻 */
  let titleObserver = null;
  /* 巡检表 id 与最近一次鼠标坐标（mousemove 只记坐标，探测在 tick 里做） */
  let watchTimer = 0;
  const lastMouse = { x: -1, y: -1 };

  function stripTitle(el) {
    if (!el) return;
    const t0 = el.getAttribute('title');
    if (t0 === null) return;
    stripped.set(el, t0);
    // stash 兜底：延迟归还期间 tipTextOf 从这里续文本（重新悬停不丢提示）
    el.setAttribute('data-app-tip-stash', t0);
    el.removeAttribute('title');
    watchTitle(el);
  }

  /* 写回拦截（Beta.354 时机 B）：悬停会话中 Vue patch 把动态 :title 写回时再摘掉。
   * 拦截到的新文案要写回 stripped / stash —— 会话结束后归还的是运行期最新文案，
   * 与下方 restoreTitle「不覆盖运行期更新」的既有语义一致。 */
  function onTitleMutated(el) {
    const t = el.getAttribute('title');
    if (t === null) return;
    stripped.set(el, t);
    el.setAttribute('data-app-tip-stash', t);
    el.removeAttribute('title');
  }

  function watchTitle(el) {
    unwatchTitle();
    titleObserver = new MutationObserver(() => onTitleMutated(el));
    titleObserver.observe(el, { attributes: true, attributeFilter: ['title'] });
  }

  function unwatchTitle() {
    if (titleObserver) {
      titleObserver.disconnect();
      titleObserver = null;
    }
  }

  /* 归还前的 hover 门控（Beta.354 时机 A）：鼠标仍悬停时写回 title，
   * Chromium 会立刻开始原生气泡计时（约 1 秒后弹出）—— 记入 pendingRestore，
   * 由巡检 tick 等鼠标真正离开后再放回。 */
  function restoreTitle(el) {
    if (!el) return;
    if (!stripped.has(el)) return;
    if (el.matches(':hover')) {
      pendingRestore.add(el);
      return;
    }
    doRestore(el);
  }

  function doRestore(el) {
    pendingRestore.delete(el);
    const t0 = stripped.get(el);
    stripped.delete(el);
    el.removeAttribute('data-app-tip-stash');
    // 只在「仍然是摘掉时的状态」才恢复，避免覆盖运行期更新的文案
    if (t0 !== undefined && !el.hasAttribute('title')) el.setAttribute('title', t0);
  }

  /** 计算提示层位置：默认在上方居中；上方不够则翻到下方；水平方向夹在视口内 */
  function place(el, tipEl) {
    const r = el.getBoundingClientRect();
    const tipW = tipEl ? tipEl.offsetWidth : 0;
    const tipH = tipEl ? tipEl.offsetHeight : 0;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let placement = 'top';
    let top = r.top - tipH - GAP;
    if (top < EDGE) {
      // 上方放不下 → 翻到下方
      const below = r.bottom + GAP;
      if (below + tipH <= vh - EDGE) {
        placement = 'bottom';
        top = below;
      } else {
        // 上下都放不下（矮窗口），贴着上边缘显示，至少别被裁掉
        top = EDGE;
      }
    }

    let left = r.left + r.width / 2 - tipW / 2;
    if (left < EDGE) left = EDGE;
    if (left + tipW > vw - EDGE) left = vw - EDGE - tipW;

    return { left, top, placement };
  }

  function hide() {
    clearTimeout(showTimer);
    showTimer = 0;
    /* 收起时一并清掉自动消失表：移开 / 失焦 / 滚动 / Esc / 重新悬停都走这里，
     * 不留一支「到点再 hide 一次」的野表。归零保持幂等。 */
    clearTimeout(hideTimer);
    hideTimer = 0;
    visible.value = false;
    restoreTitle(currentEl);
    unwatchTitle(); // 会话结束，写回拦截一并撤掉（不留常驻 observer）
    currentEl = null;
  }

  function show(el) {
    const txt = tipTextOf(el);
    if (!txt) return;
    /* 380ms 显示表已到点：归零，与 hideTimer 保持同一套幂等口径（不留旧 id）。 */
    showTimer = 0;
    currentEl = el;
    text.value = txt;
    /* 先摘 title：自绘层一出现就把原生气泡的路堵死。
     * 放在显示前而不是显示后，避免那 380ms 里原生气泡抢跑。
     * 摘掉后 closest('[title]') 会失效，故 onOut 必须用 currentEl 兜底（见下）。 */
    stripTitle(el);
    visible.value = true;
    /* 显示即挂 5 秒自动消失表（鼠标停着不动也会收起）。
     * 不再重复 clearTimeout(hideTimer)：所有 show() 调用点（onOver / onFocusIn）
     * 都先走过 hide()，hideTimer 已清表归零；「重新悬停重新计时」的真因是
     * onOver 里的 hide() 而非此处的 clear —— 少一处清表，口径单一、不留野表。 */
    hideTimer = window.setTimeout(() => hide(), HIDE_DELAY);
    // 等 DOM 更新后再量尺寸定位（下一帧）
    requestAnimationFrame(() => {
      /* 只认本轮 show 的 el：快速「移开→悬停别的元素」时，上一轮排的旧帧
       * 可能落到新一轮显示之后才执行，那时 visible 已重新为 true，
       * 不校验 el 就会拿旧元素的 rect 写 pos，提示定位错位。 */
      if (!visible.value || el !== currentEl) return;
      const tipEl = document.getElementById('app-tip');
      pos.value = place(el, tipEl);
    });
  }

  /* onOver 与巡检 tick 共用的挂会话流程（Beta.354 抽出）：
   * 收旧会话 → 空文本不弹 → 记当前元素 → 排 380ms 防误触表 */
  function arm(el) {
    if (el === currentEl) return;
    hide();
    /* 提示文本可能是空串（如动态绑定的空值），这种情况不值得弹层 */
    if (!tipTextOf(el)) return;
    currentEl = el;
    showTimer = window.setTimeout(() => show(el), SHOW_DELAY);
  }

  function onOver(e) {
    const el = e.target && e.target.closest ? e.target.closest('[title], [data-tip]') : null;
    if (!el || !isTippable(el)) return;
    arm(el);
  }

  /* mousemove 只记坐标（passive）：巡检 tick 用它定位鼠标，探「无事件重排」场景 */
  function onMove(e) {
    lastMouse.x = e.clientX;
    lastMouse.y = e.clientY;
  }

  /* 400ms 巡检（Beta.354 时机 C）：带 title 的元素被刷新/翻页移到鼠标正下方时
   * 不产生 mouseover，title 会一直挂在鼠标下被原生气泡计时 —— 这里主动探测并
   * 走与 onOver 同一条 arm 流程。同时负责归还悬停结束后的 pendingRestore。 */
  function onWatchTick() {
    // ① 延迟归还：鼠标真正离开（或元素已断开）才放回 title
    for (const el of [...pendingRestore]) {
      if (!el.isConnected) {
        // 元素已被卸载：只清记录，不往游离节点写属性
        pendingRestore.delete(el);
        stripped.delete(el);
        el.removeAttribute('data-app-tip-stash');
        continue;
      }
      if (!el.matches(':hover')) doRestore(el);
    }
    // ② 重排探测：会话进行中（显示/等待）不抢戏；坐标未知跳过
    if (visible.value || showTimer || lastMouse.x < 0) return;
    const under = document.elementFromPoint(lastMouse.x, lastMouse.y);
    const el = under && under.closest ? under.closest('[title], [data-tip]') : null;
    if (el && isTippable(el) && el !== currentEl) arm(el);
  }

  function onOut(e) {
    /* ★ 用 currentEl 兜底，不能只靠 closest('[title],[data-tip]')：
     * show() 临时摘掉了 title，显示态下目标元素已无 title → closest 返回 null，
     * 若直接 return，鼠标移开时提示不收起，只能干等 5 秒表兜底（评审 Major 3）。
     * 尚未显示（等待 380ms）时才退回 closest 找目标。 */
    const el =
      currentEl ||
      (e.target && e.target.closest ? e.target.closest('[title], [data-tip]') : null);
    if (!el) return;
    // 在同一个可提示元素内部移动（划过子节点）不算离开
    if (e.relatedTarget && el.contains(e.relatedTarget)) return;
    if (el === currentEl || showTimer) hide();
  }

  function onFocusIn(e) {
    const el = e.target && e.target.closest ? e.target.closest('[title], [data-tip]') : null;
    if (!el || !isTippable(el)) return;
    // 键盘聚焦用更短的延迟：用户是按 Tab 主动过去的，不需要防误触
    hide();
    if (!tipTextOf(el)) return;
    currentEl = el;
    showTimer = window.setTimeout(() => show(el), 120);
  }

  function onFocusOut() {
    hide();
  }

  /* 任何滚动 / 窗口尺寸变化都要收起：提示层是 fixed 定位，
   * 目标一动它就跟不上，留在原地会指向错误的东西。 */
  function onAnyScroll() {
    if (visible.value || showTimer) hide();
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') hide();
  }

  function bind() {
    document.addEventListener('mouseover', onOver, true);
    document.addEventListener('mouseout', onOut, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    document.addEventListener('keydown', onKeyDown, true);
    /* mousemove 只记坐标：巡检定位鼠标用（Beta.354），passive 零开销 */
    document.addEventListener('mousemove', onMove, { capture: true, passive: true });
    /* capture + passive：滚动事件在捕获阶段收，子滚动容器内的滚动也能收到 */
    document.addEventListener('scroll', onAnyScroll, { capture: true, passive: true });
    window.addEventListener('resize', onAnyScroll, { passive: true });
    /* 400ms 巡检：pending 归还 + 无事件重排探测（Beta.354） */
    watchTimer = window.setInterval(onWatchTick, WATCH_DELAY);
  }

  function unbind() {
    document.removeEventListener('mouseover', onOver, true);
    document.removeEventListener('mouseout', onOut, true);
    document.removeEventListener('focusin', onFocusIn, true);
    document.removeEventListener('focusout', onFocusOut, true);
    document.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('scroll', onAnyScroll, true);
    window.removeEventListener('resize', onAnyScroll);
    clearInterval(watchTimer);
    watchTimer = 0;
    hide(); // 内部可能因悬停把 title 记入 pendingRestore
    /* 组件卸载是最后时机：悬停中也强制归还，不让任何元素的 title 消失在这个世界里 */
    for (const el of [...pendingRestore]) doRestore(el);
    unwatchTitle();
  }

  // 组件卸载时兜底解绑，避免监听器泄漏（App.vue 常驻，但测试里可能反复挂载）
  onBeforeUnmount(unbind);

  return { visible, text, pos, bind, unbind, hide };
}
