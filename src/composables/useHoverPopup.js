/**
 * 悬停浮层的开合计时（Beta.380）。
 *
 * 【为什么要有它】
 *   用户要求「导出」下拉与侧栏「更多」菜单改为 **hover 自动弹出**。
 *   「悬停即开、移开即关」听起来是两行事，实际上有三个必须处理的问题，
 *   而它们在三处入口（导出菜单 / 更多菜单 / 以后再加的菜单）里会一模一样：
 *
 *   1. **不能立刻关**。指针从触发按钮移到浮层的路上必然经过一段空隙
 *      （浮层与按钮之间留了 4~6px 间距，否则视觉上像粘在一起）。
 *      若 mouseleave 就把 open 置 false，指针穿过这条缝时菜单已经消失，
 *      用户就是「永远点不到菜单里的第二项」。正解：延时收起，
 *      并且**指针进入浮层时立刻撤销**这个延时。
 *
 *   2. **不能一移入就开**。鼠标快速划过一排按钮（例如横穿导出按钮去点旁边的版本历史）时，
 *      每个按钮都弹一次面板会很吵。故打开也带一点延时，指针停留才展开。
 *      但延时不能长到让人觉得「没反应」：130ms 左右是这里的手感基线。
 *
 *   3. **触摸设备没有 hover**。触屏上点一下会依次派发 pointerdown/pointerup/click，
 *      而 pointerenter 也会被派发 —— 如果 hover 逻辑无条件吃掉这次 tap，
 *      用户就永远点不开菜单（第一下被「hover 打开」吃掉，第二下才轮到 click）。
 *      故先用 matchMedia('(hover: hover)') 判设备能力：粗指针设备上完全不装 hover 逻辑，
 *      只走点击。键盘用户同理 —— 他们不会产生 hover，靠 focus/keydown 打开（由调用方接）。
 *
 * 【为什么是 composable 而不是组件】
 *   三处浮层的触发器形态完全不同（工具栏按钮 / 侧栏导航项 / 页面动作区小按钮），
 *   浮层内容也不同（菜单项 / 勾选项 / 表单）。能共享的只有这套**计时与设备判断**，
 *   故抽成 composable 让各处自己画 UI —— 而不是硬造一个「万能悬停菜单」组件。
 *
 * 用法：
 *   const { open, onEnter, onLeave, onPanelEnter, onPanelLeave, cancelClose, close } =
 *     useHoverPopup({ onOpen, onClose });
 */
import { ref, onBeforeUnmount } from 'vue';

/** 指针停在触发器上多久才展开：太短会误触，太长用户以为没反应 */
const OPEN_DELAY = 130;
/** 指针离开后留多久：够它跨过按钮与浮层之间的 4~6px 间隙 */
const CLOSE_GRACE = 180;

/**
 * 当前设备是否真的有「悬停」能力。
 * 粗指针（触屏）返回 false —— 这类设备上 hover 逻辑必须整个不装，
 * 否则第一次 tap 会被 hover 吃掉（见文件头第 3 条）。
 * 老浏览器没有 matchMedia 时按「有悬停」处理：那是桌面环境的常态。
 */
function hasHover() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  try {
    return window.matchMedia('(hover: hover)').matches;
  } catch (e) {
    return true;
  }
}

