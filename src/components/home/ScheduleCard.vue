<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.408 · 日程标题移到卡外（与最近文档/便签板同风格），行图标按三态区分（未到/准备到/过期） -->
<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 空态区分「抓取失败/真没提醒」，失败态给重试入口（loadError prop + emit retry） -->
<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.411 · 套单根容器修标题离卡片太远（index：详见 template/style 就近标注） -->
<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.411 · 套单根 .sch-root：标题与卡片回到同一块级流，间距只走 .section-title 的 10px，消除父级 flex gap 插进来的 16px -->
  <div class="sch-root">
  <!-- ★ Beta.408 需求③：日程标题从卡片内搬到卡片**外**。
       原先把 .sch-head 塞在带底色/描边的 .sch 卡片里，标题顶边比左列「最近文档」
       的卡外标题低了一截 —— 两列卡片看着就没对齐。现在标题独立成 .sch-title-row，
       复用全局 .section-title 的图标+文字语言（与 RecentPosts / NotesBoard 同源），
       卡片壳 .sch 从标题下方开始，顶部自然与左列对齐。 -->
  <div class="sch-title-row section-title">
    <Icon name="alarm" :size="15" />
    <span class="sch-title">{{ t('home.schedule') }}</span>
    <!-- 计数是「还有几条待办」，不是全部条数：已触发的不该继续催 -->
    <span class="sch-count" v-if="total">{{ total }}</span>
  </div>

  <section class="sch">
    <!-- 空态分两支（Beta.409）：
         · loadError 非空 = 抓取失败（库未就绪/表缺失/IPC 失败），给用户独立文案 + 重试按钮，
           不再伪装成「暂无日程」——此前用户反馈「没抓取显示」却被空态误导，无从排查；
         · 否则才是真的没提醒，沿用 sch-empty + schEmpty 文案（beta398 契约守护）。 -->
    <div class="sch-empty" v-if="!rows.length && !loadError">{{ t('home.schEmpty') }}</div>
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 空态分两支，抓取失败另给文案与重试按钮 -->
    <div class="sch-load-fail" v-else-if="!rows.length && loadError">
      <span class="sch-load-fail-msg" :title="loadError">{{ t('home.schLoadFail') }}</span>
      <button type="button" class="sch-retry" @click="$emit('retry')">
        <Icon name="refresh" :size="12" />
        {{ t('home.schRetry') }}
      </button>
    </div>

    <!-- ★ Beta.399：列表区固定高度上限，不随提醒条数无限长高。
         用户原话：「日程卡片高度应得到限制，更多提醒通过点开卡片查看」。
         限高的意义：日程卡与便签板在窄屏下并排，若日程卡随条数长高，
         便签就被顶下去、两块高度错位（附图里就是这个观感）。
         超出用「+N 条」收口，点它打开详情浮层看全量。 -->
    <ul class="sch-list" v-else>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 补可访问名称/状态：文案复用既有 i18n，一处定义两处引用 -->
      <li
        v-for="r in rows"
        :key="r.id"
        class="sch-row"
        :class="'is-' + rowPhase(r)"
        :title="rowTitle(r)"
        role="button"
        tabindex="0"
        @click="$emit('open', r)"
        @keydown.enter.prevent="$emit('open', r)"
        @keydown.space.prevent="$emit('open', r)"
       :aria-label="rowTitle(r)">
        <span class="sch-time">{{ hhmm(r.remind_at) }}</span>
        <span class="sch-name">
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 三态图标改用 PhaseIcon（闹钟 + 独立徽章），不再把装饰画进闹钟画布；容器 12→14 让徽章辨得出 -->
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 三态改组合图标（alarm-dot/alert/cross），时间到态加 ax-shake 震动；★ Beta.408 建三态 / Beta.412 方案B：未到圆点 / 时间到感叹号 / 过期 x，颜色之外各有形状线索 -->
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 去掉 .is-soon 与 ax-shake：四态形状与跳动已收进 PhaseIcon（全站同源），组件侧不再各挂一份动效 -->
          <PhaseIcon v-if="rowPhase(r)" :phase="rowPhase(r)" :size="14" class="sch-phase-icon" />
          {{ r.title || t('home.schNote') }}
        </span>
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 卡内 later 组标签改动态「还有N天」 -->
        <span class="sch-tag">{{ rowTag(r) }}</span>
      </li>
    </ul>

    <!-- 超出部分：可点的「+N」直接打开详情浮层（用户要求「更多提醒通过点开卡片查看」）。
         用 button 而不是普通 div：它是唯一能看到全部提醒的入口，必须可聚焦、可键盘触发。 -->
    <button v-if="more > 0" type="button" class="sch-more" @click="openAll">
      {{ t('home.schMore', { n: more }) }}
    </button>

    <!-- 详情浮层：全部提醒按时间排序，分组显示 -->
    <Mask v-if="allOpen" mask-class="modal-mask" @close="allOpen = false">
      <div
        class="modal sch-all"
        role="dialog"
        aria-modal="true"
        :aria-label="t('home.schAllTitle')"
        @keydown.esc.stop.prevent="allOpen = false"
      >
        <div class="modal-head">
          <h3 class="title">{{ t('home.schAllTitle') }}</h3>
          <button
            class="modal-close"
            type="button"
            :aria-label="t('ui.modalClose')"
            :title="t('ui.modalClose')"
            @click="allOpen = false"
          >
            <Icon name="x" :size="16" />
          </button>
        </div>
        <div class="modal-body sch-all-body">
          <template v-for="g in allGroups" :key="g.key">
            <div v-if="g.items.length" class="sch-all-group">
              <div class="sch-all-group-title" :class="'is-' + g.key">
                <Icon v-if="g.key === 'overdue'" name="warn" :size="12" />
                {{ g.title }}
                <span class="sch-all-n">{{ g.items.length }}</span>
              </div>
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 补可访问名称/状态：文案复用既有 i18n，一处定义两处引用 -->
              <ul class="sch-all-list">
                <li
                  v-for="r in g.items"
                  :key="r.id"
                  class="sch-all-row"
                  :class="'is-' + g.key"
                  :title="rowTitle(r)"
                  role="button"
                  tabindex="0"
                  @click="openOne(r)"
                  @keydown.enter.prevent="openOne(r)"
                  @keydown.space.prevent="openOne(r)"
                 :aria-label="rowTitle(r)">
                  <span class="sch-time">{{ timeOf(r.remind_at) }}</span>
                  <span class="sch-name">
                    {{ r.title || t('home.schNote') }}
                  </span>
                  <span class="sch-tag">{{ r.entity_type === 'note' ? t('home.schNote') : '' }}</span>
                </li>
              </ul>
            </div>
          </template>
        </div>
      </div>
    </Mask>
  </section>
  </div>
