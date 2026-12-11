<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 自建时间选择器替代原生 <input type="time">：原生滚轮由 Chromium 绘制，CSS 主题管不到（截图实证），与自建 Dropdown 不用原生 select 同源 -->
  <div class="tp" ref="rootRef">
    <button
      type="button"
      class="tp-trigger"
      :class="{ empty: !modelValue, on: open }"
      :aria-label="ariaLabel"
      @click="toggle"
      @keydown="onTriggerKey"
    >
      <span class="tp-text">{{ modelValue || placeholder }}</span>
      <Icon name="clock" :size="14" class="tp-ic" />
    </button>

    <Teleport to="body">
      <Transition name="pop-mask">
        <div v-if="open" class="pop-mask" @mousedown.self="open = false"></div>
      </Transition>
      <Transition name="pop">
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 两列面板：小时/分钟各自独立选择，选中项主题色高亮；点列项不关闭，便于连续选两列 -->
        <div
          v-if="open"
          class="tp-popup pop-sheet"
          ref="popupRef"
          :style="{ top: popupPos.top + 'px', left: popupPos.left + 'px' }"
          @mousedown.stop
        >
          <div class="tp-cols">
            <div class="tp-list">
              <button
                v-for="h in hours"
                :key="h"
                type="button"
                class="tp-item"
                :class="{ on: h === hour }"
                @click="pickHour(h)"
              >{{ h }}</button>
            </div>
            <div class="tp-list">
              <button
                v-for="m in minutes"
                :key="m"
                type="button"
                class="tp-item"
                :class="{ on: m === minute }"
                @click="pickMinute(m)"
              >{{ m }}</button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue';
import Icon from './Icon.vue';
import { computeFixedPosition } from '../utils/positionPopup';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 补零走 timefmt 单一来源，不在组件内联 padStart（standardize 铁律） */
import { padTime } from '../utils/timefmt';

const props = defineProps({
  modelValue: { type: String, default: '' }, // 'HH:MM' 或 ''
  placeholder: { type: String, default: '' },
  ariaLabel: { type: String, default: '' }
});
const emit = defineEmits(['update:modelValue']);

const rootRef = ref(null);
const popupRef = ref(null);
const open = ref(false);
const popupPos = ref({ top: 0, left: 0 });

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 列表从范围派生（24/60），不手抄数字；补零复用 timefmt.pad，输出恒为两位补零的 HH:MM */
const hours = Array.from({ length: 24 }, (_, i) => padTime(i));
const minutes = Array.from({ length: 60 }, (_, i) => padTime(i));

/* 不变量：modelValue 只有 'HH:MM' 一种形态，分量从它拆出，不另存副本（避免两处状态不同步） */
const hour = computed(() => String(props.modelValue || '').split(':')[0] || '');
const minute = computed(() => String(props.modelValue || '').split(':')[1] || '');

function pickHour(h) {
  emit('update:modelValue', `${h}:${minute.value || '00'}`);
}
function pickMinute(m) {
  emit('update:modelValue', `${hour.value || '00'}:${m}`);
}

function toggle() {
  if (open.value) {
    open.value = false;
    return;
  }
  open.value = true;
  nextTick(() => {
    positionPopup();
    /* 分钟列有 60 项，打开时把选中项滚到可视区中间，别让用户从 00 一路找 */
    const lists = popupRef.value ? popupRef.value.querySelectorAll('.tp-list') : [];
    for (const list of lists) {
      const on = list.querySelector('.tp-item.on');
      if (!on) continue;
      const padTop = parseFloat(getComputedStyle(list).paddingTop) || 0;
      list.scrollTop = on.offsetTop - padTop - (list.clientHeight - on.offsetHeight) / 2;
    }
  });
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 定位复用 computeFixedPosition 单一算法，与 DatePicker/ColorPicker/Dropdown 同一套，不另写坐标逻辑 */
function positionPopup() {
  if (!rootRef.value || !popupRef.value) return;
  const r = rootRef.value.getBoundingClientRect();
  popupPos.value = computeFixedPosition(r, { width: 132, height: popupRef.value.offsetHeight || 260, margin: 6 });
}

function onTriggerKey(e) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    toggle();
  } else if (e.key === 'Escape') {
    open.value = false;
  }
}

/* 滚动/缩放重定位；弹层内部滚动不算（capture 先于元素自身收到事件） */
function onScrollOrResize(e) {
  if (!open.value) return;
  if (popupRef.value && e && e.target && popupRef.value.contains(e.target)) return;
  positionPopup();
}
onMounted(() => {
  window.addEventListener('scroll', onScrollOrResize, true);
  window.addEventListener('resize', onScrollOrResize);
});
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScrollOrResize, true);
  window.removeEventListener('resize', onScrollOrResize);
});
</script>

<style scoped>
.tp {
  position: relative;
  display: block;
  width: 100%;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 触发器与 DatePicker 同套 token（--ctrl-h / --surface / --radius-sm），控件风格统一 */
.tp-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  height: var(--ctrl-h);
  box-sizing: border-box;
  padding: 0 8px 0 10px;
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  font: inherit;
  font-size: var(--fs-sm);
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.12s ease,
    background 0.12s ease;
}
.tp-trigger:hover,
.tp-trigger.on {
  border-color: var(--accent);
}
.tp-trigger.empty .tp-text {
  color: var(--text-3);
}
.tp-text {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tp-ic {
  color: var(--text-2);
  flex: none;
}
/* 透明遮罩与弹出/收回动画已上收 components.css（.pop-mask / .pop-*），此处不重复定义 */

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 弹层用主题变量，与 .dp-popup 同口径；wire 主题方角加粗边框同类排查补齐 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.427 · 底色改走 --glass-fill-float，毛玻璃态由 themes.css 浮层档 A 赋半透明+blur，非毛玻璃态回落实底 --surface */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 非玻璃态改纯实底（--glass-fill-float 已在 :root，回落不再触发） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 皮肤与 wire 方角上收 components.css 的 .pop-sheet（Beta.430 的「实底、不写 backdrop-filter」结论一并记在该档注释里），本组件只留定位与尺寸 */
.tp-popup {
  position: fixed;
  z-index: var(--z-dropdown);
  width: 132px;
  padding: 8px;
  box-sizing: border-box;
}
.tp-cols {
  position: relative;
  display: flex;
  gap: 4px;
}
/* 两列之间的冒号：纯装饰，不进无障碍树，读屏由 trigger 的 aria-label 承载 */
.tp-cols::after {
  content: ':';
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  color: var(--text-3);
  font-size: var(--fs-sm);
  pointer-events: none;
}
.tp-list {
  flex: 1;
  min-width: 0;
  max-height: 220px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 2px 0;
}
.tp-item {
  height: 26px;
  flex: none;
  display: grid;
  place-items: center;
  background: none;
  border: none;
  border-radius: var(--radius-xs);
  color: var(--text);
  font: inherit;
  font-size: var(--fs-sm);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition:
    background 0.12s ease,
    color 0.12s ease;
}
.tp-item:hover {
  background: var(--accent-weak);
}
.tp-item.on {
  background: var(--accent);
  color: var(--accent-text);
  font-weight: var(--fw-semibold);
}
@media (prefers-reduced-motion: reduce) {
  .tp-trigger,
  .tp-item {
    transition: none;
  }
}
</style>
