<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 拖拽从 HTML5 DnD 改为 pointer 事件 + setPointerCapture，根治 webview 下「松手顺序不变」 -->
<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.406 · 「更多」入口改为不可拖动（fixed：给锁不给拖柄）＋ cm-list 改 TransitionGroup FLIP move 消除图标瞬跳 -->
<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.406 · 撤回上条「锁定 more」方案：按用户澄清改为浮窗显示层直接过滤掉 more（数据层 layout 仍保留，Sidebar 入口不消失） -->
<template>
  <!--
    「自定义导航」弹窗（Beta.397 建，Beta.399 改名并支持跨组移动）。
    用户原话：「自定义菜单更名为自定义导航，且自定义导航拖拽无效，
    除首页不可移动外，其它可跨区域移动，把发现同步改为更多」。

    复用 Mask（遮罩 / 进出场 / Esc / 点遮罩关）—— 不另造弹窗外壳（no-duplicate-code）。
    本组件只负责三件事：两组渲染、拖动与键盘重排、落库。
  -->
  <Mask mask-class="modal-mask" @close="onRequestClose">
    <div
      class="modal cm-modal"
      role="dialog"
      aria-modal="true"
      :aria-label="t('ui.customNavTitle')"
      @keydown.esc.stop.prevent="onRequestClose"
    >
      <div class="modal-head">
        <h3 class="title">{{ t('ui.customNavTitle') }}</h3>
        <button
          class="modal-close"
          type="button"
          :aria-label="t('ui.modalClose')"
          :title="t('ui.modalClose')"
          @click="onRequestClose"
        >
          <Icon name="x" :size="16" />
        </button>
      </div>
      <div class="modal-body">
        <div
          v-for="g in groups"
          :key="g.key"
          class="cm-group"
          :class="{ 'cm-group-over': overGroup === g.key && dragId }"
        >
          <div class="cm-group-title">{{ g.title }}</div>
          <!-- ★ Beta.405：组容器不再接 HTML5 dragover/drop。
               用户两轮报「拖不动/松手不变」，实测排序函数与事件顺序都无罪，
               根因是 HTML5 DnD 的 drop 在 Electron webview 里不可靠。改 pointer 事件后，
               落点由 pointerup 自己算、自己提交，组容器只需带 data-cm-group 供落点查询。 -->
          <!-- ★ Beta.406：cm-list 由普通 div 改 TransitionGroup —— 拖动重排（commit 换序）
               时其余行用 FLIP move 过渡滑到新位置，不再瞬间跳位（用户报「弹窗内图标跳动」）。
               tag="div" 保持原 DOM 结构；data-cm-group 仍挂在容器上供 elementFromPoint 判组。 -->
          <TransitionGroup
            tag="div"
            name="cm-row"
            class="cm-list"
            :data-cm-group="g.key"
          >
            <div
              v-for="(item, i) in g.items"
              :key="item.id"
              class="cm-row"
              :class="{
                'cm-row-dragging': dragId === item.id,
                'cm-row-over': overSlot === g.key + ':' + i,
                'cm-row-over-after': overSlot === g.key + ':' + i && overAfter,
                'cm-row-fixed': item.fixed
              }"
              :data-cm-id="item.id"
              :data-cm-group="g.key"
              :data-cm-index="i"
              @pointerdown="onPointerDown($event, item.id, item.fixed)"
              @pointermove="onPointerMove($event)"
              @pointerup="onPointerUp($event)"
              @pointercancel="onPointerCancel"
            >
              <span class="cm-ico"><Icon :name="item.icon" :size="15" /></span>
              <span class="cm-label">{{ item.label }}</span>
              <!-- 固定项（首页）不给拖柄，改给一把锁 + 读屏说明：
                   用户原话「除首页不可移动」，没有可见理由的「拖不动」会被当成 bug。 -->
              <span v-if="item.fixed" class="cm-fixed" :title="t('ui.customNavFixed')">
                <Icon name="lock" :size="13" />
                <span class="sr-only">{{ t('ui.customNavFixed') }}</span>
              </span>
              <!-- 拖柄是 span 不是 button：Chromium 里 <button draggable="true">
                   从子元素起手时经常不派发 dragstart（Beta.397 拖拽无效的主因之一）。
                   保留 role/tabindex 是为了键盘路径（Alt+↑↓）不丢。 -->
              <span
                v-else
                class="cm-handle"
                role="button"
                tabindex="0"
                :aria-label="t('ui.customNavDragHandle')"
                :title="t('ui.customNavDragHandle')"
                :data-cm-handle="item.id"
                @keydown.up.alt.prevent.stop="move(item.id, -1)"
                @keydown.down.alt.prevent.stop="move(item.id, 1)"
              >
                <!-- ★ CloseBook.401：grip → grip-v（竖排点阵）。
                     用户原话「拖柄图标与更多的图标相撞」：本浮窗「更多」那一行
                     行首是 3×3 九点（grip），行尾拖柄也是同一个九点，同一行两个
                     同形符号表示两种语义。竖排点阵是拖拽把手的通行画法，且方向
                     对应「上下拖动排序」。 -->
                <Icon name="grip-v" :size="14" />
              </span>
            </div>
          </TransitionGroup>
        </div>
      </div>
      <!-- footer 常驻不滚：清单长了也能随时恢复默认 -->
      <div class="modal-foot-fixed">
        <button type="button" class="btn btn-sm cm-reset" @click="onReset">{{ t('ui.customNavReset') }}</button>
      </div>
    </div>
  </Mask>