</template>

<script setup>
/**
 * 首页日程卡（Beta.398 建 / Beta.399 限高 + 详情浮层）。
 *
 * 用户原话：「首页便签上方新增日程卡片」；Beta.399 追加：
 *   「日程卡片排版没对齐，且日程卡片高度应得到限制，更多提醒通过点开卡片查看，
 *     提醒按时间远近排序」。
 *
 * 【为什么限高】
 *   窄屏下日程卡与便签板并排（见 Home.vue 的 .home-right 断点）。若日程卡
 *   随条数无限长高，两列高度会严重错位；而且「瞄一眼」的卡片不该占掉半屏。
 *   故列表固定 MAX_ROWS 行，超出用 +N 收口，全量去详情浮层看。
 *
 * 【为什么浮层里不再限行】
 *   浮层是「我要看全部」的明确意图，再截断就失去了它存在的意义。
 *   浮层内容仍按同一套分组与排序（复用 groupReminders，不另写一份排序）。
 *
 * 【排序口径】
 *   逾期 → 今天 → 明天 → 更晚；每组内按 remind_at 升序（最该处理的最前）。
 *   逾期组里最老的排最前 —— 拖得最久的先处理，这是「按时间远近排序」的直接落地。
 *   实现全部在 utils/schedule.js 的纯函数里，组件不再排序一次。
 */
