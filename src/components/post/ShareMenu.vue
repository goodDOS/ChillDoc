<template>
  <div class="share-menu" ref="rootRef">
    <button
      ref="triggerRef"
      type="button"
      :class="triggerClass"
      :disabled="busy || disabled"
      :aria-expanded="open"
      aria-haspopup="menu"
      :title="t('common.export')"
      :aria-label="t('common.export')"
      @click="onTriggerClick"
      @mouseenter="onEnter"
      @mouseleave="onLeave"
      @focus="onTriggerFocus"
      @keydown="onKey"
    >
      <Icon name="upload" :size="size === 'sm' ? 14 : 16" />
      <!-- sm 形态带文字：本机详情页页头是纯图标排（视觉要克制），
           而搜索页结果区 / 局域共享详情条整排都是「图标+文字」的小按钮，
           这里若只留图标会与邻居形态不一致。两个形态都留 title / aria-label。 -->
      <span v-if="size === 'sm'">{{ t('common.export') }}</span>
    </button>

    <!-- 复用 Dropdown.vue 的既有做法：Teleport 到 body + JS 算 fixed 坐标。
         不用 CSS 定位是因为页头是 sticky 容器，且 .main 是滚动容器，
         绝对定位会跟着滚动错位；fixed + 动态坐标才稳定。
         ★ Beta.362：加 <Transition name="pop">（用户原话「导出列表依旧没 blur 效果且缺少动画」）。
           复用 components.css 里已有的全局工具类 .pop-*（取色器 / 日期面板同款），
           不新造关键帧、也不抄 Dropdown 的 scoped .dd-*（同名不同源，改一处必漏另一处）。 -->
    <Teleport to="body">
      <Transition name="pop">
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 用户「导出卡片应当使用更多浮窗同一样式」：面板挂 .ctx-menu —— 与「更多」浮层（.ctx-menu.nav-pop）、右键菜单同一份皮肤，不再自写一套 -->
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 补可访问名称/状态：文案复用既有 i18n，一处定义两处引用 -->
        <div
          v-if="open"
          ref="popupRef"
          class="ctx-menu share-popup"
          :style="popupStyle"
          role="menu"
          @mousedown.prevent
          @mouseenter="onPanelEnter"
          @mouseleave="onLeave"
         :aria-expanded="!!open">
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 项挂 .ctx-item：行高 30 / 内距 0 10 / 圆角 / 高亮全部来自菜单档，图标 15→14、间距 8→9 对齐「更多」浮层 -->
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素补 AI 可读语义（role/tabindex/键盘/名称） -->
          <div
            v-for="a in ACTIONS"
            :key="a.key"
            class="ctx-item share-option"
            :class="{ highlight: highlight === a.key }"
            role="menuitem"
            tabindex="-1"
            @click="pick(a)"
            @mouseenter="highlight = a.key" v-agent-click :aria-label="a.label">
            <Icon :name="a.icon" :size="14" />
            <span>{{ a.label }}</span>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- ★ Beta.370：口令框收敛在本模块内部（三处复用零重复）★
         「导出文档包」需要可选口令（留空 = 只做完整性校验、不加密）。
         设置页原本就走 PackPassModal；把同一个组件挂到导出模块里，
         文档页 / 共享页 / 搜索页三处自动获得一致行为，不各写一套。
         拿到口令后由本组件 emit('export-pack', pass) 交给宿主页面执行导出。 -->
    <PackPassModal v-if="passOpen" mode="set" @submit="onPassSubmit" @close="passOpen = false" />
  </div>
</template>

