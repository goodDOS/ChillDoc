<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 首页恢复左右两列（日程在便签上方），移除三列并排与 stretch 等高 -->
<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 提醒抓取收敛到 useReminders 单一来源，error/retry 传给日程卡 -->
<template>
  <div>
    <div class="page-head">
      <div>
        <h1>{{ greet }}，{{ store.user.name }}</h1>
        <div class="desc">{{ today }} · {{ t('home.dataLocalAudited') }}</div>
      </div>
      <div class="spacer"></div>
      <!-- ★ 需求：首页右上角「新建文档」按钮，复用分区页样式（btn btn-primary） -->
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · data-mcp-id 显式标注：只有标了的按钮才允许 MCP 远程点击（见 composables/useUiAct.js） -->
      <button class="btn btn-primary" data-mcp-id="new-post" @click="newPost" :disabled="!store.writable">{{ t('region.newPost') }}</button>
    </div>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · AI 账户首页顶部使用说明卡片：
     * 仅 AI 测试账户显示，告诉用户当前在全权沙盒、能力边界与如何退出。真人账户不渲染。 -->
    <div v-if="store.user.kind === 'ai-test'" class="ai-tip-card card" role="status">
      <Icon name="key" :size="16" />
      <div class="ai-tip-text">
        <b>{{ t('home.aiAccountTipTitle') }}</b>
        <span>{{ t('home.aiAccountTipBody') }}</span>
      </div>
    </div>

    <StatCards :stats="stats" :lan="lan" />

    <div class="home-cols">
      <div class="home-left">
        <!-- 登录统计已搬入 StatCards 网格（Beta.376：与其它统计卡同网格尺寸） -->
        <RecentPosts :recent="stats.recent" @open="id => goto('post', { id })" />
      </div>
      <div class="home-right">
        <!-- ★ Beta.398：日程卡放在便签**上方**（用户原话「首页便签上方新增日程卡片」）。
             不塞进 NotesBoard：那张卡的职责是便签 CRUD，日程是另一张表，
             混在一起会让一个组件持有两套数据源与刷新逻辑。
             ★ Beta.399：窄屏下这两张卡改**并排**（见 .home-right 的断点注释）。 -->
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 日程卡接收 error 与 retry，失败态可视化且可重试 -->
        <ScheduleCard
          :items="reminders"
          :now="nowStr"
          :load-error="remindersError"
          @retry="retryReminders"
          @open="onOpenReminder"
        />
        <NotesBoard />
      </div>
    </div>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 日程卡点行弹编辑框：复用 ReminderDialog 改时间/验码删除，showOpen 保留跳来源入口 -->
    <!-- 编辑目标为 null 时不挂载：ReminderDialog 的 initial/ref 在 setup 里一次性取初值，换目标必须重建实例 -->
    <ReminderDialog
      v-if="remindEditTarget"
      :entity-type="remindEditTarget.entity_type"
      :entity-id="remindEditTarget.entity_id"
      :initial="remindEditTarget"
      show-open
      @saved="onRemindSaved"
      @open-source="openRemindSource(remindEditTarget)"
      @close="remindEditTarget = null"
    />
  </div>
</template>

<script setup>
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.410 · 新增 watch——提醒变化时同步 nowStr（跨零点分组口径）
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.415 · 引入事件名常量（便签来源打开浮窗，与 NotesBoard 同源）
import { store, goto, bus, OPEN_NOTE_SOURCE } from '../store';
import { run } from '../feedback';
import { A } from '../api';
import StatCards from '../components/home/StatCards.vue';
import RecentPosts from '../components/home/RecentPosts.vue';
import NotesBoard from '../components/home/NotesBoard.vue';
import ScheduleCard from '../components/home/ScheduleCard.vue';
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 日程卡点行复用 ReminderDialog 改时间/删除（不再自写编辑逻辑）
import ReminderDialog from '../components/ReminderDialog.vue';
import { localTime, tzLabel } from '../utils/timefmt';
import { usePolling } from '../composables/usePolling';
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.410 · 新增 useReminders——提醒清单单一来源（Beta.409 收敛，本轮补就近标注）
import { useReminders } from '../composables/useReminders';
import { t } from '../i18n';
import { requestNewPost } from '../composables/useNewPost';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · AI 账户说明卡片图标（key=全权身份，icon-semantics：贴合语义） */
import Icon from '../components/Icon.vue';

