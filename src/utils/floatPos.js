/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.512 · 新建浮窗「默认停靠」位置解析纯函数：
 *   FloatShell 默认用 CSS right/bottom 停靠（pos=null），视口高度不足时 bottom:340px + 300px 高度会顶出画面上缘
 *   （用户截图：MCP 浮窗顶部标题栏被裁）。本函数把「默认停靠」解析为视口内的显式左上角坐标并钳制，单一来源、可注入视口单测。 */

/** 解析 `'20px'` / 20 → 20；解析不出返回 0。 */
export function parsePx(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const n = parseFloat(String(v == null ? '' : v));
  return Number.isFinite(n) ? n : 0;
}

/**
 * 把「默认停靠（贴右、距底）」解析成视口内左上角坐标。
 * @param {{vw:number, vh:number, w:number, h:number, right:number|string, bottom:number|string, edge?:number}} o
 * @returns {{x:number, y:number}} 钳制后的左上角（始终落在视口内，留 edge 边距）
 */
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.512 · 默认停靠视口钳制单一来源（FloatShell dockToViewport 调用）
export function resolveDockPos(o) {
  const edge = o && Number.isFinite(o.edge) ? o.edge : 4;
  const vw = Math.max(0, Number(o && o.vw) || 0);
  const vh = Math.max(0, Number(o && o.vh) || 0);
  const w = Math.max(0, Number(o && o.w) || 0);
  const h = Math.max(0, Number(o && o.h) || 0);
  const right = parsePx(o && o.right);
  const bottom = parsePx(o && o.bottom);
  const rawX = vw - right - w;
  const rawY = vh - bottom - h;
  /* 钳制：与 clampPos 同口径（左/上 ≥ edge；右/下 ≤ 视口 - 尺寸 - edge）。
     上限可能小于下限（浮窗比视口还大时），Math.max(edge, …) 保证至少贴住左上缘不越界。 */
  return {
    x: Math.max(edge, Math.min(rawX, vw - w - edge)),
    y: Math.max(edge, Math.min(rawY, vh - h - edge))
  };
}
