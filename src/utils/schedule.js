/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.408 · 新增 phaseOf/PHASE_ICON 三态判定（未到/准备到/过期），供日程行、便签闹钟、文档页头共用
 *
 * 日程分组（Beta.398）—— 纯函数，不碰 DOM、不碰 IPC。
 *
 * 【为什么单独抽出来】
 *   「今天 / 明天 / 更晚 / 逾期」看着简单，边界全在细节上：
 *   23:59 与 00:00 差一分钟却跨了一天；「逾期」的判据是「已过点但还没弹」
 *   还是「已弹但没处理」；已触发的不该再当成待办摆着催人。
 *   这些一旦写在组件里就只能靠肉眼点，抽出来才能喂具体时间串把边界跑一遍。
 *
 * 【时间口径】
 *   remind_at 是 'YYYY-MM-DD HH:MM:SS' 本地墙钟串（与库里一致）。
 *   比较用「日期前缀」而不是 Date 差值 —— 差值会被时区、夏令时、闰秒带偏，
 *   而这里问的只是「是不是同一天」，前缀相等就够了。
 */

import { dateOnly, dayAfter, minuteOf } from './timefmt';

/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · phaseOf 改按完整时刻判定三态（方案B：跨天=逾期、已过点=时间到、未过点=未到）
 * ★ Beta.408 建三态 / Beta.412 按用户拍板的「方案B」改为按时刻判定。
 *
 * 用户原话（Beta.412）：「未到=还没到提醒时刻→圆点；时间到=已过提醒时刻但未过期
 * →感叹号+震动；过期=跨天逾期→x」。即三态口径从「按日期」收紧为「按时刻」：
 *   · 过期 overdue —— 日期早于今天（跨天逾期，即使还没到昨天那个点也算过了）
 *   · 时间到 soon  —— 日期不早于今天、且时刻已过（remindAt <= now）
 *   · 未到 future  —— 还没到提醒时刻（今天晚些、明天、后天……都算未到）
 * 比较用定长时间串的字典序（= 时间序），不碰 Date 差值，避开时区/夏令时漂移。
 * 旧口径（Beta.408）把「今天/明天一律 soon」是错的：今天 23:59 在中午看仍是未到。
 *
 * @param {string} remindAt 'YYYY-MM-DD HH:MM:SS' 提醒时刻
 * @param {string} nowStr   当前时刻，同格式
 * @returns {'overdue'|'soon'|'future'}
 */
export function phaseOf(remindAt, nowStr) {
  const at = String(remindAt || '');
  const now = String(nowStr || '');
  const atDay = dateOnly(at);
  if (!atDay) return 'future';
  const today = dateOnly(now) || '';
  if (!today) return 'future';
  /* 跨天逾期：日期早于今天，无论时刻 */
  if (atDay < today) return 'overdue';
  /* 未到：完整时刻还在将来（今天晚些 / 明天 / 后天）。定长串字典序即时间序。 */
  if (at > now) return 'future';
  /* 其余：今天且已过点 → 时间到 */
  return 'soon';
}

/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 新增 daysUntil（距今天的整天数，供「还有N天」文案；UTC 锚点避开时区漂移）
 * ★ Beta.412：距「今天」的整天数（供日程卡「还有N天」文案）。
 * 用日期串的 UTC 锚点做差（只取 YYYY-MM-DD，按 UTC 解析避开本地时区/夏令时），
 * 不用 Date 差值直接比较含时刻的串 —— 这里要的是「日历天数」而非「小时差进位」。
 * @returns {number} 今天=0，明天=1，昨天=-1；非法串=0（兜底，不崩）
 */
export function daysUntil(remindAt, nowStr) {
  const a = dateOnly(remindAt);
  const b = dateOnly(nowStr);
  if (!a || !b) return 0;
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  const dayMs = 86400000;
  return Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / dayMs);
}

/** 取 'YYYY-MM-DD' 部分（复用 timefmt.dateOnly，不在本文件再切一遍字符串） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.428 · 原 PHASE_ICON 三键合一处（映射已删，标注仅作历史追溯） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 删除 PHASE_ICON 三态图标映射（原在此处）：闹钟恒为单枚，状态改由 PhaseIcon 配色 + 各页面文字标签承担 */
export function dayOf(stamp) {
  return dateOnly(stamp);
}

/**
 * 分桶。
 *
 * @param {Array} items 提醒列表（remind_at / fired_at / entity_type / title / id）
 * @param {string} nowStr 当前时间 'YYYY-MM-DD HH:MM:SS'
 * @returns {{overdue:Array, today:Array, tomorrow:Array, later:Array, fired:Array}}
 */
