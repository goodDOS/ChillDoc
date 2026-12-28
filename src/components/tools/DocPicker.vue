<!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 文档选择浮层：触发按钮（picker-trigger 自成皮肤，对齐 Dropdown 触发器规格）+ Teleport 非模态 dialog（role=dialog 不加 aria-modal、Escape/外点关闭、焦点返回触发按钮）；内嵌可搜索 DocTree（embedded） -->
<template>
  <div class="doc-picker">
    <button
      ref="triggerRef"
      type="button"
      class="picker-trigger"
      aria-haspopup="dialog"
      :aria-expanded="open ? 'true' : 'false'"
      :aria-controls="popId"
      :aria-label="t('tools.pickDocs')"
      :title="t('tools.pickDocs')"
      @click="toggle"
    >
      <Icon name="file-text" :size="14" class="picker-icon" />
      <span class="picker-label">{{ summary }}</span>
      <Icon name="chevron-down" :size="14" :stroke="2" class="picker-caret" :class="{ flip: open }" />
    </button>
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 浮层挂 body + pop 过渡（Non-modal dialog：不加 aria-modal，出组件层叠上下文） -->
    <Teleport to="body">
      <Transition name="pop">
        <div
          v-if="open"
          :id="popId"
          ref="popRef"
          class="doc-picker-pop pop-sheet"
          :style="popStyle"
          role="dialog"
          :aria-labelledby="titleId"
          @keydown="onPopKeydown"
        >
          <div class="picker-head">
            <b :id="titleId" class="picker-title">{{ t('tools.pickDocs') }}</b>
            <button type="button" class="btn btn-sm btn-icon" :aria-label="t('common.close')" :title="t('common.close')" @click="close(true)">
              <Icon name="x" :size="14" />
            </button>
          </div>
          <DocTree
            ref="treeRef"
            searchable
            embedded
            :posts="posts"
            :model-value="modelValue"
            @update:model-value="$emit('update:modelValue', $event)"
          />
          <div class="picker-foot">
            <span class="dim picker-count">{{ t('tools.selectedCount', { n: modelValue.length }) }}</span>
            <span class="picker-spacer"></span>
            <button type="button" class="btn btn-sm btn-primary" @click="close(true)">{{ t('common.done') }}</button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 非模态浮层状态：定位复用 computeFixedPosition、外点/Escape/Tab 关闭、焦点成对（开→搜索框，关→触发按钮）
import { computed, ref, nextTick, onMounted, onBeforeUnmount } from 'vue';
import Icon from '../Icon.vue';
import DocTree from './DocTree.vue';
import { computeFixedPosition } from '../../utils/positionPopup';
import { t } from '../../i18n';

const props = defineProps({
  posts: { type: Array, default: () => [] },
  modelValue: { type: Array, default: () => [] }
});
defineEmits(['update:modelValue']);

// 多实例唯一 id（aria-controls 指向浮层 id、aria-labelledby 指向标题 id）
const uid = `doc-picker-${Math.random().toString(36).slice(2, 8)}`;
const popId = `${uid}-pop`;
const titleId = `${uid}-title`;

const open = ref(false);
const triggerRef = ref(null);
const popRef = ref(null);
const treeRef = ref(null);
const popStyle = ref({});

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 触发按钮摘要：已选计数，未选=全部文档（与 currentConfig 范围口径一致）
const summary = computed(() =>
  props.modelValue.length ? t('tools.selectedCount', { n: props.modelValue.length }) : t('tools.exportScopeAll')
);

function updatePos() {
  if (!triggerRef.value) return;
  const r = triggerRef.value.getBoundingClientRect();
  const width = Math.min(380, Math.max(280, r.width));
  const height = 460;
  const pos = computeFixedPosition(r, { width, height, margin: 6 });
  popStyle.value = {
    position: 'fixed',
    top: `${pos.top}px`,
    left: `${pos.left}px`,
    width: `${width}px`,
    maxHeight: `${height}px`,
    zIndex: 'var(--z-dropdown)'
  };
}

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 打开浮层：定位（computeFixedPosition）+ 聚焦搜索框；关闭：清搜索并可选归还焦点
function openPop() {
  open.value = true;
  nextTick(() => {
    updatePos();
    // 搜索态：打开即聚焦搜索框，可直接键入过滤
    treeRef.value && treeRef.value.focusSearch && treeRef.value.focusSearch();
  });
}

function close(restoreFocus) {
  if (!open.value) return;
  open.value = false;
  treeRef.value && treeRef.value.resetSearch && treeRef.value.resetSearch();
  if (restoreFocus && triggerRef.value) triggerRef.value.focus();
}

function toggle() {
  if (open.value) close(true);
  else openPop();
}

function onPopKeydown(e) {
  if (e.key === 'Escape') {
    // DocTree 搜索框非空时已在搜索框内 stopPropagation 先清空，这里只接「空查询 / 其它焦点」的关闭
    e.preventDefault();
    e.stopPropagation();
    close(true);
  } else if (e.key === 'Tab') {
    // 非模态：Tab 离开浮层即关闭（不困住焦点）
    nextTick(() => {
      const a = document.activeElement;
      if (!open.value) return;
      if (popRef.value && a && popRef.value.contains(a)) return;
      if (triggerRef.value && a === triggerRef.value) return;
      close(false);
    });
  }
}

function onDocMouseDown(e) {
  if (!open.value) return;
  if (popRef.value && popRef.value.contains(e.target)) return;
  if (triggerRef.value && triggerRef.value.contains(e.target)) return;
  close(false);
}

function onScrollOrResize() {
  if (open.value) updatePos();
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
.doc-picker { position: relative; width: 100%; }
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 触发按钮皮肤：Dropdown 的 .dd-trigger 是 Dropdown.vue scoped（只作用于它自己的模板），跨组件借类名吃不到样式，故按同规格在此声明（同 token：--ctrl-h / --surface / --border-strong / --radius-sm / --fs-base） */
.picker-trigger {
  width: 100%;
  height: var(--ctrl-h);
  padding: 0 28px 0 12px;
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
  font: inherit;
  font-size: var(--fs-base);
  text-align: left;
  outline: none;
  position: relative;
}
.picker-trigger:hover {
  border-color: var(--accent);
}
.picker-trigger:focus-visible {
  border-color: var(--accent);
}
.picker-icon { flex: none; color: var(--text-2); }
.picker-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.picker-caret { flex: none; color: var(--text-2); transition: transform 0.15s ease; position: absolute; right: 10px; }
.picker-caret.flip { transform: rotate(180deg); }
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 浮层皮肤走全局 .pop-sheet（主题 token，零硬编码色）；内边距与三段布局 */
.doc-picker-pop {
  display: flex;
  flex-direction: column;
  padding: 12px;
  overflow: hidden;
  transform-origin: top left;
}
.picker-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
.picker-title { font-size: var(--fs-sm); font-weight: var(--fw-semibold); color: var(--text); }
.picker-foot { display: flex; align-items: center; gap: 8px; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--border); }
.picker-count { font-size: var(--fs-sm); }
.picker-spacer { flex: 1; }
</style>
