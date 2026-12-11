<template>
  <div class="tray-menu" ref="rootRef">
    <div class="tm-head">
      <span class="tm-head-name">{{ BRAND_FULL }}</span>
      <span class="tm-head-ver">v{{ ver }}</span>
    </div>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素补 AI 可读语义（role/tabindex/键盘/名称） -->
    <div class="tm-item" @click="act('open')" v-agent-click :aria-label="t('tray.open')">
      <Icon name="home" :size="15" class="tm-ic" />
      <span class="tm-label">{{ t('tray.open') }}</span>
    </div>

    <template v-if="!locked">
      <div class="tm-sep" />
      <div class="tm-group-label">{{ t('tray.recent') }}</div>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素补 AI 可读语义（role/tabindex/键盘/名称） -->
      <div v-for="r in recent" :key="r.id" class="tm-item tm-recent" @click="act('openPost', r.id)" v-agent-click :aria-label="r.title">
        <span class="tm-label tm-r-title">{{ r.title }}</span>
        <span class="tm-r-time">{{ relTime(r.at) }}</span>
      </div>
      <div v-if="!recent.length" class="tm-empty">{{ t('tray.recentEmpty') }}</div>
    </template>
    <div v-else class="tm-locked">{{ t('tray.lockedHint') }}</div>

    <div class="tm-sep" />
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素补 AI 可读语义（role/tabindex/键盘/名称） -->
    <div class="tm-item" @click="act('newPost')" v-agent-click :aria-label="t('tray.newDoc')">
      <Icon name="plus" :size="15" class="tm-ic" />
      <span class="tm-label">{{ t('tray.newDoc') }}</span>
    </div>

    <div class="tm-sep" />
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素补 AI 可读语义（role/tabindex/键盘/名称） -->
    <div class="tm-item tm-quit" @click="act('quit')" v-agent-click :aria-label="t('tray.quit')">
      <Icon name="x" :size="15" class="tm-ic" />
      <span class="tm-label">{{ t('tray.quit') }}</span>
    </div>
  </div>
</template>

<script setup>
/**
 * 托盘自绘菜单（渲染层）。
 *
 * 运行模式：主进程以 dist/index.html#tray 加载本入口（见 src/main.js），
 * 本组件是整个弹窗的根 —— 不走 App.vue 的启动/门禁流程，挂载后直接
 * 向主进程要一份托盘数据（主题/语言/最近浏览），菜单即可交互。
 *
 * 皮肤：与主界面同一份 CSS、同一套 data-theme，主题切换后重新打开托盘
 * 弹窗即变（弹窗每次打开都是新窗口，见 electron/window.js showTrayPopup）。
 */
import { ref, onMounted, nextTick } from 'vue';
import Icon from '../components/Icon.vue';
import { t, applyLang, BRAND_FULL } from '../i18n';
import { A } from '../api';
import { store } from '../store/modules/state';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 托盘引入 applyColorBlind（独立窗口首帧按设备级色盲偏好落地） */
import { applyTheme, applyGlassMode, applyColorBlind, THEME_KEYS } from '../store/modules/theme';
import { installAppearanceSync } from '../composables/useAppearanceSync';
import { compactDateTime } from '../utils/timefmt';

const rootRef = ref(null);
const locked = ref(false);
const recent = ref([]);
const ver = ref('');

/* 相对时间：托盘空间局促，只给「多久以前」量级，不给绝对时间戳 */
function relTime(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const diff = Date.now() - d.getTime();
  if (diff < 60 * 1000) return t('tray.justNow');
  if (diff < 3600 * 1000) return t('tray.minAgo', { n: Math.floor(diff / 60000) });
  if (diff < 86400 * 1000) return t('tray.hourAgo', { n: Math.floor(diff / 3600000) });
  const now = new Date();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(d, yesterday)) return t('tray.yesterday');
  // 更早的走紧凑日期时间（M-DD HH:mm）——格式化统一收口在 utils/timefmt
  return compactDateTime(d);
}

function act(type, id) {
  const p = { type };
  if (id != null) p.id = id;
  try {
    A.trayAction(p);
  } catch (e) {
    /* 弹窗随后由主进程收起 */
  }
}

/* 回报真实内容高度 → 主进程据此校正弹窗尺寸与位置（electron/window.js resizeTrayPopup）。
 * ★ Beta.387：向上取整，且同时取 scrollHeight 与 getBoundingClientRect().height 的较大值。
 *   scrollHeight 只给整数，而内容实际高度常带小数：
 *     行高 1.6 × 13px = 20.8px、× 14px = 22.4px，每行都差零点几像素；
 *   主进程 setBounds 又只收整数。两次取整一叠加，窗口就比内容矮不到 1px，
 *   body 便判定「溢出」并画出那条多余的滚动条。
 *   向上取整保证窗口「不小于内容」，与 base.css 的 overflow:hidden 构成双保险
 *   （前者让窗口严丝合缝，后者让任何量测偏差都不至于画出滚动条）。 */
function measureAndReport() {
  const el = rootRef.value;
  if (!el) return;
  try {
    const rectH = el.getBoundingClientRect ? el.getBoundingClientRect().height : 0;
    const h = Math.ceil(Math.max(rectH || 0, el.scrollHeight || 0));
    if (h) A.trayResize({ height: h });
  } catch (e) {
    /* 尺寸校正失败不影响使用：主进程按预估高度定位 */
  }
}

