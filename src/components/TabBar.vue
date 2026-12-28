<template>
  <!-- 标签栏（Beta.384）。
       位置：标题栏之下、只跨内容列（D9）——侧栏通高，导航项不被压缩。
       语义照浏览器：点标签切换、中键关闭、右键三项、+ 新开、双击空白新开。
       ★ Beta.386：新增拖动重排（D-新增，验收清单里原先的已知限制已消解）。
       ★ 本组件不直接改 store.tabs，所有增删与重排都走 tabs.js 的唯一入口。 -->
  <div
    ref="rootEl"
    class="tabbar"
    role="tablist"
    :aria-label="t('shell.tabList')"
    data-ctx-skip
    @wheel.prevent="onWheel"
    @dblclick.self="onNew"
  >
    <TransitionGroup name="ax-fade" tag="div" class="tabbar-tabs" ref="tabsEl">
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 补可访问名称/状态：文案复用既有 i18n，一处定义两处引用 -->
      <div
        v-for="(tab, idx) in store.tabs"
        :key="tab.id"
        class="tab"
        :class="{
          active: tab.id === store.activeTabId,
          dragging: dragId === tab.id,
          'drop-before': dropIndex === idx,
          'drop-after': dropIndex === store.tabs.length && idx === store.tabs.length - 1
        }"
        role="tab"
        :aria-selected="tab.id === store.activeTabId"
        tabindex="0"
        draggable="true"
        @click="onActivate(tab.id)"
        @keydown.enter.prevent="onActivate(tab.id)"
        @keydown.space.prevent="onActivate(tab.id)"
        @auxclick.middle.prevent="onClose(tab.id)"
        @contextmenu.prevent="openMenu($event, tab)"
        @dragstart="onDragStart($event, tab)"
        @dragover.prevent="onDragOver($event, idx)"
        @drop.prevent="onDrop"
        @dragend="onDragEnd"
       :aria-label="tab.title + (stateOf(tab) ? ' · ' + stateLabel(tab) : '')">
        <span class="tab-title">{{ titleOf(tab) }}</span>
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · 标签保存态（原文字徽标）· Beta.523 起改纯图标（见下） -->
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 保存态改纯图标并排在标题右边、仅编辑态显示（tabSaveState 已含编辑态门）：
             * 未保存=圆点(dot/warn) / 已保存=对勾(check/ok)；图标只作视觉，文字语义走 title/aria-label（无障碍 §8），不再渲染文字徽标 -->
        <span v-if="stateOf(tab)" class="tab-state" :class="stateOf(tab) === 'unsaved' ? 'warn' : 'ok'" :title="stateLabel(tab)" :aria-label="stateLabel(tab)">
          <Icon :name="stateOf(tab) === 'unsaved' ? 'dot' : 'check'" :size="12" :stroke="2" />
        </span>
        <button
          class="tab-close"
          type="button"
          draggable="false"
          :disabled="onlyHome"
          :aria-label="onlyHome ? t('shell.tabHomeLocked') : t('shell.tabClose')"
          :title="onlyHome ? t('shell.tabHomeLocked') : t('shell.tabClose')"
          @click.stop="onClose(tab.id)"
        >
          <Icon name="x" :size="12" />
        </button>
      </div>
    </TransitionGroup>

    <!-- ★ Beta.387：「+ 新建标签页」按钮已删除（用户：「标签栏的新建标签页有必要存在吗」）。
         它与「右键 → 在新标签页打开」「双击标签栏空白」完全重复，而标签栏本身已够窄：
         一个新开按钮长期占着固定宽度，收益只是一个能被双击替代的入口。
         能力没有减少 —— 双击空白（@dblclick.self="onNew"）与右键菜单都还在。
         ★ 展开按钮（下拉）只在标签实际溢出时出现：未溢出时所有标签都看得见，
           给一个「全部标签页」的下拉等于让用户在两份相同清单里做选择。
           判据用真实布局（scrollWidth > clientWidth），不按标签数量猜 ——
           窗口宽度、标题长度都会影响是否放得下。 -->
    <div v-if="overflowing" class="tabbar-actions">
      <button
        ref="listBtnRef"
        class="tabbar-btn"
        type="button"
        :aria-label="t('shell.tabList')"
        :title="t('shell.tabList')"
        :aria-expanded="listOpen"
        aria-haspopup="menu"
        @click.stop="toggleList"
      >
        <Icon name="chevron-down" :size="14" />
      </button>
    </div>

    <!-- 全部标签列表（溢出时也能找到；超过 10 个可滚动）
         ★ Beta.386 完善三处：
           ① 脏点补 .on —— 原先 `v-if="tab.dirty"` 只加了基础类，
              而 .tab-dirty 的基础 opacity 是 0，脏点在列表里从来没显示过；
           ② 每项加关闭钮（原来只能切过去再关，溢出时尤其绕）；
           ③ 键盘上下 + Enter 激活 + Delete 关闭（菜单打开后焦点在按钮上，
              没有逐项 tabindex，靠 aria-activedescendant 与 listIndex 走）。 -->
    <!-- ★ CloseBook.403：两个浮层都 Teleport 到 body ——
         .tabbar 的 isolation:isolate 建立局部层叠上下文，浮层留在栏内时
         局部 z-index 再大也压不过栏外的全局浮层（截图实证右键菜单被「文档概览」
         卡片穿插遮住）。送出标签栏 + 全局刻度 z-index 才能正确排序。
         Teleport 内容拿不到组件 scope 属性，但 tabs.css 是全局样式，规则照样生效。 -->
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 补可访问名称/状态：文案复用既有 i18n，一处定义两处引用 -->
    <Teleport to="body">
      <div
        v-if="listOpen"
        ref="listRef"
        class="tabbar-pop tabbar-list"
        role="menu"
        tabindex="-1"
        :aria-activedescendant="listActiveId"
        :style="{ left: listPos.x + 'px', top: listPos.y + 'px' }"
        @click.stop
        @keydown="onListKey"
       :aria-expanded="!!listOpen">
        <div
          v-for="(tab, idx) in store.tabs"
          :id="'tbl-' + tab.id"
          :key="'l' + tab.id"
          class="tabbar-list-item"
          :class="{ active: tab.id === store.activeTabId, highlight: idx === listIndex }"
          role="menuitem"
          :aria-label="titleOf(tab) + (stateOf(tab) ? ' · ' + stateLabel(tab) : '')"
          @mouseenter="listIndex = idx"
        >
          <button class="tabbar-list-pick" type="button" @click="onActivate(tab.id)">
            <span class="tabbar-list-title">{{ titleOf(tab) }}</span>
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 溢出列表同为纯图标保存态、排在标题右边（与主列表共用 tabSaveState 判据） -->
            <span v-if="stateOf(tab)" class="tab-state" :class="stateOf(tab) === 'unsaved' ? 'warn' : 'ok'" :title="stateLabel(tab)" :aria-label="stateLabel(tab)">
              <Icon :name="stateOf(tab) === 'unsaved' ? 'dot' : 'check'" :size="12" :stroke="2" />
            </span>
          </button>
          <button
            class="tabbar-list-close"
            type="button"
            :disabled="onlyHome"
            :aria-label="onlyHome ? t('shell.tabHomeLocked') : t('shell.tabClose')"
            :title="onlyHome ? t('shell.tabHomeLocked') : t('shell.tabClose')"
            @click.stop="onClose(tab.id)"
          >
            <Icon name="x" :size="12" />
          </button>
        </div>
      </div>
    </Teleport>

    <!-- 标签右键：关闭 / 关闭其他 / 关闭左侧 / 关闭右侧 -->
    <Teleport to="body">
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 右键菜单项改数据驱动（MENU_ITEMS）并补「关闭左侧」；宽度随内容；夹边界按渲染后实测尺寸 -->
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 补可访问名称/状态：同一行 label 用 aria-labelledby 关联，文案复用既有 i18n -->
      <div v-if="menu" class="tabbar-pop tabbar-menu"
        role="menu"
        ref="menuRef"
        :style="{ left: menu.x + 'px', top: menu.y + 'px' }"
        @click.stop
       :aria-expanded="!!menu">
        <button
          v-for="item in MENU_ITEMS"
          :key="item.label"
          class="tabbar-menu-item"
          type="button"
          role="menuitem"
          @click="item.run(menu.tab.id)"
        >
          {{ t(item.label) }}
        </button>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import {
  store,
  PAGE_LABELS,
  activateTab,
  openInNewTab,
  closeTab,
  closeMany,
  isOnlyHome,
  moveTab,
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · 保存态判据（dirty.js 单一来源） */
  tabSaveState
} from '../store';
import { t } from '../i18n';
import { confirm } from '../composables/useConfirm';
import Icon from './Icon.vue';

