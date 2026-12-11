<template>
  <!-- 全局搜索独立窗口根组件（Beta.348 第十六节）。
       主进程以 dist/index.html#search 加载同一个入口，本组件是这扇窗口的根：
       不走 App.vue 的启动门禁 / 侧栏 / 标题栏，只挂一条自绘标题栏 + 既有 SearchPage。
       ★ 复用而非重写 ★ 检索 / 筛选 / 导出 / 分页逻辑全在 SearchPage 里，
       这里有且仅有「窗口该有的那点东西」：标题栏、外观、初始参数、跨窗口结果跳转。

       ★ Beta.358：窗口控制按钮改为复用主窗口的 WindowControls（mode=search + show-pin）。
       此前这里另写了四枚 .btn.btn-icon 按钮与本地两态 / 订阅，是「两套窗口按钮」的根源；
       通道按 mode 在 useWindowControls 里分派，组件是物理上的同一份，
       但动作走 search:* 控制本窗口，绝不误控主窗口。 -->
  <div class="sw-root">
    <header class="sw-bar titlebar titlebar-skin">
      <span class="sw-title">{{ t('search.title') }}</span>
      <div class="spacer"></div>
      <!-- 皮肤入口不在本窗口（Beta.355 澄清：跟随主窗皮肤变化，而非在此换肤）。
           跟随由 installAppearanceSync 消费 appearance:changed 广播实现。 -->
      <WindowControls mode="search" show-pin />
    </header>
    <div v-if="locked" class="sw-locked">{{ t('shell.dbUnavailable') }}</div>
    <main v-else ref="mainRef" class="sw-main">
      <!-- ready 之前不挂 SearchPage：它的 onMounted 会读 store.params 决定要不要自动检索，
           数据没到位就渲染会读到一个空参数、白跑一次。key 变化让新一轮参数重新走 onMounted。 -->
      <SearchPage v-if="ready" :key="pageKey" />
    </main>
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 独立窗口返回顶部：滚动容器是本窗 .sw-main -->
    <BackToTop v-if="ready && !locked" :target="scrollTarget" />
  </div>
  <!-- 主窗框架两件套（与 App.vue 同构）：
       AppTooltip 自绘 tips 层；ToastHost toast 宿主。二者是全局浮层，不参与布局。 -->
  <AppTooltip />
  <ToastHost />
</template>

<script setup>
import { ref, onMounted } from 'vue';
import SearchPage from './SearchPage.vue';
import WindowControls from '../components/WindowControls.vue';
import BackToTop from '../components/BackToTop.vue';
import AppTooltip from '../components/AppTooltip.vue';
import ToastHost from '../components/ToastHost.vue';
import { t, applyLang, LANG_KEYS } from '../i18n';
import { A } from '../api';
import { store, loadSearchHistory } from '../store';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 搜索窗引入 applyColorBlind（独立窗口首帧按设备级色盲偏好落地） */
import { applyTheme, applyGlassMode, applyColorBlind, THEME_KEYS } from '../store/modules/theme';
import { installAppearanceSync } from '../composables/useAppearanceSync';

const ready = ref(false);
const locked = ref(false);
const pageKey = ref(0);

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 返回顶部 target：本窗 .sw-main（每次现取，兼容 ready/locked 切换） */
const mainRef = ref(null);
const scrollTarget = () => mainRef.value || null;

/** 落地一份外观快照：与启动流程同一套裸 apply*，不写库、不触发广播。 */
function applyAppearance(d) {
  store.theme = THEME_KEYS.includes(d.theme) ? d.theme : 'light';
  applyTheme();
  store.glassMode = d.glassMode === 'on' || d.glassMode === true;
  applyGlassMode();
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 搜索窗读设备级色盲模式并落地（与 search:data 载荷同口径） */
  store.colorBlind = d.colorBlind === 'on' || d.colorBlind === true;
  applyColorBlind();
  applyLang(LANG_KEYS.includes(d.lang) ? d.lang : 'zh-CN');
}

onMounted(async () => {
  // 任一窗口换肤 / 切毛玻璃 / 切语言，本窗口实时跟随。
  installAppearanceSync();
  let d = {};
  try {
    d = (await A.searchWindowData()) || {};
  } catch (e) {
    /* 取数失败也要把窗口渲染出来（上面四通道都是 noLockGuard） */
  }
  locked.value = !!d.locked;
  applyAppearance(d);
  // 独立窗口的 store 是全新实例，user 为空会让 loadSearchHistory 直接 return
  // （搜索历史按账户隔离）。把主进程带回的当前账户补上，历史词才真正可用。
  store.user = d.user || null;
  // ★ 初始参数必须在 ready 之前写入 ★ SearchPage.onMounted 靠它自动检索。
  store.params = { ...(d.params || {}) };
  await loadSearchHistory();
  ready.value = true;
  // 侧栏再次带关键词打开搜索、或主进程推来新参数：更新参数并重挂载 SearchPage，
  // 使 SearchFilters 的 :initial 回填真正生效（同一个实例不会重新读 initial）。
  if (A.onSearchParams) {
    A.onSearchParams(p => {
      store.params = { ...(p || {}) };
      pageKey.value++;
    });
  }
  // 置顶 / 最大化两态回推已上移到 useWindowControls（mode=search 分支统一订阅），
  // 本窗口不再各写一份本地态与订阅；按钮只发动作、真实态由主进程回推。
});
</script>

<style scoped>
.sw-root {
  /* ★ Beta.368：移除私有 --sw-gap 与 .sw-bar 右内距 ★
     主窗 .titlebar-skin 只有 padding-left:12px、右侧零内距，窗口控制按钮右缘
     直接贴窗口右缘。搜索窗此前多一层 padding-right:8px，把关闭按钮整体左推 8px
     （像素实测：搜索窗最右图标距右缘 24px，主窗 16px，差值正好 8px）。
     窗口控件贴边是系统级规范，两扇窗口必须同源，不再各自留白。
     Beta.358 起内容区间距已统一到主窗 .main 的 padding 与 --card-gap，此处不再有私有刻度。 */
  height: 100vh;
  display: flex;
  flex-direction: column;
  /* 不写实色底：与主窗根 .app-shell 同构，底由 body 提供，玻璃光晕层可透出。 */
  color: var(--text);
}
.sw-bar {
  flex: 0 0 auto;
  /* 只声明 flex 收缩约束：高度 / drag 区 / 下边线 / 内距全部继承 .titlebar-skin，
     不覆盖右内距 —— 关闭按钮与主窗同样贴边。 */
}
.sw-title {
  font-size: 13px;
  font-weight: var(--fw-semibold);
}
.spacer {
  flex: 1;
}
.sw-main {
  /* 与主窗口 .main 同源：padding:20px 24px 40px + --card-gap:16px。
     卡片间距 / 结果分区 / 历史词间距共用这一个刻度，不再另写一套。 */
  --card-gap: 16px;
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  padding: 20px 24px 40px;
}
.sw-locked {
  flex: 1 1 auto;
  display: grid;
  place-items: center;
  color: var(--text-3);
  font-size: var(--fs-sm);
  line-height: 1.7;
  padding: 24px;
  text-align: center;
}
</style>
