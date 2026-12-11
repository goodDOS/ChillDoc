/**
 * 主界面「左侧导航工具栏」与「右侧标签栏」的垂直基准（Beta.393）。
 *
 * 【为什么需要这个模块】
 *   这两块东西**根本不共用布局基准**：
 *     · 标签栏 .tabbar 占 .app-shell 栅格的第 2 行（高度 = `--tabbar-h`，36px），
 *       标签卡在行内垂直居中；
 *     · 导航工具栏 .nav-toolbar 是 .sidebar 的第一个子元素，而 .sidebar 跨第 2、3 行，
 *       它从**侧栏顶边 + 自己的 padding-top** 开始往下排，与标签栏那一行毫无关系。
 *   于是「两者看起来是不是一条线」完全取决于几个互相独立的数字凑不凑巧：
 *   栅格第 1 行高、侧栏 padding-top、工具栏 padding-top、按钮高、标签栏高、标签卡高。
 *
 *   只要把它们写成纯函数，任何一处改动（比如给侧栏加 2px 上内边距）都能立刻算出来对不上，
 *   不必等到有人实机截图才发现。**Beta.389 正是漏了这一层** ——
 *   那次只核对了「首图标左缘 = 24px」的横向等式，纵向从头到尾没人算，
 *   于是工具栏一直比标签卡低 14.5px，而测试全绿。
 *
 * 【约定】本模块只做算术，不读 DOM、不读 CSS。入参由测试从源码里解析后传入，
 *   这样测试可以「假设某值被改掉」再算一遍，验证算式本身是活的。
 */

/** 与 CSS 保持同源的默认值（测试会核对这些数字确实写在各处源码里） */
export const LAYOUT = {
  /** .app-shell 栅格第 1 行（标题栏）高 */
  titleRowH: 44,
  /** 栅格第 2 行高 = 标签栏高 */
  tabbarH: 36,
  /** .sidebar 的 padding-top */
  sidebarPadTop: 10,
  /** .nav-toolbar 的 padding-top（上下相等，见 standardize 断言） */
  toolbarPadTop: 7,
  /** .tb-btn 高 */
  tbBtnH: 30,
  /** .tab 高 */
  tabH: 30,
  /** .tabbar 的 border-bottom 宽（全局 box-sizing:border-box，这条要占掉内容区高度） */
  tabbarBorderBottom: 1,
  /**
   * .nav-toolbar 的 margin-top 补偿量。
   * 它由 toolbarAlignOffsetY() 反解得出，但**必须作为入参参与计算** ——
   * 否则「补偿量本身」不进等式，算出来的偏差永远是补偿前的 14.5px，
   * 断言「偏差为 0」就永远不会通过（也无法验证补偿是否写对）。
   */
  toolbarOffsetY: -14.5
};

/** .tabbar 的内容区高度（border-box 下 = 声明高 − 下边框） */
function tabbarInnerH(o) {
  return o.tabbarH - o.tabbarBorderBottom;
}

/**
 * 标签卡的中线 y（相对 .app-shell 顶边）。
 *
 * ★ 必须用「内容区高度」而不是「声明高度」：
 *   `.tabbar { height: 36px; border-bottom: 1px }` + 全局 `box-sizing: border-box`
 *   ⇒ 内容区实际只有 35px，flex 居中是在这 35px 里居中。
 *   用 36 算会得到 47，而真实是 46.5（探针实测 `tab.top = 46.5`）——
 *   0.5px 的差在这里足以让「是否对齐」的判断从『差 14.5』变成『差 14』，
 *   也足以让「解题得到 0」变成「解题得到 -0.5」。差值本身不重要，
 *   重要的是**算式与真实布局同构**，否则后续任何一次微调都会算错。
 */
export function tabCenterY(o = LAYOUT) {
  const rowTop = o.titleRowH;
  const inner = tabbarInnerH(o);
  return rowTop + (inner - o.tabH) / 2 + o.tabH / 2;
}

/**
 * 导航工具栏按钮的中线 y（相对 .app-shell 顶边）。
 *
 * 侧栏跨第 2、3 行，其顶边 = titleRowH（第 1 行之后），
 * 工具栏是侧栏第一个子元素，按钮顶 = 侧栏顶 + 侧栏 padding-top + 工具栏 padding-top。
 */
export function toolbarBtnCenterY(o = LAYOUT) {
  const sideTop = o.titleRowH;
  /* 工具栏的 margin-top 会把按钮一起上移（负值 = 上提），故计入。 */
  const btnTop = sideTop + o.sidebarPadTop + o.toolbarPadTop + (o.toolbarOffsetY || 0);
  return btnTop + o.tbBtnH / 2;
}

/** 两者中线的垂直偏差（正数 = 工具栏偏低）。契约要求恒为 0。 */
export function centerOffset(o = LAYOUT) {
  return toolbarBtnCenterY(o) - tabCenterY(o);
}

/**
 * 反解：要让工具栏按钮中线等于标签卡中线，**工具栏自身**需要补多少。
 *
 * 返回值即 `.nav-toolbar` 的 `margin-top`（负数 = 往上提）。为什么调它而不是侧栏 padding-top：
 *
 *   · 侧栏 padding-top 是**整个左侧内容**（工具栏 + 导航项 + 分区列表 + 更多 + 用户区）
 *     的统一起始边距。动它等于把整列内容一起平移，为了对齐一行而挪动全部，
 *     代价与收益完全不成比例 —— 而且解出来的值是 −4.5px，负内边距不是合法语义。
 *   · 工具栏 padding-top 还要同时满足「上下相等」（Beta.251 的图标居中不变量），
 *     改它会连带破坏另一条契约。
 *   · 工具栏 margin-top 只作用于这一行，且天然表达「这一行相对上方多让/少让多少」，
 *     是这三者里唯一的局部调节点。
 *
 * 注意这个值是**负的**，说明工具栏天生比标签卡低：它俩不共用布局基准
 * （标签栏占栅格第 2 行、工具栏排在内边距之后），必须显式抵消才能重合。
 */
export function toolbarAlignOffsetY(o = LAYOUT) {
  /* 先按「不补偿」算一次偏差，取反号即所需补偿量。
     注意不能直接用默认 LAYOUT 算 —— 那里已经含了当前补偿值，
     直接相减会把补偿量算成 0（自己减自己）。 */
  const noOffset = { ...o, toolbarOffsetY: 0 };
  return tabCenterY(noOffset) - toolbarBtnCenterY(noOffset);
}
