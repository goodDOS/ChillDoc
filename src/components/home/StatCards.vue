<template>
  <div class="dash">
    <!-- 核心概览：文档总数 + 近7日新增 + 环比（原 3 张合并） -->
    <section class="panel hero" v-bind="cardProps('docs')">
      <div class="p-head"><Icon :name="STAT_META.docs.icon" :size="15" /> {{ t(STAT_META.docs.title) }}</div>
      <div class="hero-body">
        <div class="hero-num">{{ d.posts }}</div>
        <div class="hero-side">
          <div class="hstat">
            <b>{{ d.todayNew }}</b
            ><span>{{ t('home.todayNew') }}</span>
          </div>
          <div class="hstat">
            <b>{{ d.new7 }}</b
            ><span>{{ t('home.last7New') }}</span>
            <em class="delta" :class="d.deltaCls">{{ d.newSub }}</em>
          </div>
        </div>
      </div>
      <div class="panel-chart"><MiniBars :items="d.last7Bars" :height="58" unit="count" /></div>
    </section>

    <!-- 使用时长：去掉左侧大数字，改用两行小指标 + 柱状图 -->
    <section class="panel focus" v-bind="cardProps('usage')">
      <div class="p-head"><Icon :name="STAT_META.usage.icon" :size="15" /> {{ t(STAT_META.usage.title) }}</div>
      <div class="focus-body">
        <div class="hstat">
          <b>{{ formatDuration(d.focusToday) }}</b
          ><span>{{ t('home.todayFocus') }}</span>
        </div>
        <div class="hstat">
          <b>{{ formatDuration(d.focus7) }}</b
          ><span>{{ t('common.days7') }}</span
          ><em class="delta" :class="d.focusCls">{{ d.focusDelta }}</em>
        </div>
      </div>
      <div class="panel-chart"><MiniBars :items="d.focusBars" :height="58" unit="seconds" /></div>
    </section>

    <!-- 待整理 / 清理：分类完整度进度条（图形）+ 待清理计数 -->
    <section class="panel clean" v-bind="cardProps('clean')">
      <div class="p-head"><Icon :name="STAT_META.clean.icon" :size="15" /> {{ t(STAT_META.clean.title) }}</div>
      <div class="pbar"><div class="cat-fill" :style="{ width: d.catPct + '%' }"></div></div>
      <div class="cat-legend">
        <b>{{ d.catPct }}%</b> {{ t('home.categorized') }} · {{ t('home.uncategorized') }} <b>{{ d.uncat }}</b>
      </div>
      <div class="clean-chips">
        <span class="cchip"><i class="dot d-draft"></i>{{ t('home.draft') }} {{ d.drafts }}</span>
        <span class="cchip"><i class="dot d-trash"></i>{{ t('home.trash') }} {{ d.trash }}</span>
      </div>
    </section>

    <!-- 登录统计（Beta.376）：原独立卡片搬入统计网格，与其它 panel 同网格尺寸。
         原「内容构成」panel 已按用户要求删除，本卡占据它的网格位置。 -->
    <section class="panel login" v-bind="cardProps('login')">
      <div class="p-head"><Icon :name="STAT_META.login.icon" :size="15" /> {{ t(STAT_META.login.title) }}</div>
      <LoginStats :stats="stats" />
    </section>

    <!-- 安全与存储：备份/加密/存储/异常（原 4 张合并，带状态色） -->
    <section class="panel secu" v-bind="cardProps('security')">
      <div class="p-head"><Icon :name="STAT_META.security.icon" :size="15" /> {{ t(STAT_META.security.title) }}</div>
      <div class="mini-grid">
        <div class="mini">
          <b>{{ d.backupVal }}</b
          ><span>{{ t('home.lastBackup') }}</span>
          <i class="msub">{{ d.backupSub }}</i>
        </div>
        <div class="mini">
          <b :class="d.abStatusCls">{{ d.abStatus }}</b
          ><span>{{ t('home.autoBackup') }}</span>
          <i class="msub">{{ d.abSub }}</i>
        </div>
        <div class="mini">
          <b :class="d.encCls">{{ d.encVal }}</b
          ><span>{{ t('home.dataEncryption') }}</span>
          <i class="msub">{{ d.encSub }}</i>
        </div>
        <div class="mini">
          <b>{{ d.storageStr }}</b
          ><span>{{ t('home.localStorage') }}</span>
        </div>
        <div class="mini">
          <b :class="d.sysDiskCls">{{ d.sysDiskVal }}</b
          ><span>{{ t('home.dbLocation') }}</span>
          <!-- 仅系统盘告警时出小字；非系统盘不再挂完整路径（过长不好看，盘符已在上面点明） -->
          <i v-if="d.sysDiskSub" class="msub">{{ d.sysDiskSub }}</i>
        </div>
        <div class="mini">
          <b :class="d.abnCls">{{ d.abnormal7 }}</b
          ><span>{{ t('home.last7Abnormal') }}</span>
        </div>
      </div>
    </section>

    <!-- 局域共享：共享状态 / 分区 / 文档 / 访客 / 浏览量（首页入口概览，6 格正好 2×3） -->
    <section class="panel lan" v-bind="cardProps('lan')">
      <div class="p-head"><Icon :name="STAT_META.lan.icon" :size="15" /> {{ t(STAT_META.lan.title) }}</div>
      <div class="mini-grid">
        <div class="mini">
          <b :class="d.lanOnCls">{{ d.lanOn }}</b
          ><span>{{ t('home.lanStatus') }}</span>
        </div>
        <div class="mini">
          <b>{{ d.lanRegions }}</b
          ><span>{{ t('home.sharedRegions') }}</span>
        </div>
        <div class="mini">
          <b>{{ d.lanPosts }}</b
          ><span>{{ t('home.sharedPosts') }}</span>
        </div>
        <div class="mini">
          <b>{{ d.lanV7 }}</b
          ><span>{{ t('home.last7Visitors') }}</span>
        </div>
        <div class="mini">
          <b>{{ d.lanVToday }}</b
          ><span>{{ t('home.todayVisitors') }}</span>
        </div>
        <div class="mini">
          <b>{{ d.lanView7 }}</b
          ><span>{{ t('home.last7PostViews') }}</span>
        </div>
      </div>
    </section>

    <!-- 详情浮窗：六张卡共用同一份实现，按 dk 分支渲染真实数据 -->
    <StatDetail v-if="detailKey" :dk="detailKey" :d="d" :stats="stats" :lan="lan" @close="detailKey = ''" />
  </div>
