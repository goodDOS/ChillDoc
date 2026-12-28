<!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 新建共享浮窗外壳：运行浮窗与 MCP 工作浮窗套用同一份结构与样式
  * 「套用运行悬浮窗样式」此前是两份各抄一遍的 scoped style，已经分叉（.fl-dot 默认色、.fl-tag 配色、
  * .fl-foot 的 user-select 都不同）。样式也在这份文件里只写一次，两个浮窗从此不可能再长得不一样。 -->
<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 浮窗内容常驻（v-if → v-show）：关闭时不卸载插槽，工具面板状态/全局刷新联动不断链；
       * 打开时由 watch(visible) 复位折叠态与默认停靠（保持 Beta.505 每次开启重置位置） -->
  <transition name="float-fade">
    <div v-show="visible" ref="el" class="float-log no-drag" :class="{ dragging, resizing, collapsed }" :style="posStyle">
      <div class="fl-head" @pointerdown.prevent="startDrag">
        <span class="fl-title">
          <i class="fl-dot" :class="{ live }" />
          <slot name="title" />
        </span>
        <div class="fl-acts">
          <slot name="actions" />
          <button
            class="fl-btn collapse-btn"
            :class="{ 'is-collapsed': collapsed }"
            :title="collapsed ? t('settings.expandFloat') : t('settings.collapseFloat')"
            @click="collapsed = !collapsed"
          >
            <Icon name="chevron-down" :size="14" />
          </button>
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · closable 开关：MCP 工作浮窗传 false，
               * 结构上不渲染 X 关闭按钮（只能缩小不能关闭）；运行浮窗保持默认 true 行为不变。 -->
          <button v-if="closable" class="fl-btn close" :title="t('settings.closeFloat')" @click="$emit('close')">
            <Icon name="x" :size="14" />
          </button>
        </div>
      </div>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · bodyClass 让工具浮窗切换为界面字体/表单内边距，日志浮窗保持等宽字体原样 -->
      <div class="fl-body" :class="bodyClass" ref="body" v-show="!collapsed">
        <slot name="body" />
      </div>
      <div class="fl-foot" v-show="!collapsed">
        <slot name="foot" />
      </div>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 浮窗自由调整尺寸（右下角手柄，Beta.475 撤销）
           * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · 取消右下角斜纹调节图标，改四边可拖拽
           * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.484 · 用户反馈四边把手挡住滚动手柄，改回右下角单把手：
           * 四个方向的隐形把手覆盖了滚动条区域，拖滚动条时误触 resize。改为右下角一个明确的小方块（data-dir=se），
           * 左上角锚定、只增宽高；键盘仍走 role=separator 语义，共用 clamp 与 localStorage 持久化。
           * 图标不与文字重叠：把手盖在 foot 最右侧，.fl-foot 加 padding-right 留专属空间。
           -->
      <div
        v-if="resizable && !collapsed"
        class="fl-resize"
        data-dir="se"
        role="separator"
        tabindex="0"
        :aria-label="t('settings.resizeFloat')"
        :aria-orientation="'horizontal'"
        :aria-valuemin="MIN_W"
        :aria-valuemax="MAX_W"
        :aria-valuenow="size.w"
        :title="t('settings.resizeFloat')"
        @pointerdown.prevent="startResize"
        @keydown="onResizeKey"
      />
    </div>
  </transition>
</template>

<script setup>
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 引入 resize 所需的 onMounted/onBeforeUnmount（读回持久化尺寸、监听窗口变化） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 引入 watch：内容常驻后，重新打开时复位折叠态/位置并按视口钳制尺寸 */
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { t } from '../i18n';
import Icon from './Icon.vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.512 · 引入 resolveDockPos：默认停靠（right/bottom）解析为视口内坐标，防视口变矮时浮窗顶出画面上缘（用户截图根因） */
import { resolveDockPos } from '../utils/floatPos';