</template>

<script setup>
/**
 * 自定义导航弹窗（Beta.399 重写）。
 *
 * 【本轮修的两个真问题】
 *   ① **拖拽无效**：旧实现把 `draggable="true"` 放在 `<button>` 拖柄上。
 *      Chromium 对 button 的拖拽支持不可靠（从内部 svg 起手时常不派发 dragstart），
 *      实测拖十次有十次没反应。改为**整行 div 可拖**、拖柄改成 span，
 *      拖柄只做视觉提示与键盘入口。
 *   ② **拖完界面不变**：旧实现只把顺序写进 settings，侧栏与浮层**从不读取**它。
 *      本轮 navPrefs 改成 `{primary, more}` 两组，Sidebar 与 NavMoreMenu 都按它渲染，
 *      跨组拖动会真的把项在「侧栏 ↔ 更多浮层」之间搬走。
 *
 * 【分组语义】
 *   · 一级导航（primary）：侧栏里直接可见的项，含「更多」入口本身
 *   · 更多（more）：收进「更多」浮层的低频入口
 *   用户原话「把发现同步改为更多」——第二组的名字从「发现」改成「更多」，
 *   与侧栏那个按钮同名，避免「发现」和「更多」被当成两个地方。
 *
 * 【首页为什么不可拖】
 *   用户原话「除首页不可移动外」。首页是每次启动的落点，位置一变，
 *   肌肉记忆就失效；故 UI 不给拖柄、navPrefs 的 moveItem 也直接拒绝，
 *   双击库也改不动（读写两侧都夹）。
 *
 * 【为什么拖动 + Alt+↑↓ 两条通道】
 *   拖动是附图里的交互，但只有鼠标能做；键盘用户若不能改顺序，
 *   「无障碍」就成了一句空话（项目规矩：核心动作必须有键盘路径）。
 */
import { computed, ref } from 'vue';
import { t } from '../i18n';
import Icon from './Icon.vue';
import Mask from './Mask.vue';
import { defaultLayout, loadNavLayout, moveItem, moveToSlot, saveNavLayout } from '../store/modules/navPrefs';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 元数据改读 navMeta 单一来源（原先本文件手抄一份 NAV_META，缺项时静默不显示） */
import { navMetaOf } from '../store/modules/navMeta';

/* 挂载即打开（父级用 v-if 控制），关闭由父级收掉 —— 故不需要 open prop。 */
const emit = defineEmits(['close']);

/**
 * 关闭的唯一出口：右上 × / Esc / 双击遮罩空白都走它。
 * 不用 Modal 而直接用 Mask + 自带 role="dialog" 的原因：
 *   Modal 是 `closable` 的通用弹窗外壳，宽度与标题栏样式都是它定的；
 *   本弹窗要 380px 定宽 + 标题栏无图标，用 Mask 组装十几行更直接，
 *   而遮罩的退场时序（requestClose 播完动画再 emit）仍由 Mask 保证，没有重复实现。
 */
