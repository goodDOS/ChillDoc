<template>
  <div class="nav-toolbar no-drag">
    <button class="tb-btn" :disabled="!store.nav.canBack" :title="backLabel" :aria-label="backLabel" @click="goBack">
      <Icon name="chevron-left" :size="15" :stroke="2" />
    </button>
    <button
      class="tb-btn"
      :disabled="!store.nav.canForward"
      :title="forwardLabel"
      :aria-label="forwardLabel"
      @click="goForward"
    >
      <Icon name="chevron-right" :size="15" :stroke="2" />
    </button>
    <button
      class="tb-btn"
      :title="t('shell.navRefresh')"
      :aria-label="t('shell.navRefresh')"
      @click="onRefresh"
      :class="{ busy: refreshing }"
    >
      <Icon name="refresh" :size="15" :stroke="2" :class="{ 'spin-icon': refreshing }" />
    </button>
    <!-- 浏览记录（Beta.386）：紧贴刷新按钮右边（用户原话「在导航栏工具栏的刷新按钮右边增加
         浏览记录按钮」）。浮层本体是 PostListPopup，外壳与皮肤浮层同一套语汇
         （贴锚点、不铺全屏、document 关闭、ax-rise 进出场）。
         ★ 只记录文档页：记录点根本不在本组件 —— 见 tabs.js 的 noteVisit（只有到文档
           才算一次访问，侧栏/首页/设置页不记）。
         ★ 纯图标按钮：title / aria-label 同源于 histLabel 一条 computed。 -->
    <button
      ref="historyBtnRef"
      class="tb-btn tb-btn-history"
      :class="{ on: historyOpen }"
      :title="histLabel"
      :aria-label="histLabel"
      :aria-expanded="historyOpen"
      aria-haspopup="dialog"
      @click="toggleHistory"
    >
      <Icon name="clock" :size="15" :stroke="2" />
    </button>
    <PostListPopup :open="historyOpen" :anchor="historyBtnRef" mode="history" @close="historyOpen = false" />
    <!-- ★ Beta.380：全局搜索从侧栏 nav-item 搬到这里，纯图标、排在皮肤按钮左边
         （用户原话：「把全局搜索按钮移到导航栏顶部的工具栏里，以图标的形式放在皮肤按钮左边」）。
         · 为什么搬：侧栏导航区要给分区列表腾一行高度；搜索本来就是「随时要按」的动作，
           放在常驻工具栏比放在需要滚动的导航列表里更顺手。
         · 状态仍是 searchWindowOpen（由主进程推送），开窗即点亮 —— 与侧栏原来的 active
           口径一致，不本地乐观置位（见 store/modules/searchWindow.js 的注释）。
         · 点击仍走 goto('search') → nav.js 转发到 openSearchWindow，不直调 A.search*。 -->
    <button
      class="tb-btn tb-btn-search"
      :class="{ on: searchWindowOpen }"
      :title="searchLabel"
      :aria-label="searchLabel"
      :aria-pressed="searchWindowOpen ? 'true' : 'false'"
      @click="openSearch"
    >
      <Icon name="search" :size="15" :stroke="2" />
    </button>
    <!-- 皮肤按钮（Beta.348）：从「图标 + 文字」改为纯图标按钮。
         ★ 为什么去掉文字：用户原话「导航栏的皮肤按钮用衣服图标，取消文字」。
           文字版有两个实际麻烦：一是 236px 侧栏里「皮肤 / Design / Оформление」
           随语言变长，长语言被压成省略号、长度忽长忽短；二是四个按钮里只有它带字，
           视觉不齐。改纯图标后四个按钮等宽，且不再受语言长度影响。
         ★ 图标为什么最终用回调色盘而不是衣服：先用过 Lucide 的 shirt，但用户看实机后
           评价「有没有可爱圆润一点的衣服图标？如果没有的话，还是用回调色盘吧」。
           查遍 lucide-static 1.61.0，衣物类只有 shirt 一个（另有 ribbon / crown，
           语义不对）；shirt 是尖领 + 方下摆 + 直角袖口，风格锐利，与本项目其余
           圆角线性图标不搭。没有第二件衣服可选，故按用户指示换回 palette。
           换回后不再自创衣物图形 —— 图标只用图标库是硬规矩。
         ★ 纯图标按钮必须同时有 title 与 aria-label（见无障碍规矩），
           二者同源于 skinLabel 一条 computed，不各写一句。 -->
    <button
      ref="skinBtnRef"
      class="tb-btn tb-btn-skin"
      :class="{ on: skinOpen }"
      :title="skinLabel"
      :aria-label="skinLabel"
      :aria-expanded="skinOpen"
      aria-haspopup="dialog"
      @click="toggleSkin"
    >
      <Icon name="palette" :size="15" :stroke="2" />
    </button>
    <SkinPopup :open="skinOpen" :anchor="skinBtnRef" @close="skinOpen = false" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { store, bus, clearDirty, goBack, goForward, installNavShortcuts, goto, searchWindowOpen } from '../store';
