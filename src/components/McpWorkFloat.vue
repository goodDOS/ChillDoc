<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · MCP 工作过程浮窗：订阅 [MCP] 日志行实时流动，底部暂停/终止按钮 -->
<!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 改用共享浮窗外壳（FloatShell），与运行浮窗同一份结构与样式 -->
<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 本模板块批量改动索引：标题栏补「刷新」按钮（重读工作记录 + 三态反馈）、
       正文外层加滚动跟随容器 @scroll.passive、空态拆加载/等待两态、底部尾注补「N 条 · 跟随中/已暂停跟随」。
       本批若干相邻节点共用这一行索引，逻辑与逐段说明见 script 段各自紧邻注释。 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 重设计：身份卡 / 记录区 / 控制区三段式；日志按级别分层，动态区进可访问性树 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 改用共享浮窗外壳（FloatShell） -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 按用户原话「MCP 开启后只能缩小不能关闭」：
       * closable=false 让外壳不渲染 X 关闭按钮；退出走底部「终止」。visible 单一来源 = owner===mcp。 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · sizeKey='mcp'：MCP 浮窗尺寸独立持久化，不与运行浮窗互相覆盖 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.492 · 补 ref="shell"：Beta.480 只声明未绑定，滚动定位失效 -->
  <FloatShell ref="shell" :visible="visible" :live="running" :closable="false" :default-right="'20px'" :default-bottom="'340px'" size-key="mcp">
    <template #title>
      {{ t('tools.mcpFloatTitle') }}
      <span class="fl-tag" :class="{ off: status.paused || !status.running }">{{ ownerTag }}</span>
    </template>
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 对齐运行浮窗：MCP 工作浮窗补「打开日志目录」按钮（A.logOpen 单一通道） -->
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 移植运行浮窗的「刷新」：补重读历史 + 三态反馈 -->
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.492 · 刷新按钮从 FloatShell 默认插槽移入 #actions（默认插槽不渲染） -->
    <template #actions>
      <button
        class="fl-btn"
        :class="{ spin: refreshing, ok: justOk, err: justErr }"
        :title="t('settings.refreshNow')"
        @click="refresh"
      >
        <Icon name="refresh" :size="13" :stroke="2" />
      </button>
      <button class="fl-btn" :title="t('settings.openLogDir')" @click="openLogDir">
        <Icon name="folder-open" :size="14" />
      </button>
    </template>
    <template #body>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 长任务进度区（桌面浮窗消费 mcp:progress，与 SSE 同一事件源）：
           * 进度中显示进度条 + 计数；完成后显示「已完成：tool」状态行并 toast；最久 8 秒自动收起。 -->
      <div v-if="task" class="mcp-task" :class="task.phase" role="progressbar"
        :aria-label="t('tools.mcpTaskProgress')"
        :aria-valuemin="0"
        :aria-valuemax="task.total || 100"
        :aria-valuenow="task.done || 0">
        <div class="mcp-task-head">
          <span class="mcp-task-label">{{ taskLabel }}</span>
          <span v-if="task.phase === 'running'" class="mcp-task-count">{{ task.done }}/{{ task.total || '?' }}</span>
        </div>
        <div class="pbar mcp-task-bar" aria-hidden="true">
          <div class="pg-fill" :style="{ width: task.percent + '%' }"></div>
        </div>
      </div>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 滚动跟随：日志区滚动时更新 follow，
           * 用户向上翻看历史就停止抢滚动（tail -f 的 pause-on-scroll 惯例），回到底部自动恢复跟随。 -->
      <div class="mcp-log-wrap" @scroll.passive="onBodyScroll">
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 身份卡：整块是一个 group，名字把程序与模型读全；状态点 aria-hidden 因为文字已表达 -->
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 顶部固定接入方一行：程序与模型不随日志滚走 -->
        <div v-if="status.peer" class="mcp-peer" :class="{ off: !status.peer.active }" role="group" :aria-label="peerAria">
          <i class="mcp-peer-dot" aria-hidden="true" />
          <span class="mcp-peer-prog">{{ peerText }}</span>
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.514 · 模型显示状态：声明缺失/未声明用 dim 样式灰显，声明齐全高亮 -->
          <span class="mcp-peer-model" :class="{ dim: !modelDeclared, ok: modelDeclared }">{{ modelText }}</span>
        </div>
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 日志区：role=log + aria-live，标题与条数先给语境（AI 不用猜「这一堆数字是什么」） -->
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 标题行右侧补「跟随状态」：用户一眼知道新行会不会自动跟到最新 -->
        <div class="mcp-log-head">
          <span>{{ t('tools.mcpLogTitle') }}</span>
          <span class="mcp-log-count">{{ t('tools.mcpLogCount', { n: lines.length }) }}</span>
        </div>
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 日志区 role=log + aria-live，AI 一次快照读到级别与条数 -->
        <div class="mcp-log" role="log" aria-live="polite" :aria-label="t('tools.mcpLogTitle')">
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 空态与「是否已加载」分离：重读完成前不误报「等待调用」 -->
          <div v-if="!lines.length && loaded" class="dim mcp-empty" role="status">{{ t('tools.mcpFloatEmpty') }}</div>
          <div v-else-if="!lines.length" class="dim mcp-empty" role="status">{{ t('tools.mcpLoading') }}</div>
          <div v-for="(ln, i) in parsedLines" :key="i" class="mcp-line" :class="'lv-' + ln.level">
            <span class="ml-ts">{{ ln.ts }}</span>
            <span class="ml-lv">{{ ln.level }}</span>
            <span class="ml-msg">{{ ln.msg }}</span>
          </div>
        </div>
      </div>
    </template>
    <template #foot>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 控制区成组并给名字：AI 一次快照就能读出「暂停/终止」两个按钮，不必截图猜 -->
      <div class="mcp-ctrl" role="group" :aria-label="t('tools.mcpControlLabel')">
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · data-mcp-id 让 MCP 能远程按暂停/继续（用户明确要求「点击」也在全量权力内） -->
        <button
          class="btn btn-sm mcp-btn"
          data-mcp-id="mcp-toggle-pause"
          type="button"
          :disabled="!status.running"
          :title="status.running ? '' : t('tools.mcpNoService')"
          :aria-label="status.paused ? t('tools.mcpResume') : t('tools.mcpPause')"
          @click="togglePause"
        >
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 图标语义重构：恢复运行用 rotate-cw（继续/重播），不再与全局「刷新数据」的 refresh 同形多义 -->
          <Icon :name="status.paused ? 'rotate-cw' : 'pause'" :size="13" />
          {{ status.paused ? t('tools.mcpResume') : t('tools.mcpPause') }}
        </button>
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 终止按钮解禁：删除 :disabled="!running"，服务停了也要能点它交回编辑权（暂停按钮保留禁用） -->
        <button class="btn btn-sm btn-danger mcp-btn" type="button"
          :aria-label="t('tools.mcpTerminate')"
          @click="terminate"
        >
          <Icon name="x" :size="13" /> {{ t('tools.mcpTerminate') }}
        </button>
      </div>
      <span class="mcp-epoch" role="status" aria-live="polite">{{
        status.paused ? t('tools.mcpPausedTag') : `epoch ${status.epoch}`
      }}</span>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 尾注右段「N 条 · 跟随中/已暂停跟随」：
           用户与 AI 读一次就知道「新记录会不会自动跟到最新」；与运行浮窗尾注同位置、同口径。 -->
      <span class="mcp-follow" :class="{ off: !follow }">
        {{
          t('tools.mcpFloatFoot', { n: lines.length, mode: follow ? t('tools.mcpFollowOn') : t('tools.mcpFollowOff') })
        }}
      </span>
    </template>
  </FloatShell>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { A } from '../api';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 广播 MCP 工作态给 App 挂模式类（滤镜单一来源，不重复轮询服务） */