onMounted(async () => {
  // 托盘弹窗虽是一次性窗口，但打开期间用户可能在主窗换肤 / 切语言，实时跟随。
  installAppearanceSync();
  let d = {};
  try {
    d = (await A.trayData()) || {};
  } catch (e) {
    /* 取数失败也渲染基础菜单 */
  }
  locked.value = !!d.locked;
  recent.value = Array.isArray(d.recent) ? d.recent : [];
  // 主题/语言：无效值回退默认（THEME_KEYS 校验与 theme.js setTheme 同源）
  store.theme = THEME_KEYS.includes(d.theme) ? d.theme : 'light';
  applyTheme();
  /* Beta.340：毛玻璃是设备级偏好，托盘与主界面读同一个值。
   * Beta.344：托盘是独立窗口、窗后是桌面（backdrop-filter 模糊不到桌面），
   * 且玻璃只给「覆盖内容的浮层」，所以托盘两种模式共用同一份主题渐变，
   * 这里只需把 data-glass 落地，不需要任何托盘专属的材质分支。 */
  store.glassMode = d.glassMode === 'on';
  applyGlassMode();
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 托盘读设备级色盲模式并落地（与主界面同一份 tray:data 载荷） */
  store.colorBlind = d.colorBlind === 'on';
  applyColorBlind();
  applyLang(d.lang || 'zh-CN');
  await nextTick();
  /* 【滚动条的直接成因，比 Math.ceil 那层更前置】
     行高 1.6 配 12px / 13px / 14px 正文时，每行高度都带小数
     （19.2px / 20.8px / 22.4px），窗口高度又被系统取整，于是内容总比窗口高出零点几像素。
     这里显式量真实高度：-webkit-line-box-contain 让 getBoundingClientRect 含小数，
     与 scrollHeight 的整数读数分别上报，取两者较大值再向上取整。
     真正兜底的是 base.css 的 overflow:hidden（窗口量不到就永远不出条），
     这一层只是让窗口本身也严丝合缝。 */
  measureAndReport();
  ver.value = d.ver || '';
});
</script>

<style scoped>
/* 托盘弹窗根：不走 .app-shell，样式全部本地声明。
 * 外观对齐 Dropdown 的 popup（同套主题变量），方角无圆角 ——
 * 弹窗是系统级浮层，圆角会在窗口四角露出 backgroundColor，与 surface 底色
 * 在部分主题下不一致，索性全方角（原生托盘菜单亦然）。 */
.tray-menu {
  /* ★ Beta.341 起：托盘是「克制渐变面板」；Beta.344 起毛玻璃模式也沿用这一份 ★
   * 托盘是独立窗口、窗后是桌面，Electron 在不透明窗口上模糊不到桌面，
   * 所以「磨砂」只能靠渐变 + 光影表达，不能靠 backdrop-filter。
   * Beta.344 起玻璃只给「覆盖内容的浮层」，托盘窗后没有应用内容，
   * themes.css 不再给它任何 glass 覆盖规则 —— 开/关毛玻璃时托盘观感完全一致，
   * 一处样式同时服务两种模式，不存在「某个令牌忘了跟主题」。 */
  background: linear-gradient(155deg, var(--surface) 0%, var(--surface-2) 100%);
  color: var(--text);
  border: 1px solid var(--border-strong);
  box-sizing: border-box;
  font-size: var(--fs-base);
  padding: 6px;
  user-select: none;
  overflow: hidden;
}
.tm-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px 8px;
}
.tm-head-name {
  font-weight: var(--fw-semibold);
  font-size: 13px;
}
.tm-head-ver {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-3);
}
.tm-sep {
  height: 1px;
  margin: 5px 8px;
  background: var(--border);
}
.tm-group-label {
  padding: 4px 10px 2px;
  font-size: var(--fs-xs);
  color: var(--text-3);
}
.tm-item {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  min-width: 0;
}
.tm-item:hover {
  /* Beta.344：毛玻璃模式不再覆盖托盘（见 .tray-menu 注释），这条 hover 两种模式共用。
   * 取 --surface-2 而非 --accent-weak：托盘整块面板本身就是渐变光晕，
   * 菜单项再用 accent 弱色会连成一片，分不清哪一行被指到。 */
  background: var(--surface-2);
}
.tm-ic {
  color: var(--text-2);
  flex: none;
}
.tm-item:hover .tm-ic {
  color: var(--accent);
}
.tm-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tm-recent .tm-r-title {
  font-size: 13px;
}
.tm-r-time {
  flex: none;
  font-size: 11px;
  color: var(--text-3);
  font-family: var(--font-mono);
}
.tm-empty {
  padding: 6px 10px 8px;
  font-size: 12px;
  color: var(--text-3);
}
.tm-locked {
  padding: 6px 10px 8px;
  font-size: 12px;
  color: var(--text-3);
  line-height: 1.6;
}
.tm-quit:hover {
  background: var(--danger-weak, var(--accent-weak));
}
.tm-quit:hover .tm-ic {
  color: var(--danger, var(--accent));
}
</style>