const stats = ref({
  posts: 0,
  regions: 0,
  cats: 0,
  tags: 0,
  fields: 0,
  users: 0,
  notes: 0,
  last7: [],
  recent: [],
  new7: 0,
  newPrev7: 0,
  uncat: 0,
  drafts: 0,
  trash: 0,
  abnormal7: 0,
  lastBackupAt: null,
  encrypted: false,
  storageBytes: 0,
  storagePath: '',
  storageDrive: '',
  onSystemDrive: false,
  usageToday: 0,
  usage7: [],
  usagePrev7: [],
  loginTodayTimes: 0,
  loginTimes7: 0,
  loginLastAt: null,
  loginFailToday: 0,
  /* 近 7 日登录心跳图数据（每天一组登录时刻）。后端 stats.homeStats 返回，
   * 组件侧另有 Array.isArray 兜底，这里给初值只是让首帧不闪。 */
  loginDays7: []
});

// 局域共享概览（首页卡片），由 lan:myStats 提供
// visitor7 / visitorToday 为按 IP 去重后的访客数（排除本机自浏览）；postView7 为近 7 日文档浏览量
const lan = ref({
  enabled: false,
  sharedRegionCount: 0,
  postCount: 0,
  visitor7: 0,
  visitorToday: 0,
  postView7: 0,
  postViewToday: 0
});

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 抓取收敛到 useReminders 单一来源，读取 error/reload
 * ★ 日程卡数据（Beta.398 建 / Beta.409 收敛到单一来源）★
 * Beta.409：不再在本页自写一套 A.reminders()/loadReminders —— 那与
 * useReminders（PostCard 等已用）构成同一份数据的两处抓取，违反单一来源铁律，
 * 且旧 loadReminders 用 `catch(e){}` 静默吞错，抓取失败用户只能看到空态。
 * 现在统一走 useReminders：它暴露 error 态并记 ERROR 日志，失败可视化、可重试。 */
const { list: reminders, error: remindersError, reload: reloadReminders } = useReminders();

/* nowStr 与 reminders 一起刷新：分组（今天/明天/逾期）依赖「现在几点」，
 * 只更新数据不更新 now，跨零点后卡片会一直停在昨天的分组里。
 * 直接复用 timefmt.localTime：与库里存的口径（'YYYY-MM-DD HH:MM:SS' 本地墙钟串）
 * 必须一模一样，才能和 remind_at 做字符串比较；自己拼一份迟早错位。 */
const nowStr = ref(localTime());
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 用 watch(reminders) 统一驱动 nowStr 刷新
 * 每次提醒清单刷新（首帧 / 轮询 / 手动重试）都同步 nowStr，
 * 跨零点后分组才跟着走 —— 与 Beta.398 同口径，只是刷新点改由 watch 统一驱动。 */
watch(reminders, () => {
  nowStr.value = localTime();
});