import { computed, ref } from 'vue';
import Icon from '../Icon.vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 引入 PhaseIcon（三态图标的唯一渲染入口） */
import PhaseIcon from '../PhaseIcon.vue';
import Mask from '../Mask.vue';
import { t } from '../../i18n';
import { localMinuteTz } from '../../utils/timefmt';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 引入 daysUntil 供「还有N天」标签 */
// 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 不再引入 PHASE_ICON（图标键映射只在 PhaseIcon 内使用）
import { groupReminders, flattenSchedule, hhmm, timeOf, phaseOf, daysUntil } from '../../utils/schedule';

const props = defineProps({
  items: { type: Array, default: () => [] },
  /* 当前时间串由调用方给：组件内取 new Date() 会让渲染不可预期（测试也无从断言） */
  now: { type: String, default: '' },
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · props 新增 loadError，供空态区分失败与真空
   * ★ Beta.409：抓取失败信息（来自 useReminders.error）。空态据此区分
   *   「真没提醒」与「抓取失败」——后者给重试入口，不让用户对着空态猜。 */
  loadError: { type: String, default: '' }
});
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · emits 新增 retry，失败态可请求重拉
const emit = defineEmits(['open', 'retry']);

/* 卡片里最多几行。4 行 + 头 + 可能的 +N ≈ 190px，
 * 与便签板一块（130px 卡 + 标题 + 间距 ≈ 200px）大致齐平，
 * 并排时不至于一边高一边矮。 */
const MAX_ROWS = 4;

const groups = computed(() => groupReminders(props.items, props.now));
const flat = computed(() => flattenSchedule(groups.value, MAX_ROWS));
const rows = computed(() => flat.value.rows);
const more = computed(() => flat.value.more);

/** 待办总数（不含已触发）：标题右边的数字，表示「还有几条要处理」 */
const total = computed(
  () => groups.value.overdue.length + groups.value.today.length + groups.value.tomorrow.length + groups.value.later.length
);

/* ── 详情浮层 ── */
const allOpen = ref(false);
const LABEL_KEY = { overdue: 'home.schOverdue', today: 'home.schToday', tomorrow: 'home.schTomorrow', later: 'home.schLater' };

/** 浮层里的分组（顺序与卡片一致；空组不渲染） */
const allGroups = computed(() => {
  const g = groups.value;
  return ['overdue', 'today', 'tomorrow', 'later'].map(key => ({
    key,
    title: t(LABEL_KEY[key]),
    items: g[key] || []
  }));
});