const rootEl = ref(null);
const tabsEl = ref(null);
const listBtnRef = ref(null);
const listRef = ref(null);
const listOpen = ref(false);
const listIndex = ref(0);
const menu = ref(null);
/* CloseBook.403：浮层 Teleport 到 body 后用视口坐标定位（不再相对 .tabbar） */
const listPos = ref({ x: 0, y: 0 });

/* ★ Beta.387：标签是否横向溢出（决定展开按钮是否出现）。
 * 判据是真实布局 scrollWidth > clientWidth，不是「标签数 > N」：
 * 窗口宽度、每个标题的长度都影响放不放得下，用数量阈值必然在某些标题下误判。
 * 1px 容差：亚像素布局会让 scrollWidth 比 clientWidth 大 0.5~1px，
 * 不留容差时「明明都看得见却冒出展开按钮」。 */
const overflowing = ref(false);

/** TransitionGroup 的 ref 拿到的是组件实例，真实 DOM 在 $el 上。 */
function tabsElDom() {
  const r = tabsEl.value;
  return r && r.$el ? r.$el : r;
}

function measureOverflow() {
  const el = tabsElDom();
  if (!el || !el.getBoundingClientRect) {
    overflowing.value = false;
    return;
  }
  overflowing.value = el.scrollWidth > el.clientWidth + 1;
}
let overflowRO = null;

