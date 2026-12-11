<template>
  <!-- 浏览记录浮层（Beta.386 建立时是浏览记录 / 收藏夹共用；Beta.388 起只剩浏览记录）。
       ★ 收藏夹已按用户要求改为页面（pages/FavoritesPage.vue），本组件的
         mode="favorites" 分支随之删除 —— 同一份内容两个入口会产生两套互不相通的
         批量选中状态。这里保留的是「事后回看」的轻量浮层。
       ★ 为什么 Teleport 到 body：本组件的锚点在**侧栏**里，而 #app 带永久层叠上下文
         （themes.css 的流光背景层给 #app 写了 position:relative + z-index:1），
         侧栏内的 fixed 元素被关在 #app 门内，赢不了"更晚绘制"的 .main。
         SkinPopup 用「贴身实心背板」绕开，代价是浮层右半截仍可能被主内容压住；
         这里直接 Teleport 出 #app，z-index 才真正对 body 生效。
       ★ 为什么不用 v-show 而用 v-if：SkinPopup 用 v-show 是为了让 backdrop-filter
         的模糊副本"提前烘焙"（见其 Beta.364 注释）。本组件的玻璃交给 ::before 垫层
         （themes.css），元素自身不持滤镜，没有首帧无模糊的问题，v-if 更干净。 -->
  <Teleport to="body">
    <Transition name="plp">
      <div v-if="open" ref="rootRef" class="plp-mask" :style="maskStyle">
        <div class="plp-popup" :style="popupStyle" role="dialog" :aria-label="title">
          <div class="plp-head">
            <b class="plp-title">{{ title }}</b>
            <span v-if="list.length" class="plp-count">{{ list.length }}</span>
            <span class="plp-spacer"></span>
            <button
              class="plp-close"
              type="button"
              :title="t('common.close')"
              :aria-label="t('common.close')"
              @click="$emit('close')"
            >
              <Icon name="x" :size="14" :stroke="2" />
            </button>
          </div>

          <div class="plp-body">
            <p v-if="!list.length" class="plp-empty">{{ emptyText }}</p>
            <ul v-else class="plp-list">
              <li v-for="it in list" :key="it.id">
                <!-- 整行是一个按钮。★ data-newtab-* 不是给点击用的 ——
                     全局右键菜单（useContextMenu 的 newTabItem）靠它认出
                     「这一项可以在新标签页打开」，因此不必为浮层另写一套右键菜单。 -->
                <button
                  class="plp-item"
                  type="button"
                  data-newtab-page="post"
                  :data-newtab-params="paramsOf(it)"
                  :title="nameOf(it)"
                  @click="openDoc(it)"
                >
                  <span class="plp-name">{{ nameOf(it) }}</span>
                  <time class="plp-time">{{ timeOf(it) }}</time>
                </button>
              </li>
            </ul>
          </div>

          <!-- 底部操作条：只剩「清空浏览记录」一条。
               没有内容时不渲染 —— 空浮层下面挂一条空操作栏会显得像没加载完。 -->
          <div v-if="list.length" class="plp-foot">
            <span class="plp-spacer"></span>
            <button class="plp-btn danger" type="button" @click="doClearHistory">
              {{ t('shell.historyClear') }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
/**
 * 浏览记录浮层（Beta.386 起；Beta.388 起只剩浏览记录一种模式）。
 *
 * 【Beta.388 的减法】收藏夹已按用户要求改为独立页面（pages/FavoritesPage.vue），
 *   本组件的 'favorites' 模式、批量选中、移除条一并删除。
 *   ★ 为什么不保留「浮层版收藏夹」当快捷入口：同一份内容两个入口 = 两套互不相通的
 *     批量选中状态，用户会在浮层里勾了几项、回到页面发现没勾上。
 *   ★ 为什么浏览记录仍然是浮层：它是「事后回看」的副产品，看一眼就走；
 *     收藏夹是「主动整理」的清单，要批量勾选、要分页、要能在里待几分钟。
 *     判断依据是用户在这上面待多久，不是两者数据形状一样（no-duplicate-code
 *     约束的是**实现**不重复，不是**呈现**必须相同 —— 数据层仍共用 postList.js）。
 *
 * 【为什么自己写定位而不是复用 NavPopupMenu / Dropdown】
 *   NavPopupMenu 是**菜单**：宽度固定 200、项高 30、按 items 渲染、
 *   容器持焦点走 aria-activedescendant。本浮层是**内容面板**：
 *   宽度 340、行高不定、要滚动、要 checkbox 与折叠的批量条。
 *   硬塞进去等于给菜单底座加一个只有一处用的模式。
 *   但定位算法不重复：同样调 utils/positionPopup 的 computeFixedPosition
 *   （与 Dropdown / SkinPopup / NavPopupMenu 同一份实现）。
 *
 * 【关窗为什么不铺全屏遮罩】
 *   与 SkinPopup 同一取舍：本浮层从侧栏工具栏弹出，全屏遮罩既压暗正文
 *   （用户要边看列表边看页面），又会给浮层套上 Backdrop Root 让玻璃失效。
 *   故用 document 级 mousedown 判"点在浮层外"。
 */
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue';
import { store, goto, clearHistory } from '../store';
import { t } from '../i18n';
import { confirm } from '../composables/useConfirm';
import { computeFixedPosition } from '../utils/positionPopup';
import { compactDateTime } from '../utils/timefmt';
import Icon from './Icon.vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  /* 触发器元素（NavToolbar 的浏览记录按钮）。
     传元素引用而非矩形快照：侧栏滚动或窗口改尺寸后按钮会移动，
     快照会定格在旧位置。 */
  anchor: { type: Object, default: null },
  /* ★ Beta.388：mode 只剩 'history'。收藏夹已改为独立页面
     （pages/FavoritesPage.vue），本组件的 'favorites' 分支随之删除 ——
     同一份内容两个入口 = 两套互不相通的批量选中状态。
     prop 保留（而非直接删）是为了让调用方继续显式声明用途，
     将来若再出现第二种「事后回看型」清单（如最近搜索）可直接复用本组件。 */
  mode: { type: String, default: 'history' }
});
const emit = defineEmits(['close']);