function groupLabel(k) {
  return t(LABEL_KEY[k] || 'home.schLater');
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 新增 rowTag：later 组按日期算「还有N天」，其余组沿用静态标签
 * 用户原话「日程卡片『更晚』改为还有几天」。天数由 daysUntil 纯函数算（复用，不在组件里重算日期差）。 */
function rowTag(r) {
  if (r.group === 'later') {
    const n = daysUntil(r.remind_at, props.now);
    return t('home.schInDays', { n });
  }
  return groupLabel(r.group);
}
/* ★ Beta.408 需求④：把每条提醒映射为三态相位（图标键的映射已收归 PhaseIcon）。
 * 用 now（父组件随提醒一同刷新）判相位，不用组件内 new Date()（渲染可预期、测试可断言）。
 * 已触发（fired）不会进 rows，无需额外处理。 */
function rowPhase(r) {
  return phaseOf(r.remind_at, props.now);
}
// 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 删除 rowIcon：图标键的查表已收归 PhaseIcon，日程行只提供 rowPhase
function openAll() {
  allOpen.value = true;
}
function openOne(r) {
  allOpen.value = false;
  emit('open', r);
}
/** 悬停给全量信息：标题可能被省略号截断，这里补完整时间与来源 */
function rowTitle(r) {
  const kind = r.entity_type === 'note' ? t('home.schNote') : '';
  return `${localMinuteTz(r.remind_at)}${kind ? ' · ' + kind : ''} · ${r.title || t('home.schNote')}`;
}
</script>

<style scoped>
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.411 · 单根容器 .sch-root：块级流让标题—卡片间距同源 .section-title(10px)，不再被 .home-right 的 flex gap(16px) 打散 */
.sch-root {
  min-width: 0;
}
/* 卡片壳与 StatCards 的 .panel 同形（scoped 类不能跨组件复用，故按同一组变量对齐） */
.sch {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 11px 13px;
  /* 卡片自身也是弹性列：列表区 flex:1，头与「+N」固定高度，
   * 这样宽屏两列布局时，卡片能被便签板拉齐到同高，而列表区自己不出滚动条。 */
  display: flex;
  flex-direction: column;
  min-width: 0;
}
/* ★ Beta.408 需求③：卡外标题行复用全局 .section-title 的字号/字重/间距，
 * 这里只补两件事：计数推到右边、顶部间距与左列 section-title 对齐。
 * 卡片 .sch 从标题下方开始，顶部与「最近文档」卡片齐平。 */
.sch-title-row {
  /* 不设 margin-top：全局 .section-title 已有 22px 0 10px，与左列同源 */
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text);
}
.sch-title {
  flex: 1 1 auto;
  min-width: 0;
}
.sch-count {
  font-size: var(--fs-xs);
  font-weight: var(--fw-medium);
  color: var(--text-2);
  background: var(--surface-2);
  border-radius: 999px;
  padding: 0 7px;
  line-height: 17px;
  font-variant-numeric: tabular-nums;
}
.sch-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  /* ★ 限高：行数已在 flattenSchedule 里截到 MAX_ROWS，这里再加一道 max-height
   *   作为「行高变动 / 字体放大 / 语言换行导致行变高」的兜底，超出滚动而不是撑破卡片。 */
  max-height: 156px;
  overflow-y: auto;
  /* 滚动条不占位时内容会横向跳动，用 stable 固定 */
  scrollbar-gutter: stable;
}
/* 三列：时间定宽（tabular-nums 对齐）· 标题可收缩 · 状态不缩。
   标题列必须 minmax(0,1fr)：裸 1fr 的最小尺寸取 min-content，长标题会撑破卡片
   （右列下限 300px，这一条是硬约束）。
   ★ Beta.399：对齐方式从 baseline 改 center —— 逾期行里有 12px 图标，
     baseline 对齐会让这一行的文字比同行其它行低一截，看起来「没对齐」。 */