import { bus, MCP_STATUS } from '../store';
import { t } from '../i18n';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 打开日志目录成功后给正反馈（与运行浮窗 openDir 同口径） */
import { toastInfo, toastErr } from '../feedback';
import { stamp } from '../utils/timefmt';
import Icon from './Icon.vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 共享浮窗外壳 */
import FloatShell from './FloatShell.vue';

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 删除本地 hidden 关闭态：
 *   浮窗「不能关闭」，可见性单一来源 = owner===mcp（后端写入通道状态），
 *   杜绝「本地隐藏了但 MCP 还在工作」的状态分叉。启动/轮询/终止都靠 refreshStatus 自动同步。 */
const shell = ref(null);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · running = MCP 服务是否在跑（暂停按钮可用性判据，不再用 owner） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · status 补 peer（当前接入的程序 / 版本 / 模型 + 活跃判定） */
const status = reactive({ owner: 'human', epoch: 1, paused: false, running: false, reason: 'boot', peer: null });
const visible = computed(() => status.owner === 'mcp');
const running = computed(() => status.running && !status.paused);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.494 · ownerTag 三态化：!running→未启动(复用 mcpNoService) / paused→已暂停 / else→工作中；
 * 修旧判据漏 running 导致「服务没跑仍显工作中」；!running 排最前（没跑就谈不上暂停），与 .fl-tag 的 off 灰点同源。 */