<script setup>
/**
 * 统一「导出」下拉菜单（Beta.242 建，Beta.359 由「分享」正名为「导出」，
 * Beta.370 演进为文档页 / 局域共享页 / 全局搜索页三处共用的唯一导出模块）。
 *
 * ★ Beta.370 规格（用户拍板）★
 *   三项：导出文档包 → 导出 Markdown → 导出 PDF（与设置页 DataSection 同序）。
 *   · 文档页：文档包 = 导出当前这一篇（按 id 走 pack:exportPost）；
 *   · 共享页：文档包 = 导出当前这一篇（按远端载荷走 pack:exportPost）；
 *   · 搜索页：文档包 = 按当前筛选条件批量导出（沿用既有 pack:export）。
 *   组件只管 UI 与 emit，导出动作由各页注入 —— 三套后端语义不塞进本组件。
 *   · 口令框内嵌：点「导出文档包」先弹 PackPassModal（mode=set，可留空），
 *     拿到口令后 emit('export-pack', pass)。设置页同款弹框，全站一致。
 *
 * 触发器图标 upload 与文案 common.export 沿用 Beta.359 定稿（12 语零新增）；
 * 组件文件名与 share-* CSS 类名是内部标识，保留不动。
 *
 * 顺序：**导出 Markdown 在前、导出 PDF 在后**（与设置页逐字一致，文档包最前）。
 * 只读文档同样可用：导出是读操作，故这里不接 canEdit。
 *
 * ★ Beta.380：点击展开 → **悬停自动展开**（用户原话「导出按钮也改为 hover 弹出列表」）★
 *   开合计时全部交给 composables/useHoverPopup（与侧栏「更多」菜单同一份实现）：
 *   · 悬停 130ms 后展开，快速划过不会误弹；
 *   · 指针离开后留 180ms 宽限，并从触发器移进面板时撤销关闭 ——
 *     否则指针穿过按钮与面板之间那 4px 间隙时菜单已经消失，用户点不到第二项；
 *   · 粗指针设备（触摸屏）上 hover 逻辑自动停用，只走点击 ——
 *     触屏上 tap 也会派发 pointerenter，若 hover 抢走这一下，菜单永远点不开。
 *   点击仍然可开合（保留原行为），键盘 Enter/Space/↑/↓ 照旧，Esc/Tab 收起。
 */
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue';
import Icon from '../Icon.vue';
import PackPassModal from '../PackPassModal.vue';
import { useHoverPopup } from '../../composables/useHoverPopup';
import { DOC_FORMAT_ICON } from '../../utils/docFormatIcons';
import { t } from '../../i18n';

const props = defineProps({
  busy: { type: Boolean, default: false },
  // 无结果 / 无文档时整体禁用（搜索页空结果沿用原三个按钮的禁用口径）
  disabled: { type: Boolean, default: false },
  // 触发器形态：'icon' = 32×32 纯图标（页头排布克制时用）；
  // 'sm' = 「图标+文字」小按钮（整排都是文字按钮的详情条 / 搜索结果区用）。
  size: { type: String, default: 'icon' }
});
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · ShareMenu 新增 export-txt 事件 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 新增 export-stdmd 事件（发展方案第 1 阶段任务 1.3 标准 Markdown 导出） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 旧 md 导出事件删除，emit 只剩 pack/txt/pdf/stdmd */
const emit = defineEmits(['export-pack', 'export-txt', 'export-pdf', 'export-stdmd']);

const triggerClass = computed(() => (props.size === 'sm' ? 'btn btn-sm' : 'btn btn-icon'));

/** 单一数据源：顺序即展示顺序，改这里就等于改顺序（computed：随语言切换重新求值） */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.441 · 用户「应当使用对应格式图标」：md / pdf 改用格式形（file-markdown / file-pdf），且图形改从 DOC_FORMAT_ICON 取 —— 与设置页导出按钮同一份，不再两处各写一枚白纸
const ACTIONS = computed(() => [
  { key: 'pack', label: t('post.exportPack'), icon: 'folder' },
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 用户「markdown导出选项有重复，把旧的md导出从所有地方删掉」：旧 md 项删除，标准 Markdown 保留 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 导出菜单加入「标准 Markdown」项（zip：md + assets/ 图片，供 Obsidian/Hugo 直接读） */
  { key: 'stdmd', label: t('post.exportStdMd'), icon: DOC_FORMAT_ICON.stdmd },
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 导出菜单加入 txt 纯文本项（图标取自 DOC_FORMAT_ICON 单一来源） */
  { key: 'txt', label: t('post.exportTxt'), icon: DOC_FORMAT_ICON.txt },
  { key: 'pdf', label: t('post.exportPdf'), icon: DOC_FORMAT_ICON.pdf }
]);

const open = ref(false);
const passOpen = ref(false);
const highlight = ref('');
const rootRef = ref(null);
const triggerRef = ref(null);
const popupRef = ref(null);
const popupStyle = ref({});
function updatePopupPosition() {
  if (!triggerRef.value || !popupRef.value) return;
  const r = triggerRef.value.getBoundingClientRect();
  const ph = popupRef.value.offsetHeight || 96;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 4;
  // 下方空间不够就翻到上方：页头是 sticky 的，靠近视口底部时下方常常没有空间
  let top = r.bottom + margin;
  if (top + ph > vh - 8) top = Math.max(8, r.top - ph - margin);
  // 右对齐到触发器右缘：菜单内容比图标按钮宽，右对齐才不会左飘
  let left = r.right - 200;
  if (left + 200 > vw - 8) left = vw - 208;
  if (left < 8) left = 8;
  popupStyle.value = {
    position: 'fixed',
    top: `${top}px`,
    left: `${left}px`,
    width: '200px',
    // 走全局 z-index 刻度（见 styles/themes.css），不写死数字
    zIndex: 'var(--z-dropdown)'
  };
}