const props = defineProps({
  visible: { type: Boolean, default: false },
  /** 标题栏绿点是否脉动（运行浮窗：已订阅实时推送；MCP 浮窗：接口在工作） */
  live: { type: Boolean, default: false },
  /** 是否渲染关闭按钮。MCP 工作浮窗传 false（只能缩小/终止，不能关闭）；运行浮窗保持默认 true */
  closable: { type: Boolean, default: true },
  /** 默认停靠位置。MCP 浮窗要叠在运行浮窗上方，故由调用方给 bottom */
  defaultRight: { type: String, default: '20px' },
  defaultBottom: { type: String, default: '20px' },
  /** 是否渲染四边 resize 把手（两个浮窗都要，默认 true；Beta.475 从右下角改为四边） */
  resizable: { type: Boolean, default: true },
  /** 尺寸持久化键：运行浮窗传 'runlog'、MCP 传 'mcp'，二者各存各的，互不覆盖 */
  sizeKey: { type: String, default: '' },
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 默认尺寸 props：日志浮窗沿用 440×300，工具浮窗可给更大的初始表单尺寸 */
  defaultWidth: { type: Number, default: 440 },
  defaultHeight: { type: Number, default: 300 },
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · bodyClass：给 .fl-body 追加变体类（工具浮窗传 tool-ui 切界面字体/内边距） */
  bodyClass: { type: String, default: '' }
});
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 取出 emit 供 Esc 关闭复用 */
const emit = defineEmits(['close']);

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 尺寸单一来源：默认 440×300 与 CSS 默认值一致；
 * 首次挂载从 localStorage 读回（存在 sizeKey 时），读回值也过 clamp，杜绝「窗口变小后浮窗卡在视口外」。 */
const MIN_W = 320;
const MIN_H = 160;
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 初始尺寸读 defaultWidth/Height（默认仍 440×300） */
const size = reactive({ w: props.defaultWidth, h: props.defaultHeight });
const MAX_W = computed(() => Math.max(MIN_W, window.innerWidth - 8));
const MAX_H = computed(() => Math.max(MIN_H, window.innerHeight - 8));
function storageKey() {
  return props.sizeKey ? `float-size:${props.sizeKey}` : '';
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.505 · 用户明确「运行浮窗每次开启要重置位置，免得跑出区域外」：
 *   撤销 Beta.500 的 float-pos 持久化（posStorageKey / loadPos / savePos 全删）——挂载不再读旧坐标，
 *   pos.x/y 保持 null → 走 defaultRight/Bottom 默认停靠；拖拽/视口变化仍由 clampPos 钳在视口内，防拖出或缩小越界。 */
function clampSize(w, h) {
  return {
    w: Math.max(MIN_W, Math.min(w, MAX_W.value)),
    h: Math.max(MIN_H, Math.min(h, MAX_H.value))
  };
}
function loadSize() {
  const key = storageKey();
  if (!key) return;
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null');
    if (raw && Number.isFinite(raw.w) && Number.isFinite(raw.h)) {
      const s = clampSize(raw.w, raw.h);
      size.w = s.w;
      size.h = s.h;
    }
  } catch (e) {}
}
function saveSize() {
  const key = storageKey();
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify({ w: Math.round(size.w), h: Math.round(size.h) }));
  } catch (e) {}
}

const el = ref(null);
const body = ref(null);
const collapsed = ref(false);
const dragging = ref(false);
const pos = reactive({ x: null, y: null });
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.500 · 浮窗位置边界约束（Beta.505 起位置不再持久化，clampPos 仍用于拖拽与视口变化防越界）：
 *   clampPos 把拖拽/视口变化后的位置钳在视口内（防窗口变小后浮窗卡在屏外）；
 *   pos.x/y 保持 null 表示「用 defaultRight/Bottom 停靠」——每次开启都重置回默认停靠位置。 */
