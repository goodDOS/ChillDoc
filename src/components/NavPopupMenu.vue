<template>
  <!--
    ★ 为什么整个弹层用非 scoped 样式块 ★
      Teleport 到 body 后，组件的 scope 属性不会随内容过去（Vue 只给本模板编译出的
      节点加 data-v-*；Teleport 的内容在挂载时已脱离组件树，拿不到属性）。
      ContextMenu.vue / Dropdown.vue / UserMenu.vue 同理。
      样式全部走主题变量，全主题通吃；wire 主题的方角特例在末段统一覆盖。

    ★ 为什么不复用 UserMenu 而抽出本底座 ★
      Beta.380 用户要求「导航栏菜单按钮后面添加"更多"按钮，hover 自动弹出浮层列表」，
      于是侧栏出现第二个浮层菜单。它与用户菜单在**外观与交互模型上完全同构**
      （同 Teleport、同 ctx 动画、同 200px 定宽、同「点外面 / Esc / Tab / 滚轮 / resize 收」），
      差别只有三处：① 侧向展开 ② 由悬停驱动 ③ 菜单项不同。
      把三处差别做成 props（placement / hover / items），公共部分留在这里 ——
      否则两套 if-else 式的定位与关窗逻辑会在下次改版时各改一半。
      用户菜单已在 Beta.348 落地且被 beta348 契约锁着，故这里只**新增**底座，
      不动它；「更多」浮层直接长在底座上。
  -->
  <Teleport to="body">
    <Transition name="ctx">
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 补可访问名称/状态：文案复用既有 i18n，一处定义两处引用 -->
      <div
        v-if="open"
        ref="menuRef"
        class="ctx-menu nav-pop"
        :class="{ 'nav-pop-right': side === 'right', 'nav-pop-left': side === 'left' }"
        :style="menuStyle"
        role="menu"
        tabindex="-1"
        :aria-activedescendant="activeId"
        :aria-label="ariaLabel"
        @mousedown.prevent
        @contextmenu.prevent
        @mouseenter="$emit('panel-enter')"
        @mouseleave="$emit('panel-leave')"
       :aria-expanded="!!open">
        <template v-for="(item, i) in items" :key="item.key || 'sep_' + i">
          <div v-if="item.sep" class="ctx-sep" role="separator"></div>
          <button
            v-else
            type="button"
            class="ctx-item np-item"
            :class="{ highlight: i === highlight }"
            :id="itemId(item, i)"
            role="menuitem"
            :aria-label="item.label"
            :title="item.label"
            :data-newtab-page="item.newTabPage || null"
            @click="pick(item)"
            @mouseenter="highlight = i"
          >
            <Icon v-if="item.icon" :name="item.icon" :size="14" />
            <span class="np-label">{{ item.label }}</span>
          </button>
        </template>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
/**
 * 侧栏浮层菜单底座（Beta.380）。
 *
 * Props:
 *   open       是否可见（Transition 负责退场动画，父级无需延迟清理）
 *   anchor     触发元素的 getBoundingClientRect() 快照（top/bottom/left/right/width/height）
 *   items      菜单项 { key, label, icon?, sep? }；sep 项渲染为分隔线
 *   placement  'bottom'（默认，与用户菜单一致）| 'right'（侧向展开 —— 「更多」按钮用，
 *              贴按钮右缘外侧；右侧放不下面板会自动翻到左侧，动画方向跟着翻，
 *              见 utils/positionPopup 的 prefer: 'right'）
 *   ariaLabel  浮层的无障碍名称（调用方传 t(...)，不在这里写死文案）
 *   width      浮层宽度（默认 200，与 .ctx-menu.user-menu 同宽）
 * Emits:
 *   pick(key)     点击菜单项
 *   close         关闭意图（Esc / Tab / 点面板外 / 滚轮 / resize）
 *   panel-enter   指针进入面板（悬停模式据此撤销收起计时）
 *   panel-leave   指针离开面板（悬停模式据此开始收起计时）
 */
