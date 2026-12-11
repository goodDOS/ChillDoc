<template>
  <aside class="sidebar">
    <NavToolbar />

    <!-- ★ Beta.399：导航项改为**按布局渲染**（用户：「自定义导航拖拽无效……
         除首页不可移动外，其它可跨区域移动」）。
         旧实现是四个硬编码按钮 —— 顺序写死在模板里，所以弹窗里怎么拖都不会影响这里，
         用户看到的就是「拖了没反应」。现在顺序来自 navPrefs 的 primary 分组，
         Sidebar 只是它的一个渲染器。
         「更多」按钮是 primary 里的一项（id = more），位置可变：把它上移，
         下面这些项就排到它后面去。故拆成 before / more / after 三段。 -->
    <template v-for="item in navBeforeMore" :key="item.id">
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 只有工具页这一项标 data-mcp-id：
           其余导航项远程改页面走 ui_navigate 更稳（不依赖按钮是否渲染出来） -->
      <button
        class="nav-item"
        :data-mcp-id="item.page === 'tools' ? 'open-tools' : null"
        :data-newtab-page="item.page"
        :class="{ active: store.page === item.page }"
        @click="goto(item.page)"
        :title="t(item.key)"
      >
        <Icon :name="item.icon" :size="16" />
        <span>{{ t(item.key) }}</span>
      </button>
    </template>

    <!-- ★ Beta.380：「更多」按钮（用户原话：导航栏菜单按钮后面添加"更多"按钮，
         hover 自动弹出浮层列表，把回收站移进去）。
         位置铁律：必须紧接在「局域共享」（菜单末项）的**正下方**，且要在分区列表**之前**。
         ★ Beta.381 修正：首版把它放在 <RegionNav /> 之后，被分区列表隔开了 ——
           用户复核后指出「更多按钮应当在局域共享下方」。现在它是导航区第 6 行，
           在分区之上，视觉上与四个导航项连成一组。
         ★ 判据是「上方最近的兄弟是 nav-item、下方最近的兄弟是 RegionNav」，
           由 beta380 契约的 DOM 顺序断言守住，改动顺序会直接报红。
         交互铁律：hover 只是**增强**，不能是唯一入口。触摸屏没有 hover，
         故 @click 与 @focus 都要能展开；hover 逻辑由 useHoverPopup 统一判设备能力，
         在粗指针设备上自动失效（详见该 composable 文件头）。 -->
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 「更多」按钮所在容器本身未改；本轮改的是它的两个 nav 循环改用元数据 page 字段 -->
    <div class="sb-more" ref="moreWrapRef">
      <button
        class="nav-item sb-more-btn"
        :class="{ active: moreOpen }"
        :title="t('shell.menuHoverHint')"
        :aria-label="t('common.more')"
        :aria-expanded="moreOpen"
        aria-haspopup="menu"
        @click="onMoreClick"
        @mouseenter="onMoreEnter"
        @mouseleave="onMoreLeave"
        @focus="onMoreFocus"
      >
        <!-- ★ Beta.387：图标由 three-dots 换成九点宫格（用户：「更饱满，可参考 workbuddy」）。
             more 键已随之从 gen-icons 清单移除，不留死图标。 -->
        <Icon name="grip" :size="16" />
        <span>{{ t('common.more') }}</span>
      </button>
      <NavMoreMenu
        :open="moreOpen"
        :anchor="moreAnchor"
        :anchor-el="moreWrapRef"
        @close="closeMore"
        @panel-enter="onMorePanelEnter"
        @panel-leave="onMoreLeave"
      />
    </div>

    <!-- 「更多」之后的导航项（Beta.399）：默认没有；用户把某个项拖到「更多」下方，
         它就从这里渲染 —— 这也是「跨区域移动」在侧栏一侧的落地。 -->
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 同 navBeforeMore：页名与跳转走元数据 page 字段 -->
    <template v-for="item in navAfterMore" :key="item.id">
      <button
        class="nav-item"
        :data-newtab-page="item.page"
        :class="{ active: store.page === item.page }"
        @click="goto(item.page)"
        :title="t(item.key)"
      >
        <Icon :name="item.icon" :size="16" />
        <span>{{ t(item.key) }}</span>
      </button>
    </template>

    <RegionNav />

    <div style="margin-top: auto"></div>
    <!-- ★ Beta.380：原位置的回收站 nav-item 已移入「更多」浮层（见 NavMoreMenu）。
         搬走后导航区从 6 项收到 5 项，分区列表因此多出一行高度；
         回收站依然是唯一入口（用户菜单里没有它），一次 hover 即可达。
         ★ Beta.381：为满足「更多在局域共享下方」，它已移到分区列表之上（见上文注释），
           故这里 margin-top:auto 上方只剩 RegionNav。恢复底部对齐的语义不变。
         「设置」「关于」两个 nav-item 早已收进用户菜单（见下方注释）。 -->

    <div
      class="sb-user"
      ref="userBtn"
      role="button"
      tabindex="0"
      :aria-label="t('shell.userMenuLabel')"
      :aria-expanded="userMenuOpen"
      :title="t('shell.switchUser', { name: store.user.name, id: store.user.id })"
      @click="toggleUserMenu"
      @keydown.enter.prevent.stop="toggleUserMenu"
      @keydown.space.prevent.stop="toggleUserMenu"
    >
      <span class="avatar">{{ (store.user.name || '?').slice(0, 1) }}</span>
      <div class="info">
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · AI 测试账户徽标：登录后一眼确认「当前在沙盒里」，防把 AI 产出误当成真人库 -->
        <b>{{ store.user.name }}<em v-if="store.user.kind === 'ai-test'" class="badge-ai">{{ t('settings.aiTestBadge') }}</em></b>
        <i>{{ store.user.id }}</i>
      </div>
    </div>

    <UserMenu :open="userMenuOpen" :anchor="userAnchor" @action="onUserAction" @close="closeUserMenu" />
  </aside>