</template>

<script setup>
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 卡片标题与图标改为与 StatDetail 共用一份（原先两处各写一遍）
import { STAT_META } from './statMeta';
import { computed, ref } from 'vue';
import Icon from '../Icon.vue';
import MiniBars from './MiniBars.vue';
import LoginStats from './LoginStats.vue';
import StatDetail from './StatDetail.vue';
import { formatBytes, daysAgo, formatDuration, dateOnly } from '../../utils/timefmt';
import { sumDayMinutes, deltaPct } from '../../utils/usagePct';
import { t } from '../../i18n';

const props = defineProps({ stats: { type: Object, required: true }, lan: { type: Object, default: () => ({}) } });

/* ★ Beta.376：卡片详情浮窗
   整卡可点开，展示该卡的真实明细（后端字段直出，不虚构填充）。
   用 v-bind="cardProps(key)" 统一注入 role / tabindex aria-label / 点击 / 回车，
   避免六张卡各写一遍无障碍属性（同一份交互，不复制六次）。 */
const detailKey = ref('');
/* 卡片身份（标题 key + 图标）与详情页共用 ./statMeta，不在此另列一份 */
function openDetail(key) {
  detailKey.value = key;
}
function cardProps(key) {
  return {
    role: 'button',
    tabindex: '0',
    title: t('home.viewDetail'),
    'aria-label': `${t(STAT_META[key].title)} · ${t('home.viewDetail')}`,
    onClick: () => openDetail(key),
    onKeydown: e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openDetail(key);
      }
    }
  };
}

