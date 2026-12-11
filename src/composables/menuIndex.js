/**
 * 菜单高亮的「下一个可选索引」——纯函数，不碰 DOM 也不依赖 Vue。
 *
 * 【为什么单独一个文件】这段循环原来在 ContextMenu / NavPopupMenu / UserMenu 各写一遍，
 * 三份判据还不一样（右键菜单跳 disabled + sep，另两个只跳 sep）。抽出来以后：
 *   · 判据由调用方给（isSelectable），算法只有这一份；
 *   · 纯函数可在 node 里直接用用例跑，不必靠「源码里有没有这段字符串」来证明行为。
 *
 * 语义（与三份原实现逐条一致）：
 *   · 空列表 → -1（调用方据此不改高亮）；
 *   · current < 0（无高亮）→ 从 0 开始找，**不**按 delta 偏移；
 *   · 越过两端回绕；
 *   · 最多走 n 步，全部不可选时停在最后落点（与原实现相同，不死循环）。
 *
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 从三份菜单的 moveHighlight 中抽出算法（纯函数，行为由 beta442 的用例验证） */
export function nextMenuIndex(items, current, delta, isSelectable) {
  const n = items.length;
  if (!n) return -1;
  let i = current < 0 ? 0 : current + delta;
  for (let k = 0; k < n; k++) {
    if (i < 0) i = n - 1;
    if (i >= n) i = 0;
    if (isSelectable(items[i])) break;
    i += delta;
  }
  return i;
}