import { confirm } from '../composables/useConfirm';
import { toastInfo, toastErr } from '../feedback';
import { t } from '../i18n';
import Icon from './Icon.vue';
import SkinPopup from './SkinPopup.vue';
import PostListPopup from './PostListPopup.vue';

const refreshing = ref(false);

let uninstallShortcut = null;
onMounted(() => {
  uninstallShortcut = installNavShortcuts();
});
onBeforeUnmount(() => {
  if (uninstallShortcut) uninstallShortcut();
});

/* 后退/前进按钮：title 与 aria-label 同源（Beta.325 起抽成 computed 供两处绑定共用）。
 * 此前 aria-label 硬编码英文 "Back"/"Forward"，不随语言切换，违反 i18n 规矩。
 * ★ Beta.347 重写本文件时漏掉了这两条（只删了主题相关的 computed），
 *   nav-toolbar-a11y 测试立刻报红 —— 说明那几条断言是真活的，不是摆设。 */
const backLabel = computed(() =>
  store.nav.canBack ? t('shell.navBackTo', { label: t(store.nav.backKey) }) : t('shell.navNoBack')
);
const forwardLabel = computed(() =>
  store.nav.canForward ? t('shell.navForwardTo', { label: t(store.nav.forwardKey) }) : t('shell.navNoForward')
);

/* 皮肤浮层开关。浮层的定位锚点就是本按钮，故要拿 DOM 引用传给它。
 *
 * ★ Beta.347 删掉的三样（都只服务于已取消的「循环切主题」）：
 *     · themeIconName / THEME_ICONS —— 按钮图标随当前主题轮换（太阳/月亮/半圆/调色板）。
 *       现在按钮是「打开选择器」的入口而非状态按钮，图标恒定（Beta.348 起为 palette）；
 *       主题状态由浮层里的「当前」角标呈现，比塞进按钮 tooltip 更容易看到。
 *     · themeSwitchLabel（本文件的 computed）—— 「切换主题（当前：X）」。
 *       按钮改名「皮肤」后，可读文字只描述动作本身（title = aria-label = 皮肤）。
 *     · cycleTheme / CYCLE —— 循环切换逻辑。切换动作已收口到
 *       composables/useThemeActions（浮层里的 ThemeSection 触发），
 *       本组件不再留第二份主题切换实现。
 * ★ themeLabel 也不在本文件了（Beta.325 曾在此，用于无障碍文字带具体主题名）。
 *   它随 themeSwitchLabel 一起消失；皮肤名在浮层卡片上直接可见，
 *   不需要再拼进导航栏按钮的文案。THEME_LABEL_KEYS 仍由 theme.js 单一导出，
 *   设置页与浮层共用同一份 THEME_META —— 映射表没有被删掉，只是这里不用了。 */
const skinOpen = ref(false);
const skinBtnRef = ref(null);
const skinLabel = computed(() => t('shell.navSkin'));

/* 浏览记录浮层（Beta.386）：与皮肤浮层并列的第二个锚点浮层。
 * 两者状态各自独立 —— 共用"同时只开一个"反而要多写一套互斥逻辑，
 * 而用户点另一个按钮时，前一个会被 document mousedown 自己收起来。 */
const historyOpen = ref(false);
const historyBtnRef = ref(null);
const histLabel = computed(() => t('shell.navHistory'));

function toggleHistory() {
  historyOpen.value = !historyOpen.value;
}

