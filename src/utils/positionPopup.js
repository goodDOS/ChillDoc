/**
 * 弹层固定定位统一算法：Teleport 到 body 的下拉/取色/日期/侧栏浮层的坐标计算。
 * 此前 DatePicker / ColorPicker / Dropdown 三处各自实现一份「getBoundingClientRect +
 * 视口翻转 + 边距」逻辑，仅宽度/间距/高度兜底不同，现收口为单一函数。
 *
 * 两种方向：
 *   bottom（默认）—— 出现在触发元素下方，左缘对齐；下方放不下翻到上方。
 *   right        —— 出现在触发元素右缘外侧，顶边对齐；右侧放不下翻到左侧。
 *                   侧向不上下翻转：翻到按钮另一侧会离指针很远，反而更难用。
 * 两者都始终留 8px 视口安全边距。
 *
 * @param {object}  anchor  触发元素的 getBoundingClientRect() 结果
 *                          （{ top, bottom, left, right?, width }；right 缺省按 left + width 推算）
 * @param {object}  opts     { width: 弹层宽度px, height: 弹层高度px(offsetHeight，缺省用兜底),
 *                             margin: 与触发的间距px, prefer: 'bottom'(默认) | 'right' }
 * @param {object}  viewport { vw: innerWidth, vh: innerHeight }（可注入以便测试）
 * @returns {{ top:number, left:number, side?:'right'|'left' }}
 *          纯数字坐标；仅 prefer='right' 时带 side，告诉调用方实际展开在按钮哪一侧 ——
 *          动画方向要跟着它走，否则翻边后会出现「从反方向滑入」。
 */
export function computeFixedPosition(anchor, opts = {}, viewport = {}) {
  const width = Number(opts.width) || 200;
  const height = Number(opts.height) || 240;
  const margin = opts.margin != null ? Number(opts.margin) : 6;
  const vw = viewport.vw || (typeof window !== 'undefined' ? window.innerWidth : 0);
  const vh = viewport.vh || (typeof window !== 'undefined' ? window.innerHeight : 0);
  const EDGE = 8;

  /* 夹紧：任何分支算出来的坐标都要落回视口内。
     面板比视口还大时上限会小于下限，Math.max(EDGE, …) 保证至少贴住上/左边。 */
  const clampY = v => Math.max(EDGE, Math.min(v, vh - height - EDGE));
  const clampX = v => Math.max(EDGE, Math.min(v, vw - width - EDGE));

  /* ★ prefer='right'：贴在触发元素旁边（Beta.382）★
   *
   * 用户原话「NavMoreMenu应当展开在旁边」。侧栏在窗口左侧，故默认贴按钮右缘外侧；
   * 窗口很窄、右侧确实放不下时才翻到左侧，并把实际方向回传给调用方（动画跟着反向）。
   *
   * 垂直方向只对齐、不翻转：侧向菜单上下翻转没有意义（翻到按钮上方仍是同一侧），
   * 越界就整体上移，让整个面板留在视口里。
   *
   * ★ 本分支由 beta382 契约用**行为断言**守住（真跑四组坐标）：
   *   贴右缘 / 翻左 / 垂直夹紧 / 默认方向回归。上一场 beta380 只 grep 源码里的
   *   `prefer === 'top'`，把 `if (false && preferTop)` 这种「写着但永不生效」的
   *   变异放了过去 —— 静态断言证明不了行为，这里不再重犯。
   */
  if (opts.prefer === 'right') {
    const anchorLeft = Number(anchor.left) || 0;
    const anchorRight =
      anchor.right != null ? Number(anchor.right) : anchorLeft + (Number(anchor.width) || 0);

    let side = 'right';
    let left = anchorRight + margin;
    if (left + width > vw - EDGE) {
      side = 'left';
      left = anchorLeft - width - margin;
    }
    left = clampX(left);

    const top = clampY(Number(anchor.top) || 0);
    return { top, left, side };
  }

  /* 默认：朝下展开，下方放不下翻到上方（右键菜单 / 用户菜单 / 各类下拉的既有行为，
     本场改动不得影响这里 —— beta382 有一条回归断言专门守它）。 */
  let top = anchor.bottom + margin;
  if (top + height > vh - EDGE) top = Math.max(EDGE, anchor.top - height - margin);

  let left = anchor.left;
  if (left + width > vw - EDGE) left = Math.max(EDGE, vw - width - EDGE);
  if (left < EDGE) left = EDGE;

  return { top, left };
}
