<template>
  <!-- 软件说明独立窗口根组件（Beta.465）。
       主进程以 dist/index.html#guide 加载同一个入口，本组件是这扇窗口的根：
       套用全局搜索窗框架 —— 自绘标题栏 + WindowControls(mode=guide) + 外观同步 +
       AppTooltip/ToastHost 两件套，只是内容换成 Markdown 风格说明书。
       独立成窗便于用户放在旁边，一边看说明一边操作主程序。 -->
  <div class="gw-root">
    <header class="gw-bar titlebar titlebar-skin">
      <Icon name="file-text" :size="16" />
      <span class="gw-title">{{ t('about.guideTitle') }}</span>
      <div class="spacer"></div>
      <WindowControls mode="guide" show-pin />
    </header>
    <div v-if="locked" class="gw-locked">{{ t('shell.dbUnavailable') }}</div>
    <main v-else class="gw-main">
      <GuideDoc v-if="ready" ref="docRef" :blocks="blocks" />
    </main>
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 独立窗口返回顶部：滚动容器是 GuideDoc 内的 gd-body，经其暴露的 scrollEl 取用 -->
    <BackToTop v-if="ready" :target="scrollTarget" />
  </div>
  <!-- 主窗框架两件套（与 SearchWindow.vue 同构）：全局浮层，不参与布局。 -->
  <AppTooltip />
  <ToastHost />
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import WindowControls from '../components/WindowControls.vue';
import GuideDoc from '../components/guide/GuideDoc.vue';
import BackToTop from '../components/BackToTop.vue';
import Icon from '../components/Icon.vue';
import AppTooltip from '../components/AppTooltip.vue';
import ToastHost from '../components/ToastHost.vue';
import { t, applyLang, LANG_KEYS } from '../i18n';
import { A } from '../api';
import { store } from '../store';
import { applyTheme, applyGlassMode, applyColorBlind, THEME_KEYS } from '../store/modules/theme';
import { installAppearanceSync } from '../composables/useAppearanceSync';
import { buildGuideDoc } from './guide-doc';

const ready = ref(false);
const locked = ref(false);
const logDir = ref('…');

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 返回顶部 target：从 GuideDoc 暴露的 scrollEl 取 gd-body（每次现取，兼容 ready 延迟挂载） */
const docRef = ref(null);
const scrollTarget = () => (docRef.value && docRef.value.scrollEl) || null;

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 块树 computed：t() 读当前语言，切语言自动重算 */
const blocks = computed(() => buildGuideDoc(logDir.value));

/** 落地一份外观快照：与启动流程同一套裸 apply*，不写库、不触发广播。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 说明窗外观落地：与搜索窗同构的裸 apply* 快照 */
function applyAppearance(d) {
  store.theme = THEME_KEYS.includes(d.theme) ? d.theme : 'light';
  applyTheme();
  store.glassMode = d.glassMode === 'on' || d.glassMode === true;
  applyGlassMode();
  store.colorBlind = d.colorBlind === 'on' || d.colorBlind === true;
  applyColorBlind();
  applyLang(LANG_KEYS.includes(d.lang) ? d.lang : 'zh-CN');
}

onMounted(async () => {
  // 任一窗口换肤 / 切毛玻璃 / 切语言，本窗口实时跟随。
  installAppearanceSync();
  let d = {};
  try {
    d = (await A.guideWindowData()) || {};
  } catch (e) {
    /* 取数失败也要把窗口渲染出来（guide:* 都是 noLockGuard） */
  }
  locked.value = !!d.locked;
  applyAppearance(d);
  // 日志目录：取不到保持 '…'，不阻塞说明窗渲染。
  try {
    if (!store.settings) store.settings = await A.settingsAll();
    if (store.settings && store.settings.logDir) logDir.value = store.settings.logDir;
  } catch (e) {
    /* 静默降级 */
  }
  ready.value = true;
  // 置顶 / 最大化两态回推已上移到 useWindowControls（mode=guide 分支统一订阅）。
});
</script>

<style scoped>
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.469 · 禁用玻璃模式背景（用户：「应与全局搜索一致禁用玻璃模式背景」）：说明窗是阅读用途，铺 --surface 实底 + 抬到 body::after 玻璃流光层之上（z-index:1），内容区不再透出蓝绿渐变；与搜索窗「实底卡片盖住流光」观感一致。不动 applyAppearance/installAppearanceSync 的 glass 跟随契约（换肤/切语言仍实时跟随），只锁死背景材质。 */
.gw-root {
  height: 100vh;
  display: flex;
  flex-direction: column;
  position: relative;
  z-index: 1;
  background: var(--surface);
  color: var(--text);
}
.gw-bar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
}
.gw-title {
  font-size: 13px;
  font-weight: var(--fw-semibold);
}
.spacer {
  flex: 1;
}
.gw-main {
  flex: 1 1 auto;
  min-height: 0;
  padding: 18px 24px 24px;
  overflow: hidden;
}
.gw-locked {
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