const rootRef = ref(null);
const maskStyle = ref({});
const popupStyle = ref({});

/** 与视口边缘的安全距离（与 SkinPopup / computeFixedPosition 同口径） */
const EDGE = 8;

const list = computed(() => store.browseHistory);
const title = computed(() => t('shell.historyTitle'));
const emptyText = computed(() => t('shell.historyEmpty'));

/* ── 定位 ── */
function place() {
  const el = props.anchor;
  // 宽度按视口给：首次 layout 前 offsetWidth 为 0，用它会算出贴左上角再跳回来
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(340, vw - EDGE * 2);
  const h = 420;
  const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : { left: EDGE, top: 0, bottom: 0, width: 0 };
  const pos = computeFixedPosition(r, { width: w, height: h, margin: 4 }, { vw, vh });
  /* 水平优先与侧栏内缘齐平（触发器左缘 − 侧栏左 padding），
     与 SkinPopup 一致 —— 看起来是侧栏的一部分，而不是飘在侧栏外的框。
     算出来会超出右边界时退回通用算法。 */
  const left = Math.max(EDGE, (r.left || 0) - 10);
  const finalLeft = left + w > vw - EDGE ? pos.left : left;
  maskStyle.value = {
    position: 'fixed',
    top: `${pos.top}px`,
    left: `${finalLeft}px`,
    width: `${w}px`,
    zIndex: 'var(--z-dropdown)'
  };
  popupStyle.value = { maxHeight: `${Math.min(vh - pos.top - EDGE, h)}px` };
}

/* ── 关窗 ── */
function onDocDown(e) {
  const root = rootRef.value;
  if (root && root.contains(e.target)) return;
  emit('close');
}
function onDocKey(e) {
  if (e.key === 'Escape') {
    e.stopPropagation();
    emit('close');
    return;
  }
  /* ★ Tab 必须留在浮层内。Teleport 到 body 后浮层与触发按钮在 DOM 上已不相邻，
     不拦 Tab 的话焦点会从弹层最后一项直接跑到背后页面的地址栏/正文，
     而这个浮层是 role="dialog" —— 对话框里能 Tab 出去等于把用户丢在半路。
     没有引入焦点陷阱库：本浮层最多 4 个可聚焦元素（管理/关闭/列表项），
     在 keydown 上做一次首尾回环就够，与 ContextMenu 的「自己管键盘」同口径。 */
  if (e.key === 'Tab') trapTab(e);
}

