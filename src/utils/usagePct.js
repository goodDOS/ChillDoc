/**
 * 首页环比口径的纯计算（Beta.348 #509）。
 *
 * 为什么抽成模块：文档新增环比与使用时长环比原本在 StatCards.vue 里各写了一遍
 * `(近7 − 前7) / 前7 × 100` 的逐字相同公式（no-duplicate-code：≥2 处收敛为单一来源），
 * 且纯计算放进 .vue 里没法被纯 Node 单测直接调用，只能靠 grep 自证。
 * 这里不含 i18n / DOM / Vue 依赖，测试可以真跑数值验证边界。
 *
 * 【按天取整，不是先求总秒数再除 60】
 *   使用时长每天记的是秒。若先把 7 天秒数求和再换算成分钟，只是线性缩放，
 *   比值不变 —— 小基数噪声（用户实机看到的「▲1660%」）一个都不会消失。
 *   按天 `floor(seconds/60)` 再求和：每天不足 1 分钟的碎片归零，
 *   前 7 日基数回到真实可比的分钟量级，环比才有意义。
 *   ⚠️ 只改环比口径：显示总量（formatDuration）与柱图（MiniBars）仍按秒，
 *      各自的换算逻辑不动，见 StatCards.vue 的调用处注释。
 */

/**
 * 把 [{ seconds }] 逐天向下取整成分钟再求和；脏数据 / 负数 / 非有限值一律按 0 天计。
 * ★ 必须显式挡 Infinity / NaN：`Number(x) || 0` 挡不住 Infinity，
 *   `Math.floor(Infinity/60)` 仍是 Infinity，会把整个环比基数污染成 Infinity。
 */
export function sumDayMinutes(days) {
  if (!Array.isArray(days)) return 0;
  return days.reduce((total, d) => {
    const sec = Number(d && d.seconds);
    if (!Number.isFinite(sec) || sec <= 0) return total;
    const m = Math.floor(sec / 60);
    return total + (m > 0 ? m : 0);
  }, 0);
}

/**
 * 环比百分比。前值为 0 / 负 / 非有限，或现值为非有限时返回 null ——
 * 调用方据此走「新增 / 无环比」文案，而不是除以 0 得到 Infinity、
 * 拿到 NaN% 或把极小基数放大成四位数的百分比。
 */
export function deltaPct(current, previous) {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || !(previous > 0)) return null;
  return Math.round(((current - previous) / previous) * 100);
}
