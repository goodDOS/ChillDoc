'use strict';
/**
 * 提醒到点判定（Beta.398）—— 纯函数，不碰数据库、不碰 Electron。
 *
 * 【为什么单独一个文件】
 *   主进程的定时器体里塞判断，就只能靠「跑起来看」验证；而「同一批被扫两次会不会
 *   弹两遍」「时钟回拨后会不会把历史提醒全弹一遍」这类问题恰恰是低频、难复现的。
 *   把判定抽成纯函数，契约测试可以直接喂时间串把边界跑一遍。
 *
 * 【时间一律用 'YYYY-MM-DD HH:MM:SS' 本地串】
 *   定长字典序 = 时间序，可直接用字符串比较；与库里存法一致（core.nowIso）。
 *   不要在这里转 Date —— 一旦要处理时区，本地串与 UTC 之间来回换算，
 *   边界（跨夏令时、跨零点）就会出错，而库里存的本来就是本地墙钟时间。
 */

/** 时间串是否合法（不合法一律不触发，宁可漏一次也不要在错误时间吓人一跳） */
function isStamp(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s);
}

/**
 * 该不该在这轮派发。
 *
 * @param {string} remindAt  提醒时间 'YYYY-MM-DD HH:MM:SS'
 * @param {string|null} firedAt 已触发时间，null 表示未触发
 * @param {string} nowStr    当前时间
 * @param {boolean} clockOk  系统时钟是否正常（clock.checkDrift().ok）
 * @returns {boolean}
 */
function shouldFire(remindAt, firedAt, nowStr, clockOk) {
  /* 时钟异常时一律不派发。
   * 回拨会让 nowStr 变小：已弹过的判成「还没到」会再弹一次；长时间回拨还会让
   * 一大批历史提醒同时变「已到点」，一次性刷出几十个通知。宁可等时钟恢复。 */
  if (clockOk === false) return false;
  if (!isStamp(remindAt) || !isStamp(nowStr)) return false;
  if (firedAt) return false;
  // 字符串比较：定长格式下字典序即时间序
  return remindAt <= nowStr;
}

/**
 * 从一批候选行里挑出本轮要派发的（并按 id 去重）。
 *
 * 去重有两层用意：
 *   ① 同一批数据里不该出现同 id 两行，但 SQL 联表写错时会出现 —— 兜住，
 *      否则用户会收到两条一模一样的通知。
 *   ② 本轮挑出的这批在派发后才会写 fired_at，若上一次轮询慢、这批下一轮又被扫到，
 *      内存 Set（调用方持有）与这条去重都能挡住重复。
 *
 * @param {Array<{id:number, remind_at:string, fired_at:string|null}>} rows
 * @param {string} nowStr
 * @param {Set<number>} [firedIds] 本进程已派发过的 id
 * @param {boolean} [clockOk]
 * @returns {Array}
 */
function pickDue(rows, nowStr, firedIds, clockOk) {
  const seen = new Set();
  const out = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || !r.id) continue;
    const id = Number(r.id);
    if (seen.has(id)) continue;
    if (firedIds && firedIds.has(id)) continue;
    if (!shouldFire(r.remind_at, r.fired_at, nowStr, clockOk)) continue;
    seen.add(id);
    out.push(r);
  }
  return out;
}

module.exports = { shouldFire, pickDue, isStamp };
