/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 需求反转「时间到了不清除提醒」：fired 记录不再从正常桶剔除；[3][4] 节分组/扁平化断言如实改写
 * Beta.398 契约一：提醒到点判定 + 日程分组（纯函数真跑）。
 *
 * 为什么这两件事放一份测试里：
 *   它们描述的是同一条数据在两个时刻的样子 —— 主进程问「现在该不该响」，
 *   首页问「响过的还剩哪些、哪些今天到期」。两者共用一个时间口径
 *   （'YYYY-MM-DD HH:MM:SS' 本地墙钟串），口径一散就会一边弹了另一边还挂着待办。
 *
 * 断言原则：
 *   · 直接 import 真模块跑具体时间串，不 grep 源码（grep 拦不住「看起来有 if、分支漏了」）
 *   · 每条正向断言旁边尽量配一条反向（例如「时钟异常不派发」必须配「时钟正常就派发」），
 *     否则返回常量 false 也能全绿
 *   · 边界集中在跨零点：23:59:59 与次日 00:00:00 差一秒却跨天，这是唯一真正难的数字
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
const require = createRequire(import.meta.url);

let pass = 0;
let fail = 0;
const ok = (cond, label) => {
  if (cond) {
    pass++;
    console.log('  ✓ ' + label);
  } else {
    fail++;
    console.log('  ✗ ' + label);
  }
};

/* 主进程侧是 CJS，渲染层侧是 ESM（无扩展名 import）。
 *
 * 为什么不直接 import(path)：src/utils/schedule.js 里写的是 `from './timefmt'`，
 * Node 的 ESM 解析要求扩展名；而给源码补 .js 会让 Vite ↔ Node 两套口径打架。
 * 做法：把链上的源码读出来，相对导入改写成「预处理后模块的 file: URL」，
 * 落到系统临时目录再 import —— 光靠 data: URL 不够，timefmt.js 又 import 了
 * '../i18n'（背后是 vue），那一层只能走「去掉 i18n 依赖的桩版」。
 *
 * timefmt 里只有 formatDuration 用到 i18n，日程/提醒相关的
 * tzLabel / localTime / localDate / dateOnly / minuteOf / dayAfter 都是纯函数，
 * 所以桩里给 t() 返回 key 本身即可，不影响任何被断言的输出。 */
const TMP = mkdtempSync(path.join(tmpdir(), 'beta398-'));
const esmCache = new Map();

