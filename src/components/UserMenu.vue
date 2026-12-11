<template>
  <!--
    ★ 为什么整个弹层用非 scoped 样式块 ★
      Teleport 到 body 后，组件的 scope 属性不会随内容过去（Vue 只给本模板编译出的
      节点加 data-v-*；Teleport 的内容在挂载时已脱离组件树，拿不到属性）。
      ContextMenu.vue / Dropdown.vue 同理。样式全部走主题变量，全主题通吃。

    ★ 为什么复用 .ctx-menu/.ctx-item 与 ctx 动画而不新写一套 ★
      项目规矩「风格统一，禁止各页面各写一套」。用户菜单与全站自建右键面板同属
      「Teleport 到 body 的轻量浮层」，容器、菜单项、分隔线、弹出/收回曲线完全共用；
      本组件只加两个修饰：菜单宽度固定 200px、消息项右侧的未读状态点。
      菜单项为「库图标 + 文字」（Beta.349）：四项图标全部来自 scripts/gen-icons.mjs
      登记的 AntD Outlined 图形，仍守「图标只用库、不手搓」；未读状态点仍是纯 CSS 圆点。
      顶部旧版「菜单保持纯文字」的结论已在 Beta.349 更正：源库里有对应图形，
      只是当时清单未登记，现已登记并重新生成 icon-antd.js。
  -->
  <Teleport to="body">
    <Transition name="ctx">
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 补可访问名称/状态：文案复用既有 i18n，一处定义两处引用 -->
      <div
        v-if="open"
        ref="menuRef"
        class="ctx-menu user-menu"
        :style="menuStyle"
        role="menu"
        tabindex="-1"
        :aria-activedescendant="activeId"
        :aria-label="t('shell.userMenuLabel')"
        @mousedown.prevent
        @contextmenu.prevent
       :aria-expanded="!!open">
        <template v-for="(item, i) in items" :key="item.key || 'sep_' + i">
          <div v-if="item.sep" class="ctx-sep" role="separator"></div>
          <button
            v-else
            type="button"
            class="ctx-item um-item"
            :id="itemId(item, i)"
            :class="{ highlight: i === highlight }"
            role="menuitem"
            :aria-label="item.label"
            :title="item.label"
            @click="pick(item)"
            @mouseenter="highlight = i"
          >
            <span class="um-label">
              <Icon :name="item.icon" :size="14" />
              <span>{{ item.label }}</span>
            </span>
            <!-- 未读状态点：不能只靠颜色传达意义，故带可读标签（Badge 无障碍契约）。
                 占位项 —— 当前没有消息中心，点击由 Sidebar 弹「暂无新消息」。 -->
            <i
              v-if="item.unread"
              class="um-dot"
              role="img"
              :aria-label="t('shell.userMenuUnread')"
              :title="t('shell.userMenuUnread')"
            ></i>
          </button>
        </template>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
/**
 * 左下角用户菜单（Beta.348 第十五节）。
 *
 * 【与 ContextMenu 的分工】右键面板是纯受控（items 由 composable 按上下文构建）、
 *   瞬开瞬消；本菜单有固定项、固定锚点（左下角用户按钮）、带未读占位。
 *   故新建独立组件，不往 ContextMenu 里塞不属于它的职责。
 *   但定位（computeFixedPosition）、点外部关闭、键盘导航、退场动画沿用同一套模式。
 *
 * Props:
 *   open    是否可见（Transition 负责退场动画，父级无需延迟清理）
 *   anchor  触发元素的 getBoundingClientRect() 字段（top/bottom/left/width）
 * Emits:
 *   action  点击菜单项，携带 key（message / settings / about / logout）
 *   close   关闭意图（Esc / Tab / 点面板外 / 滚轮 / resize）
 */
import { ref, watch, nextTick, computed } from 'vue';
import { computeFixedPosition } from '../utils/positionPopup';
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 引入菜单公共行为（三份同构实现合一）
import { usePopupMenu } from '../composables/usePopupMenu';
import { t } from '../i18n';
import Icon from './Icon.vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  anchor: { type: Object, default: () => ({}) }
});
const emit = defineEmits(['action', 'close']);

/* 项集固定，但文案在使用时求值：切换语言后菜单不残留旧译文（i18n 规矩）。 */
const items = computed(() => [
  { key: 'message', label: t('shell.userMenuMessage'), icon: 'message', unread: true },
  { key: 'settings', label: t('shell.navSettings'), icon: 'settings' },
  { key: 'about', label: t('shell.navAbout'), icon: 'info' },
  { sep: true },
  { key: 'logout', label: t('shell.userMenuLogout'), icon: 'logout' }
]);