/* 全局搜索（Beta.380）：title / aria-label 同源一条 computed。
 * aria-pressed 用三目而非直接绑布尔 —— 这个按钮是「打开独立搜索窗」的开关式入口，
 * 明确写 'true'/'false' 比省略更能表达状态（省略时读屏会当普通按钮，不说当前是否已开）。 */
const searchLabel = computed(() => t('shell.navSearch'));

function openSearch() {
  // 已经是当前页/窗口已开时再点一次：goto 幂等，主进程侧会聚焦既有窗口而不是开第二个
  goto('search');
}

function toggleSkin() {
  skinOpen.value = !skinOpen.value;
}

/* 皮肤按钮的图标不再随当前主题轮换（太阳/月亮/半圆/调色板）：
 * 它不再是「你按一下会变成下一个」的状态按钮，而是「打开选择器」的入口按钮，
 * 图标恒定（palette —— 皮肤库里的多套配色，调色盘说的就是这件事）。主题状态的呈现交给浮层里的选中态。
 * —— 故原 themeIconName / THEME_ICONS / cycleTheme / CYCLE 一并删除；
 *    切换动作本身已收口到 composables/useThemeActions（浮层里调用），
 *    本组件不再有第二份主题切换逻辑。 */

/** 全局刷新：若当前有未保存录入，先询问确认；随后检测各页面刷新成败并给出气泡反馈 */
async function onRefresh() {
  if (store.dirty) {
    const ok = await confirm(t('shell.refreshDirtyConfirm'), { danger: true });
    if (!ok) return;
  }
  clearDirty();
  refreshing.value = true;
  const results = bus.emit('refresh');
  const stop = () => {
    refreshing.value = false;
  };
  // 当前页面未订阅 refresh（如设置页/关于页）：仅提示已触发
  if (!results.length) {
    toastInfo(t('shell.refreshTriggered'));
    setTimeout(stop, 500);
    return;
  }
  try {
    const settled = await Promise.allSettled(results);
    const failed = settled.some(s => s.status === 'rejected' || (s.status === 'fulfilled' && s.value === false));
    if (failed) toastErr(t('shell.refreshFailed'));
    else toastInfo(t('shell.refreshed'));
  } catch (e) {
    toastErr(t('shell.refreshFailed'));
  } finally {
    stop();
  }
}
</script>