async function loadEsm(file, baseDir = path.join(ROOT, 'src')) {
  const abs = path.join(baseDir, file);
  if (esmCache.has(abs)) return esmCache.get(abs);
  let code = readFileSync(abs, 'utf8');
  const dir = path.dirname(abs);

  /* 依赖分流：'../i18n' 换成桩（它背后是 vue + 12 语字典，纯 Node 加载不动），
   * 其余 './xxx' 递归处理。 */
  code = code.replace(/import\s*\{\s*t\s*\}\s*from\s*'\.\.\/i18n';/, "import { t } from './__i18n_stub.js';");
  const deps = [...code.matchAll(/from\s+'(\.\/[^']+)'/g)].map(m => m[1]);

  for (const spec of deps) {
    if (spec === './__i18n_stub.js') {
      /* 桩文件必须落在临时目录**旁边**（模块本体也在那里），
       * 写进 src/ 一是会污染仓库、二是 import 路径指向临时目录时根本找不到。 */
      writeFileSync(path.join(TMP, '__i18n_stub.js'), 'export const t = k => k;\n');
      writeFileSync(path.join(TMP, '__i18n_stub.mjs'), 'export const t = k => k;\n');
      code = code.replaceAll("from './__i18n_stub.js'", "from './__i18n_stub.mjs'");
    } else {
      const depUrl = await loadEsm(spec.replace(/^\.\//, '') + '.js', dir);
      code = code.replaceAll(`from '${spec}'`, `from '${depUrl}'`);
    }
  }

  /* 落到临时目录再 import：同级 __i18n_stub 才能被 ESM 解析到。
   * 文件名带序号避免同名冲突；用完整个临时目录删掉。 */
  const out = path.join(TMP, `m${esmCache.size}-${path.basename(abs, '.js')}.mjs`);
  writeFileSync(out, code);
  const url = pathToFileURL(out).href;
  esmCache.set(abs, url);
  return url;
}
const scheduleMod = await import(await loadEsm('utils/schedule.js'));
const timefmtMod = await import(await loadEsm('utils/timefmt.js'));
const { groupReminders, flattenSchedule, hhmm, dayOf } = scheduleMod;
const due = require(path.join(ROOT, 'electron/services/reminders-due.js'));

console.log('[1] 到点判定 shouldFire');

ok(due.shouldFire('2026-11-01 09:00:00', null, '2026-11-01 09:00:00', true) === true, '正好到点 → 派发');
ok(due.shouldFire('2026-11-01 08:59:59', null, '2026-11-01 09:00:00', true) === true, '已过点 1 秒 → 派发');
ok(due.shouldFire('2026-11-01 09:00:01', null, '2026-11-01 09:00:00', true) === false, '还差 1 秒 → 不派发');
ok(due.shouldFire('2026-11-01 09:00:00', '2026-11-01 09:00:02', '2026-11-01 10:00:00', true) === false, '已触发过 → 不再派发（否则每次轮询都弹）');

/* 时钟回拨：用户把系统时间调回过去，一批历史提醒会同时「变得到点」。
 * 若不拦住，用户会一次性收到几十条通知 —— 这是提醒功能最容易翻车的地方。 */
ok(due.shouldFire('2026-11-01 09:00:00', null, '2026-11-01 10:00:00', false) === false, '时钟异常 → 整批不派发');
ok(due.shouldFire('2026-11-01 09:00:00', null, '2026-11-01 10:00:00', true) === true, '（活性）同样输入、时钟正常 → 派发（证明上一条不是恒 false）');

ok(due.shouldFire('2026-11-01T09:00:00Z', null, '2026-11-01 10:00:00', true) === false, '非法格式（带 T/Z）→ 不派发，不静默猜');
ok(due.shouldFire('2026-11-1 09:00:00', null, '2026-11-01 10:00:00', true) === false, '非定长日期（月未补零）→ 不派发（字典序失效）');
ok(due.shouldFire('', null, '2026-11-01 10:00:00', true) === false, '空串 → 不派发');
ok(due.shouldFire(null, null, null, true) === false, '全空 → 不派发，不抛错');

/* 跨零点：23:59:59 的提醒在 00:00:00 必须已经算「过了」。
 * 如果实现改成按「日」比较，这条会红 —— 正是要守住的地方。 */
ok(
  due.shouldFire('2026-11-01 23:59:59', null, '2026-11-02 00:00:00', true) === true,
  '跨零点：前一晚 23:59:59 在次日 00:00:00 已到点'
);

console.log('\n[2] 批量挑选 pickDue（去重）');

const rows = [
  { id: 1, remind_at: '2026-11-01 09:00:00', fired_at: null },
  { id: 2, remind_at: '2026-11-01 08:00:00', fired_at: null },
  { id: 3, remind_at: '2026-11-01 20:00:00', fired_at: null }, // 未到点
  { id: 4, remind_at: '2026-11-01 07:00:00', fired_at: '2026-11-01 07:00:01' } // 已触发
];
const picked = due.pickDue(rows, '2026-11-01 10:00:00', new Set(), true);
ok(picked.length === 2, `只挑到点的两条（实际 ${picked.length}）`);
ok(
  picked.map(r => r.id).join(',') === '1,2',
  '挑出的 id 是 1,2（未到点的 3 / 已触发的 4 被过滤）'
);

/* 同 id 出现两行：SQL 联表写错时的典型症状。不去重就会弹两条一模一样的通知。 */
const dup = due.pickDue(
  [
    { id: 9, remind_at: '2026-11-01 09:00:00', fired_at: null },
    { id: 9, remind_at: '2026-11-01 09:00:00', fired_at: null }
  ],
  '2026-11-01 10:00:00',
  new Set(),
  true
);
ok(dup.length === 1, '同 id 重复行只派发一次');

/* 内存 Set：上一轮已派发、本轮还没写完 fired_at 时，靠它挡住 */
const picked2 = due.pickDue(rows, '2026-11-01 10:00:00', new Set([1]), true);
ok(
  picked2.map(r => r.id).join(',') === '2',
  '本进程已派发过的 id 被跳过'
);
ok(
  due.pickDue(rows, '2026-11-01 10:00:00', undefined, true).length === 2,
  '不传 firedIds 也不崩（调用方漏参数时退化为只靠 DB 去重）'
);
ok(due.pickDue(null, '2026-11-01 10:00:00', new Set(), true).length === 0, '非数组入参 → 空数组，不抛');

console.log('\n[3] 日程分组 groupReminders');

const items = [
  { id: 1, entity_type: 'post', remind_at: '2026-11-01 08:00:00', fired_at: null, title: 'A' }, // 逾期
  { id: 2, entity_type: 'note', remind_at: '2026-11-01 11:00:00', fired_at: null, title: 'B' }, // 今天稍后
  { id: 3, entity_type: 'post', remind_at: '2026-11-02 09:00:00', fired_at: null, title: 'C' }, // 明天
  { id: 4, entity_type: 'post', remind_at: '2026-11-05 09:00:00', fired_at: null, title: 'D' }, // 更晚
  { id: 5, entity_type: 'note', remind_at: '2026-11-01 09:00:00', fired_at: '2026-11-01 09:00:01', title: 'E' } // 已触发
];
const g = groupReminders(items, '2026-11-01 10:00:00');
/* ★ Beta.399 修正口径：逾期 = **之前某天**该做没做，不是「今天的时刻已过」。
 *   本测试原本期望 id 1（今天 08:00，已过点但未触发）落进逾期桶 —— 那正是
 *   用户报「今早的事显示成逾期」的根因：旧判据 `at < now` 只比时刻不比日期。
 *   现在它属于「今天」，逾期桶只留真正的往期项（本组数据里没有）。
 *   为了继续守住「逾期桶工作正常」，下面单独喂一组往期数据（见 168 行起）。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 需求反转「时间到了不清除提醒」：fired 记录仍收进 fired 桶（结构兼容），但不再 continue，继续按日期进正常桶让日程卡显示「时间到」态。
 * 旧断言「已触发不混进今天」是旧需求的产物，现如实改写：id=5（今天 09:00 已触发）既在 fired 桶、也在 today 桶。 */
ok(g.overdue.length === 0, '★ 逾期桶只放往期项：今天 08:00 已过点但仍是今天，不算逾期');
ok(g.today.map(r => r.id).join(',') === '1,5,2', '★ 今天桶含已触发项：08:00 / 已触发 09:00 / 11:00 都属今天，按时刻升序（Beta.412 不清除提醒）');
ok(g.tomorrow.map(r => r.id).join(',') === '3', '明天桶');
ok(g.later.map(r => r.id).join(',') === '4', '更晚桶');
ok(g.fired.map(r => r.id).join(',') === '5', '已触发的仍单独收一桶（结构兼容 beta399），但不再从正常桶剔除');

/* 逾期桶排序：最老的排最前（最该先处理）。若按插入序，用户会先看到最近的那条。
 * ★ Beta.399：数据从「同一天的不同时刻」改为「不同天」—— 同一天的时刻在 10:00 已过
 *   也不算逾期（见上面那条口径修正），故用 10-30 / 10-31 / 11-01 三天来验证升序。 */
const overdueSorted = groupReminders(
  [
    { id: 21, remind_at: '2026-10-31 09:30:00', fired_at: null },
    { id: 22, remind_at: '2026-10-30 07:00:00', fired_at: null },
    { id: 23, remind_at: '2026-10-31 08:15:00', fired_at: null }
  ],
  '2026-11-01 10:00:00'
).overdue;
ok(
  overdueSorted.map(r => r.id).join(',') === '22,23,21',
  '逾期桶按时间升序（最老的在前）'
);

/* 跨零点分组：23:59 的提醒在 00:00 那一刻必须落进「逾期」而不是「今天」——
 * 这是「今天/明天」判定最容易写错的地方（用日差算法就会落进今天）。 */
const crossG = groupReminders(
  [
    { id: 31, remind_at: '2026-11-01 23:59:00', fired_at: null }, // 昨天深夜 → 逾期
    { id: 32, remind_at: '2026-11-02 00:30:00', fired_at: null }, // 今天凌晨 → 今天
    { id: 33, remind_at: '2026-11-03 00:30:00', fired_at: null } // 明天凌晨 → 明天
  ],
  '2026-11-02 00:00:00'
);
ok(crossG.overdue.map(r => r.id).join(',') === '31', '跨零点：昨晚 23:59 归逾期');
ok(crossG.today.map(r => r.id).join(',') === '32', '跨零点：今天 00:30 归今天');
ok(crossG.tomorrow.map(r => r.id).join(',') === '33', '跨零点：次日 00:30 归明天');

/* 月末跨月：dayAfter 不能用 UTC 解析，否则东八区会退到前一天。
 * 2026-11-30 + 1 天 = 2026-12-01；若实现把「明天」算成 11-30，这条红。 */
const monthEnd = groupReminders(
  [{ id: 41, remind_at: '2026-12-01 09:00:00', fired_at: null }],
  '2026-11-30 10:00:00'
);
ok(monthEnd.tomorrow.length === 1, '月末跨月：11-30 的「明天」能认出 12-01');

ok(groupReminders(null, '2026-11-01 10:00:00').today.length === 0, '非数组入参 → 空桶，不抛');
ok(
  groupReminders([{ id: 1, remind_at: '', fired_at: null }], '2026-11-01 10:00:00').today.length === 0,
  '无提醒时间的行被丢弃（不塞进今天充当幽灵待办）'
);

console.log('\n[4] 扁平化 flattenSchedule');

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · flatten 断言随「fired 不隐藏」改写：已触发 id=5 留在今天桶参与展示，rows 由 4 条变 5 条 */
const flat = flattenSchedule(g, 5);
ok(
  flat.rows.map(r => r.id).join(',') === '1,5,2,3,4',
  '顺序：逾期 → 今天（含已触发 5）→ 明天 → 更晚（Beta.412 不清除提醒，id=5 仍显示）'
);
ok(flat.rows[0].group === 'today', '★ 每行带分组标记（渲染层据此上色 / 标逾期）；首行属 today');
ok(
  flat.rows.map(r => r.group).join(',') === 'today,today,today,tomorrow,later',
  '★ 五行的分组标记依次为 today / today / today / tomorrow / later（5 为已触发项，仍归 today）'
);
/* 逾期标记也要真的出现一次：喂一条往期数据，确认 group 是 overdue 而不是恒为 today */
ok(
  flattenSchedule(groupReminders([{ id: 9, remind_at: '2026-10-01 08:00:00', fired_at: null }], '2026-11-01 10:00:00'), 5)
    .rows[0].group === 'overdue',
  '★ 往期项的行分组标记是 overdue（渲染层据此标红）'
);
ok(flat.more === 0, '未超出上限时 more = 0');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 已触发行现在留在日程里（时间到态），不再断言它被剔除 */
ok(flat.rows.some(r => r.id === 5 && r.fired_at), '★ 已触发的行仍出现在日程里（Beta.412 不清除提醒，渲染为「时间到」态）');

const capped = flattenSchedule(g, 2);
ok(capped.rows.length === 2, '上限 2 → 只出 2 行');
ok(capped.more === 3, '更多提示 more = 3（5 条截到 2 条，剩 3 条，用于「+3」收口）');

/* limit 传 0 / 负数 / 非数字：不能把卡片变成空白。
 * 0 会被 `|| 5` 当成未传 → 走默认 5（与「不传」等价），负数由 max(1) 兜底。
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 行数基数由 4 变 5（fired 不剔除），同步改写预期 */
ok(flattenSchedule(g, 0).rows.length === 5, 'limit=0 走默认 5（不把卡片空掉）');
ok(flattenSchedule(g, -3).rows.length === 1, 'limit 负数 → 至少 1 行');
ok(flattenSchedule(g, 'abc').rows.length === 5, 'limit 非数字 → 按默认 5，不抛');

console.log('\n[5] 时间口径辅助');

ok(hhmm('2026-11-01 09:05:00') === '09:05', 'hhmm 取到分钟并补零');
ok(dayOf('2026-11-01 23:59:59') === '2026-11-01', 'dayOf 只取日期部分');
ok(hhmm('') === '' && dayOf(null) === '', '空值返回空串，不产生 "undefined" 字样');

/* timefmt 是唯一来源：schedule.js 不得自己再切一遍字符串。
 * 这条用「改输入能否同步体现」间接证明它真走 timefmt（若内联 padStart 也不会红，
 * 但至少能证明行为一致）。 */
const tf = timefmtMod;
ok(
  hhmm('2026-11-01 09:05:00') === tf.minuteOf('2026-11-01 09:05:00'),
  'hhmm 与 timefmt.minuteOf 同口径'
);
ok(
  dayOf('2026-11-01 09:05:00') === tf.dateOnly('2026-11-01 09:05:00'),
  'dayOf 与 timefmt.dateOnly 同口径'
);
ok(tf.dayAfter('2026-12-31') === '2027-01-01', 'timefmt.dayAfter 跨年 +1 天正确');

/* 反向断言：用「本地分量构造 + setDate 推进」这种**不经过时区换算**的算法算出期望值，
 * 与被测实现对比。若有人把实现换回裸 new Date(日期串) / toISOString().slice(0,10)，
 * 在 UTC 以西的时区（如 UTC-5）就会差一天，本段会红。容器在 UTC+8 时两者恰好同解，
 * 所以这里额外打印一次本地时区，便于在 CI（可能非 +8）里定位。 */
function localNextDay(s) {
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + 1);
  const p = n => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}
ok(
  tf.dayAfter('2026-11-30') === localNextDay('2026-11-30'),
  '★ dayAfter 与本地分量算法同解（不受 UTC 解析影响）'
);
ok(
  tf.dayAfter('2026-03-31') === localNextDay('2026-03-31') && tf.dayAfter('2026-03-31') === '2026-04-01',
  '★ 月末短月推进正确（03-31 → 04-01，不落到 04-31）'
);
ok(tf.dayAfter('') === '' && tf.dayAfter(null) === '', 'dayAfter 空值返回空串');
ok(tf.dayAfter('2026-12-31 23:59:59') === '2027-01-01', 'dayAfter 带时辰也能只按日期部分推进');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
try {
  rmSync(TMP, { recursive: true, force: true });
} catch (e) {}
process.exit(fail ? 1 : 0);