/* 只剩一个首页时关闭钮置灰（X-01）。
 * 同时 Ctrl+W 也走 closeTab 的同一条兜底 —— 灰钮只挡鼠标，键盘必须另拦，
 * 否则会绕过灰钮触发「关首页→重建首页」的无限循环。 */
const onlyHome = computed(() => isOnlyHome());

/** 标题：有内容标题用内容；文档页空标题回落「未命名」；固定页走 PAGE_LABELS（切语言即时变）。 */
function titleOf(tab) {
  if (tab.title) return tab.title;
  if (tab.page === 'post') return t('post.untitled');
  const key = PAGE_LABELS[tab.page];
  return key ? t(key) : tab.page;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · 保存态判据与文案（未保存 / 已保存；无状态返回空串 → 不渲染徽标） */
function stateOf(tab) {
  return tabSaveState(tab);
}
function stateLabel(tab) {
  const st = tabSaveState(tab);
  return st === 'unsaved' ? t('shell.tabDirty') : st === 'saved' ? t('shell.tabSaved') : '';
}

function onActivate(id) {
  /* 拖动结束的一次误 click：Chromium 在 dragend 之后偶尔仍派发 click，
     不挡的话「拖完标签立刻被激活」——排序结果看着像没生效（其实是选中了另一项）。
     suppressClick 由 dragstart 置位、dragend 的宏任务后清除。 */
  if (suppressClick) return;
  listOpen.value = false;
  menu.value = null;
  activateTab(id);
}

/* 双击标签栏空白 = 新建一个空白页（浏览器语义，也是删掉「+」按钮后唯一的新建入口）。
   与右键「在新标签页打开」不同：这里用户就是要一个空白页，故前台激活。
   已有 home 时 openInNewTab 走身份去重，直接激活它，不会叠出第二个首页。 */
function onNew() {
  const tab = openInNewTab('home', {});
  if (tab) activateTab(tab.id);
}

function onClose(id) {
  menu.value = null;
  closeTab(id);
  /* 关掉之后列表可能空了/短了，把高亮夹回合法范围。
     不夹的话「选中最后一项按 Delete」会让 listIndex 停在越界值，
     下一项渲染时 aria-activedescendant 指向不存在的 id。 */
  nextTick(() => {
    if (listIndex.value >= store.tabs.length) listIndex.value = Math.max(0, store.tabs.length - 1);
  });
}

/** 关闭其他 / 关闭左侧 / 关闭右侧：dirty 只汇总一次确认（不逐个弹）。 */
async function confirmMany(victims) {
  const dirtyCount = victims.filter(v => v.dirty).length;
  if (!dirtyCount) return true;
  return confirm(t('shell.tabCloseManyConfirm', { n: dirtyCount }), { danger: true });
}

/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 批量关闭收敛为「选择器 + 一套流程」：三种批量项只差「相对当前标签取哪些」，
 * 不再各写一遍 找下标 → 取 victims → 确认 → closeMany（原 onCloseOthers / onCloseRight 是两份同构代码）。 */
const SIDE_PICK = {
  others: (idx, tabs) => tabs.filter((x, k) => k !== idx),
  left: (idx, tabs) => tabs.slice(0, idx),
  right: (idx, tabs) => tabs.slice(idx + 1)
};
async function closeBy(side, id) {
  const idx = store.tabs.findIndex(x => x.id === id);
  const victims = idx >= 0 ? SIDE_PICK[side](idx, store.tabs) : [];
  menu.value = null;
  if (!victims.length) return;
  if (!(await confirmMany(victims))) return;
  closeMany(victims.map(v => v.id), id);
}

/* 右键菜单项 = 数据：模板只 v-for 一个按钮节点，增删菜单项只改这张表。 */
// 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 菜单项 = 数据（新增「关闭左侧」），模板 v-for 渲染
const MENU_ITEMS = [
  { label: 'shell.tabClose', run: (id) => onClose(id) },
  { label: 'shell.tabCloseOthers', run: (id) => closeBy('others', id) },
  { label: 'shell.tabCloseLeft', run: (id) => closeBy('left', id) },
  { label: 'shell.tabCloseRight', run: (id) => closeBy('right', id) }
];
// 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 菜单 DOM 引用：渲染后按实测尺寸夹边界
const menuRef = ref(null);

/** 右键菜单用视口坐标（浮层已 Teleport 到 body，不再相对标签栏），并夹住右/下边界。
 *  ★ CloseBook.403：从 e.clientX - rect.left / rect.height 改为 clientX / clientY ——
 *    Teleport 后坐标系是视口，用回旧的子坐标会整体错位；夹取也改用 innerWidth/Height。
 *  ★ Beta.414：夹取量不再靠写死的 MENU_W / MENU_H 估值 —— 菜单宽度已改为随内容、项数也从 3 变 4，
 *    估值必然过期。先按点击点渲染，nextTick 后按 offsetWidth/Height 实测值夹一次。
 *  改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 夹取量改为渲染后实测，不再用硬编码估值 */
function openMenu(e, tab) {
  menu.value = { tab, x: e.clientX, y: e.clientY };
  nextTick(() => {
    const el = menuRef.value;
    if (!el || !menu.value) return;
    menu.value.x = Math.min(e.clientX, Math.max(0, window.innerWidth - el.offsetWidth - 4));
    menu.value.y = Math.min(e.clientY, Math.max(0, window.innerHeight - el.offsetHeight - 4));
  });
}

/* ───────── 拖动重排（Beta.386）─────────
 * 用原生 HTML5 拖放而非 pointer 事件：标签是既有 DOM（已带 click/中键/右键），
 * 自己实现 pointer 拖拽要额外处理「按下后移动多少算拖动」「拖动中禁点击」
 * 「指针离开窗口」等一整套，而 HTML5 DnD 的 dragstart/dragover/drop 已由浏览器
 * 处理这些边界。代价是不能自定义「拖动幽灵图」，但标签本身有半透明态提示。
 */
const dragId = ref('');
/* 插入位置：0..length，语义是「插到第 N 个之前」（与 moveTab 的入参一致） */
const dropIndex = ref(-1);
let suppressClick = false;

function onDragStart(e, tab) {
  dragId.value = tab.id;
  suppressClick = true;
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    /* Firefox 必须 setData 才会真正开始拖拽（不写就完全拖不动，且不报错）。
       值本身不用：源 id 已存在 dragId 里（拖拽期间不跨窗口）。 */
    e.dataTransfer.setData('text/plain', tab.id);
  }
}