<style scoped>
.nav-toolbar {
  display: flex;
  align-items: center;
  gap: 4px;
  /* ★ Beta.251：padding 由 6px 2px 8px 改为 7px 2px 7px（左右不变）。
   *   用户反馈「导航栏的图标也要上下居中」+ 截图佐证。
   *   原因：上下内边距 6/8 不等，内容被整体**上推** 1px
   *         （偏移量 = (下 − 上) / 2 = (8−6)/2 = 1px）。
   *   实测：工具栏盒 [54, 99]，盒中心 76.5；而 .tb-btn 中心在 75 —— 确实偏上 1.5px。
   *   ⇒ 对称化只能"在总和内左右挪"，7 = 14/2 是唯一解（上下相等＝居中的充要条件）。
   *   ★ Beta.347：本行仍必须是「上 2px 下」三段式，测试按此形式解析。
   *
   * ★ Beta.387：底部分割线已按用户要求删除，margin-bottom 由 4px 拉开到 12px。
   *   原 Design 里「工具栏底边 y=99 与右侧悬浮栏分割线齐平」这条约定随横线一起去掉 ——
   *   用户原话「去除工具栏与导航菜单之间的横线，然后拉开间距」。
   *   故 standardize 里「上下之和 = 14（=99−54−30−1）」这条断言的前提不再成立，
   *   已同步改为「上下相等 + 无 border-bottom + 间距 ≥ 10px」，
   *   避免留着一条只为旧对齐服务的死约束。 */
  /* ★ Beta.395：左右由 7px 改为 0 —— 用户要求「工具栏图标（选中状态）排列要与下面
   *   菜单选中状态等宽」，截图佐证上下两条色块不共边。
   *
   *   根因：.nav-item 是 width:100%，从侧栏内容区左缘 10 铺到右缘 217（宽 207）；
   *   而 .nav-toolbar 自己还有左右 7px，6 个按钮只在 207 − 14 = 193px 里等分。
   *   菜单条 207 vs 按钮组 193，两侧各缩 7px —— 就是截图里「上面窄一截」。
   *
   *   归零后按钮组与 .nav-item 同为 .sidebar 内容区的 100%，等宽由**结构**保证：
   *     工具栏内容宽 = 236 − 20 − 9(滚动条) = 207 = 菜单项宽
   *     按钮宽 = (207 − 5×4) / 6 = 31.17，按钮组恰好 10 → 217
   *   不依赖「侧栏 236 / 滚动条 9 / 按钮 6」这组数值巧合 —— 滚动条时有时无
   *   （无滚动条时内容宽 216），两边一起变，始终同宽。
   *
   *   ★ 取舍：Beta.389 曾把左右补到 7px，让首图标左缘 23.92 ≈ 标签栏 padding-left 24。
   *     但等分按钮 + 图标居中时，首图标左缘 = 10 + padding + (按钮宽 − 15)/2，
   *     要它等于 24 需按钮宽 43px，6 个就是 258px，远超 207 —— **与等宽数学上不可兼得**。
   *     用户本轮要的是与菜单等宽，故横向 24px 基线让位；首图标落在 18.08px，
   *     与菜单项图标左缘 20px 只差 1.9px，视觉上仍是同一列。
   *
   *   ★ 上下仍必须是「7px / 7px」三段式，standardize 与 beta393 按此形式解析；
   *     纵向中线由下面的 margin-top 补偿（Beta.393），与横向无关。 */
  padding: 7px 0px 7px;
  margin-bottom: 12px;
  /* ★ Beta.393：把这一行**提上去**，与右侧标签卡对齐。
   *
   *   用户原话：「确定导航工具栏的图标与标签栏的卡片处于同一水平线了吗」。
   *   实测答案是没有 —— 差 14.5px，工具栏偏低（截图肉眼可见左边低一截）。
   *
   *   根因不是「哪个 padding 写错了」，而是**两者根本不在同一套基准上**：
   *     · .tabbar 占 .app-shell 栅格第 2 行（44px 起、高 36px、下边框 1px），
   *       标签卡 30px 在这 35px 内容区里居中 → 中线 61.5；
   *     · .nav-toolbar 是 .sidebar 的第一个子元素，而 .sidebar 跨第 2、3 行，
   *       它从「侧栏顶边 44 + 侧栏 padding-top 10 + 工具栏 padding-top 7」往下排，
   *       按钮 30px → 中线 76。
   *   两条基准各自独立，凑不凑得上纯属巧合。Beta.389 只核对了横向
   *   （首图标左缘 24px = 标签栏 padding-left；该横向基线已在 Beta.395 让位给
   *   「与菜单项等宽」，横向不再参与本段算式），纵向没人算过，故一直错着。
   *
   *   补偿量 = 61.5 − 76 = −14.5px，由 src/utils/layoutBaseline.js 的
   *   toolbarAlignOffsetY() 算出（那里是从源码数字推的，不是这里写死的结论）。
   *   beta393 契约会「解析源码 → 算一遍 → 断言这里的值等于算出来的值」，
   *   所以：改了任何相关尺寸（行高 / 标签栏高 / 卡高 / 按钮高 / 侧栏 padding），
   *   这个数字必须同步重算，否则直接报红。
   *
   *   为什么调这里、不调侧栏 padding-top：侧栏 padding 是整列内容
   *   （工具栏 + 导航项 + 分区列表 + 更多 + 用户区）的统一起始边距，
   *   为对齐一行而平移全部成本太高，而且解出来是负值（负 padding 非法，会被整条忽略）。
   *   工具栏 padding 也不行 —— 它还要满足「上下相等」这条图标居中的不变量。
   *   margin-top 只影响这一行，是唯一的局部调节点。 */
  margin-top: -14.5px;
}
.tb-btn {
  flex: 1;
  height: 30px;
  border-radius: var(--radius-sm);
  /* ★ Beta.389：图标回到**居中**，横向对齐交给容器。
   *
   *   Beta.388 的做法是「图标贴左 + 内左距 11px」，等式（10 + 2 + 1 + 11 = 24）
   *   确实不含按钮宽度、任何视口都成立，但代价是**图标在按钮里偏左** ——
   *   hover 底色块比图标宽得多，图标贴在色块左缘，视觉上整个按钮「重心歪」，
   *   用户截图直指「工具栏图标歪的」。等分按钮里居中才是这排图标的正确姿态。
   *
   *   ★ Beta.395：容器左右内边距已归零（用户改为要求与菜单项等宽，推演见
   *     .nav-toolbar 的注释）。图标仍居中 —— 居中是姿态、等宽是容器的事，
   *     两者互不影响，故本段结论继续有效。
   *   ★ 侧栏宽度在本项目固定 236px（无拖拽），按钮宽只随滚动条有无变化，
   *     不存在「等分后右侧空一截」的情况（min-width:0 就是为此）。 */
  display: flex;
  align-items: center;
  justify-content: center;
  /* ★ Beta.389：必须显式 min-width:0，否则会被 base.css 里**编辑器工具栏**那套
   *   `.tb-btn { min-width:30px }` 卡住（两个不同组件撞了同一个类名）。
   *
   *   实测（侧栏 236 / padding 10 / 6 按钮 / gap 4）：
   *     被 min-width 卡住时 → 每个按钮恒为 30px，6×30 + 5×4 = 200，
   *     工具栏内容宽 206 却只用掉 200，**右侧空出 21px** ——
   *     整排图标因此「靠左歪」，这才是用户说的「工具栏图标歪的」的真实来源，
   *     不是图标在按钮内没居中（居中一直是好的）。
   *     置 0 后 flex:1 才能均分到 31px，铺满容器，图标列右缘与侧栏留白对称。
   *   ★ 这是本组唯一的尺寸覆盖，其余（30px 高、圆角、色）仍走 scoped 自有声明。 */
  min-width: 0;
  padding: 0;
  cursor: pointer;
  background: transparent;
  color: var(--text-2);
  border: 1px solid transparent;
}
.tb-btn:hover:not(:disabled) {
  background: var(--btn-ghost-hover);
  color: var(--text);
}
.tb-btn:disabled {
  opacity: 0.35;
  cursor: default;
}
.tb-btn.busy {
  opacity: 0.6;
  cursor: wait;
}
/* ── 皮肤按钮：纯图标（Beta.348 起）──
 * ★ Beta.347 曾是「图标 + 文字」，理由是「按钮直说皮肤，一点就出全部 8 张卡」。
 *   用户随后要求「用衣服图标，取消文字」，改回纯图标。
 *   去掉文字同时解掉两个旧麻烦：长语言（俄语 Оформление）被压成省略号、
 *   长度忽长忽短；四个按钮里只有它带字，视觉不齐。
 * ★ 现在与其它三个按钮同规格（flex:1 等分、30px 高、居中图标），
 *   不再需要 min-width / padding 覆盖 —— 那些只为塞文字而存在，已一并删除。
 *   纯图标按钮的 title 与 aria-label 由模板保证，见无障碍规矩。 */