const menuRef = ref(null);
const highlight = ref(-1);
const menuStyle = ref({});

/* aria-activedescendant 要指向真实存在的后代 id；分隔线没有可聚焦项，返回空串。
   role=menu 的键盘模式靠「容器持焦点 + 指向当前项」，不是靠逐项 tabindex。 */
const itemId = (item, i) => 'um-' + (item.key || 'sep_' + i);
const activeId = computed(() => {
  const it = items.value[highlight.value];
  return it && !it.sep ? itemId(it, highlight.value) : '';
});

/* 行高 / 分隔线高 / 内边距与 .ctx-item/.ctx-sep 的 CSS 写死值一致 ——
   定位时的高度估算必须同源，否则「下方放不下翻上方」会偏差几像素。 */
const ROW_H = 30;
const SEP_H = 9;
const PAD_V = 4;
const MENU_W = 200;

function estimateHeight() {
  return items.value.reduce((h, it) => h + (it.sep ? SEP_H : ROW_H), 0) + PAD_V * 2;
}

function calcPos(height) {
  const a = props.anchor || {};
  return computeFixedPosition(
    { top: a.top || 0, bottom: a.bottom || 0, left: a.left || 0, width: a.width || 0 },
    { width: MENU_W, height, margin: 6 }
  );
}

function place() {
  const pos = calcPos(estimateHeight());
  menuStyle.value = {
    position: 'fixed',
    top: `${pos.top}px`,
    left: `${pos.left}px`,
    zIndex: 'var(--z-dropdown)'
  };
}

watch(
  () => props.open,
  async v => {
    if (!v) {
      highlight.value = -1;
      return;
    }
    highlight.value = Math.max(0, items.value.findIndex(it => !it.sep));
    await nextTick();
    place();
    // 容器持有焦点，aria-activedescendant 才对读屏生效；关闭时由 Sidebar 交还用户按钮。
    menuRef.value && menuRef.value.focus({ preventScroll: true });
    // 渲染后用实测高度再校正一次：左下角必然「翻上方」，几像素偏差用户都能感知。
    if (menuRef.value) {
      const pos = calcPos(menuRef.value.offsetHeight || estimateHeight());
      menuStyle.value = { ...menuStyle.value, top: `${pos.top}px`, left: `${pos.left}px` };
    }
  }
);

function pick(item) {
  if (item.sep) return;
  emit('action', item.key);
  emit('close');
}

// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 键盘导航与关闭时机改由 usePopupMenu 统一提供，删掉本组件那份副本；锚点按钮（.sb-user）算内部，避免点按钮时先关后开的闪烁
usePopupMenu({
  isOpen: () => props.open,
  items: () => items.value,
  highlight,
  isSelectable: (it) => !it.sep,
  onActivate: (i) => pick(items.value[i]),
  onClose: () => emit('close'),
  panelRef: menuRef,
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 锚点按钮（.sb-user）算内部，避免点按钮时先关后开的闪烁 */
  isInside: (t) => !!(t && t.closest && t.closest('.sb-user'))
});
</script>

<style>
/* 非 scoped：Teleport 到 body（原因见模板顶部注释）。只用主题变量，跟随全部主题。 */
.ctx-menu.user-menu {
  width: 200px;
}
/* 覆盖 .ctx-item 的 display:block，让「文字 + 未读点」两端对齐。
   特异性提到 (0,2,0)，避免与 ContextMenu 的非 scoped 规则因加载顺序互相压过。 */
.ctx-menu .ctx-item.um-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
/* 图标 + 文字成组，与右侧未读点两端对齐；图标尺寸交给全站 Icon 组件，
   这里不另写 svg 规则，避免与 .ctx-item 的图标口径分叉。 */
.ctx-menu .ctx-item.um-item > .um-label {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}
.ctx-menu .ctx-item.um-item > .um-label > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.um-dot {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--danger);
}
/* wire 主题（方角）与 ContextMenu 的 wire 特例同口径，举一反三。 */
[data-theme='wire'] .ctx-menu.user-menu {
  border-width: 1.2px;
  border-radius: 0;
}
[data-theme='wire'] .ctx-menu .ctx-item.um-item {
  border-radius: 0;
}
/* 尊重减弱动效：复用 ctx 动画的组件在 reduce 下直接关掉入场/退场。
   语义态（打开/关闭、键盘焦点）不受影响。 */
@media (prefers-reduced-motion: reduce) {
  .user-menu.ctx-enter-active,
  .user-menu.ctx-leave-active {
    animation: none;
  }
}
</style>