import { ref, watch, nextTick, computed } from 'vue';
import { computeFixedPosition } from '../utils/positionPopup';
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 引入菜单公共行为（三份同构实现合一）
import { usePopupMenu } from '../composables/usePopupMenu';
import Icon from './Icon.vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  anchor: { type: Object, default: () => ({}) },
  /* ★ Beta.399：触发按钮所在的容器元素。
   * 点外面关闭必须放行它，否则「hover 打开 → 点击按钮」会先被 mousedown 关掉，
   * 随后 click 发现面板已关又把它打开 —— 一关一开就是用户看到的闪烁。
   * 传 null 时行为与旧版一致（只放行面板内部）。 */
  anchorEl: { type: Object, default: null },
  items: { type: Array, default: () => [] },
  placement: { type: String, default: 'bottom' },
  ariaLabel: { type: String, default: '' },
  width: { type: Number, default: 200 }
});
const emit = defineEmits(['pick', 'close', 'panel-enter', 'panel-leave']);

const menuRef = ref(null);
const highlight = ref(-1);
const menuStyle = ref({});
/* 实际展开方向（仅侧向模式有值）：'right' | 'left'。翻边时动画要反向，故必须回传给模板。 */
const side = ref('');

/* aria-activedescendant 要指向真实存在的后代 id；分隔线不可聚焦，返回空串。
   role=menu 的键盘模式靠「容器持焦点 + 指向当前项」，不靠逐项 tabindex。 */
const itemId = (item, i) => 'npm-' + (item.key || 'sep_' + i);
const activeId = computed(() => {
  const it = props.items[highlight.value];
  return it && !it.sep ? itemId(it, highlight.value) : '';
});

/* 行高 / 分隔线高 / 内边距与 .ctx-item / .ctx-sep 的 CSS 写死值同源 ——
   定位时的高度估算必须一致，否则「放不下就换边」会偏差几像素。 */
const ROW_H = 30;
const SEP_H = 9;
const PAD_V = 4;

function estimateHeight() {
  return props.items.reduce((h, it) => h + (it.sep ? SEP_H : ROW_H), 0) + PAD_V * 2;
}

function calcPos(height) {
  const a = props.anchor || {};
  return computeFixedPosition(
    {
      top: a.top || 0,
      bottom: a.bottom || 0,
      left: a.left || 0,
      /* right 由调用方的 getBoundingClientRect 快照带来；缺省时算法内部按 left + width 推算。 */
      right: a.right,
      width: a.width || 0
    },
    {
      width: props.width,
      height,
      margin: 6,
      prefer: props.placement === 'right' ? 'right' : 'bottom'
    }
  );
}

function place() {
  const pos = calcPos(estimateHeight());
  side.value = pos.side || '';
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
    highlight.value = Math.max(
      0,
      props.items.findIndex(it => !it.sep)
    );
    /* ★ Beta.382：先按估算高度定位，再让它挂载。
       早前是 await nextTick() 之后才 place()，元素会先以「无 position」的状态
       挂在 body 末尾（页面最下方），入场动画就从错的位置起飞 ——
       观感是「先闪一下，才跳回按钮旁边」。侧向动画是位移明显的横向滑入，
       这个错位比原先朝上展开时更刺眼，故在挂载前就把坐标算好。 */
    place();
    await nextTick();
    // 容器持焦点，aria-activedescendant 才对读屏生效；关闭时由调用方交还触发按钮。
    menuRef.value && menuRef.value.focus({ preventScroll: true });
    // 渲染后用实测高度再校正一次：估算与真实 offsetHeight 可能差几像素。
    if (menuRef.value) {
      const pos = calcPos(menuRef.value.offsetHeight || estimateHeight());
      side.value = pos.side || '';
      menuStyle.value = { ...menuStyle.value, top: `${pos.top}px`, left: `${pos.left}px` };
    }
  }
);

function pick(item) {
  if (item.sep) return;
  emit('pick', item.key);
  emit('close');
}

// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 键盘导航与关闭时机改由 usePopupMenu 统一提供，删掉本组件那份副本；「触发按钮算内部」的放行改为 isInside 参数（beta397 守的闪烁根因仍在此判定）
usePopupMenu({
  isOpen: () => props.open,
  items: () => props.items,
  highlight,
  isSelectable: (it) => !it.sep,
  onActivate: (i) => pick(props.items[i]),
  onClose: () => emit('close'),
  panelRef: menuRef,
  /* ★ 触发按钮（含其内部 svg）算内部，否则「hover 已开 → 按下按钮」会先关后开、闪一下。
     旧实现把这条写在 onDocMouseDown 里，三份菜单各写一遍；现在作为参数交给公共实现，
     判定顺序仍由 usePopupMenu 保证（先判内部，再 onClose）。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · anchorEl 放行改为 isInside 参数（beta397 守的闪烁根因仍在此判定） */
  isInside: (t) => !!(props.anchorEl && props.anchorEl.contains && props.anchorEl.contains(t))
});
</script>