function onRequestClose() {
  emit('close');
}

/* ── 导航项元数据 ──
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 本文件手抄的 NAV_META 已删，改由 navMeta 单一来源提供。
 *   此处曾与 Sidebar / NavMoreMenu 各持一份，导致「拖进更多却什么都不显示」（第三份只有两项）。
 *   文案在使用时求值（切语言立即生效，i18n 规矩），故这里取的是 key，不是译文。 */

/* 当前布局：normalizeLayout 在 load 里已清洗（缺项补齐、home 夹到首位） */
const layout = ref(loadNavLayout());

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · groups 改由 navMetaOf 派生（本文件原持有一份 NAV_META 副本）
const groups = computed(() => {
  const toRows = ids =>
    ids
      /* ★ Beta.406：浮窗里不显示「更多」这一行（用户澄清：不是锁定，是根本不显示）。
       * 只过滤「显示层」——data 层 layout.primary 仍保留 more（navPrefs 不变量 +
       * Sidebar 靠它渲染「更多」按钮），切勿从 NAV_IDS / normalizeLayout 删除。 */
      .filter(id => navMetaOf(id) && id !== 'more')
      .map(id => {
        const meta = navMetaOf(id);
        return {
          id,
          icon: meta.icon,
          label: t(meta.key),
          /* 首页是起点、结构性锚点，不可拖动；more 已被上方过滤，无需再判。 */
          fixed: id === 'home'
        };
      });
  return [
    { key: 'primary', title: t('ui.customNavGroupPrimary'), items: toRows(layout.value.primary) },
    { key: 'more', title: t('ui.customNavGroupMore'), items: toRows(layout.value.more) }
  ];
});

/* ── 排序的唯一出口 ──
 * 拖放与键盘都调 commit(新布局)：写内存 + 落库 + 重置拖动态，一处收口。
 * 若各条路径各写一遍保存，必然漏掉某一条（例如拖完没存）。 */
function commit(next) {
  layout.value = next;
  saveNavLayout(next);
}

/** 键盘：组内上移/下移一格（跨组请用拖动；键盘要跨组需另造交互，本轮不做） */
function move(id, delta) {
  const g = groups.value.find(x => x.items.some(it => it.id === id));
  if (!g) return;
  const cur = g.items.findIndex(it => it.id === id);
  const target = cur + delta;
  if (target < 0 || target >= g.items.length) return;
  commit(moveItem(layout.value, id, g.key, target));
}

/* ── 拖动（Beta.405 改为 WorkBuddy 式 pointer 事件 + setPointerCapture）──
 * 【为什么弃用 HTML5 DnD】用户两轮报「拖不动 / 松手顺序不变」。实测排序函数
 *   moveToSlot 与 drop/dragend 事件顺序都正常，问题出在 HTML5 DnD 的 drop 在
 *   Electron webview 里不能可靠到达 handler（或 DOM 行下标与响应式 items 错位，
 *   落点判到被拖项自己而提前 return）——静态契约抓不到，故修两轮仍复发。
 * 【pointer 方案】pointerdown 起手即对行 setPointerCapture，后续 pointermove /
 *   pointerup 全部派发到该行（不丢事件、不依赖浏览器 DnD）。落点由 pointerup
 *   用自己的坐标算，调 moveToSlot + commit 提交。松手一定触发，根除「不变」。
 * 键盘 Alt+↑↓ 通道保留（无障碍：不能只有鼠标能改顺序）。 */
const dragId = ref('');
/** 当前落点：`组:行下标`。行内上半=插到该行前，下半=插到该行后 */
const overSlot = ref('');
/** 落点之后（after=true）还是之前，用于给行画上/下边强调线 */
const overAfter = ref(false);
const overGroup = ref('');
/** 被捕获指针的行元素 + 指针 id：pointerup/cancel 时释放捕获并复位 */
let captureEl = null;
let capturePointerId = null;

/**
 * 落点算法（纯函数，可喂坐标独立验证）。
 * rows: [{top,bottom,height}] 按 DOM 顺序；clientY: 指针 y。
 * 返回插入边界下标 slot（插到第 slot 行之前；slot=rows.length 表示插到末尾）。
 * 行内上半 → 该行下标；下半 → 该行下标+1；行间空隙 → 取最近行，按其上/下决定。
 */