const d = computed(() => {
  const s = props.stats || {};
  const posts = s.posts || 0;
  const new7 = s.new7 || 0;
  const newPrev7 = s.newPrev7 || 0;
  const todayNew = ((s.last7 && s.last7[6]) || {}).count || 0;

  // 近 7 日环比（文档篇数）：与时长环比共用 deltaPct，公式只此一份
  const newPct = deltaPct(new7, newPrev7);
  let newSub = t('home.deltaNone');
  let deltaCls = '';
  if (newPct !== null) {
    if (newPct > 0) {
      newSub = t('home.deltaUp', { n: newPct });
      deltaCls = 'up';
    } else if (newPct < 0) {
      newSub = t('home.deltaDown', { n: Math.abs(newPct) });
      deltaCls = 'down';
    } else {
      newSub = t('home.deltaFlat');
    }
  } else if (new7 > 0) {
    newSub = t('home.deltaNew');
  }

  // 待清理 / 分类完整度
  const uncat = s.uncat || 0;
  const drafts = s.drafts || 0;
  const trash = s.trash || 0;
  const catPct = posts > 0 ? Math.max(0, Math.min(100, Math.round(((posts - uncat) / posts) * 100))) : 100;

  // 上次备份
  const dDays = s.lastBackupAt ? daysAgo(s.lastBackupAt) : null;
  const backupVal =
    dDays == null ? t('home.notBackedUp') : dDays <= 0 ? t('common.today') : t('home.daysAgo', { n: dDays });
  const backupSub = s.lastBackupAt ? dateOnly(s.lastBackupAt) : t('home.backupAdvice');

  // 数据加密
  const encVal = s.encrypted ? t('home.enabled') : t('home.disabled');
  const encCls = s.encrypted ? 'ok' : 'warn';
  const encSub = s.encrypted ? 'AES-256-GCM' : t('home.plaintext');

  // 自动备份检测
  const ab = s.autoBackup || {};
  const abStatus = ab.enabled ? t('home.enabled') : t('home.disabled');
  const abStatusCls = ab.enabled ? 'ok' : 'warn';
  const abSub = ab.enabled
    ? t(ab.schedule === 'daily' ? 'home.daily' : 'home.weekly') + ' · ' + t('home.configured')
    : t('home.notConfigured');

  // 本地存储 / 异常
  const storageStr = formatBytes(s.storageBytes || 0);
  const abnormal7 = s.abnormal7 || 0;
  const abnCls = abnormal7 > 0 ? 'warn' : '';

  // 数据库所在磁盘。
  // ★ 展示具体根盘符（如 "D:"），而不是「数据盘」这种笼统说法 ★
  //   用户反馈：写「数据盘」看不出数据到底在哪块盘上，迁移多盘后无法一眼核实；
  //   而下方再挂一行完整路径（D:\ChillDoc\data）又太长、不好看。
  //   故取值改为盘符本身，并去掉那行小字。
  //   系统盘告警不丢：盘符文字仍按 onSys 染色（.warn），用户照样看得出「在系统盘上」。
  const onSys = !!s.onSystemDrive;
  const sysDiskVal = s.storageDrive || (onSys ? t('home.systemDrive') : t('home.dataDrive'));
  const sysDiskCls = onSys ? 'warn' : 'ok';
  const sysDiskSub = onSys ? t('home.moveOffAdvice') : '';

  // 使用时长：显示总量仍按秒（formatDuration / MiniBars 各自换算），
  // 但环比按「每日秒数先 floor 成分钟再跨天求和」算（用户口径：按分钟算）。
  // 直接对秒求和只是线性缩放、比值不变，小基数噪声（▲1660%）不会消失；
  // 按天取整后，每天不足 1 分钟的碎片归零，前 7 日回到真实可比的分钟量级。
  const focusToday = s.usageToday || 0;
  const sumSec = arr => (Array.isArray(arr) ? arr : []).reduce((a, x) => a + (Number(x.seconds) || 0), 0);
  const focus7 = sumSec(s.usage7);
  const focus7Min = sumDayMinutes(s.usage7);
  const focusPrev7Min = sumDayMinutes(s.usagePrev7);
  const focusPct = deltaPct(focus7Min, focusPrev7Min);
  let focusDelta = t('home.deltaNone');
  let focusCls = '';
  if (focusPct !== null) {
    if (focusPct > 0) {
      focusDelta = t('home.deltaUp', { n: focusPct });
      focusCls = 'up';
    } else if (focusPct < 0) {
      focusDelta = t('home.deltaDown', { n: Math.abs(focusPct) });
      focusCls = 'down';
    } else {
      focusDelta = t('home.deltaFlat');
    }
  } else if (focus7Min > 0) {
    focusDelta = t('home.deltaNew');
  }

  // 7 日柱形图数据
  const last7Bars = (s.last7 || []).map(x => ({ label: x.label, value: Number(x.count) || 0 }));
  const focusBars = (s.usage7 || []).map(x => ({ label: x.label, value: Number(x.seconds) || 0 }));

  // 局域共享概览
  // 访客数已按 IP 去重（计名不计次）且排除本机自浏览，口径由后端 lanVisitorStats 统一提供
  //
  // ★ Beta.168：5 个数字一律过 enabled 守卫。
  // 后端 lan:myStats 已在关闭态归零，这里再兜一道 —— 任一侧将来漏改，都不会
  // 回退成「共享状态=未开启，旁边却写着共享分区 4」的自相矛盾画面。
  // 为什么必须有守卫而不是只信后端：关闭时 lan.sharedRegions（勾选记录）、副本库 sdb、
  // visitorLog 三者都不清，后端若忘了按 enabled 收口就会读出关闭前的旧数据。
  const lan = props.lan || {};
  const lanOn = lan.enabled ? t('home.enabled') : t('home.disabled');
  const lanOnCls = lan.enabled ? 'ok' : 'warn';
  const lanOnNow = !!lan.enabled;
  const lanRegions = lanOnNow ? lan.sharedRegionCount || 0 : 0;
  const lanPosts = lanOnNow ? lan.postCount || 0 : 0;
  const lanV7 = lanOnNow ? lan.visitor7 || 0 : 0;
  const lanVToday = lanOnNow ? lan.visitorToday || 0 : 0;
  const lanView7 = lanOnNow ? lan.postView7 || 0 : 0;

  // ★ Beta.376：内容构成 panel 已按用户要求删除，compose 数组不再计算（避免留死数据）
  // 登录统计已抽为 independent 组件 LoginStats.vue，此处不再计算

  return {
    posts,
    new7,
    todayNew,
    newSub,
    deltaCls,
    uncat,
    drafts,
    trash,
    catPct,
    backupVal,
    backupSub,
    encVal,
    encCls,
    encSub,
    storageStr,
    abnormal7,
    abnCls,
    focusToday,
    focus7,
    focusDelta,
    focusCls,
    last7Bars,
    focusBars,
    abStatus,
    abStatusCls,
    abSub,
    sysDiskVal,
    sysDiskCls,
    sysDiskSub,
    lanOn,
    lanOnCls,
    lanRegions,
    lanPosts,
    lanV7,
    lanVToday,
    lanView7
  };
});
</script>