<style>
/* 非 scoped：Teleport 到 body（原因见模板顶部注释）。只用主题变量，跟随全部主题。 */
.nav-pop {
  width: 200px;
  /* 浮层不接收指针穿透：悬停模式下指针必须能停在面板上（否则一移动就掉） */
  pointer-events: auto;
}
/* ── 侧向展开（Beta.382）──
   面板贴在按钮旁边，动画方向必须与展开方向一致：从按钮那一侧滑入。
   面板通用的 ax-pop-in 是 translateY（纵向掉落），用在侧向展开上会与位置相反 ——
   所以侧向用动画模块里的 ax-slide-right/left-* 这一对横向帧。

   选择器刻意写成 `.ctx-menu.nav-pop.nav-pop-right.ctx-enter-active`（四类）：
   .ctx-enter-active 定义在 ContextMenu.vue 的全局样式里，与本文件同为全局样式，
   打包后的注入顺序不保证。靠更高特异性取胜，比赌先后顺序可靠。
   同理 transform-origin 也带三层类，压过 .ctx-menu 的 `top left`。 */
.ctx-menu.nav-pop.nav-pop-right {
  transform-origin: left center;
}
.ctx-menu.nav-pop.nav-pop-left {
  transform-origin: right center;
}
/* ★ Beta.383：关键帧收进 src/styles/animations.css 的 ax-slide-right/left-*。
   四条选择器仍保留四层类：.ctx-enter-active 定义在 ContextMenu.vue 的全局样式里，
   打包注入顺序不保证，靠特异性 0,4,0 取胜这一策略不变；只是动画来源改为单一模块。
   右侧展开：从贴近按钮的左缘滑出来（负向位移），退场原路缩回；
   左侧展开（窄窗口翻边）：方向相反，否则会「从右往左滑入」。 */
.ctx-menu.nav-pop.nav-pop-right.ctx-enter-active {
  animation: ax-slide-right-in var(--ax-dur-pop) var(--ax-ease-out) both;
}
.ctx-menu.nav-pop.nav-pop-right.ctx-leave-active {
  animation: ax-slide-right-out 0.12s var(--ax-ease-in) both;
}
.ctx-menu.nav-pop.nav-pop-left.ctx-enter-active {
  animation: ax-slide-left-in var(--ax-dur-pop) var(--ax-ease-out) both;
}
.ctx-menu.nav-pop.nav-pop-left.ctx-leave-active {
  animation: ax-slide-left-out 0.12s var(--ax-ease-in) both;
}
/* 菜单项：左图标 + 文字。图标不收缩，与文字同色（Icon 用 currentColor），
   hover 高亮时自动跟随，不需要单独覆盖。 */
.ctx-menu .ctx-item.np-item {
  display: flex;
  align-items: center;
  gap: 9px;
}
.ctx-menu .ctx-item.np-item > .np-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* wire 主题（方角）与 ContextMenu / UserMenu 的 wire 特例同口径，举一反三。 */
[data-theme='wire'] .ctx-menu.nav-pop {
  border-width: 1.2px;
  border-radius: 0;
}
[data-theme='wire'] .ctx-menu.nav-pop .ctx-item.np-item {
  border-radius: 0;
}
/* 尊重减弱动效：侧向四条规则的特异性(0,4,0)与上方 animation 规则相同，
   必须同样带 .nav-pop-right / .nav-pop-left 才压得住 —— 且本块在文件末尾，同特异性后者胜。
   只写 .nav-pop.ctx-enter-active(0,2,0) 是压不住的，动画照播。 */
@media (prefers-reduced-motion: reduce) {
  .ctx-menu.nav-pop.nav-pop-right.ctx-enter-active,
  .ctx-menu.nav-pop.nav-pop-right.ctx-leave-active,
  .ctx-menu.nav-pop.nav-pop-left.ctx-enter-active,
  .ctx-menu.nav-pop.nav-pop-left.ctx-leave-active {
    animation: none;
  }
}
</style>