/** 落点完整信息：{slot, after}。after=指针落在目标行下半（补位方向用） */
function dropInfoFromPoint(clientY, rows) {
  if (!rows.length) return { slot: 0, after: false };
  let idx = -1;
  let after = false;
  let best = Infinity;
  rows.forEach((r, i) => {
    if (clientY >= r.top && clientY <= r.bottom) {
      idx = i;
      after = clientY > r.top + r.height / 2;
      best = -1;
    } else if (best !== -1) {
      const d = clientY < r.top ? r.top - clientY : clientY - r.bottom;
      if (d < best) {
        best = d;
        idx = i;
        after = clientY > r.bottom;
      }
    }
  });
  if (idx < 0) return { slot: rows.length, after: true };
  return { slot: after ? idx + 1 : idx, after };
}

/** 取当前组在 DOM 里的所有行矩形（按 DOM 顺序，与响应式 items 一一对应） */
function rowRectsOf(groupEl) {
  if (!groupEl) return [];
  return [...groupEl.querySelectorAll('.cm-row')].map((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, height: r.height, id: el.dataset.cmId };
  });
}

/**
 * ★ 落点组按「指针坐标命中」判定，不能用 e.currentTarget。
 *   原因（无头 Chromium 实测）：setPointerCapture 后，pointermove/up 全派发到
 *   被捕获的起始行，event.target/currentTarget 永远是它 —— 用它判组的话
 *   跨组拖动永远落在源组，等于无效。document.elementFromPoint 是纯几何命中，
 *   不受指针捕获影响，能正确拿到指针下方那条行所属的组。
 */
function groupAtPoint(x, y) {
  const el = document.elementFromPoint(x, y);
  const list = el && el.closest ? el.closest('.cm-list') : null;
  return { groupEl: list, groupKey: list && list.dataset.cmGroup ? list.dataset.cmGroup : '' };
}

function onPointerDown(e, id, fixed) {
  if (fixed || e.button !== 0) return; // 首页不可拖；只响应主键
  const row = e.currentTarget;
  dragId.value = id;
  captureEl = row;
  capturePointerId = e.pointerId;
  try {
    row.setPointerCapture(e.pointerId); // move/up 全派发到该行，webview 可靠
  } catch (err) {
    /* 某些环境不支持捕获：退化为行上 move/up 监听 */
  }
  e.preventDefault(); // 阻止文本选中/原生拖拽抢走手势
}

function onPointerMove(e) {
  if (!dragId.value) return;
  const { groupEl, groupKey } = groupAtPoint(e.clientX, e.clientY);
  if (!groupKey) return;
  const rects = rowRectsOf(groupEl);
  const { slot, after } = dropInfoFromPoint(e.clientY, rects);
  overGroup.value = groupKey;
  const overIdx = Math.min(after ? slot - 1 : slot, Math.max(0, rects.length - 1));
  overAfter.value = after;
  overSlot.value = groupKey + ':' + overIdx;
}

/**
 * 落点 → 新布局（纯函数，含「拖到紧邻位置也必须有变化」的补位）。
 * 同组且插入结果与原顺序相同（插到自己原位附近）时按方向再挪一位；
 * 跨组不补位（跨组「无变化」意味着移动不合法，如把 more 入口拖进浮层，必须保持原样）。
 */
function resolveDrop(layout, id, groupKey, slot, after) {
  const at = groupKey === 'primary' ? Math.max(1, slot) : slot;
  const next = moveToSlot(layout, id, groupKey, at);
  if (sameOrder(next, layout)) {
    const originGroup = layout.primary.includes(id) ? 'primary' : 'more';
    if (originGroup === groupKey) {
      const list = [...next[groupKey]];
      const from = list.indexOf(id);
      const minIdx = groupKey === 'primary' ? 1 : 0;
      const maxIdx = list.length - 1;
      if (from >= 0) {
        const dir = after ? 1 : -1;
        let to = from + dir;
        if (to < minIdx || to > maxIdx) to = from - dir;
        if (to >= minIdx && to <= maxIdx && to !== from) {
          list.splice(from, 1);
          list.splice(to, 0, id);
          return { primary: next.primary, more: next.more, [groupKey]: list };
        }
      }
    }
  }
  return next;
}