export function groupReminders(items, nowStr) {
  const out = { overdue: [], today: [], tomorrow: [], later: [], fired: [] };
  const now = String(nowStr || '');
  const today = dayOf(now);
  // 明天 = 今天 + 1 天（timefmt.dayAfter：按本地年月日构造，避开 UTC 换算跨日）
  const tomorrow = dayAfter(today);

  for (const r of Array.isArray(items) ? items : []) {
    const at = String(r && r.remind_at ? r.remind_at : '');
    if (!at) continue;
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · fired_at 不再让日程卡隐藏提醒：仍收集进 fired 桶兼容结构，但继续进正常桶显示「时间到」态 */
    /* ★ Beta.412「时间到了不清除提醒」：
     * fired_at 只表示「通知已弹过」（运行态，用于去重防重复弹），不代表提醒失效。
     * 旧逻辑把 fired 的一律塞进 fired 桶且卡片不显示 → 用户看到「到点后提醒凭空消失」。
     * 现在：fired 记录仍收集进 fired 桶（结构兼容 beta399），但**不再 continue**，
     * 继续按日期进正常桶，让日程卡继续显示「时间到」态（感叹号+震动）。
     * 通知去重仍由主进程 markFired 的原子占位负责，与这里展示无关。 */
    if (r.fired_at) {
      out.fired.push(r);
    }
    const d = dayOf(at);
    /* ★ 判据顺序必须是「先比日期，再比时刻」。
     *
     * 反例（Beta.398 的写法 `if (at < now) overdue`）：今天早上 08:00 的提醒
     * 在 12:00 看它时 `at < now` 成立，于是被塞进「逾期」——用户看到的是
     * 「今天 08:00 的任务显示成逾期」，而它明明就是今天的事。
     * 逾期是「**之前某天**该做没做」，今天的过点只是「今天已经过去的时间点」，
     * 仍属于今天（是否已触发由 fired_at 决定，已在上面排除）。
     *
     * 正确口径：
     *   · 日期早于今天           → 逾期
     *   · 日期就是今天           → 今天（不管时刻过没过）
     *   · 日期是明天             → 明天
     *   · 更晚                   → 更晚
     * 字符串比较对 'YYYY-MM-DD' 前缀成立（定长补零），故 d < today 可直接比。 */
    if (d < today) out.overdue.push(r);
    else if (d === today) out.today.push(r);
    else if (d === tomorrow) out.tomorrow.push(r);
    else out.later.push(r);
  }
  // 各桶内按时间升序（逾期桶里最老的排前面，最该先处理）
  for (const k of Object.keys(out)) out[k].sort((a, b) => String(a.remind_at).localeCompare(String(b.remind_at)));
  return out;
}

/** 'HH:mm' —— 日程卡只看时分，秒对用户没有意义（实现收口到 timefmt.minuteOf） */
export function hhmm(stamp) {
  return minuteOf(stamp);
}

/**
 * 'MM-DD HH:mm' —— 详情浮层用。
 *
 * 浮层里会同时出现「今天 / 明天 / 逾期」三组，只有时分分不清是哪天：
 * 逾期里可能躺着上周的提醒，跟今天的 09:00 长得一模一样。故带上月日。
 * ★ 不在组件里手切字符串（standardize 规则禁前端 padStart/slice 拼时间），
 *   取 'YYYY-MM-DD HH:MM:SS' 的第 5~16 位即可，长度不足时原样返回。
 */
export function timeOf(stamp) {
  const s = String(stamp || '');
  return s.length >= 16 ? s.slice(5, 16) : s;
}

/**
 * 扁平化成「按展示顺序排列、带分组标记」的一维列表，最多 limit 行。
 * 返回 { rows, more } —— more 是被截掉的条数（0 表示没截）。
 */
export function flattenSchedule(groups, limit = 5) {
  const rows = [];
  const push = (key, list) => {
    for (const r of list) rows.push({ ...r, group: key });
  };
  // 顺序：逾期 → 今天 → 明天 → 更晚。逾期最前，因为它最该被处理。
  push('overdue', groups.overdue);
  push('today', groups.today);
  push('tomorrow', groups.tomorrow);
  push('later', groups.later);
  const n = Math.max(1, Number(limit) || 5);
  return { rows: rows.slice(0, n), more: Math.max(0, rows.length - n) };
}