.sch-row {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding: 4px 6px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: background 0.12s;
}
.sch-row:hover {
  background: var(--btn-ghost-hover);
}
.sch-row:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -1px;
}
.sch-time {
  font-size: var(--fs-xs);
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
  /* 42px 定宽列里 'HH:mm' 与 'MM-DD' 都放得下，统一等宽数字避免抖动 */
  letter-spacing: 0;
}
.sch-name {
  /* ★ 为什么是 block + 内部图标 inline-block，而不是 inline-flex：
   *   inline-flex 容器的 text-overflow 对子元素无效（省略号不生效），
   *   而文档标题必须能截断。改成 block 后，文字是块里的行内内容，
   *   text-overflow: ellipsis 正常生效；告警图标改为 inline-block 并
   *   vertical-align 对齐，与文字同基线、且不参与截断（宽度先被它占掉）。 */
  display: block;
  min-width: 0;
  font-size: var(--fs-sm);
  line-height: 1.45;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sch-phase-icon {
  display: inline-block;
  vertical-align: -1px;
  margin-right: 3px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 删除 .is-soon / ax-shake
 * —— 用户 2026-12-02 改口径：「准备到 = 实心强调色 + 感叹号 + 快速跳动」。
 * 跳动（ax-hop）与减少动效的关闭都收进 PhaseIcon，本组件只留定位与间距；
 * 否则「日程行震、便签不震」两套动效，同一状态在不同页面表现不一致。 */
/* 逾期用告警色 + 前导图标：颜色之外还有形状线索（色盲可辨）——
   beta398 契约守护 .is-overdue 用 --danger，保留。 */
.sch-row.is-overdue .sch-time,
.sch-row.is-overdue .sch-name {
  color: var(--danger);
}
/* ★ Beta.408 需求④：三态语义色（token，不写死 hex）+ 不同图标形状。
   准备到=强调色（快到了要留意）、未到=次要色（还早）、过期=告警色（上面）。 */
.sch-row.is-soon .sch-time,
.sch-row.is-soon .sch-name {
  color: var(--accent);
}
.sch-row.is-future .sch-time {
  color: var(--text-3);
}
.sch-tag {
  font-size: var(--fs-xs);
  color: var(--text-3);
  white-space: nowrap;
}
.sch-row.is-overdue .sch-tag {
  color: var(--danger);
}
.sch-empty {
  padding: 14px 10px;
  text-align: center;
  font-size: var(--fs-sm);
  color: var(--text-3);
  border: 1.5px dashed var(--border-strong);
  border-radius: var(--radius-sm);
  /* ★ Beta.405：取消 Beta.362 的 flex:1 撑满。两列布局下卡片是内容高度，
   *   不再与便签板强行等高；空态给一个自然下限即可，不再拉成巨型虚线框。 */
  min-height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 新增抓取失败态样式（告警色虚线框 + 重试按钮）
 * ★ Beta.409：抓取失败态。与 sch-empty 同形（虚线框自然高度），
 *   但语义不同：这里有一句失败说明 + 一个重试按钮，颜色走告警色提示「出了状况」。 */
.sch-load-fail {
  padding: 12px 10px;
  text-align: center;
  font-size: var(--fs-sm);
  color: var(--danger);
  border: 1.5px dashed var(--danger);
  border-radius: var(--radius-sm);
  min-height: 64px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.sch-load-fail-msg {
  line-height: 1.4;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 新增失败态重试按钮样式（含 hover/focus/reduced-motion）
 * 重试按钮：复用全局 .btn 手感，尺寸压到卡内可用宽度；hover 变色（按钮不做按压缩放，用户明确否掉） */
.sch-retry {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border: 1px solid var(--danger);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--danger);
  font-size: var(--fs-xs);
  font-family: var(--font-ui);
  cursor: pointer;
  transition: background 0.12s;
}
.sch-retry:hover {
  background: var(--btn-ghost-hover);
}
.sch-retry:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
/* 减弱动效：重试按钮底色不再缓动 */
@media (prefers-reduced-motion: reduce) {
  .sch-retry {
    transition: none;
  }
}
/* 「+N 条」：做成整行的按钮，点击区域够大，不是一小段文字 */
.sch-more {
  margin-top: 6px;
  width: 100%;
  padding: 3px 6px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  text-align: right;
  font-size: var(--fs-xs);
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.sch-more:hover {
  color: var(--accent);
  background: var(--btn-ghost-hover);
}
.sch-more:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -1px;
}

/* ── 详情浮层 ── */
.sch-all {
  width: 420px;
  max-width: calc(100vw - 48px);
}
.sch-all-body {
  /* 浮层自身限高：提醒再多也不超出屏幕，内部滚动 */
  max-height: min(60vh, 460px);
  overflow-y: auto;
  padding-top: 2px;
}
.sch-all-group + .sch-all-group {
  margin-top: 12px;
}
.sch-all-group-title {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
  color: var(--text-2);
  margin-bottom: 4px;
}
.sch-all-group-title.is-overdue {
  color: var(--danger);
}
.sch-all-n {
  font-weight: var(--fw-medium);
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
.sch-all-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.sch-all-row {
  display: grid;
  /* 浮层比卡片宽，时间列给到 88px 以放下 'MM-DD HH:mm'，
   * 同一组内时间对齐才好扫（用户要求「按时间远近排序」，对齐了才看得出远近）。 */
  grid-template-columns: 88px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: background 0.12s;
}
.sch-all-row:hover {
  background: var(--btn-ghost-hover);
}
.sch-all-row:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -1px;
}
.sch-all-row.is-overdue .sch-time,
.sch-all-row.is-overdue .sch-name {
  color: var(--danger);
}
/* 减弱动效：悬停底色不再缓动（反馈仍在，只是不渐变） */
@media (prefers-reduced-motion: reduce) {
  .sch-row,
  .sch-all-row {
    transition: none;
  }
}
</style>
