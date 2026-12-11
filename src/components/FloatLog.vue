<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 改为 <FloatShell> 外壳：结构/样式只在外壳定义一次，本文件只填内容与标题栏按钮 -->
  <FloatShell
    ref="shell"
    :visible="visible"
    :live="subscribed"
    :default-right="'20px'"
    :default-bottom="'20px'"
    size-key="runlog"
    @close="close"
  >
    <template #title>
      {{ t('settings.floatTitle') }}
      <span v-if="subscribed" class="fl-tag">{{ t('settings.liveTag') }}</span>
    </template>
    <template #actions>
      <button
        class="fl-btn"
        :class="{ spin: refreshing, ok: justOk, err: justErr }"
        :title="t('settings.refreshNow')"
        @click="refresh"
      >
        <Icon name="refresh" :size="13" :stroke="2" />
      </button>
      <button class="fl-btn" :title="t('settings.openLogDir')" @click="openDir">
        <Icon name="folder-open" :size="14" />
      </button>
    </template>
    <template #body>
      <LogView :lines="lines" />
    </template>
    <template #foot>
      <span>{{ current || '—' }}</span>
      <span>{{
        t('settings.floatFoot', {
          n: lines.length,
          mode: subscribed ? t('settings.livePush') : t('settings.manualRefresh')
        })
      }}</span>
    </template>
  </FloatShell>
</template>

<script setup>
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 去掉 reactive：位置状态已交给 FloatShell */
import { ref, computed, watch, onBeforeUnmount, nextTick } from 'vue';
import { store } from '../store';
import { A } from '../api';
import { toastInfo, toastErr } from '../feedback';
import Icon from './Icon.vue';
import LogView from './LogView.vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 共享浮窗外壳 */
import FloatShell from './FloatShell.vue';
import { stamp } from '../utils/timefmt';
import { t } from '../i18n';

const visible = computed(() => !!(store.settings && store.settings['ui.floatLog']));

const lines = ref([]);
const current = ref('');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 滚动容器与拖拽交给 FloatShell，本文件不再持有 */
const shell = ref(null);

const refreshing = ref(false);
const justOk = ref(false);
const justErr = ref(false);
const subscribed = ref(false);
let unsubLog = null;


async function refresh() {
  refreshing.value = true;
  justOk.value = false;
  justErr.value = false;
  try {
    const r = await A.logRead();
    lines.value = r.lines || [];
    current.value = r.current || '';
    await nextTick();
    if (shell.value) shell.value.scrollToBottom();
    justOk.value = true;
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

// 实时推送：logger 每次写入都通过 IPC 推一行到前端。
// 堆栈等多行内容会含 \n，按行拆分后逐条追加，避免一条占满屏幕。
function pushLine(entry) {
  if (!entry || entry.msg == null) return;
  const ts = entry.ts || stamp();
  const lvl = entry.level || 'INFO';
  const parts = String(entry.msg).split('\n');
  for (const p of parts) {
    if (!p) continue;
    lines.value.push(`[${ts}] [${lvl}] ${p}`);
  }
  // 内存上限：超过 1000 行丢弃最旧（避免长时间运行内存膨胀）
  if (lines.value.length > 1000) lines.value.splice(0, lines.value.length - 1000);
  nextTick(() => {
    if (shell.value) shell.value.scrollToBottom();
  });
}

async function initLive() {
  // 1) 先拉一次历史（订阅前已产生的日志）
  await refresh();
  // 2) 订阅实时推送（重复进入时先取消旧的）
  if (unsubLog) {
    try {
      unsubLog();
    } catch (e) {}
    unsubLog = null;
  }
  if (typeof A.onLogLine === 'function') {
    unsubLog = A.onLogLine(pushLine);
    subscribed.value = true;
  }
}

watch(
  visible,
  v => {
    if (v) initLive();
    else {
      if (unsubLog) {
        try {
          unsubLog();
        } catch (e) {}
        unsubLog = null;
      }
      subscribed.value = false;
    }
  },
  { immediate: true }
);
onBeforeUnmount(() => {
  if (unsubLog) {
    try {
      unsubLog();
    } catch (e) {}
    unsubLog = null;
  }
});

async function openDir() {
  try {
    await A.logOpen();
    toastInfo(t('settings.logDirOpened'));
  } catch (e) {
    toastErr(e, t('settings.openFailed'));
  }
}
async function close() {
  try {
    await A.setSetting({ k: 'ui.floatLog', v: false });
  } catch (e) {}
  if (!store.settings) store.settings = {};
  store.settings['ui.floatLog'] = false;
}

</script>

<!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 样式全部迁到 FloatShell（唯一来源）；
     这里只留本浮窗独有的按钮状态色（刷新旋转/成功/失败），因为它们是运行浮窗特有的语义。 -->
<style scoped>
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