<style scoped>
.dash {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
  gap: 12px;
}
.panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 11px 13px;
}
/* ★ Beta.376：整卡可点开详情浮窗 —— 指针与悬停反馈给出可点线索，
   键盘 focus 有可见焦点环（无障碍：role=button + tabindex 由 cardProps 注入）。
 * ★ Beta.388：补上位移 + 阴影过渡（用户要求「首页卡片加 hover 动画」）。
 *   原先只有 border-color 与 box-shadow 两个属性在动，两者都是"原地变色"，
 *   观感上几乎察觉不到——尤其 --shadow 在 5 套主题里是极轻的一层。
 *   加上 translateY(-1px)：鼠标移上去卡片整体"抬一下"，这是可点卡片最省成本的示意，
 *   与 FavoritesPage 的 .fav-row:hover 用同一套语言（同样 -1px、同样三属性过渡），
 *   不是又发明一种动效。
 *   ★ 不用 scale：卡片内部有文字与图表，放大会让字形在栅格上重新采样、发虚。
 *   ★ 时长 0.15s 与既有过渡保持一致，不加长——悬停反馈慢半拍就会"黏"。 */
.panel {
  cursor: pointer;
  transition:
    border-color 0.15s,
    box-shadow 0.15s,
    transform 0.15s;
}
.panel:hover {
  border-color: var(--border-strong);
  box-shadow: var(--shadow);
  transform: translateY(-1px);
}
.panel:focus-visible {
  outline: none;
  border-color: var(--accent);
  box-shadow: 0 0 0 2px var(--accent-weak);
}
/* 减弱动效：位移动画归零，保留颜色与阴影反馈（信息仍在，只是不移动） */
@media (prefers-reduced-motion: reduce) {
  .panel {
    transition:
      border-color 0.15s,
      box-shadow 0.15s;
  }
  .panel:hover {
    transform: none;
  }
}
.p-head {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-2);
  font-size: 12px;
  font-weight: var(--fw-semibold);
  margin-bottom: 8px;
  letter-spacing: var(--tracking-wide);
}
.panel-chart {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed var(--border);
}