function focusables() {
  const root = rootRef.value;
  if (!root) return [];
  return [...root.querySelectorAll('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
    el => el.offsetParent !== null || el === document.activeElement
  );
}

function trapTab(e) {
  const els = focusables();
  if (!els.length) return;
  const first = els[0];
  const last = els[els.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

function bind() {
  document.addEventListener('keydown', onDocKey);
  /* 延迟一帧再挂 mousedown：打开浮层的那次点击仍在冒泡路径上，
     立刻挂会被自己这一下关掉（Dropdown / SkinPopup 都踩过）。 */
  setTimeout(() => document.addEventListener('mousedown', onDocDown), 0);
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, true);
}
function unbind() {
  document.removeEventListener('keydown', onDocKey);
  document.removeEventListener('mousedown', onDocDown);
  window.removeEventListener('resize', place);
  window.removeEventListener('scroll', place, true);
}

async function doClearHistory() {
  if (!(await confirm(t('shell.historyClearConfirm'), { danger: true }))) return;
  clearHistory();
}

/* ── 打开文档 ── */
function paramsOf(it) {
  return JSON.stringify({ id: it.id });
}
function nameOf(it) {
  // 标题快照可能为空（导航时还没加载完，且之后没再打开过这篇）
  return it.title || t('post.untitled');
}
function timeOf(it) {
  return it.at ? compactDateTime(new Date(it.at)) : '';
}
async function openDoc(it) {
  const ok = await goto('post', { id: it.id });
  /* goto 返回 false 只有两种可能：没有激活 Tab，或离开守卫被取消（当前文档有未保存
     修改且用户点了「取消」）。两种都不该关浮层 —— 用户刚被问过，需要看到自己还在原地。 */
  if (ok !== false) emit('close');
}

/* ── 生命周期 ── */
/* 记录打开前的焦点归属，关闭时归还。不还的话焦点会落在 body 上，
   键盘用户从「点了浏览记录」变成「不知道自己在哪」，要重新 Tab 十几下才能回到工具栏。 */
let returnFocusEl = null;

watch(
  () => props.open,
  v => {
    if (v) {
      /* 鸭子类型判断而非 instanceof HTMLElement：后者不在 lint 的 globals 白名单里，
         且这里只需要「有 focus 方法」这一个能力。 */
      const act = document.activeElement;
      returnFocusEl = act && typeof act.focus === 'function' ? act : null;
      place();
      bind();
      /* 打开后把焦点移进浮层（移到容器本身，不抢列表首项 ——
         一进来就高亮第一项会让「我想先看一眼有哪些」变成「我得先按 Esc」）。 */
      nextTick(() => {
        const root = rootRef.value;
        if (!root) return;
        const box = root.querySelector('.plp-popup');
        if (box) {
          box.setAttribute('tabindex', '-1');
          box.focus({ preventScroll: true });
        }
      });
    } else {
      unbind();
      if (returnFocusEl && returnFocusEl.isConnected) {
        returnFocusEl.focus({ preventScroll: true });
      }
      returnFocusEl = null;
    }
  }
);

onBeforeUnmount(unbind);
</script>

<style>
/* ★ 非 scoped：本组件 Teleport 到 body，与 NavPopupMenu / ContextMenu 同一取舍 ——
   不赌 scoped 属性在 Teleport 后是否还挂在节点上。所有类名一律 plp- 前缀，
   选择器全部带前缀，不污染全局。 */
.plp-mask {
  /* position / top / left / width 由 JS 内联写入；
     这里是未落地时的静态兜底，值与之同源。 */
  position: fixed;
  z-index: var(--z-dropdown);
  display: flex;
  flex-direction: column;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.435 · 皮肤五项上收到 components.css 浮层族，本规则只留布局 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · wire 特例一并上收到 components.css 面板档（与 .sk-popup 同出处），此处不再有主题分支 */
.plp-popup {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.435 · 皮肤五项（底/描边/圆角/阴影/内边距）上收到 components.css 浮层族，此处只留布局
     ★ 原先这里写 border-radius: var(--radius)（12px），而 .share-popup 写 --radius-sm（8px）——
       同一套「导出」菜单在两个落点上圆角不同。皮肤已收敛到 components.css 的
       `.plp-popup, .share-popup` 单一出处，这里不得再写 background / border / border-radius /
       box-shadow / padding（写了就又是第二份来源）。
     ★ CloseBook.437：本组件自 Beta.388 起只剩浏览记录一种模式，是**面板**不是导出菜单；
       已改归 components.css 的 `.sk-popup, .plp-popup` 面板档，与皮肤浮窗逐项同值。 */
  display: flex;
  flex-direction: column;
  width: 100%;
  max-height: 100%;
  /* 圆角由 components.css 给；overflow:hidden 让内部长列表跟着圆角裁切。 */
  overflow: hidden;
  /* 容器会以 tabindex="-1" 接收焦点（打开时把键盘入口移进浮层），
     那是「把注意力搬进来」而非「选中了某个控件」，故不画焦点环；
     浮层本身的边界由 border + shadow 表达。 */
  outline: none;
}
.plp-head {
  display: flex;
  align-items: center;
  gap: 6px;
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 标题栏内边距与 .sk-head 同值（10px 12px）：面板档的标题栏只有一种尺寸 */
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
  flex: none;
  /* ★ Beta.388：与皮肤浮层标题栏（SkinPopup 的 .sk-head）对齐 —— 此前这里没有背景、
     不吸顶，玻璃模式下标题栏是「全透」的，往下滚动时列表项直接从标题底下穿过去，
     与皮肤浮层那块「更强一档的模糊」看起来是两种东西（用户：「浏览记录的浮窗标题栏
     应当与皮肤浮窗标题栏 blur 一致」）。
     补三件套：吸顶（sticky + z-index）保证长列表滚动时标题在手边；
     非玻璃主题用实底 --surface，玻璃主题的半透明与更强 blur 由 themes.css 覆盖
     （与 .sk-head 同一档，不在这里各写一份）。 */
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--surface);
}
.plp-title {
  font-size: var(--fs-base);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.plp-count {
  flex: none;
  font-size: var(--fs-xs);
  color: var(--text-2);
  background: var(--btn-ghost-hover);
  border-radius: 999px;
  padding: 1px 7px;
}
.plp-spacer {
  flex: 1;
}
.plp-close {
  flex: none;
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 关闭按钮与 .sk-close 同尺寸 28×28（面板档标题栏只有一种规格） */
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-2);
  cursor: pointer;
}
.plp-close:hover {
  background: var(--btn-ghost-hover);
  color: var(--text);
}
.plp-close:focus-visible {
  border-color: var(--accent);
  outline: none;
}
.plp-body {
  min-height: 0;
  overflow-y: auto;
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 内容区内边距与 .sk-body 同值 12px（面板档无外 padding，内容区自己给） */
  padding: 12px;
}
.plp-empty {
  margin: 0;
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 外层内容区已有 12px 内边距，空态不再横向重复缩进 */
  padding: 26px 0;
  text-align: center;
  color: var(--text-2);
  font-size: var(--fs-sm);
}
.plp-list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.plp-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 9px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.plp-item:hover {
  /* 全站没有 --hover 变量；与「更多」菜单的悬停同口径，用强调色的低配混合，
     不写死色值 —— 八套主题各自成立。 */
  background: color-mix(in srgb, var(--accent-weak) 60%, transparent);
}
.plp-item:focus-visible {
  border-color: var(--accent);
  outline: none;
}
.plp-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--fs-sm);
}
.plp-time {
  flex: none;
  font-size: var(--fs-xs);
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}
.plp-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 底部条左右内边距与标题栏/内容区对齐到 12px */
  padding: 7px 12px;
  border-top: 1px solid var(--border);
  flex: none;
}
.plp-btn {
  height: 26px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-size: var(--fs-xs);
  cursor: pointer;
}
.plp-btn:hover:not(:disabled) {
  background: var(--btn-ghost-hover);
}
/* 清空按钮始终可点（列表非空才渲染），不需要 disabled 态样式；
   保留这条是因为 .plp-btn.danger 是通用规格，将来复用时不至于弹回默认外观。 */
