<template>
  <div class="card sec">
    <h3>
      {{ t('settings.runlogTitle') }} <span class="badge">{{ runlog.lines.length }} {{ t('settings.rows') }}</span>
    </h3>
    <p class="dim">{{ t('settings.runlogDesc') }}</p>

    <div class="filter-bar">
      <RefreshButton :busy="runlogBusy" @click="$emit('refresh')" />
      <button class="btn btn-sm" @click="$emit('open-dir')">
        <Icon name="folder-open" :size="16" /> {{ t('settings.openLogDir') }}
      </button>
      <span class="dim" v-if="runlog.current">{{ t('settings.runlogCurrent', { name: runlog.current }) }}</span>
    </div>
    <div class="runlog-box" ref="box">
      <LogView :lines="runlog.lines" />
    </div>

    <h3 class="sub">{{ t('settings.liveOutputTitle') }}</h3>
    <p class="dim">{{ t('settings.liveOutputDesc') }}</p>

    <div class="kv kv--split">
      <div class="kv-row">
        <span>{{ t('settings.floatLogLabel') }}</span>
        <label
          class="switch"
          :class="{ on: floatLog }"
          :title="floatLog ? t('settings.switchedOn') : t('settings.switchedOff')"
        >
          <input type="checkbox" v-model="floatLog" />
          <span class="ball"></span>
        </label>
      </div>
    </div>
    <p class="dim" style="margin-top: 10px">
      {{ t('settings.floatLogTip1') }}<b>{{ t('settings.floatLogLive') }}</b
      >{{ t('settings.floatLogTip2') }}
    </p>

    <div class="kv kv--split" style="margin-top: 16px">
      <div class="kv-row">
        <span>{{ t('settings.debugStackLabel') }}</span>
        <label
          class="switch"
          :class="{ on: debugStack }"
          :title="debugStack ? t('settings.switchedOn') : t('settings.switchedOff')"
        >
          <input type="checkbox" v-model="debugStack" />
          <span class="ball"></span>
        </label>
      </div>
    </div>
    <p class="dim" style="margin-top: 10px">
      {{ t('settings.debugStackTip1') }}<b>{{ t('settings.debugStackTip2') }}</b
      >{{ t('settings.debugStackTip3') }}
    </p>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue';
import { store } from '../../store';
import { A } from '../../api';
import { toastErr } from '../../feedback';
import Icon from '../Icon.vue';
import RefreshButton from '../RefreshButton.vue';
import LogView from '../LogView.vue';
import { t } from '../../i18n';

const props = defineProps({
  runlog: { type: Object, required: true },
  runlogBusy: { type: Boolean, default: false }
});
defineEmits(['refresh', 'open-dir']);

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · 开关改为可写 computed（联网对齐 Vue 官方文档）：
 * 旧实现是 ref 本地拷贝 + onMounted 一次性同步。浮窗 X 关闭按钮（FloatLog.close）直接写 store.settings['ui.floatLog']=false，
 * 本页 ref 不会跟随 → 浮窗已关但开关仍显示「开」，即联动断链。getter 读单一事实源 store.settings，
 * setter 持久化并回写同一源，两处写入点从此一致。debugStack 举一反三（同类一次性拷贝，切账户后同样会漂移）。 */
const floatLog = computed({
  get: () => !!(store.settings && store.settings['ui.floatLog']),
  set: v => {
    A.setSetting({ k: 'ui.floatLog', v: !!v })
      .then(() => syncStore('ui.floatLog', !!v))
      .catch(e => toastErr(e, t('common.saveFailed')));
  }
});
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · debugStack 举一反三改可写 computed（同 floatLog） */
const debugStack = computed({
  get: () => !!(store.settings && store.settings['debug.captureStack']),
  set: v => {
    A.setSetting({ k: 'debug.captureStack', v: !!v })
      .then(() => syncStore('debug.captureStack', !!v))
      .catch(e => toastErr(e, t('common.saveFailed')));
  }
});

// 运行日志默认停在底部（最新一行）：进入分区 / 刷新后自动滚底
const box = ref(null);
watch(
  () => props.runlog.lines,
  async () => {
    await nextTick();
    if (box.value) box.value.scrollTop = box.value.scrollHeight;
  },
  { immediate: true }
);

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · 删除 setFloatLog/setDebugStack + onMounted 一次性拷贝：
 * 持久化与回写已收敛到上方可写 computed 的 setter。旧 onMounted 拷贝是联动断链的根源（只同步一次、不跟随外部写入），
 * 删除后开关完全由 store.settings 驱动，浮窗关闭 / 设置页切换 / 账户切换三处写入都能实时反映。 */
function syncStore(k, v) {
  if (!store.settings) store.settings = {};
  store.settings[k] = v;
}
</script>

<style scoped>
/* .sec / .kv（.kv--split 变体）见 styles/components.css，此处仅保留特有样式 */
.sec h3.sub {
  margin-top: 24px;
}
/* 开头标题与说明文字行距修正：.dim 无 line-height 且继承浏览器默认 p margin，
   与 .sec h3 的 margin-bottom 叠加导致标题-说明间距过大、多行说明行距不均 */
.sec > h3 {
  margin-bottom: 6px;
}
.sec > p.dim {
  line-height: 1.7;
}
.sec > p.dim:first-of-type {
  margin-top: 2px;
}

.runlog-box {
  max-height: 480px;
  overflow: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  background: var(--surface-2);
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.6;
}
.kv {
  --kv-label-w: 180px;
}

/* 行内开关：规格已上收 components.css 的 .switch（默认 32×18 = 原值）。
 * 模板继续用 <span class="ball"> + :class="{ on }" 的显式开态，
 * 不依赖 input:checked 兄弟选择器（scoped 与全局同名规则共存时易被压过）。 */
</style>
