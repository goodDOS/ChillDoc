<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.502 · 新增「书写」设置分区：自动保存开关 + 间隔（默认 5 分钟） -->
<template>
  <!-- 多根模板：不包外层 div，卡片间距交给外层 SettingsPage 的 .card-stack（同 DisplaySection，见其顶部说明） -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.505 · 开关分组重构：拆成「自动保存」「打字机模式」两个独立分组，各自带小标题与本组说明，不再把三个开关混排 + 两条 tip 堆在卡片底部 -->
  <div class="card sec">
    <h3>{{ t('settings.writingTitle') }}</h3>
    <p class="dim">{{ t('settings.writingDesc') }}</p>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.505 · 自动保存分组：标题 + 开关 + 间隔 + 本组说明各自一组 -->
    <div class="writing-group" data-group="autosave">
      <h4 class="writing-group-title">{{ t('settings.writingTitle') }}</h4>
      <div class="kv kv--form">
        <!-- 自动保存开关：seg-btn 两段式，theme 无关、全主题随 token 变色 -->
        <div class="kv-row">
          <span>{{ t('settings.autoSaveOnLabel') }}</span>
          <div class="ctrl">
            <div class="seg" role="group" :aria-label="t('settings.autoSaveOnLabel')">
              <button
                class="seg-btn"
                :class="{ on: on }"
                :aria-pressed="on ? 'true' : 'false'"
                @click="setOn(true)"
              >{{ t('common.on') }}</button>
              <button
                class="seg-btn"
                :class="{ on: !on }"
                :aria-pressed="!on ? 'true' : 'false'"
                @click="setOn(false)"
              >{{ t('common.off') }}</button>
            </div>
          </div>
        </div>
        <!-- 保存间隔：数字输入 + 常用预设；仅在开启时可用（关闭时置灰，避免误改） -->
        <div class="kv-row">
          <span>{{ t('settings.autoSaveIntervalLabel') }}</span>
          <div class="ctrl">
            <input
              class="input interval-input"
              type="number"
              min="1"
              max="120"
              v-model.number="interval"
              :disabled="!on"
              @change="onInterval"
              :aria-label="t('settings.autoSaveIntervalLabel')"
            />
            <span class="unit">{{ t('settings.autoSaveIntervalUnit') }}</span>
            <div class="seg">
              <button
                v-for="n in PRESETS"
                :key="n"
                class="seg-btn"
                :class="{ on: interval === n }"
                :disabled="!on"
                @click="setInterval(n)"
              >{{ n }}</button>
            </div>
          </div>
        </div>
      </div>
      <p class="dim tip">{{ t('settings.autoSaveIntervalTip') }}</p>
    </div>

    <div class="writing-group" data-group="typewriter">
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.503 · 打字机模式开关：光标行恒定居中，默认关，可随时切换 -->
      <h4 class="writing-group-title">{{ t('settings.writingTypewriter') }}</h4>
      <div class="kv kv--form">
        <div class="kv-row">
          <span>{{ t('settings.writingTypewriter') }}</span>
          <div class="ctrl">
            <div class="seg" role="group" :aria-label="t('settings.writingTypewriter')">
              <button
                class="seg-btn"
                :class="{ on: typewriter }"
                :aria-pressed="typewriter ? 'true' : 'false'"
                @click="setTypewriter(true)"
              >{{ t('common.on') }}</button>
              <button
                class="seg-btn"
                :class="{ on: !typewriter }"
                :aria-pressed="!typewriter ? 'true' : 'false'"
                @click="setTypewriter(false)"
              >{{ t('common.off') }}</button>
            </div>
          </div>
        </div>
      </div>
      <p class="dim tip">{{ t('settings.writingTypewriterTip') }}</p>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { store } from '../../store';
import { A } from '../../api';
import { toastInfo, toastErr } from '../../feedback';
import { t } from '../../i18n';

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.502 · 书写设置键常量：自动保存开关与间隔，与编辑页读取口径同源 */
const KEY_ON = 'writing.autoSave';
const KEY_INTERVAL = 'writing.autoSaveInterval';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.503 · 打字机模式设置键，与编辑页 typewriterEnabled 读取同源 */
const KEY_TYPEWRITER = 'writing.typewriter';
const DEFAULT_INTERVAL = 5;
const PRESETS = [1, 5, 10, 30];

/* 从 store.settings 读初值（启动已由 settings:getAll 载入），缺省 on=true / interval=5 */
const init = (k, d) => {
  const v = store.settings && store.settings[k];
  return v == null ? d : v;
};
const on = ref(init(KEY_ON, true) !== false);
const interval = ref(clamp(init(KEY_INTERVAL, DEFAULT_INTERVAL)));
const typewriter = ref(init(KEY_TYPEWRITER, false) === true);

function clamp(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return DEFAULT_INTERVAL;
  return Math.min(120, Math.max(1, Math.round(n)));
}
function syncStore(k, v) {
  if (!store.settings) store.settings = {};
  store.settings[k] = v;
}
async function persist(k, v, okMsg) {
  try {
    await A.setSetting({ k, v });
    syncStore(k, v);
    toastInfo(okMsg);
  } catch (e) {
    toastErr(e, t('common.saveFailed'));
  }
}
function setOn(v) {
  if (on.value === v) return;
  on.value = v;
  persist(KEY_ON, v, v ? t('settings.autoSaveOnToast') : t('settings.autoSaveOffToast'));
}
function setInterval(v) {
  const n = clamp(v);
  interval.value = n;
  persist(KEY_INTERVAL, n, t('settings.autoSaveIntervalSet', { n }));
}
function onInterval() {
  setInterval(interval.value);
}
function setTypewriter(v) {
  if (typewriter.value === v) return;
  typewriter.value = v;
  persist(KEY_TYPEWRITER, v, v ? t('settings.writingTypewriter') : t('settings.writingTypewriter'));
}
</script>

<style scoped>
.interval-input { width: 72px; }
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.505 · 分组小节样式：小标题 + 组间分隔，两组互不混排 */
.writing-group { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--border); }
.writing-group:first-of-type { border-top: 0; padding-top: 0; }
.writing-group-title { font-size: 13px; font-weight: var(--fw-semibold); margin: 0 0 6px; color: var(--text); }
</style>
