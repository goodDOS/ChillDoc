/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 方案B 三态按时刻 + 还有N天 + 时间到不清除 + 组合图标单一来源
 *
 * 用户拍板（本轮）：
 *   · 方案B：未到=还没到提醒时刻 → 圆点；时间到=已过提醒时刻但未过期 → 感叹号+震动；过期=跨天逾期 → x
 *   · 动态天数 + 组合图标；「更晚」改「还有N天」；时间到不清除提醒；日程卡内可改时间/删除
 *
 * 本契约守护**数据层纯函数**（schedule.js）：
 *   1. phaseOf 按时刻：今天已过点 → soon（不再「今天一律 soon」，未到点的今天是 future）
 *   2. daysUntil：返回距今天的整天数（供「还有N天」用）
 *   3. PHASE_ICON 映射到三个组合图标键（alarm-dot/alarm-alert/alarm-cross），不再用 history 图标 clock
 *   4. groupReminders：fired 且同日不隐藏（时间到不清除），仍进 today 桶；跨天才 overdue
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');

/* schedule.js 的 timefmt 依赖链在纯 Node 下带不动 i18n，注入原语替身加载真实源码（沿用 beta408 手法） */
const schedSrc = read('src/utils/schedule.js');
const stub = [
  "const dateOnly = (s) => (typeof s === 'string' ? s.slice(0, 10) : '');",
  "const minuteOf = (s) => (typeof s === 'string' ? s.slice(11, 16) : '');",
  "const dayAfter = (s) => { const d0 = dateOnly(s); if (!d0) return ''; const [y,m,dd]=d0.split('-').map(Number); const dt=new Date(y,m-1,dd); dt.setDate(dt.getDate()+1); const p=(n)=>String(n).padStart(2,'0'); return `${dt.getFullYear()}-${p(dt.getMonth()+1)}-${p(dt.getDate())}`; };"
].join('\n');
const patched = schedSrc.replace(/^\s*import\s*\{[^}]*\}\s*from\s*'\.\/timefmt';?\s*$/m, stub);
ok(patched !== schedSrc, '注入 timefmt 替身成功');
const M = await import('data:text/javascript;base64,' + Buffer.from(patched).toString('base64'));

section('1. phaseOf 方案B：按时刻判定（今天未到点 = future，已过点 = soon）');
{
  const NOW = '2026-11-22 12:00:00';
  const cases = [
    ['2026-11-21 09:00:00', 'overdue', '昨天 → 跨天逾期 x'],
    ['2026-11-22 08:00:00', 'soon', '今天早上已过点 → 时间到 感叹号'],
    ['2026-11-22 12:00:00', 'soon', '正好此刻 → 时间到'],
    ['2026-11-22 23:59:59', 'future', '今天晚些还没到 → 未到 圆点'],
    ['2026-11-23 07:00:00', 'future', '明天 → 未到 圆点'],
    ['2026-11-24 00:00:00', 'future', '后天 → 未到 圆点']
  ];
  for (const [at, exp, label] of cases) {
    ok(M.phaseOf(at, NOW) === exp, `★ phaseOf(${at}) = ${exp} — ${label}（实得 ${M.phaseOf(at, NOW)}）`);
  }
  ok(M.phaseOf('', NOW) === 'future', '空串兜底 future');
}

section('2. daysUntil：距今天的整天数（供「还有N天」）');
{
  ok(typeof M.daysUntil === 'function', '★ schedule.js 导出 daysUntil');
  const NOW = '2026-11-22 12:00:00';
  const du = typeof M.daysUntil === 'function' ? M.daysUntil : () => NaN;
  const cases = [
    ['2026-11-22 23:59:59', 0, '今天 → 0'],
    ['2026-11-23 07:00:00', 1, '明天 → 1'],
    ['2026-11-25 09:00:00', 3, '3 天后 → 3'],
    ['2026-11-21 09:00:00', -1, '昨天 → -1']
  ];
  for (const [at, exp, label] of cases) {
    ok(du(at, NOW) === exp, `★ daysUntil(${at}) = ${exp} — ${label}（实得 ${du(at, NOW)}）`);
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 如实改写：PHASE_ICON 随并排方案一起删除，相位判定 phaseOf 不变 */
section('3. 三态不再有图标映射：闹钟恒为单枚，状态交给 PhaseIcon 配色');
{
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · PHASE_ICON 原按三态选组合图标（历史追溯，形态已被后续轮次取代）
  ok(M.PHASE_ICON === undefined, '★ schedule.js 不再导出 PHASE_ICON（单枚闹钟无需图标映射）');
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.425 · 相位判定仍由 phaseOf 提供（历史追溯）
  ok(typeof M.phaseOf === 'function', '★ phaseOf 仍在（相位判定未删）');
  const schedCode = schedSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  ok(!/PHASE_ICON/.test(schedCode), '★ 真实代码无 PHASE_ICON 残留（注释里的历史追溯不算）');
}

section('4. groupReminders：fired 同日不隐藏（时间到不清除）');
{
  const NOW = '2026-11-22 12:00:00';
  const items = [
    { id: 1, remind_at: '2026-11-22 08:00:00', fired_at: '2026-11-22 08:00:03' }, // 今天已弹 → 仍显示
    { id: 2, remind_at: '2026-11-21 09:00:00', fired_at: '2026-11-21 09:00:03' }, // 昨天已弹 → overdue
    { id: 3, remind_at: '2026-11-22 23:00:00', fired_at: null } // 今天未到点
  ];
  const g = M.groupReminders(items, NOW);
  ok(g.today.some(r => r.id === 1), '★ 今天已触发的提醒仍在 today 桶（不清除）');
  ok(g.overdue.some(r => r.id === 2), '★ 昨天已触发的进 overdue 桶');
  ok(g.today.some(r => r.id === 3), '今天未到点的仍在 today 桶');
}

done();
