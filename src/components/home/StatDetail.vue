<template>
  <Modal :title="title" :icon="icon" max-width="560px" @close="$emit('close')">
    <div class="sd">
      <!-- ══════ 文档概览：总量 / 环比对照 / 逐日分布 / 峰值 / 分区分布 / 最近文档 ══════ -->
      <template v-if="dk === 'docs'">
        <div class="sd-kv">
          <div>
            <b>{{ d.posts }}</b><span>{{ t('home.docOverview') }}</span>
          </div>
          <div>
            <b>{{ d.todayNew }}</b><span>{{ t('home.todayNew') }}</span>
          </div>
          <div>
            <b>{{ d.new7 }}</b><span>{{ t('home.last7New') }}</span>
            <em class="delta" :class="d.deltaCls">{{ d.newSub }}</em>
          </div>
        </div>
        <!-- ★ Beta.379：以下均为小卡片未展示的明细（用户要求「不要只照搬小卡片已有信息」） -->
        <table class="sd-table sd-table-wide">
          <tbody>
            <tr>
              <td>{{ t('home.detailPrev7') }}</td>
              <td class="num">{{ newPrev7 }}</td>
            </tr>
            <tr>
              <td>{{ t('home.detailPeak') }}</td>
              <td class="num">{{ docPeak }}</td>
            </tr>
            <tr>
              <td>{{ t('home.detailAvgPerDay') }}</td>
              <td class="num">{{ docAvg }}</td>
            </tr>
            <tr>
              <td>{{ t('home.detailRange') }}</td>
              <td class="num">{{ docRange }}</td>
            </tr>
          </tbody>
        </table>
        <div class="sd-sub">{{ t('home.last7New') }}</div>
        <table class="sd-table">
          <thead>
            <tr>
              <th>{{ t('home.detailDate') }}</th>
              <th class="num">{{ t('home.detailCount') }}</th>
              <th class="num">{{ t('home.detailShare') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in last7" :key="row.label">
              <td>{{ row.label }}</td>
              <td class="num">{{ row.count }}</td>
              <td class="num">{{ share(row.count, d.new7) }}</td>
            </tr>
          </tbody>
        </table>
        <div class="sd-sub">{{ t('home.recentPosts') }}</div>
        <ul class="sd-list">
          <li v-for="p in recent" :key="p.id">
            <b>{{ p.title }}</b>
            <span>{{ p.rname }} · {{ p.cname || t('common.unclassified') }} · {{ withTz(p.updated_at) }}</span>
          </li>
          <li v-if="!recent.length" class="sd-empty">{{ t('common.empty') }}</li>
        </ul>
      </template>

      <!-- ══════ 使用时长：今日 / 近7日 / 日均 / 环比 / 逐日明细 ══════ -->
      <template v-else-if="dk === 'usage'">
        <div class="sd-kv">
          <div>
            <b>{{ formatDuration(d.focusToday) }}</b><span>{{ t('home.todayFocus') }}</span>
          </div>
          <div>
            <b>{{ formatDuration(d.focus7) }}</b><span>{{ t('common.days7') }}</span>
            <em class="delta" :class="d.focusCls">{{ d.focusDelta }}</em>
          </div>
          <div>
            <b>{{ formatDuration(avgSec) }}</b><span>{{ t('home.detailAvg') }}</span>
          </div>
        </div>
        <table class="sd-table sd-table-wide">
          <tbody>
            <tr>
              <td>{{ t('home.detailPrev7') }}</td>
              <td class="num">{{ formatDuration(prev7Sec) }}</td>
            </tr>
            <tr>
              <td>{{ t('home.detailPeak') }}</td>
              <td class="num">{{ usagePeak }}</td>
            </tr>
            <tr>
              <td>{{ t('home.detailRange') }}</td>
              <td class="num">{{ usageRange }}</td>
            </tr>
          </tbody>
        </table>
        <div class="sd-sub">{{ t('common.days7') }}</div>
        <table class="sd-table">
          <thead>
            <tr>
              <th>{{ t('home.detailDate') }}</th>
              <th class="num">{{ t('home.detailDuration') }}</th>
              <th class="num">{{ t('home.detailShare') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in usage7" :key="row.label">
              <td>{{ row.label }}</td>
              <td class="num">{{ formatDuration(Number(row.seconds) || 0) }}</td>
              <td class="num">{{ share(Number(row.seconds) || 0, totalUsageSec) }}</td>
            </tr>
          </tbody>
        </table>
      </template>

      <!-- ══════ 待整理 / 清理：完整度 + 各项占比 + 说明 ══════ -->
      <template v-else-if="dk === 'clean'">
        <div class="sd-progress">
          <div class="pbar"><div class="sd-fill" :style="{ width: d.catPct + '%' }"></div></div>
          <div class="sd-legend"><b>{{ d.catPct }}%</b> {{ t('home.categorized') }}</div>
        </div>
        <table class="sd-table">
          <thead>
            <tr>
              <th>{{ t('home.detailDate') }}</th>
              <th class="num">{{ t('home.detailCount') }}</th>
              <th class="num">{{ t('home.detailShare') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{{ t('home.uncategorized') }}</td>
              <td class="num">{{ d.uncat }}</td>
              <td class="num">{{ share(d.uncat, d.posts) }}</td>
            </tr>
            <tr>
              <td>{{ t('home.draft') }}</td>
              <td class="num">{{ d.drafts }}</td>
              <td class="num">{{ share(d.drafts, d.posts) }}</td>
            </tr>
            <tr>
              <td>{{ t('home.trash') }}</td>
              <td class="num">{{ d.trash }}</td>
              <td class="num">{{ share(d.trash, d.posts) }}</td>
            </tr>
            <tr>
              <td>{{ t('home.docOverview') }}</td>
              <td class="num">{{ d.posts }}</td>
              <td class="num">100%</td>
            </tr>
          </tbody>
        </table>
      </template>

      <!-- ══════ 安全与存储：备份 / 加密 / 存储 / 完整路径 / 异常 ══════ -->
      <template v-else-if="dk === 'security'">
        <table class="sd-table sd-table-wide">
          <tbody>
            <tr>
              <td>{{ t('home.lastBackup') }}</td>
              <td class="num">{{ d.backupVal }}<i class="msub">{{ d.backupSub }}</i></td>
            </tr>
            <tr>
              <td>{{ t('home.autoBackup') }}</td>
              <td class="num">{{ d.abStatus }}<i class="msub">{{ d.abSub }}</i></td>
            </tr>
            <tr>
              <td>{{ t('home.dataEncryption') }}</td>
              <td class="num">{{ d.encVal }}<i class="msub">{{ d.encSub }}</i></td>
            </tr>
            <tr>
              <td>{{ t('home.localStorage') }}</td>
              <td class="num">{{ d.storageStr }}</td>
            </tr>
            <tr>
              <td>{{ t('home.dbLocation') }}</td>
              <td class="num">{{ d.sysDiskVal }}</td>
            </tr>
            <tr>
              <td>{{ t('home.detailPath') }}</td>
              <td class="num path">{{ stats.storagePath || '—' }}</td>
            </tr>
            <tr>
              <td>{{ t('home.last7Abnormal') }}</td>
              <td class="num">{{ d.abnormal7 }}</td>
            </tr>
          </tbody>
        </table>
      </template>

      <!-- ══════ 局域共享：7 项真实指标 ══════ -->
      <template v-else-if="dk === 'lan'">
        <table class="sd-table sd-table-wide">
          <tbody>
            <tr>
              <td>{{ t('home.lanStatus') }}</td>
              <td class="num">{{ d.lanOn }}</td>
            </tr>
            <tr>
              <td>{{ t('home.sharedRegions') }}</td>
              <td class="num">{{ d.lanRegions }}</td>
            </tr>
            <tr>
              <td>{{ t('home.sharedPosts') }}</td>
              <td class="num">{{ d.lanPosts }}</td>
            </tr>
            <tr>
              <td>{{ t('home.last7Visitors') }}</td>
              <td class="num">{{ d.lanV7 }}</td>
            </tr>
            <tr>
              <td>{{ t('home.todayVisitors') }}</td>
              <td class="num">{{ d.lanVToday }}</td>
            </tr>
            <tr>
              <td>{{ t('home.last7PostViews') }}</td>
              <td class="num">{{ d.lanView7 }}</td>
            </tr>
            <tr>
              <td>{{ t('home.detailTodayViews') }}</td>
              <td class="num">{{ lan.postViewToday || 0 }}</td>
            </tr>
          </tbody>
        </table>
      </template>

      <!-- ══════ 登录统计：汇总 / 最近登录 / 逐日次数与时刻 / 间隔 ══════ -->
      <template v-else-if="dk === 'login'">
        <!-- ★ Beta.387：三个数字改从 stats 直取（loginToday）★
             原写法读 d.today / d.week / d.failToday / d.failCls —— 但登录统计早已抽成
             独立组件 LoginStats.vue，StatCards 的 d 返回对象里不再有这几个字段。
             结果：<b> 取到 undefined 渲染成空，页面上只剩「今日登录次数 / 近 7 日登录次数 /
             今日登录失败」三行标签，数字全丢（用户截图反馈）。
             这里与 LoginStats.vue 同源读 stats 的三个字段，不另算一份口径。 -->
        <div class="sd-kv">
          <div>
            <b>{{ loginToday }}</b><span>{{ t('home.loginTimesToday') }}</span>
          </div>
          <div>
            <b>{{ loginWeek }}</b><span>{{ t('home.loginTimes7') }}</span>
          </div>
          <div>
            <b :class="loginFailCls">{{ loginFail }}</b><span>{{ t('home.loginFailToday') }}</span>
          </div>
        </div>
        <table class="sd-table sd-table-wide">
          <tbody>
            <tr>
              <td>{{ t('home.loginLastAt') }}</td>
              <td class="num">{{ stats.loginLastAt ? withTz(stats.loginLastAt) : '—' }}</td>
            </tr>
            <tr>
              <td>{{ t('home.detailPeak') }}</td>
              <td class="num">{{ loginPeak }}</td>
            </tr>
            <tr>
              <td>{{ t('home.detailAvgPerDay') }}</td>
              <td class="num">{{ loginAvg }}</td>
            </tr>
          </tbody>
        </table>
        <!-- Beta.387：失败数同样走 loginFail（与上方数字同一来源，不再读 d.failToday） -->
        <div v-if="loginFail > 0" class="sd-warn">{{ t('home.detailFailWarn', { n: loginFail }) }}</div>
        <div class="sd-sub">{{ t('home.loginSparkTitle') }}</div>
        <table class="sd-table sd-table-wide">
          <thead>
            <tr>
              <th>{{ t('home.detailDate') }}</th>
              <th class="num">{{ t('home.detailCount') }}</th>
              <th>{{ t('home.detailTimes') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in loginDays" :key="row.date">
              <td>{{ row.date }}</td>
              <td class="num">{{ row.times.length }}</td>
              <td class="times">{{ row.times.map(x => x.slice(11, 16)).join('  ') || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </template>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 账户安全卡详情：账户/绑定本机/安全问答/操作码/最近登录 -->
      <template v-else-if="dk === 'accountSec'">
        <div class="sd-kv">
          <div><b>{{ (d && d.acctBindVal) || '—' }}</b><span>{{ t('home.acctMacBind') }}</span></div>
          <div><b>{{ (d && d.acctQaVal) || '—' }}</b><span>{{ t('home.acctSecurityQa') }}</span></div>
          <div><b>{{ (d && d.acctOpVal) || '—' }}</b><span>{{ t('home.acctOpCode') }}</span></div>
        </div>
        <table class="sd-table sd-table-wide">
          <tbody>
            <tr>
              <td>{{ t('home.acctLastLogin') }}</td>
              <td class="num">{{ stats.loginLastAt ? withTz(stats.loginLastAt) : '—' }}</td>
            </tr>
          </tbody>
        </table>
      </template>
    </div>
  </Modal>
</template>

<script setup>
import { computed } from 'vue';
import Modal from '../Modal.vue';
import { formatDuration, withTz } from '../../utils/timefmt';
import { t } from '../../i18n';
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 标题与图标映射改为与 StatCards 共用一份（原先两处逐字相同的两个对象）
import { STAT_META } from './statMeta';

const props = defineProps({
  // 'docs' | 'usage' | 'clean' | 'security' | 'lan' | 'login'
  dk: { type: String, required: true },
  /* StatCards 里已算好的展示值（环比、格式化后的备份/加密状态等）。
     这里直接复用，不另写一份 deltaPct / 格式化逻辑（no-duplicate-code）。 */
  d: { type: Object, required: true },
  stats: { type: Object, required: true },
  lan: { type: Object, default: () => ({}) }
});
defineEmits(['close']);

// 文案在渲染时求值（t 读响应式语言），不在模块加载时固化
const meta = computed(() => STAT_META[props.dk] || STAT_META.docs);
const title = computed(() => t(meta.value.title));
const icon = computed(() => meta.value.icon);

const last7 = computed(() => (Array.isArray(props.stats.last7) ? props.stats.last7 : []));
const recent = computed(() => (Array.isArray(props.stats.recent) ? props.stats.recent : []));

/* ★ Beta.387：登录统计三个汇总值 —— 与 LoginStats.vue 同源（都读 stats 的同一批字段）。
   为什么不在 StatCards 的 d 里补算：那等于把 LoginStats 已有的口径抄第二份，
   将来改统计口径就要改两处，必漏一处（no-duplicate-code）。 */
const loginToday = computed(() => props.stats.loginTodayTimes || 0);
const loginWeek = computed(() => props.stats.loginTimes7 || 0);
const loginFail = computed(() => props.stats.loginFailToday || 0);
const loginFailCls = computed(() => (loginFail.value > 0 ? 'warn' : 'ok'));
const usage7 = computed(() => (Array.isArray(props.stats.usage7) ? props.stats.usage7 : []));
const avgSec = computed(() => {
  const arr = usage7.value;
  if (!arr.length) return 0;
  return arr.reduce((a, x) => a + (Number(x.seconds) || 0), 0) / arr.length;
});
const loginDays = computed(() => {
  const arr = Array.isArray(props.stats.loginDays7) ? props.stats.loginDays7 : [];
  return arr.map(x => ({ date: x.date, times: Array.isArray(x.times) ? x.times : [] }));
});

/* ★ Beta.379：详情浮窗补充小卡片未展示的派生数据。
   全部基于后端已有字段计算（newPrev7 / usagePrev7 / last7 / usage7 / loginDays7），
   不新增接口、不虚构数值；公式与 StatCards 同源（占比/峰值/区间都是纯展示换算）。 */
const newPrev7 = computed(() => props.stats.newPrev7 || 0);
const prev7Sec = computed(() =>
  (Array.isArray(props.stats.usagePrev7) ? props.stats.usagePrev7 : []).reduce(
    (a, x) => a + (Number(x.seconds) || 0),
    0
  )
);
const totalUsageSec = computed(() =>
  usage7.value.reduce((a, x) => a + (Number(x.seconds) || 0), 0)
);

/** 占比：分母为 0 时给「—」，避免 0/0 显示 NaN。
 *  参数名不用 t —— 会遮蔽 i18n 的 t()，这里要调 t('home.detailEmpty')。 */
function share(part, whole) {
  const p = Number(part) || 0;
  const w = Number(whole) || 0;
  if (!w) return t('home.detailEmpty');
  return ((p / w) * 100).toFixed(p === w ? 0 : 1) + '%';
}

/** 极值：返回「日期 · 值」文本；全为 0 或空数组时给「暂无数据」 */
function peakOf(rows, valueOf, fmt) {
  const arr = Array.isArray(rows) ? rows : [];
  if (!arr.length) return t('home.detailPeakNone');
  let best = null;
  let bestV = -Infinity;
  for (const r of arr) {
    const v = valueOf(r);
    if (v > bestV) {
      bestV = v;
      best = r;
    }
  }
  if (!best || bestV <= 0) return t('home.detailPeakNone');
  return `${best.label || best.date || ''} · ${fmt(bestV)}`;
}

const docPeak = computed(() => peakOf(last7.value, r => Number(r.count) || 0, v => String(v)));
const docAvg = computed(() => {
  const n = last7.value.length;
  if (!n) return t('home.detailEmpty');
  const sum = last7.value.reduce((a, r) => a + (Number(r.count) || 0), 0);
  return (sum / n).toFixed(1);
});
const docRange = computed(() => {
  const arr = last7.value;
  if (!arr.length) return t('home.detailEmpty');
  const vals = arr.map(r => Number(r.count) || 0);
  return `${Math.min(...vals)} – ${Math.max(...vals)}`;
});

const usagePeak = computed(() =>
  peakOf(usage7.value, r => Number(r.seconds) || 0, v => formatDuration(v))
);
const usageRange = computed(() => {
  const arr = usage7.value;
  if (!arr.length) return t('home.detailEmpty');
  const vals = arr.map(r => Number(r.seconds) || 0);
  return `${formatDuration(Math.min(...vals))} – ${formatDuration(Math.max(...vals))}`;
});

const loginPeak = computed(() => {
  const arr = loginDays.value;
  if (!arr.length) return t('home.detailPeakNone');
  const peak = arr.reduce((a, b) => (b.times.length > a.times.length ? b : a), arr[0]);
  if (!peak.times.length) return t('home.detailPeakNone');
  return `${peak.date} · ${peak.times.length}`;
});
const loginAvg = computed(() => {
  const n = loginDays.value.length;
  if (!n) return t('home.detailEmpty');
  const sum = loginDays.value.reduce((a, r) => a + r.times.length, 0);
  return (sum / n).toFixed(1);
});
</script>

<style scoped>
.sd {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.sd-kv {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.sd-kv > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.sd-kv b {
  font-size: 22px;
  font-weight: var(--fw-bold);
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}
.sd-kv span {
  font-size: var(--fs-xs);
  color: var(--text-2);
}
.sd-kv b.warn {
  color: var(--warn);
}
.sd-kv b.ok {
  color: var(--ok);
}
.delta {
  align-self: flex-start;
  font-style: normal;
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 999px;
  color: var(--text-2);
  background: var(--surface-2);
}
.delta.up {
  color: var(--ok);
  background: var(--c-green-weak);
}
.delta.down {
  color: var(--danger);
  background: var(--danger-weak);
}
.sd-sub {
  margin-top: 4px;
  font-size: 12px;
  font-weight: var(--fw-semibold);
  color: var(--text-2);
}
.sd-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--fs-sm);
}
.sd-table th {
  text-align: left;
  font-weight: var(--fw-semibold);
  font-size: var(--fs-xs);
  color: var(--text-3);
  padding: 4px 8px;
  border-bottom: 1px solid var(--border);
}
.sd-table td {
  padding: 6px 8px;
  border-bottom: 1px solid var(--border);
  color: var(--text);
}
.sd-table tr:last-child td {
  border-bottom: none;
}
.sd-table .num {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.sd-table-wide td:first-child {
  color: var(--text-2);
}
.sd-table .path {
  font-family: var(--font-mono, monospace);
  font-size: var(--fs-xs);
  word-break: break-all;
  white-space: normal;
}
.sd-table .times {
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
  word-break: break-all;
}
.msub {
  display: block;
  font-size: var(--fs-2xs);
  color: var(--text-3);
  font-style: normal;
}
.sd-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.sd-list li {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 7px 9px;
  background: var(--surface-2);
  border-radius: var(--radius-sm);
}
.sd-list b {
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sd-list span {
  font-size: var(--fs-xs);
  color: var(--text-3);
}
.sd-empty {
  color: var(--text-3);
  font-size: var(--fs-sm);
  padding: 12px;
  text-align: center;
}
.sd-progress {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 删本地 .sd-bar 轨道样式，轨道改用全局 .pbar；填充只留配色 */
.sd-fill {
  background: var(--accent);
}
.sd-legend {
  font-size: 12px;
  color: var(--text-2);
}
.sd-legend b {
  color: var(--text);
}
.sd-line {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 9px;
  background: var(--surface-2);
  border-radius: var(--radius-sm);
  font-size: var(--fs-sm);
}
.sd-line span {
  color: var(--text-2);
}
.sd-line b {
  font-variant-numeric: tabular-nums;
}
.sd-warn {
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  font-size: var(--fs-sm);
  color: var(--warn);
  background: var(--c-orange-weak, var(--surface-2));
}
</style>