.plp-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.plp-btn.danger {
  color: var(--danger);
  border-color: color-mix(in srgb, var(--danger) 45%, var(--border));
}
.plp-btn.danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--danger) 12%, transparent);
}
</style>

<style>
/* 进出场（非 scoped：Transition 类要同时作用在 mask 与它的子元素上，
   与 SkinPopup 的动画段同构 —— 外层管显隐、内层管位移缩放）。
   ★ 关键帧全部取自 src/styles/animations.css（单一来源），不在这里自写 @keyframes。
   ★ 玻璃档下 .plp-popup 自身不持 backdrop-filter（滤镜在 ::before 垫层），
     所以对它做 transform 不会触发模糊重采样，位移缩放可以与玻璃共存。 */
.plp-enter-active {
  animation: ax-fade-in 0.18s var(--ax-ease-out) backwards;
}
.plp-enter-active .plp-popup {
  transform-origin: top left;
  animation: ax-rise-in 0.2s cubic-bezier(0.16, 1, 0.3, 1) backwards;
}
.plp-leave-active {
  animation: ax-fade-out 0.13s var(--ax-ease-in) both;
}
.plp-leave-active .plp-popup {
  transform-origin: top left;
  animation: ax-rise-out 0.13s var(--ax-ease-in) both;
}
@media (prefers-reduced-motion: reduce) {
  .plp-enter-active,
  .plp-leave-active,
  .plp-enter-active .plp-popup,
  .plp-leave-active .plp-popup {
    animation: none;
  }
}
</style>