/* 核心概览 */
.hero-body {
  display: flex;
  align-items: center;
  gap: 14px;
}
.hero-num {
  font-size: 34px;
  font-weight: var(--fw-bold); /* Beta.337：原 800 无真实字形，系统字体最高 700 */
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--text);
}
.hero-side {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.hstat {
  display: flex;
  align-items: baseline;
  gap: 5px;
}
.hstat b {
  font-size: 15px;
  font-weight: var(--fw-bold);
  font-variant-numeric: tabular-nums;
}
.hstat span {
  font-size: var(--fs-xs);
  color: var(--text-2);
}
.delta {
  font-style: normal;
  font-size: 11px;
  margin-left: 4px;
  padding: 1px 7px;
  border-radius: 999px;
}
.delta.up {
  color: var(--ok);
  background: var(--c-green-weak);
}
.delta.down {
  color: var(--danger);
  background: var(--danger-weak);
}

/* 使用时长：去掉左侧大数字，两行小指标 */
.focus-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 删本地 .cat-bar 轨道样式，改挂 .pbar；填充只留 --accent 配色 */
/* 待整理 / 清理：轨道几何走全局 .pbar（Beta.426 单一来源），此处只留配色 */
.cat-fill {
  background: var(--accent);
}
.cat-legend {
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-2);
}
.cat-legend b {
  color: var(--text);
}
.clean-chips {
  margin-top: 10px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.cchip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--text-2);
  background: var(--surface-2);
  padding: 3px 9px;
  border-radius: 999px;
}
.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  display: inline-block;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.419 · 草稿/回收站圆点形状双编码：草稿保留圆、回收站改方形斜切，颜色之外再靠形状区分（色盲可辨） */
/* ★ Beta.419 P0：纯色圆点升级为形状编码。草稿=圆点、回收站=方形，
 * 二者不再只是橙/粉两色之差（红绿色盲不可辨）。形状用 currentColor 继承背景色。 */
.d-draft {
  background: var(--c-orange);
  border-radius: 50%; /* 圆 = 草稿（保留原状，作为形状基准） */
}
.d-trash {
  background: var(--c-pink);
  border-radius: 1px; /* 方 = 回收站（与草稿的圆区分） */
  transform: rotate(45deg); /* 菱形化，进一步拉开与圆的差异 */
}

/* 紧凑指标网格（内容构成 / 安全与存储 共用） */
.mini-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px 8px;
}
.mini {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.mini b {
  font-size: 18px;
  font-weight: var(--fw-bold);
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}
.mini span {
  font-size: var(--fs-xs);
  color: var(--text-2);
}
.mini .msub {
  font-size: var(--fs-2xs);
  color: var(--text-3);
  font-style: normal;
}
.mini b.ok {
  color: var(--ok);
}
.mini b.warn {
  color: var(--warn);
}

/* 登录统计样式已随卡片迁移至 LoginStats.vue */

/* 黑白线框主题：进度条斜线填充已移至全局 themes.css */
</style>