/** 按指针在标签的左半/右半决定插在它前面还是后面 —— 这是「拖到中间能落位」的关键。 */
function onDragOver(e, idx) {
  if (!dragId.value) return;
  const r = e.currentTarget.getBoundingClientRect();
  const after = e.clientX > r.left + r.width / 2;
  dropIndex.value = after ? idx + 1 : idx;
}

/* 落位坐标已在 @dragover 时记进 dropIndex；此处的 preventDefault 由模板的
   @drop.prevent 承担（不写它会触发浏览器默认的「打开拖入内容」）。 */
function onDrop() {
  if (!dragId.value) return;
  const to = dropIndex.value;
  const id = dragId.value;
  dragId.value = '';
  dropIndex.value = -1;
  if (to >= 0) moveTab(id, to);
}

function onDragEnd() {
  dragId.value = '';
  dropIndex.value = -1;
  /* 下一轮宏任务再放开 click：拖放后的那次 click（如果有）在本轮事件循环内派发，
     同步清掉就挡不住了（Chromium 的 dragend → click 顺序并不保证）。 */
  setTimeout(() => {
    suppressClick = false;
  }, 0);
}

/* ───────── 下拉列表（Beta.386 完善）───────── */
const listActiveId = computed(() => {
  const tab = store.tabs[listIndex.value];
  return tab ? 'tbl-' + tab.id : '';
});

