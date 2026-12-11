<template>
  <!--
    「更多」浮层菜单本体（Beta.380 建，Beta.399 改为按布局渲染）。
    外壳（Teleport / ctx 动画 / 定位 / 关窗 / 键盘导航）全部来自 NavPopupMenu，
    这里只负责「装哪些项」与「选了之后去哪」。
  -->
  <NavPopupMenu
    :open="open"
    :anchor="anchor"
    :anchor-el="anchorEl"
    :items="items"
    placement="right"
    :aria-label="t('common.more')"
    @pick="onPick"
    @close="$emit('close')"
    @panel-enter="$emit('panel-enter')"
    @panel-leave="$emit('panel-leave')"
  />
  <!-- 自定义导航弹窗（Beta.397 建 / Beta.399 改名）：入口是本菜单的常驻末项。
       弹窗自己管遮罩/进出场/Esc（复用 Mask），这里只负责挂载与关合。 -->
  <CustomNavModal v-if="customOpen" @close="customOpen = false" />
  <!-- ★ Beta.388：收藏夹不再是浮层（用户：「收藏夹应当是页面而非浮窗」）。
       收藏夹现在走 goto('favorites')，页面本体见 pages/FavoritesPage.vue。 -->
</template>

<script setup>
/**
 * 侧栏「更多」浮层（Beta.380，用户原话：
 *   「导航栏菜单按钮后面添加"更多"按钮，hover 自动弹出浮层列表，把回收站移进去」）。
 *
 * 【Beta.399：项集改为按布局渲染】
 *   旧实现把收藏夹 / 回收站两项写死在数组里 —— 于是「自定义导航」里把它们拖出拖进
 *   对浮层毫无影响，用户看到的就是「拖拽无效」。现在列表来自 navPrefs 的 `more` 分组：
 *   拖进 more 组 → 出现在这里；拖出 → 从这里消失并回到侧栏（Sidebar 的 navAfterMore）。
 *   末尾的「自定义导航」是**常驻项**，不属于布局，不能拖动（它是改这份布局的入口）。
 *
 * 【为什么「更多」入口本身不在这个列表里】
 *   navPrefs.normalizeLayout 强制 more 入口留在 primary —— 它若进了浮层，
 *   就成了「把打开抽屉的把手锁进抽屉里」，浮层再也打不开。
 *
 * 【收藏夹为什么排在回收站之上】
 *   用户原话：「收藏夹（收进更多，回收站之上）」。两类都是「不在导航主链上的个人清单」，
 *   收藏夹常用、回收站低频兜底，故默认布局里收藏夹在前（见 navPrefs.defaultLayout）。
 */
import { ref, computed } from 'vue';
import { store, goto } from '../store';
import { t } from '../i18n';
import NavPopupMenu from './NavPopupMenu.vue';
import CustomNavModal from './CustomNavModal.vue';
import { KEY_NAV_LAYOUT, loadNavLayout } from '../store/modules/navPrefs';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 元数据改读 navMeta 单一来源 */
import { navMetaOf, isNavPage } from '../store/modules/navMeta';

defineProps({
  open: { type: Boolean, default: false },
  anchor: { type: Object, default: () => ({}) },
  /* 「更多」按钮的元素引用（不是矩形快照）。
   * 两处用途：① 定位浮层时以它为锚；② Beta.399 起交给 NavPopupMenu 做
   * 「点外面关闭」的例外放行 —— 否则按下按钮时先被 mousedown 关掉、
   * click 到达又打开，就是用户报的「hover 菜单点击仍然闪烁」。 */
  anchorEl: { type: Object, default: null }
});
const emit = defineEmits(['close', 'panel-enter', 'panel-leave']);

/* 自定义导航弹窗的开关（Beta.397）。放这里而不是 Sidebar：
 * 它是本菜单的一项，副作用归本菜单管，别让侧栏再多一个状态。 */
const customOpen = ref(false);

/* 项的元数据 ── 改由 navMeta 单一来源提供。
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 删除本地 META（原先只登记 favorites / trash 两项）。
 *   这里曾是用户报障「一级导航按钮能移到更多，但没在更多里显示」的**直接根因**：
 *   把「局域共享」等项拖进 more 组后，本列表 `filter(id => META[id])` 把未知 id 静默丢弃，
 *   于是它既不在侧栏（已离开 primary）也不在浮层（未登记）—— 项凭空消失，无任何报错。
 *   注释里原先写的「两份都只有三四行，拆成共享常量反而要多一个文件」正是这个 bug 的成因：
 *   一旦 more 组里出现第三项，那份表就必然漏项。 */

/* 布局来自账户 settings。必须读 store.settings 触发依赖收集 ——
 * 若做成一次性快照，弹窗里改完浮层不跟着变（这正是 Beta.397「拖了没反应」的一半原因）。 */
const moreIds = computed(() => {
  void (store.settings || {})[KEY_NAV_LAYOUT];
  return loadNavLayout().more;
});

/* 项集在使用时求值：切换语言后菜单不残留旧译文（i18n 规矩）。
 * 末尾三项常驻：分隔线 + 自定义导航（改的是这份布局本身，与上面「去哪」性质不同）。 */
const items = computed(() => {
  /* 项集从 navMeta 派生：原先是 filter(id => META[id])，而那张本地表只登记了 favorites / trash ——
     其余项被静默丢弃（用户报「拖进更多却不显示」的根因）。navMeta 的覆盖性自检保证
     「合法项」不会落到「未知」分支，这才是「拖进来就一定显示」的结构性保证。 */
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 项集改从 navMeta 派生（本地表只登记两项，其余静默丢弃）
  const list = moreIds.value
    .filter(id => isNavPage(id))
    .map((id) => {
      const meta = navMetaOf(id);
      return { key: id, label: t(meta.key), icon: meta.icon, newTabPage: meta.page };
    });
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 常驻项（分隔线 + 自定义导航）不受布局影响，仍追加在派生项之后
  list.push({ key: 'customSep', sep: true });
  /* ★ CloseBook.401：图标由 settings（齿轮）换成 tune（调节滑杆）—— 用户原话
   *   「自定义导航的图标改为调节图标」。旧图标与用户菜单里的「设置」页同形，
   *   同一浮层里两个齿轮指两件不同的事，点之前分不清。 */
  list.push({ key: 'customNav', label: t('ui.customNavEntry'), icon: 'tune' });
  return list;
});

function onPick(key) {
  /* ★ customNav 不开新路由：它是弹窗，且弹窗要在菜单收起后出现
     （否则两个浮层同屏，菜单的退场动画会盖在弹窗上）。故先关菜单再开弹窗。 */
  if (key === 'customNav') {
    emit('close');
    customOpen.value = true;
    return;
  }
  emit('close');
  /* 其余是普通页面导航，走同一个 goto。 */
  goto(key);
}
</script>
