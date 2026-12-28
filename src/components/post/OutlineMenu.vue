<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.505 · 查看态大纲 hover 卡片：与导出菜单（ShareMenu）同构——useHoverPopup 开合 + Teleport 到 body + .ctx-menu 皮肤 + pop 过渡 -->
  <div class="outline-menu" ref="rootRef">
    <button
      ref="triggerRef"
      :id="triggerId"
      type="button"
      class="btn btn-icon outline-trigger"
      :class="{ on: open }"
      :disabled="disabled"
      :aria-expanded="open"
      aria-haspopup="menu"
      :aria-controls="popupId"
      :title="t('settings.writingOutline')"
      :aria-label="t('settings.writingOutline')"
      @click="onTriggerClick"
      @mouseenter="onEnter"
      @mouseleave="onLeave"
      @focus="onTriggerFocus"
      @keydown="onKey"
    >
      <Icon name="list" :size="16" />
    </button>

    <Teleport to="body">
      <Transition name="pop">
        <div
          v-if="open"
          ref="popupRef"
          :id="popupId"
          class="ctx-menu outline-popup"
          :style="popupStyle"
          role="menu"
          :aria-labelledby="triggerId"
          :aria-expanded="!!open"
          @mousedown.prevent
          @mouseenter="onPanelEnter"
          @mouseleave="onLeave"
        >
          <div class="outline-popup-head">{{ t('settings.writingOutline') }}</div>
          <ul class="outline-list outline-popup-list">
            <li
              v-for="(item, i) in items"
              :key="item.index ?? item.pos ?? i"
              :class="'lvl-' + item.level"
              role="none"
            >
              <button type="button" role="menuitem" class="ctx-item outline-option" @click="pick(item)">
                <span class="outline-option-text">{{ item.text || t('post.outlineUntitled') }}</span>
              </button>
            </li>
          </ul>
          <p class="outline-popup-empty" v-if="!items.length">{{ t('settings.writingOutline') }} — 0</p>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
/**
 * 查看（文章）页的大纲悬浮卡片（Beta.505）。
 * 结构与「导出」菜单（ShareMenu.vue）同构：
 *   · 悬停/点击开合完全交给 composables/useHoverPopup（与导出、侧栏「更多」同一份计时与设备判断）；
 *   · 浮层 Teleport 到 body + fixed 坐标（页头是 sticky，绝对定位会错位）；
 *   · 外观挂 .ctx-menu（与导出卡同一份菜单皮肤）+ 复用 Transition name="pop"；
 *   · 内容来自宿主传入的 items（查看态从 renderedHtml 实时派生的 outline），本组件只负责展示与点选。
 */
import { ref, nextTick, onMounted, onBeforeUnmount, getCurrentInstance } from 'vue';
import Icon from '../Icon.vue';
import { useHoverPopup } from '../../composables/useHoverPopup';
import { t } from '../../i18n';

const props = defineProps({
  items: { type: Array, default: () => [] },
  disabled: { type: Boolean, default: false }
});
const emit = defineEmits(['pick']);

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.506 · 编辑态大纲与查看态对齐：按 WAI-ARIA APG Menu Button 补 id 关联（aria-controls / aria-labelledby），实例 uid 保证编辑态与查看态两个实例同时在页面时 id 不冲突 */
const uid = getCurrentInstance()?.uid ?? Math.random().toString(36).slice(2, 8);
const triggerId = `outline-trigger-${uid}`;
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.506 · 编辑态大纲与查看态对齐：弹层 id（触发器的 aria-controls 指向它） */
const popupId = `outline-popup-${uid}`;

const open = ref(false);
const rootRef = ref(null);
const triggerRef = ref(null);
const popupRef = ref(null);
const popupStyle = ref({});

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.505 · 浮层定位：fixed 跟触发器右对齐，下方空间不足翻到上方（与 ShareMenu.updatePopupPosition 同口径） */
function updatePopupPosition() {
  if (!triggerRef.value || !popupRef.value) return;
  const r = triggerRef.value.getBoundingClientRect();
  const pw = popupRef.value.offsetWidth || 220;
  const ph = popupRef.value.offsetHeight || 160;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 4;
  let top = r.bottom + margin;
  if (top + ph > vh - 8) top = Math.max(8, r.top - ph - margin);
  let left = r.right - pw;
  if (left + pw > vw - 8) left = vw - pw - 8;
  if (left < 8) left = 8;
  popupStyle.value = {
    position: 'fixed',
    top: `${top}px`,
    left: `${left}px`,
    minWidth: '220px',
    maxWidth: '320px',
    zIndex: 'var(--z-dropdown)'
  };
}

function openPopup() {
  if (props.disabled) return;
  open.value = true;
  nextTick(updatePopupPosition);
}
function closePopup() {
  open.value = false;
}

const {
  openNow: openByHover,
  close: closeByHover,
  onEnter,
  onLeave,
  onPanelEnter,
  shouldIgnoreClick: ignoringClick
} = useHoverPopup({ onOpen: openPopup, onClose: closePopup });

function onTriggerClick() {
  if (ignoringClick()) return;
  if (open.value) closeByHover();
  else openByHover();
}
function onTriggerFocus() {
  openPopup();
}
function onKey(e) {
  if (e.key === 'Escape' || e.key === 'Tab') {
    closePopup();
  } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
    e.preventDefault();
    openPopup();
  }
}
function pick(item) {
  emit('pick', item);
  closeByHover();
}

function onDocMouseDown(e) {
  if (!open.value) return;
  if (rootRef.value && rootRef.value.contains(e.target)) return;
  if (popupRef.value && popupRef.value.contains(e.target)) return;
  closeByHover();
}
function onScrollOrResize() {
  if (open.value) updatePopupPosition();
}

onMounted(() => {
  document.addEventListener('mousedown', onDocMouseDown);
  window.addEventListener('scroll', onScrollOrResize, true);
  window.addEventListener('resize', onScrollOrResize);
});
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocMouseDown);
  window.removeEventListener('scroll', onScrollOrResize, true);
  window.removeEventListener('resize', onScrollOrResize);
});
</script>

<style scoped>
.outline-popup-head {
  padding: 4px 10px 6px;
  font-size: 12px;
  font-weight: var(--fw-semibold);
  opacity: 0.7;
}
.outline-popup-list {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 320px;
  overflow-y: auto;
}
.outline-popup-list li.lvl-2 { padding-left: 10px; }
.outline-popup-list li.lvl-3 { padding-left: 20px; }
.outline-popup-list li.lvl-4 { padding-left: 30px; }
.outline-option {
  display: block;
  width: 100%;
  text-align: left;
}
.outline-option-text {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.outline-popup-empty {
  margin: 0;
  padding: 6px 10px;
  font-size: 12px;
  opacity: 0.6;
}
</style>