export function useHoverPopup(options = {}) {
  const { onOpen, onClose } = options;
  const open = ref(false);
  let openTimer = 0;
  let closeTimer = 0;
  /* ★ Beta.392：本次打开是「明确意图」（点击 / 键盘 / 程序调用）还是「悬停」。
   *
   * 【为什么必须区分】
   *   两种打开的**退出条件不同**：悬停开的，指针离开就该收起；
   *   点开的，用户明确要它开着 —— 指针随后可能去点别处再回来，
   *   甚至只是轻轻擦过面板边缘。若不分来源，「点开 → 指针擦到面板 → 移出」
   *   会立刻走 scheduleClose 收掉，用户的感受就是「点了被吞、只有 hover 能用」。
   *
   * 【修法不是加延时，而是让来源可判】
   *   hover 路径先进入「悬停态」再 openNow()；其余路径一律是明确意图。
   *   明确意图下：onLeave / onPanelLeave 都不排收起；
   *   只允许 close()（Esc / 选中一项 / 点面板外 / 滚轮 / resize）真的关掉。
   *   下一次 hover 真正打开时 flag 会被重置，不会永久粘住。 */
  let openedByPointer = false;

  /* 关合原因标签（仅用于可观测性，不参与判定）。
   *
   * 【为什么需要】「点开的面板不许被指针关掉」这条约束**写坏了也不会立刻有症状** ——
   *   把 onPanelLeave 里那层判据删掉，现有断言全绿（活性变异实测漏过）：
   *   用例里只调用了 openNow 与 on* 回调，没有任何东西能区分「这层判据在不在」。
   *   与其为它造一套四不像的调用链假象，不如把「是谁触发关闭」暴露出来，
   *   让断言对着**真实行为**（关闭原因）说话。将来要埋点/排查也直接可用。 */
  let lastCloseReason = '';

  function clearTimers() {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    openTimer = 0;
    closeTimer = 0;
  }

  /** 撤销待执行的收起（指针进入触发器或浮层时调用） */
  function cancelClose() {
    clearTimeout(closeTimer);
    closeTimer = 0;
  }

  /**
   * 真正的打开动作（无延时，供点击/键盘等「明确意图」路径直接调用）。
   * 打开后进入「明确意图」态：指针移动不再触发收起，只有 close() 能关。
   */
  function openNow() {
    clearTimers();
    openedByPointer = false;
    if (open.value) return;
    open.value = true;
    if (typeof onOpen === 'function') onOpen();
  }

  /**
   * 真正的关闭动作（无延时，供选择某项 / Esc / 点外面调用）。同时复位来源标记。
   * `reason` 只写进 lastCloseReason，不影响任何开合判定。
   */
  function close(reason = 'manual') {
    clearTimers();
    openedByPointer = false;
    lastCloseReason = reason;
    if (!open.value) return;
    open.value = false;
    if (typeof onClose === 'function') onClose();
  }

  /**
   * 延时收起：指针离开（按钮或浮层）时调用。
   * `reason` 只转交给 close() 写进 lastCloseReason（'trigger-leave' / 'panel-leave'），
   * 不参与任何判定 —— 它回答的是「这次是谁关的」，不是「该不该关」。
   */
  function scheduleClose(reason = 'pointer') {
    cancelClose();
    closeTimer = setTimeout(() => {
      closeTimer = 0;
      close(reason);
    }, CLOSE_GRACE);
  }

  /* ── 触发器上的四个回调：非悬停设备上全部退化为「什么都不做」，交给点击路径 ──
   * 命名对齐 DOM 事件：onEnter ← @mouseenter、onLeave ← @mouseleave。
   * 用 mouseenter/mouseleave 而不是 pointerenter/pointerleave：后者在触摸设备上
   * 也会派发（tap 一次就 enter + leave + click），与「设备有没有真的悬停」判据纠缠不清；
   * mouseenter 在触屏上同样会来，所以真正的闸门是 hasHover()，不是事件名。 */

  /**
   * 【Beta.397】hover 已经把它打开时，按钮要不要忽略这次点击？
   *
   * 用户原话：「悬浮菜单按钮 hover 启用时，应当停用点击，就像 workbuddy，
   *   hover 按钮无点击反应」。
   * 旧行为是「hover 打开 → 点一下 → toggle 关掉」：菜单自己弹出来，用户正要去点菜单，
   * 手指/指针一碰触发按钮它就先没了。新行为是这种点击**不生效**。
   *
   * ★ 判据为什么是「来源」而不是「是否 open」★
   *   只看 open 会连**点开 / 键盘打开**的面板一起禁掉 —— 触摸设备与无 hover 环境里，
   *   面板只能是点击打开的，那时点按钮必须还能关；否则点开的菜单再也关不掉
   *   （只能点面板外，触屏上这一步很不直观）。
   *   故：open && openedByPointer 才是「hover 开的，点击无效」。
   *
   * ★ 为什么放在 composable 里，而不是两个调用方各写一遍 ★
   *   侧栏「更多」与页面「导出」共用本 composable（见文件头）。判定若各写一份，
   *   下次改口径（例如「点开的面板再点也算有效」）必然只改一处。
   */
  function shouldIgnoreClick() {
    if (!hasHover()) return false;
    return open.value && openedByPointer;
  }

  function onEnter() {
    if (!hasHover()) return;
    cancelClose();
    if (open.value) return;
    clearTimeout(openTimer);
    openTimer = setTimeout(() => {
      openTimer = 0;
      /* ★ Beta.392：hover 路径自己标源，再走 openNow —— 不另写一份「打开」逻辑，
         否则 open / onOpen / 计时器清理会出现两套（见 no-duplicate-code）。
         openNow() 内部会先把 flag 置 false，故这一步必须在它之前设。 */
      openedByPointer = true;
      openNow();
      openedByPointer = true;
    }, OPEN_DELAY);
  }

  function onLeave() {
    if (!hasHover()) return;
    clearTimeout(openTimer);
    openTimer = 0;
    /* ★ 明确意图打开的面板不因指针离开而收起（见 openedByPointer 说明）。 */
    if (open.value && openedByPointer) scheduleClose('trigger-leave');
  }

  /* ── 浮层上的两个回调：进入即保命，离开才收起 ── */
  function onPanelEnter() {
    if (!hasHover()) return;
    cancelClose();
  }

  function onPanelLeave() {
    if (!hasHover()) return;
    /* ★ Beta.392：同样要看来源。用户点开面板后，指针从面板上掠过（甚至只是
       从面板滑到页面别处）不该把面板收掉 —— 「点开的」只有 close() 能关。 */
    if (openedByPointer) scheduleClose('panel-leave');
  }

  /* 卸载必须清计时器：否则组件已经不存在了，定时器醒来还会去改一个孤儿 ref，
     同时可能触发 onClose 里的动作（例如把焦点还给一个已移除的按钮）。 */
  onBeforeUnmount(clearTimers);

  return {
    open,
    openNow,
    close,
    scheduleClose,
    cancelClose,
    onEnter,
    onLeave,
    onPanelEnter,
    onPanelLeave,
    /** ★ Beta.397：hover 打开时点击应被忽略（点开/键盘打开的一律返回 false，点击照常生效） */
    shouldIgnoreClick,
    /** 最近一次收起的原因：'manual' | 'pointer' | 'trigger-leave' | 'panel-leave'（可观测性） */
    get lastCloseReason() {
      return lastCloseReason;
    }
  };
}

/** 供测试与调用方读取的节奏常量（单一来源，不要在别处再写一遍数字） */
export const HOVER_TIMING = { OPEN_DELAY, CLOSE_GRACE };