/** 松手提交：用 pointerup 自身的坐标算落点组与落点（不依赖事件目标 —— 捕获后它是起始行） */
function onPointerUp(e) {
  if (!dragId.value) return;
  const { groupEl, groupKey } = groupAtPoint(e.clientX, e.clientY);
  const id = dragId.value;
  const rects = rowRectsOf(groupEl);
  const { slot, after } = dropInfoFromPoint(e.clientY, rects);
  releaseCapture();
  if (!groupKey) return;
  commit(resolveDrop(layout.value, id, groupKey, slot, after));
}

function onPointerCancel() {
  releaseCapture();
}

function releaseCapture() {
  if (captureEl && capturePointerId != null) {
    try {
      if (captureEl.hasPointerCapture(capturePointerId)) captureEl.releasePointerCapture(capturePointerId);
    } catch (err) {
      /* 忽略：捕获已随 pointerup 自动释放 */
    }
  }
  captureEl = null;
  capturePointerId = null;
  dragId.value = '';
  overSlot.value = '';
  overAfter.value = false;
  overGroup.value = '';
}


/** 两份布局是否等价（顺序完全相同） */
function sameOrder(a, b) {
  return a.primary.join('|') === b.primary.join('|') && a.more.join('|') === b.more.join('|');
}

function onReset() {
  const def = defaultLayout();
  layout.value = def;
  saveNavLayout(def);
}
</script>

<style scoped>
.cm-group + .cm-group {
  margin-top: 14px;
}
.cm-group-title {
  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
  color: var(--text-2);
  margin-bottom: 6px;
}
.cm-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  /* 空组也要有落点区域：min-height 让「把最后一项拖走」后仍有地方拖回来 */
  min-height: 36px;
}
/* 行：与附图一致 —— 深一档的实底 + 圆角 + 左图标 + 名称 + 右拖柄 */
.cm-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 36px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--surface-2) 88%, var(--bg));
  border: 1px solid transparent;
  /* 整行可拖：光标给 grab，明确「这一行能拿起来」 */
  cursor: grab;
  transition:
    border-color 0.12s ease,
    opacity 0.12s ease;
}
/* ★ Beta.406：FLIP move —— 拖动换序后其余行平滑滑到新位置，不再瞬间跳位。
 * transform 用位置过渡（不是只淡入），duration 与行内 border/opacity 的 0.12s 对齐。 */
.cm-row-move {
  transition: transform 0.16s var(--ax-ease-out, ease-out);
}
.cm-row:active {
  cursor: grabbing;
}
.cm-row:hover {
  border-color: var(--border);
}
.cm-row-fixed {
  cursor: default;
}
.cm-row-dragging {
  opacity: 0.45;
}
/* 落点提示：实心强调线比整块变色更准（整块变色会看不出"插到哪"）。
 * ★ Beta.362：落点从「行」细化到「行的一半」，提示线也要跟着分上/下，
 *   否则用户把指针放在行下半部，线却画在行上方，松手位置与提示对不上。 */
.cm-row-over {
  border-color: var(--accent);
  box-shadow: inset 0 2px 0 var(--accent);
}
.cm-row-over.cm-row-over-after {
  box-shadow: inset 0 -2px 0 var(--accent);
}
/* 组级落点：拖到空组时给整组描边，否则用户不知道松手会落到哪 */
.cm-group-over .cm-list {
  outline: 1px dashed var(--accent);
  outline-offset: 3px;
  border-radius: var(--radius-sm);
}
.cm-ico {
  display: flex;
  color: var(--text-2);
  flex: none;
}
.cm-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--fs-sm);
  color: var(--text);
}
/* 拖柄：纯图标，常态淡、hover 变实 —— 提示"这里能拖"但不抢条目本身的注意力。 */
.cm-handle {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  margin-right: -4px;
  border-radius: var(--radius-sm);
  color: var(--text-3);
  cursor: grab;
}
.cm-row:hover .cm-handle {
  color: var(--text-2);
  background: var(--btn-ghost-hover);
}
.cm-handle:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
.cm-fixed {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  margin-right: -4px;
  color: var(--text-3);
}
/* 读屏专用文字（视觉隐藏但可读） */
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