</template>

<script setup>
import { computed, ref } from 'vue';
import { store, goto, logout, toast } from '../store';
import { useHoverPopup } from '../composables/useHoverPopup';
import { t } from '../i18n';
import Icon from './Icon.vue';
import NavToolbar from './NavToolbar.vue';
import NavMoreMenu from './NavMoreMenu.vue';
import RegionNav from './RegionNav.vue';
import UserMenu from './UserMenu.vue';
import { KEY_NAV_LAYOUT, MORE_ID, loadNavLayout } from '../store/modules/navPrefs';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 元数据改读 navMeta 单一来源 */
import { navMetaOf } from '../store/modules/navMeta';

/* ── 导航项元数据 ──
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 本地 NAV_META 已删，改由 navMeta 单一来源提供。
 *   侧栏 / 「更多」浮层 / 自定义导航弹窗曾各持一份，缺项时各自静默丢弃（本轮用户报的「拖进更多却不显示」）。 */
/* 布局来自账户 settings（navPrefs 统一清洗）。
 * ★ 这里必须读 store.settings 而不是调一次 loadNavLayout() 存进 ref ——
 *   弹窗里保存后只改 settings，若这里是一次性快照，侧栏不会跟着变，
 *   用户又会看到「拖了没反应」。 */
const navLayout = computed(() => {
  /* 显式读一下这个 key：让 computed 依赖它（loadNavLayout 内部也读，但
     依赖收集只认真正访问到的属性，这里再取一次最稳）。 */
  void (store.settings || {})[KEY_NAV_LAYOUT];
  return loadNavLayout();
});

/** 「更多」入口在 primary 里的下标（-1 = 不存在，理论上有 normalizeLayout 兜底不会发生） */
const moreIndex = computed(() => navLayout.value.primary.indexOf(MORE_ID));

/**
 * 把 id 列表变成可渲染行。
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 提取成单一函数：before / after 两段原先各写一遍同样的 map+filter。
 * 未知 id 返回 null 并被滤掉 —— 但 navMeta 的覆盖性自检在加载时就已抛错，
 * 所以这里的过滤是「防御脏数据」，不再是「静默吃掉合法项」。
 */
function rowsOf(ids) {
  return ids
    .map((id) => {
      const meta = navMetaOf(id);
      return meta && meta.page ? { id, ...meta } : null;
    })
    .filter(Boolean);
}

/** primary 中「更多」之前的项 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 用 navMetaOf 派生（含 page）；未知 id 仍滤掉，但 navMeta 的覆盖性自检已在加载时保证不会出现 */
const navBeforeMore = computed(() => {
  const i = moreIndex.value;
  return rowsOf(navLayout.value.primary.slice(0, i < 0 ? navLayout.value.primary.length : i));
});

/** primary 中「更多」之后的项（默认空，跨组拖动后才会有） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 同 navBeforeMore：统一走 rowsOf */
const navAfterMore = computed(() => {
  const i = moreIndex.value;
  return i < 0 ? [] : rowsOf(navLayout.value.primary.slice(i + 1));
});

const userBtn = ref(null);
const userMenuOpen = ref(false);
const userAnchor = ref({});

/* ── 「更多」浮层（Beta.380）──
 * 开合计时全部交给 useHoverPopup（与导出下拉同一份实现），这里只负责
 * 「锚点坐标」与「选了回收站之后去哪」。
 * 展开时机有三条独立路径，缺一不可：
 *   ① hover（桌面）—— 用户要求的行为；
 *   ② click（触摸）—— 触屏没有 hover，只靠 ① 的话回收站对触屏用户彻底不可达；
 *   ③ focus（键盘）—— Tab 到按钮即展开。
 * composable 在粗指针设备上会自己停掉 ①，故 ②③ 不会被 hover 抢走那一次 tap。 */