function toggleList() {
  listOpen.value = !listOpen.value;
  if (listOpen.value) {
    /* CloseBook.403：浮层 Teleport 到 body，按触发按钮的视口矩形算落点
     * （对齐按钮右缘、贴在按钮下方），并夹住右/下边界，不再靠 CSS 相对定位。 */
    const r = listBtnRef.value && listBtnRef.value.getBoundingClientRect
      ? listBtnRef.value.getBoundingClientRect()
      : null;
    const LIST_W = 240;
    const right = r ? r.right : window.innerWidth - 24;
    const bottom = r ? r.bottom : 36;
    listPos.value = {
      x: Math.max(0, Math.min(right - LIST_W, window.innerWidth - LIST_W)),
      y: Math.max(0, Math.min(bottom - 2, window.innerHeight - 320))
    };
    // 打开时高亮当前激活项，而不是永远从第一项开始
    const i = store.tabs.findIndex(x => x.id === store.activeTabId);
    listIndex.value = i >= 0 ? i : 0;
    nextTick(() => {
      if (listRef.value) listRef.value.focus({ preventScroll: true });
      const el = listRef.value && listRef.value.querySelector('.tabbar-list-item.highlight');
      // 超过 10 项时列表内部滚动，保证高亮项在视口内
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    });
  }
}

function onListKey(e) {
  const n = store.tabs.length;
  if (!n) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    listIndex.value = (listIndex.value + 1) % n;
    scrollHighlight();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    listIndex.value = (listIndex.value - 1 + n) % n;
    scrollHighlight();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const tab = store.tabs[listIndex.value];
    if (tab) onActivate(tab.id);
  } else if (e.key === 'Delete') {
    e.preventDefault();
    const tab = store.tabs[listIndex.value];
    if (tab && !onlyHome.value) onClose(tab.id);
  } else if (e.key === 'Escape' || e.key === 'Tab') {
    listOpen.value = false;
  }
}

function scrollHighlight() {
  nextTick(() => {
    const el = listRef.value && listRef.value.querySelector('.tabbar-list-item.highlight');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  });
}

/** 滚轮在栏上 → 横向滚动（Chrome 语义；纵向滚轮不该不动）。 */
function onWheel(e) {
  const el = tabsElDom();
  if (!el) return;
  el.scrollLeft += e.deltaY;
  // 滚完一轮后重新量：滚动本身不改变是否溢出，但保住「窗口刚好变窄」时的准确性
  measureOverflow();
}

function onDocDown(e) {
  /* CloseBook.403：浮层 Teleport 到 body 后，点菜单项不再落在 rootEl 内。
   * 若只看 rootEl.contains，会在菜单项的 mousedown 先把菜单关掉、click 才派发 ——
   * 菜单项全部点不动。故点在浮层（.tabbar-pop）内时同样不关。 */
  const inRoot = rootEl.value && rootEl.value.contains(e.target);
  const inPop = e.target && e.target.closest && e.target.closest('.tabbar-pop');
  if (inRoot || inPop) return;
  listOpen.value = false;
  menu.value = null;
}

/* 标签增删、标题变长、窗口缩放都会改变「是否放得下」：
   · watch(tabs.length) 覆盖增删（TransitionGroup 增删不改变容器自身尺寸，RO 抓不到）；
   · ResizeObserver 覆盖容器宽度变化（窗口缩放 / 侧栏收起）；
   · mounted 先量一次，避免首屏标签已溢出却要等一次交互才出现按钮。 */
watch(
  () => store.tabs.length,
  () => nextTick(measureOverflow)
);

onMounted(() => {
  document.addEventListener('mousedown', onDocDown);
  nextTick(measureOverflow);
  /* ★ Beta.387：走 window.ResizeObserver 而非裸构造器 —— 后者不在 eslint globals 白名单，
     与 findOverlay.js / PostListPopup.vue 的既有取舍保持一致。 */
  if (typeof window !== 'undefined' && window.ResizeObserver) {
    overflowRO = new window.ResizeObserver(() => measureOverflow());
    if (rootEl.value) overflowRO.observe(rootEl.value);
    if (tabsElDom()) overflowRO.observe(tabsElDom());
  }
});
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocDown);
  if (overflowRO) {
    overflowRO.disconnect();
    overflowRO = null;
  }
});
</script>