function clampPos(x, y) {
  const w = size.w;
  const h = size.h;
  return {
    x: Math.max(4, Math.min(x, window.innerWidth - w - 4)),
    y: Math.max(4, Math.min(y, window.innerHeight - h - 4))
  };
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.512 · 默认停靠也钳到视口内（修复「浮窗跑出画面外」）：
 *   此前 pos=null 时只用 CSS right/bottom 停靠，视口高度 < bottom+height（如 MCP 340+300=640）就顶出上缘（截图顶部被裁）；
 *   onViewportResize 又只在 pos.x != null（拖过）时才 clamp。这里把「默认停靠」解析成视口内显式坐标（resolveDockPos 单一来源），
 *   与拖拽共用同一套边界判据；每次开启仍是重置到默认停靠（不引入持久化，Beta.505 不变）。 */
function dockToViewport() {
  if (pos.x != null) return;
  const p = resolveDockPos({
    vw: window.innerWidth,
    vh: window.innerHeight,
    w: size.w,
    h: size.h,
    right: props.defaultRight,
    bottom: props.defaultBottom,
    edge: 4
  });
  pos.x = p.x;
  pos.y = p.y;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 重新打开（visible false→true）：复位折叠态、位置回到默认停靠、尺寸按视口钳制；
 *   内容常驻（v-show）后不能再依赖「卸载重挂」自动重置，这一处统一负责，承接 Beta.505/Beta.512 语义。 */
watch(
  () => props.visible,
  v => {
    if (!v) return;
    collapsed.value = false;
    pos.x = null;
    pos.y = null;
    const s = clampSize(size.w, size.h);
    size.w = s.w;
    size.h = s.h;
    dockToViewport();
  }
);

const posStyle = computed(() => {
  const base =
    pos.x != null
      ? { left: pos.x + 'px', top: pos.y + 'px', right: 'auto', bottom: 'auto' }
      : { right: props.defaultRight, bottom: props.defaultBottom };
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 内联尺寸覆盖 CSS 默认值；
   * 缩小态不写 height（让 CSS 的 height:auto 生效，只留标题栏小条）。 */
  if (!collapsed.value) {
    base.width = size.w + 'px';
    base.height = size.h + 'px';
  }
  return base;
});

/* 拖拽：与参考实现同一套边界约束（不允许拖出视口） */
let startX = 0,
  startY = 0,
  origX = 0,
  origY = 0;
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 外壳拖拽（两个浮窗共用） */
function startDrag(e) {
  if (e.button !== 0) return;
  dragging.value = true;
  const rect = el.value.getBoundingClientRect();
  origX = rect.left;
  origY = rect.top;
  startX = e.clientX;
  startY = e.clientY;
  window.addEventListener('pointermove', onDrag);
  window.addEventListener('pointerup', endDrag);
}
function onDrag(e) {
  const w = el.value ? el.value.offsetWidth : size.w;
  const h = el.value ? el.value.offsetHeight : size.h;
  const x = origX + (e.clientX - startX);
  const y = origY + (e.clientY - startY);
  pos.x = Math.max(4, Math.min(window.innerWidth - w - 4, x));
  pos.y = Math.max(4, Math.min(window.innerHeight - h - 4, y));
}
function endDrag() {
  dragging.value = false;
  window.removeEventListener('pointermove', onDrag);
  window.removeEventListener('pointerup', endDrag);
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.505 · 拖拽结束不再持久化位置（每次开启重置回默认停靠） */
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · resize：拖拽与键盘共用 clampToViewport（Beta.475 重写为四边）
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · 四边 resize：拖拽哪条边就只动那条边的尺寸，对边锚定不动
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.484 · 改回右下角单把手（se）：四边把手挡住滚动条，用户拖滚动条误触 resize。
 *   se 固定左上锚定、只增宽高（即原 s 分支逻辑），不再有 n/e/w 的对边锚定分支；
 *   鼠标/键盘两条路径仍共用 applySize + clampToViewport，视口内 + 最小尺寸不变量守住。 */
const resizing = ref(false);
let rsX = 0,
  rsY = 0,
  rsW = 0,
  rsH = 0;
function startResize(e) {
  if (e.button !== 0) return;
  resizing.value = true;
  const rect = el.value.getBoundingClientRect();
  rsX = e.clientX;
  rsY = e.clientY;
  rsW = rect.width;
  rsH = rect.height;
  /* 把当前位置固化到 pos：无论此前是 right/bottom 默认停靠还是拖过，resize 都以当前左上角为锚 */
  pos.x = rect.left;
  pos.y = rect.top;
  window.addEventListener('pointermove', onResize);
  window.addEventListener('pointerup', endResize);
}
function applySize(w, h) {
  const s = clampSize(w, h);
  size.w = s.w;
  size.h = s.h;
  clampToViewport();
}
function clampToViewport() {
  /* 锚点固定在左上，尺寸不得超过「视口 - 锚点 - 边距」 */
  const maxW = Math.max(MIN_W, window.innerWidth - pos.x - 4);
  const maxH = Math.max(MIN_H, window.innerHeight - pos.y - 4);
  size.w = Math.min(size.w, maxW);
  size.h = Math.min(size.h, maxH);
}
function onResize(e) {
  /* Beta.484：右下角 se 单把手——左上角锚定（pos.x/pos.y 不变），宽高随拖拽增量增长 */
  const dx = e.clientX - rsX;
  const dy = e.clientY - rsY;
  applySize(rsW + dx, rsH + dy);
}
function endResize() {
  resizing.value = false;
  window.removeEventListener('pointermove', onResize);
  window.removeEventListener('pointerup', endResize);
  saveSize();
}
/* 键盘路径：方向键 10px、Shift 50px、Home 最小、End 最大（联网对齐 WAI-ARIA separator 惯例） */
function onResizeKey(e) {
  const step = e.shiftKey ? 50 : 10;
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 删除未使用的 dir 变量（键盘路径按方向键整体缩放，
   * 与拖拽按边调不同；Beta.475 遗留的 dir 读取从未被使用，lint no-unused-vars 报错） */
  let w = size.w,
    h = size.h;
  if (e.key === 'ArrowRight') w += step;
  else if (e.key === 'ArrowLeft') w -= step;
  else if (e.key === 'ArrowDown') h += step;
  else if (e.key === 'ArrowUp') h -= step;
  else if (e.key === 'Home') {
    w = MIN_W;
    h = MIN_H;
  } else if (e.key === 'End') {
    w = MAX_W.value;
    h = MAX_H.value;
  } else return;
  e.preventDefault();
  applySize(w, h);
  saveSize();
}
/* 视口变化：重新 clamp（窗口缩小后浮窗不留在屏外） */
function onViewportResize() {
  const s = clampSize(size.w, size.h);
  size.w = s.w;
  size.h = s.h;
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.512 · 默认停靠（pos 仍 null）也走 dockToViewport 钳到视口内：
   *   原 `if (pos.x != null)` 让默认停靠的浮窗在视口变矮时无人钳制而顶出上缘（用户截图根因）。 */
  dockToViewport();
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.500 · 视口 clamp 复用 clampPos（读回/拖拽/缩放同一套边界判据，单一来源） */
  if (pos.x != null) {
    const p = clampPos(pos.x, pos.y);
    pos.x = p.x;
    pos.y = p.y;
  }
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · Esc 关闭可关闭的浮窗（联网对齐 Floating panel 惯例：Esc closes when closable）；MCP 工作浮窗 closable=false 不受影响 */
function onFloatKeydown(e) {
  if (e.key === 'Escape' && props.visible && props.closable) emit('close');
}

onMounted(() => {
  loadSize();
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 挂载即把初始/读回尺寸钳进视口，后续默认停靠坐标才准确 */
  const initSize = clampSize(size.w, size.h);
  size.w = initSize.w;
  size.h = initSize.h;
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.512 · 挂载即把默认停靠解析为视口内显式坐标（resolveDockPos），
   *   视口不足时钳住不越界；每次开启仍重置到默认停靠（接着 Beta.505：不 loadPos、不持久化）。 */
  dockToViewport();
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.505 · 不再 loadPos：每次开启位置重置为默认停靠（pos.x/y 保持 null），免得跑出区域外 */
  window.addEventListener('resize', onViewportResize);
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 挂载键盘监听（Esc 关闭） */
  window.addEventListener('keydown', onFloatKeydown);
});
onBeforeUnmount(() => {
  window.removeEventListener('resize', onViewportResize);
  window.removeEventListener('pointermove', onResize);
  window.removeEventListener('pointerup', endResize);
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 卸载时移除 Esc 监听（防泄漏/幽灵关闭） */
  window.removeEventListener('keydown', onFloatKeydown);
});

/* 供父组件在追加日志后滚到底：外壳持有滚动容器，父组件不该自己抓 DOM */
function scrollToBottom() {
  if (body.value) body.value.scrollTop = body.value.scrollHeight;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 暴露滚动元素本身：MCP 浮窗需要判断「是否贴底」
 *   来决定要不要跟随（auto-follow）。滚动容器只是外壳的内部实现细节，内容侧仍不抓 DOM，能力通过外壳这一唯一出口传出。 */
function bodyEl() {
  return body.value;
}
defineExpose({ scrollToBottom, bodyEl, collapse: v => (collapsed.value = !!v) });
</script>

<style scoped>
/* ★ 浮窗皮肤的唯一定义处 ★
   两个浮窗 <FloatShell> 共用这段样式。主题层（themes.css）对 .float-log / .fl-body 的覆盖
   仍然按同名类生效，不需要改主题侧任何东西。 */
.float-log {
  position: fixed;
  z-index: var(--z-float);
  width: 440px;
  max-width: 92vw;
  height: 300px;
  display: flex;
  flex-direction: column;
  /* 全主题单一模式：不论主题、不论是否开毛玻璃都挂 blur，配方来自 :root 的
     --glass-blur-float / --glass-fill-float。半透明底是必需的：实色底会把 blur 挡死。
     本容器是唯一的 Backdrop Root —— 内部 .fl-head / .fl-body 不得再挂 backdrop-filter。 */
  background: var(--glass-fill-float);
  backdrop-filter: var(--glass-blur-float);
  -webkit-backdrop-filter: var(--glass-blur-float);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.536 · 统一阴影向浅对齐：浮窗硬编码浓投影改用共享浅阴影 token（高层级用 --shadow-lg） */
  box-shadow: var(--shadow-lg);
  overflow: hidden;
  font-size: 12px;
}
.float-log.dragging {
  opacity: 0.96;
}
.float-log.dragging .fl-head {
  user-select: none;
  -webkit-user-select: none;
}
/* 缩小态：仅保留标题栏小条，正文/底部隐藏，容器收缩到头部高度 */
.float-log.collapsed {
  height: auto;
}
.float-log.collapsed .fl-body,
.float-log.collapsed .fl-foot {
  display: none;
}
.fl-btn.collapse-btn :deep(svg) {
  transition: transform 0.18s ease;
}
.fl-btn.collapse-btn.is-collapsed :deep(svg) {
  transform: rotate(180deg);
}
.fl-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  cursor: grab;
  /* 标题栏不铺实色：实色会挡住容器自身的 blur。靠下边框与容器拉开层级。 */
  background: transparent;
  border-bottom: 1px solid var(--border);
}
.fl-head:active {
  cursor: grabbing;
}
.fl-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-weight: var(--fw-semibold);
  color: var(--text);
}
.fl-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--text-3);
}
.fl-dot.live {
  background: var(--c-green);
  box-shadow: 0 0 0 3px var(--c-green-weak);
  animation: ax-pulse-ring 1.6s ease-in-out infinite;
}
.fl-acts {
  display: flex;
  gap: 2px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 修复「运行浮窗刷新/打开文件夹图标被改坏」：
 *   根因是 .fl-btn 基础样式此前定义在本文件 scoped 里（[data-v-FloatShell]），而 #actions 插槽的按钮
 *   由 FloatLog 填充、带 [data-v-FloatLog]，命不中本 scoped 规则 → 退化成浏览器默认灰底方框。
 *   基础样式已提升到全局共享层 components.css（单一来源，插槽内外四处按钮共用）；
 *   本文件只留「外壳自己那颗收起按钮」的箭头旋转，它命中本组件 DOM，scoped 正常生效。 */
.fl-body {
  flex: 1;
  overflow: auto;
  padding: 8px 10px;
  font-family: var(--font-mono);
  line-height: 1.65;
  /* 半透明底让父级 .float-log 的 blur 透出来；父级已是 Backdrop Root，
     这里再挂 backdrop-filter 一律失效（留着是死规则）。 */
  background: color-mix(in srgb, var(--surface-2) 72%, transparent);
  /* 显式允许正文文本选中复制（Electron 沙盒下部分版本需 -webkit- 前缀） */
  user-select: text;
  -webkit-user-select: text;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 工具浮窗正文变体：界面字体（非等宽）+ 表单内边距；日志浮窗不传 bodyClass 保持原样 */
.fl-body.tool-ui {
  padding: 14px 16px;
  font-family: var(--font-ui);
  font-size: var(--fs-sm);
  line-height: 1.6;
}
.fl-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  /* Beta.484：右侧为右下角 resize 图标留专属空间，foot 文字/按钮不压到图标（避免重叠） */
  padding: 6px 24px 6px 10px;
  border-top: 1px solid var(--border);
  color: var(--text-3);
  font-size: 11px;
  user-select: text;
  -webkit-user-select: text;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 右下角斜纹 resize 图标（Beta.475 撤销）
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · 四边可调节：取消右下角斜纹图标，改四条边各一个隐形把手
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.484 · 改回右下角单把手：四边把手盖住滚动条、拖滚动条误触 resize。
 * 把手固定在右下角，18×18 明确小方块（不铺满边），CSS 斜纹图标表「可拖拽调整大小」（不手搓 SVG）；
 * 定位在 foot 行最右侧 + .fl-foot 右侧留白，图标不与文字/按钮重叠；
 * touch-action:none 防触摸拖拽被当页面滚动；focus-visible 给键盘用户清晰焦点环。 */
.fl-resize {
  position: absolute;
  right: 2px;
  bottom: 2px;
  width: 18px;
  height: 18px;
  touch-action: none;
  z-index: 2;
  cursor: nwse-resize;
  border-radius: var(--radius-xs);
  background-image: repeating-linear-gradient(
    135deg,
    transparent 0,
    transparent 4px,
    var(--text-3) 4px,
    var(--text-3) 5px
  );
  background-clip: content-box;
  padding: 3px;
  opacity: 0.55;
  transition: opacity 0.15s ease, background-color 0.15s ease;
}
.fl-resize:hover,
.fl-resize:focus-visible {
  opacity: 1;
  background-color: color-mix(in srgb, var(--accent) 18%, transparent);
}
.fl-resize:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
.float-log.dragging,
.float-log.resizing {
  user-select: none;
  -webkit-user-select: none;
}
.float-fade-enter-active,
.float-fade-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}
.float-fade-enter-from,
.float-fade-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
</style>