function openPopup() {
  if (props.busy || props.disabled) return;
  open.value = true;
  highlight.value = ACTIONS.value[0].key;
  nextTick(updatePopupPosition);
}

function closePopup() {
  open.value = false;
  highlight.value = '';
}

/* ★ Beta.380：悬停开合（详见文件头）。
 * 计时与设备判断全在 useHoverPopup 里 —— 侧栏「更多」菜单用的是同一份实现，
 * 不在这里再写一套 setTimeout/clearTimeout（见 no-duplicate-code）。
 * onOpen/onClose 用来把「真的开了 / 真的关了」同步到本地 open 与坐标：
 * composable 只管开合意图，面板长什么样、放在哪仍由本组件决定。 */
const {
  openNow: openByHover,
  close: closeByHover,
  onEnter,
  onLeave,
  onPanelEnter,
  shouldIgnoreClick: ignoringClick
} = useHoverPopup({
  onOpen: openPopup,
  onClose: closePopup
});

/** 悬停打开要避开「点开口令框再回来」的情况：口令框开着时不再弹面板（否则压住弹窗） */
function onTriggerFocus() {
  if (passOpen.value) return;
  openPopup();
}

/** 点击仍保留原行为（开/关切换），供触摸与不想用悬停的人。
 * ★ Beta.397：hover 已经打开的面板，这次点击直接无效（用户要求，对齐 workbuddy）。
 *   守卫必须在最前 —— 放到 toggle 之后等于「先收起再判」，等于没做。
 *   触摸设备上 ignoringClick() 恒为 false，点击仍是唯一开合方式。 */
function onTriggerClick() {
  if (ignoringClick()) return;
  if (open.value) closeByHover();
  else openByHover();
}

function pick(a) {
  closePopup();
  triggerRef.value && triggerRef.value.focus();
  if (a.key === 'pack') {
    // 先弹口令框，拿到口令后再把动作交给宿主（导出是页面各自的语义）
    passOpen.value = true;
    return;
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 事件名按 key 统一派生（export-<key>），新增格式不再需要改这里的 if 分支 */
  emit('export-' + a.key);
}

/** PackPassModal 提交：口令可留空（只做 L1 完整性校验），随事件传给宿主 */
function onPassSubmit(pass) {
  passOpen.value = false;
  emit('export-pack', pass || '');
}

function moveHighlight(delta) {
  const i = ACTIONS.value.findIndex(x => x.key === highlight.value);
  const n = ACTIONS.value.length;
  highlight.value = ACTIONS.value[(((i + delta + n) % n) + n) % n].key;
}

function onKey(e) {
  if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    if (!open.value) openPopup();
    else moveHighlight(1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (open.value) moveHighlight(-1);
  } else if (e.key === 'Escape') {
    closePopup();
  } else if (e.key === 'Tab') {
    closePopup();
  }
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
.share-menu {
  position: relative;
  display: inline-block;
}
</style>

<style>
/* popup 由 Teleport 渲染到 body，作用域样式触达不到，故用非 scoped。颜色全走主题变量。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.435 · 基础皮肤上收到浮层族共同出处：原先本段自己写 border-radius:var(--radius-sm)，与浏览记录浮层的 var(--radius) 分叉（8px vs 12px），收敛后本段只留本面板独有约束，不再写 background / border / border-radius / box-shadow / padding */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 用户「导出卡片应当使用更多浮窗同一样式」：不再维护第二份菜单皮肤——面板挂 .ctx-menu、项挂 .ctx-item，底/描边/圆角/阴影/内边距/行高/高亮/wire 全由 ContextMenu.vue 那一份给出。连带删除：font-size / max-width / padding / radius / cursor / user-select / :hover 高亮 / wire 两条覆盖 */
/* 与「更多」浮层的图标项（.np-item）同形：flex 横排、间距 9、图标 14 —— 两处视觉必须逐项一致；特异性 0,2,0 压过 .ctx-item 的 display:block，不依赖注入先后。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 导出项布局：flex 横排 + 间距 9（本面板唯一独有的一条约束，其余全在菜单档） */
.ctx-menu .share-option {
  display: flex;
  align-items: center;
  gap: 9px;
}
/* 文本截断：.ctx-item 的 text-overflow 作用于块内的裸文本，本面板的文字在 span 里，
   故截断必须落在 span 上（长译文不会顶破 200px 面板）。 */
.ctx-menu .share-option > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