const moreWrapRef = ref(null);
const moreAnchor = ref({});

function snapshotMoreAnchor() {
  const el = moreWrapRef.value;
  if (!el) return;
  const r = el.getBoundingClientRect();
  moreAnchor.value = { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
}

const {
  open: moreOpen,
  openNow: openMore,
  close: closeMore,
  onEnter: onMoreEnter,
  onLeave: onMoreLeave,
  onPanelEnter: onMorePanelEnter,
  shouldIgnoreClick: moreIgnoringClick
} = useHoverPopup({
  onOpen: snapshotMoreAnchor
  /* onClose 不还焦：收起可能是「指针移开」，此时焦点本来就不在按钮上，
     强行 focus 会让用户正在看别处时焦点被抢走。键盘路径的焦点仍停在按钮上，
     容器关闭不会把焦点丢掉。 */
});

/** 点击：开/关切换（第二条路径）。打开前先取锚点，浮层才能贴住按钮上沿。
 * ★ Beta.397：改成 hover 打开的面板时，这次点击**直接无效**（用户要求，对齐 workbuddy）。
 *   必须在最前面 return —— 若先 toggle 再判，菜单已经收起，守卫形同虚设。
 *   触摸设备上 moreIgnoringClick 恒为 false，点击仍是唯一的开合方式。 */
function onMoreClick() {
  if (moreIgnoringClick()) return;
  if (moreOpen.value) closeMore();
  else {
    snapshotMoreAnchor();
    openMore();
  }
}

/** 键盘焦点到达：直接展开（不等 130ms 停留延时 —— 键盘用户是明确意图，不需要防误触）
 * ★ Beta.399：已经展开时直接 return。旧实现无条件调 openMore()，而 openNow() 内部
 *   会把 openedByPointer 重置成 false —— 于是「hover 打开 → 点一下（按钮获得焦点）」
 *   之后来源标记丢了，指针移开菜单再也不收，看起来像卡住。 */
function onMoreFocus() {
  if (moreOpen.value) return;
  snapshotMoreAnchor();
  openMore();
}

/* ★ Beta.396：删掉了 onMoreKeyDown（@keydown.down → 展开并让焦点进入菜单）。
 *   用户原话：「取消更多菜单的快捷键（就它有，搞特殊）」——
 *   全站只有这个按钮额外绑了 ↓ 键，title 里还写着「也可按 Enter 或 ↓ 键」。
 *   现在与其它导航项一致：Tab 聚焦（focus 仍会展开，等价于 hover）、
 *   Enter / 空格走 button 原生 click、Esc 由浮层自己收。
 *   菜单打开后的 ↑↓ 选项导航不受影响（那是菜单本体的键盘模型，见 NavPopupMenu）。 */

function toggleUserMenu() {
  if (userMenuOpen.value) {
    userMenuOpen.value = false;
    return;
  }
  const el = userBtn.value;
  if (!el) return;
  const r = el.getBoundingClientRect();
  userAnchor.value = {
    top: r.top,
    bottom: r.bottom,
    left: r.left,
    right: r.right,
    width: r.width,
    height: r.height
  };
  userMenuOpen.value = true;
}

function closeUserMenu() {
  userMenuOpen.value = false;
  // 菜单容器打开时持有焦点（aria-activedescendant 需要），关闭后交还给触发按钮，
  // 否则焦点落到 body，键盘用户得从头 Tab 一遍。
  userBtn.value && userBtn.value.focus();
}

function onUserAction(key) {
  userMenuOpen.value = false;
  if (key === 'message') {
    // 占位：当前没有消息中心，给明确提示而不是静默无反应。
    toast(t('shell.userMenuMessageEmpty'));
  } else if (key === 'settings') {
    goto('settings');
  } else if (key === 'about') {
    goto('about');
  } else if (key === 'logout') {
    // 复用既有登出入口（登出 = 回登录门重选，不存在「不关库原地切换」）。
    logout();
  }
}
</script>

<style scoped>
/* 「更多」按钮（Beta.380）：包一层定位锚。
 * 为什么要包：NavMoreMenu 要拿触发元素的矩形来贴边，
 * 用外层 div 的矩形（与按钮同宽同高）最稳，
 * 不必让浮层组件反查 DOM（它拿到的是一份快照，见 NavPopupMenu 的 anchor 约定）。
 * 不加任何视觉样式：按钮本体沿用 .nav-item，与其它导航项逐像素一致。
 * ★ Beta.381：按钮已从侧栏底部移到「局域共享」正下方。
 * ★ Beta.382：浮层改为**侧向**展开（贴按钮右缘），不再朝上压住分区列表；
 *   进出场动画是横向滑入/滑出，见 NavPopupMenu 的 nav-pop-in-right 等帧。 */
.sb-more {
  flex: none;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · AI 测试徽标：
   .badge-ai 单一来源在 components.css（登录门/侧栏共用），此处不重复定义 */
</style>