.tb-btn-skin.on,
.tb-btn-skin[aria-expanded='true'] {
  background: var(--accent-weak);
  color: var(--accent);
  border-color: var(--accent);
}
.tb-btn-skin:focus-visible {
  border-color: var(--accent);
  outline: none;
}
/* ── 全局搜索按钮（Beta.380）──
 * 与皮肤按钮同规格、同一套状态语汇：开了独立搜索窗 → .on（弱底 + 强调色 + 描边），
 * 与「皮肤浮层正开着」的观感一致，用户一眼看出这两个都是「已展开的入口」。
 * 不另写一套配色 —— 高亮态只此一份口径（见 ui-theme-rules：同类控件复用既有样式）。 */
.tb-btn-search.on,
.tb-btn-search[aria-pressed='true'] {
  background: var(--accent-weak);
  color: var(--accent);
  border-color: var(--accent);
}
/* ── 浏览记录按钮（Beta.386）──
 * 与皮肤/搜索按钮同规格、同一套状态语汇（展开时 .on = 弱底 + 强调色 + 描边）。
 * 不另写一套配色 —— 同类控件复用既有口径（ui-theme-rules）。 */
.tb-btn-history.on,
.tb-btn-history[aria-expanded='true'] {
  background: var(--accent-weak);
  color: var(--accent);
  border-color: var(--accent);
}
.tb-btn-history:focus-visible {
  border-color: var(--accent);
  outline: none;
}
.tb-btn-search:focus-visible {
  border-color: var(--accent);
  outline: none;
}
</style>