/** 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 新增失败态重试入口，强制重拉提醒清单 */
function retryReminders() {
  reloadReminders();
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 日程卡点行改为就地编辑：持有编辑目标弹 ReminderDialog，不再直接 goto
 * 用户原话「可在日程卡片里改时间和删除」。旧行为点行直接跳文档，跳过去了也改不了这条提醒。
 * 现在点行弹编辑框（改时间 + 验码删除都复用 ReminderDialog 单一来源），跳来源的能力挪到弹窗内「打开来源」显式触发。 */
const remindEditTarget = ref(null);
/** 点日程行：把整条提醒作为编辑目标，弹 ReminderDialog */
function onOpenReminder(r) {
  if (!r) return;
  remindEditTarget.value = r;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 保存/删除后走 useReminders.reload 单一来源刷新，并广播联动 */
/** 提醒弹窗保存或删除成功后：重拉提醒清单（单一来源）+ 广播 refresh 让便签/统计联动 + 关弹窗 */
function onRemindSaved() {
  remindEditTarget.value = null;
  reloadReminders();
  bus.emit('refresh');
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 弹窗「打开来源」：文档跳 post、便签 refresh（承接旧点行跳转语义） */
/** 从编辑弹窗显式跳到提醒来源：文档跳过去，便签回首页（便签没有独立页面） */
function openRemindSource(r) {
  if (!r) return;
  remindEditTarget.value = null;
  if (r.entity_type === 'post' && r.entity_id) {
    goto('post', { id: r.entity_id });
    return;
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.415 · 便签没有独立页面，但有放大阅读浮窗（NotesBoard 的 NoteReader）。
   * 发事件带 entity_id：NotesBoard 监听后按 id 定位便签并 openReader 打开浮窗。
   * 由 Home（持有日程编辑弹窗）发、NotesBoard（持有浮窗）收，各自职责单一。 */
  if (r.entity_type === 'note' && r.entity_id) {
    bus.emit(OPEN_NOTE_SOURCE, r.entity_id);
  }
  /* 只可能是 post/note 两种（reminders 表 CHECK 约束），无需第三分支兜底。 */
}

const greet = computed(() => {
  const h = new Date().getHours();
  return h < 6
    ? t('home.greetDawn')
    : h < 12
      ? t('home.greetMorning')
      : h < 14
        ? t('home.greetNoon')
        : h < 18
          ? t('home.greetAfternoon')
          : t('home.greetEvening');
});
const today =
  new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }) +
  ` (${tzLabel()})`;

// ★ 需求：首页右上角「新建文档」——不指定分区。
//   ★ Beta.385：分区为 0 时不再进编辑页（进得去也存不下），改由 requestNewPost()
//   拦在导航之前并弹出新建分区；建完自动接着进编辑页。规则只在 useNewPost 里一份。
function newPost() {
  requestNewPost();
}

async function load() {
  const r = await run(() => Promise.all([A.homeStats(), A.lanMyStats()]), {
    then: ([s, l]) => {
      stats.value = s;
      lan.value = l || lan.value;
    }
  });
  /* 提醒首帧由 useReminders.onMounted 统一抓取（单一来源），这里不再重复拉。 */
  return r !== undefined;
}
onMounted(load);

// 首页统计定时自动刷新：聚焦时长等须实时更新（后端每 15s 落库一次）
// 后台轮询静默拉取，遇错保留上次数据，避免频繁弹 toast
const POLL_MS = 15000;
async function poll() {
  try {
    const [s, l] = await Promise.all([A.homeStats(), A.lanMyStats()]);
    if (s) stats.value = s;
    if (l) lan.value = l;
  } catch (e) {}
  // 提醒走同一轮询：日程卡要跟着到点状态变（逾期→今天 的切换靠它）
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 轮询改用 useReminders.reload 单一来源
  // Beta.409：收敛到 useReminders 的 reload（单一来源；失败会置 error 供日程卡显示）
  await reloadReminders();
}
// 轮询计时器收口到 usePolling（与 LanShare 共享分区列表轮询同一来源）：
// 卸载时自动停表，不会留下「页面切走还在打 IPC」的幽灵请求
const { start: startPoll } = usePolling(poll, POLL_MS);
onMounted(startPoll);

// 订阅全局刷新（标题栏刷新按钮）
bus.on('refresh', load);
onBeforeUnmount(() => {
  bus.off('refresh', load);
});
</script>

<style scoped>
/* ── Beta.405：恢复左右两列 ──
 * 用户原话（附图）：「这个排版就是在瞎搞」「左右两列，日程排在便签上面」。
 * Beta.362 曾用 display:contents + 三列 + align-items:stretch 把
 * 「最近文档/日程/便签」强行拉成同一行等高，副作用是日程空态与「+便签」
 * 被 flex:1 拉成巨型虚线框、一行字悬在正中 —— 正是用户否掉的观感。
 * 现在根除那套：**所有宽度统一两列** ——
 *   ┌──────────────┬────────────┐
 *   │   最近文档    │  日程       │
 *   │              │  便签       │
 *   └──────────────┴────────────┘
 *   右列内日程在上、便签在下（DOM 顺序即 Beta.398 语义）。
 *
 * 为什么不再分窄屏档：窗口最小宽 960px，两列在此宽度下
 * 「左 minmax(0,1.4fr) ≈ 600px / 右 minmax(300px,1fr) = 300px」仍成立；
 * 最近文档的单列显示由 RecentPosts.vue 自己的 .r-list 断点负责，两边不打架。
 * 每列都用 minmax(0, X)（裸 1fr 的最小尺寸取 min-content，长标题会撑破列），
 * 与 SettingsPage 的 .set-layout 同源，这是一条硬约束。 */
.home-cols {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(300px, 1fr);
  gap: 18px;
  margin-top: 6px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · AI 账户顶部说明卡片：走卡片统一间距与配色，只加语义色左边框，不改结构 */
.ai-tip-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: var(--card-gap);
  padding: 12px 14px;
  border-left: 3px solid var(--accent);
}
.ai-tip-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  line-height: 1.6;
}
.ai-tip-text b { color: var(--text); }
.ai-tip-text span { color: var(--text-2); font-size: var(--fs-sm); }
.home-left {
  min-width: 0;
}
/* 右列：日程卡与便签板纵向排列（日程上、便签下），间距走 --card-gap
   与首页其它卡片统一（ui-theme 规矩，不另发明数值）。 */
.home-right {
  display: flex;
  flex-direction: column;
  gap: var(--card-gap);
  min-width: 0;
}
</style>