const ownerTag = computed(() =>
  !status.running
    ? t('tools.mcpNoService')
    : status.paused
      ? t('tools.mcpTagPaused')
      : t('tools.mcpTagActive')
);

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 接入方文案：
 *   active（2 分钟内有过请求）→「当前接入」，否则「上次接入」——不说「当前」以免用户以为它还连着。
 *   模型由调用方显式声明（MCP 协议不携带模型），未声明时如实显示「未声明」，绝不猜测。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.513 · 优先显示真实接入工具 tool（UA 自报 WorkBuddy），无 tool 退回 program 原路（桥接层 clientInfo 或 UA 兜底） */
const peerText = computed(() => {
  const p = status.peer;
  const name = (p && (p.tool || p.program)) || '';
  if (!name) return t('tools.mcpPeerNone');
  return t(p.active ? 'tools.mcpPeerNow' : 'tools.mcpPeerLast', { name });
});
const modelText = computed(() =>
  t('tools.mcpPeerModel', { model: modelDeclared.value ? status.peer.model : t('tools.mcpPeerUnset') })
);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.514 · 模型归属：本次会话完成过明确自报（peer.declared）且 peer.model 有值，才显示「模型：xxx」；否则一律显示「未声明」——
 *   纯 UA 请求（bridge 形态）不带模型声明，display 不能把旧模型名挂上去冒充当前模型。 */
const modelDeclared = computed(() => !!(status.peer && status.peer.declared && status.peer.model));
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 身份卡的可访问名称：程序+模型拼成一句，AI 读一次就知道「谁连着」 */
const peerAria = computed(() => `${peerText.value}，${modelText.value}`);

const lines = ref([]);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 「已加载」与「有没有行」分离：
 *   loaded=false 时显示「正在读取工作记录」，读完后才显示「等待 MCP 调用」——避免重读覆盖期间误报空态。 */
const loaded = ref(false);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 刷新三态（与运行浮窗 FloatLog 同一套语义位） */
const refreshing = ref(false);
const justOk = ref(false);
const justErr = ref(false);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 自动跟随开关：
 *   日志区贴底 → follow=true（新行自动滚到最新）；用户向上滚看历史 → follow=false（不抢滚动位置）；
 *   用户自己滚回底部 → 自动恢复跟随。这是 tail -f / DevTools Console 的 pause-on-scroll 惯例。 */
const follow = ref(true);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 日志结构化的唯一转换处：
 *  lines 仍存原始字符串（既有推入逻辑与契约不变），这里只做视图层解析；
 *  级别归一化到 info/warn/error，决定着色与 ARIA 名称，不新增第二份数据源。 */
const parsedLines = computed(() =>
  lines.value.map(s => {
    const m = /^\[([^\]]+)\]\s*\[([^\]]+)\]\s*([\s\S]*)$/.exec(s);
    if (!m) return { ts: '', level: 'info', msg: s };
    const raw = m[2].toLowerCase();
    const level =
      raw.includes('error') || raw.includes('fatal')
        ? 'error'
        : raw.includes('warn')
          ? 'warn'
          : raw === 'debug'
            ? 'debug'
            : 'info';
    return { ts: m[1], level, msg: m[3] };
  })
);

let unsubLog = null;
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 长任务进度态（mcp:progress）与退订句柄 */
let unsubProgress = null;
const task = ref(null);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 进度区文案：进度中显示工具名 + 计数，完成/失败显示状态行 */
const taskLabel = computed(() => {
  const cur = task.value;
  if (!cur) return '';
  if (cur.phase === 'done') return t('tools.mcpTaskDone', { tool: cur.tool || cur.message || '' });
  if (cur.phase === 'error') return t('tools.mcpTaskFailed', { tool: cur.tool || cur.message || '' });
  if (cur.tool === 'check_archive') return t('tools.mcpTaskChecking', { done: cur.done, total: cur.total || '?' });
  return cur.message || t('tools.mcpTaskProgress');
});
let taskHideTimer = null;
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 进度区收尾后自动隐藏（只对 done/error 生效；新任务开始会重置） */
function scheduleTaskHide() {
  if (taskHideTimer) clearTimeout(taskHideTimer);
  taskHideTimer = setTimeout(() => {
    task.value = null;
    taskHideTimer = null;
  }, 8000);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 进度帧消费：running 更新百分比；phase done/error 切换状态并 toast（只在手工测试工具名匹配时显示工具名） */
function onProgress(d) {
  if (!d) return;
  if (d.phase === 'done' || d.phase === 'error') {
    const tool = d.tool || (task.value && task.value.tool) || '';
    task.value = { phase: d.phase, tool, done: 1, total: 1, percent: 100, message: '' };
    lines.value.push(
      `[${stamp()}] [${d.phase === 'done' ? 'INFO' : 'WARN'}] ` +
        t(d.phase === 'done' ? 'tools.mcpTaskDoneLog' : 'tools.mcpTaskFailedLog', { tool })
    );
    scrollIfFollow();
    if (d.phase === 'done') toastInfo(t('tools.mcpTaskDoneToast', { tool }));
    else toastErr(new Error(t('tools.mcpTaskFailedLog', { tool })));
    scheduleTaskHide();
    return;
  }
  const total = Number(d.total) > 0 ? Number(d.total) : 0;
  const done = Number(d.progress) || 0;
  const percent = total ? Math.max(0, Math.min(100, Math.round((done / total) * 100))) : 0;
  const prev = task.value;
  task.value = {
    phase: 'running',
    tool: prev && prev.tool ? prev.tool : '',
    done,
    total,
    percent,
    message: d.message || ''
  };
  if (taskHideTimer) {
    clearTimeout(taskHideTimer);
    taskHideTimer = null;
  }
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 解析与订阅共用的唯一行格式化入口：
 *   「推送」与「重读」两条来源都产出 [ts] [LEVEL] msg 同一种字符串，视图层解析与既有契约不变。 */
function fmtLine(ts, lvl, p) {
  return `[${ts}] [${lvl}] ${p}`;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 贴底判据（容差 24px，覆盖亚像素与滚动惯性） */
function atBottom() {
  const el = shell.value && shell.value.bodyEl();
  if (!el) return true;
  return el.scrollHeight - el.scrollTop - el.clientHeight < 24;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 用户滚动：离开底部即停止跟随，滚回底部恢复跟随。
 *   只在「跟随状态发生变化」时写 ref，避免每次滚动都触发重渲染。 */
function onBodyScroll() {
  const next = atBottom();
  if (next !== follow.value) follow.value = next;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 自动刷新到最新：仅在跟随态滚到底，
 *   用户正在向上翻看历史时不抢滚动位置（tail -f 的 pause-on-scroll）。 */
function scrollIfFollow() {
  nextTick(() => {
    if (follow.value && shell.value) shell.value.scrollToBottom();
  });
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 只订阅 [MCP] 前缀的工作日志行（与运行浮窗同源 logger.onWrite，过滤后即为「详细过程」） */
function pushLine(entry) {
  if (!entry || entry.msg == null) return;
  const msg = String(entry.msg);
  const idx = msg.indexOf('[MCP]');
  if (idx < 0) return;
  const ts = entry.ts || stamp();
  const lvl = entry.level || 'INFO';
  for (const p of msg.split('\n')) {
    if (!p) continue;
    lines.value.push(fmtLine(ts, lvl, p));
  }
  if (lines.value.length > 400) lines.value.splice(0, lines.value.length - 400);
  scrollIfFollow();
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 刷新（移植运行浮窗）：重读当日日志里的 [MCP] 行，
 *   补齐「浮窗打开之前 / 被折叠期间」已经产生的工作记录——原先只有实时推送，这些历史行永远看不到。
 *   与运行浮窗同源：A.logRead() 同一 IPC、同一 toastErr 文案；成功后滚到底（自动到最新）并写一条「已重读」记录。 */
async function refresh() {
  refreshing.value = true;
  justOk.value = false;
  justErr.value = false;
  try {
    const r = await A.logRead();
    const all = (r && r.lines) || [];
    const picked = [];
    for (const raw of all) {
      const idx = String(raw).indexOf('[MCP]');
      if (idx < 0) continue;
      picked.push(String(raw));
    }
    lines.value = picked.slice(-400);
    loaded.value = true;
    await nextTick();
    const el = shell.value && shell.value.bodyEl();
    if (el) el.scrollTop = el.scrollHeight;
    follow.value = true;
    justOk.value = true;
    lines.value.push(`[${stamp()}] [INFO] ${t('tools.mcpReloadedLog', { n: picked.length })}`);
    setTimeout(() => {
      justOk.value = false;
    }, 600);
  } catch (e) {
    justErr.value = true;
    setTimeout(() => {
      justErr.value = false;
    }, 800);
    toastErr(e, t('settings.runlogRefreshFailed'));
  } finally {
    refreshing.value = false;
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 状态变化后广播给 App（滤镜/模式标记），
 * 三处入口（轮询/暂停/终止）统一走这里，避免各自 emit 漏一处。 */
function emitStatus() {
  bus.emit(MCP_STATUS, { running: !!status.running, owner: status.owner, paused: !!status.paused });
}
async function refreshStatus() {
  try {
    Object.assign(status, await A.apiWriteChannelStatus());
    emitStatus();
  } catch (e) {}
}

async function togglePause() {
  try {
    Object.assign(status, status.paused ? await A.apiMcpResume() : await A.apiMcpPause());
    emitStatus();
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 暂停/恢复本身也进浮窗日志，用户能对上「我点的那一下」 */
    lines.value.push(`[${stamp()}] [INFO] ${status.paused ? t('tools.mcpPausedLog') : t('tools.mcpResumedLog')}`);
    nextTick(() => {
      if (shell.value) shell.value.scrollToBottom();
    });
  } catch (e) {
    toastErr(e);
  }
}
async function terminate() {
  try {
    Object.assign(status, await A.apiMcpTerminate());
    emitStatus();
    lines.value.push(`[${stamp()}] [INFO] ${t('tools.mcpTerminated')}`);
  } catch (e) {
    toastErr(e);
  }
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 打开工作日志目录：复用 A.logOpen()（全站唯一打开日志入口），
 * 与运行浮窗 openDir 同一通道、同一反馈口径，不新写 IPC 也不拼路径。 */
async function openLogDir() {
  try {
    await A.logOpen();
    toastInfo(t('settings.logDirOpened'));
  } catch (e) {
    toastErr(e, t('settings.openFailed'));
  }
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.492 · 挂载时序与运行浮窗同序：先 await 拉历史、再订阅推送 */
onMounted(async () => {
  await refreshStatus();
  await refresh();
  if (typeof A.onLogLine === 'function') unsubLog = A.onLogLine(pushLine);
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 订阅长任务进度广播（与 SSE 同源，桌面浮窗显示进度条） */
  if (typeof A.onMcpProgress === 'function') unsubProgress = A.onMcpProgress(onProgress);
  // 轮询状态：owner 可能经由工具页开关改变，浮窗需要跟随
  timer = setInterval(refreshStatus, 1500);
});
let timer = null;
onBeforeUnmount(() => {
  if (unsubLog) {
    try {
      unsubLog();
    } catch (e) {}
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 卸载时退订进度广播并清理定时器（不留悬挂订阅） */
  if (unsubProgress) {
    try {
      unsubProgress();
    } catch (e) {}
  }
  if (taskHideTimer) clearTimeout(taskHideTimer);
  if (timer) clearInterval(timer);
});
</script>

<!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 皮肤全在外壳；这里只留本浮窗独有的几处内部排版 -->
<style scoped>
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 长任务进度区样式：几何复用全站 .pbar（.pg-fill 填充），这里只排布与着色 */
.mcp-task {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px 0 8px;
  margin-bottom: 6px;
  border-bottom: 1px solid var(--border);
}
.mcp-task-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  font-size: var(--fs-2xs);
  color: var(--text-2);
}
.mcp-task-count {
  font-variant-numeric: tabular-nums;
  color: var(--text-3);
}
.mcp-task-bar {
  height: 6px;
}
/* 线框主题：填充走 --fill-line（与导入/首页进度条同一口径）；主题其余部分由 .pbar 全局规则负责 */
.mcp-task .pg-fill {
  background: var(--c-blue);
}
[data-theme='wire'] .mcp-task .pg-fill {
  background: var(--fill-line);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 接入方一行：与日志用分隔线隔开，不随滚动消失 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.483 · 接入状态栏贴顶：mcp-peer 在滚动容器内，
 * 加 position:sticky + top:0 让程序/模型身份行随日志滚动时钉在顶部、不随内容滚走（sticky 需不透明背景兜底 + z-index 防盖住）。 */
.mcp-peer {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 0 0 6px;
  margin-bottom: 6px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  font-size: 11.5px;
  color: var(--text-2);
  user-select: text;
}
.mcp-peer-dot {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-dot);
  background: var(--ok);
  flex: 0 0 auto;
}
/* 超过活跃窗口：转灰。不用红色 —— 断开不是错误，是常态 */
.mcp-peer.off .mcp-peer-dot {
  background: var(--text-2);
  opacity: 0.5;
}
.mcp-peer-prog {
  color: var(--text);
}
.mcp-peer-model {
  margin-left: auto;
  font-family: var(--font-mono);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 日志区改结构化三列：时间戳弱化、级别单独成列、正文留足宽度；与身份卡用标题行分隔 */
.mcp-log-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
  color: var(--text-3);
  font-family: var(--font-ui);
  font-size: var(--fs-sm);
}
.mcp-log-count {
  font-variant-numeric: tabular-nums;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 滚动跟随容器：占满外壳正文高度并自己滚动，
 *   身份卡/标题行随内容一起滚走（不再是 fixed 头），滚动事件由它冒泡给 @scroll 更新 follow。
 *   注：外壳 .fl-body 是 padding 盒，这里用 min-height:100% 撑满可视高度，内部不重复设 padding。 */
.mcp-log-wrap {
  min-height: 100%;
  box-sizing: border-box;
}
.mcp-log {
  min-height: 0;
}
.mcp-empty {
  padding: 8px 2px;
}
.mcp-line {
  display: grid;
  grid-template-columns: auto 38px minmax(0, 1fr);
  gap: 6px;
  align-items: start;
  padding: 1px 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.ml-ts {
  color: var(--text-3);
  font-size: 10.5px;
}
.ml-lv {
  font-weight: var(--fw-semibold);
  font-size: 10.5px;
  letter-spacing: 0.02em;
}
.lv-info .ml-lv {
  color: var(--ok-text);
}
.lv-warn .ml-lv {
  color: var(--warn-text);
}
.lv-error .ml-lv {
  color: var(--danger-text);
}
.lv-debug .ml-lv {
  color: var(--text-3);
}
.lv-error .ml-msg {
  color: var(--danger-text);
}
.ml-msg {
  min-width: 0;
}
/* fl-foot 用 justify-content:space-between 两端对齐，第一段控制区要自己成组 */
.mcp-ctrl {
  display: flex;
  gap: 6px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 底部按钮压到 11px 字号、与脚注同高，避免撑开浮窗底栏 */
.mcp-btn {
  font-size: 11px;
  padding: 2px 8px;
  gap: 4px;
  line-height: 1.4;
}
.btn-danger {
  color: var(--danger);
}
.mcp-epoch {
  font-family: var(--font-mono);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 标题徽标停机态：与绿点语义一致（运行=主题强调，暂停/停止=中性），不只靠圆点传达 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 尾注「跟随状态」：跟随中=主题强调，已暂停跟随=中性灰，
 *   与标题徽标的停机态同一套语义（不用红色，停止跟随不是错误）。 */
.mcp-follow {
  font-variant-numeric: tabular-nums;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 刷新按钮三态：与运行浮窗 FloatLog 同口径
 *   （旋转=请求中 / 绿=成功 600ms / 红+抖动=失败 800ms）。这些类是运行浮窗特有语义，两处各自 scoped 定义，
 *   选择器文本与 FloatLog 一致，契约按文本比对。 */
.fl-btn.spin :deep(svg) {
  animation: ax-spin 0.8s linear infinite;
}
.fl-btn.ok {
  background: var(--c-green-weak);
  color: var(--c-green);
}
.fl-btn.err {
  background: var(--danger-weak);
  color: var(--danger);
  animation: ax-shake 0.35s ease;
}
</style>
