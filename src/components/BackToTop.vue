<!--
  改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 独立窗口「返回顶部」按钮：
  全局搜索窗 / 软件说明窗共用同一份实现（no-duplicate-code）。两窗滚动容器不同
  （sw-main / GuideDoc 内的 gd-body），故组件只认「取滚动元素的函数」target，
  不绑定具体选择器；滚动监听、显隐阈值、回顶动画、样式一律在此单一来源。
  改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.476 · 统一为全应用唯一返回顶部实现：
  主程序 App.vue 的内联 back-top button 迁入本组件（消除重复实现，no-duplicate-code）。新增：① back-top 类
  延续 base.css 无障碍焦点样式；② z-index 走 --z-hint（原主程序值，避免被浮层盖住）；③ wire 主题覆盖内置
  （原在 App.vue scoped，独立窗不生效，现对所有窗口统一）；④ 沉浸态由 App.vue 的 target 函数返回 .editor-area
  作为滚动源（.main 在沉浸态 overflow:hidden 不滚），组件 rebind 探测自动换绑，无需改组件 API。
-->
<template>
  <Transition name="btt-fade">
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.476 · 统一返回顶部按钮：class 加 back-top 延续 base.css 无障碍焦点样式（全应用唯一实现） -->
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.478 · 图标 16→20、补 stroke 2.2，
         * 回到主程序上一版（内联 .back-top）的图标尺寸；16px 在 44px 圆里显得按钮整体偏小 -->
    <button
      v-if="visible"
      class="btn btn-icon btt-btn back-top"
      type="button"
      :aria-label="t('common.backToTop')"
      :title="t('common.backToTop')"
      @click="toTop"
    >
      <Icon name="arrow-up" :size="20" :stroke="2.2" />
    </button>
  </Transition>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import Icon from './Icon.vue';
import { t } from '../i18n';

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · target 为「取滚动元素的函数」：
 * 每次取值都重新读，兼容 v-if ready 之后才挂载的容器（gd-body/sw-main）。 */
const props = defineProps({
  target: { type: Function, required: true },
  threshold: { type: Number, default: 240 }
});

const visible = ref(false);
let bound = null;
let probe = null;

function onScroll() {
  const el = bound;
  if (el) visible.value = el.scrollTop > props.threshold;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 稳健绑定：
 * 滚动容器可能延迟挂载或整体替换（ready 切换），用轻量探测换绑，避免漏监听。 */
function rebind() {
  const el = props.target();
  if (el === bound) return;
  if (bound) bound.removeEventListener('scroll', onScroll);
  bound = el || null;
  if (bound) {
    bound.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  } else {
    visible.value = false;
  }
}

function toTop() {
  if (bound) bound.scrollTo({ top: 0, behavior: 'smooth' });
}

onMounted(() => {
  rebind();
  probe = setInterval(rebind, 300);
});
onBeforeUnmount(() => {
  if (probe) clearInterval(probe);
  if (bound) bound.removeEventListener('scroll', onScroll);
});
</script>

<style scoped>
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.476 · z-index 由固定 40 改 --z-hint：
 * 主程序原有浮层（只读气泡/告警条）在 --z-hint=1000，固定 40 会被盖住；改令牌与主程序原实现同层。
 * 独立窗口无这些浮层，改令牌无副作用。
 * 补 44×44：共享组件带 .btn-icon（基础 32×32 正方形），但 back-to-top 联网规范（skillselion/thepace.io）
 * 要求触摸目标 ≥44×44；主程序原实现也是 44×44，统一后不退化。scoped 局部覆盖全局 .btn-icon 尺寸。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.478 · 恢复上一版（主程序内联 .back-top）观感：
 *   用户「返回按钮太小了，调回上一版大小，并沿用上一版hover变色」——
 *   真因（构建产物实测）：全局 .btn.btn-icon（32×32）在 CSS 里排在组件 scoped 样式**之后**且同为 (0,2,0)，
 *   故 Beta.476 写的 44×44 从未生效、实际一直渲染 32×32；同时浅灰底 + 16px 图标让观感进一步缩小。
 *   修法：选择器提到 .btn.btn-icon.btt-btn（0,3,0），一次压住基类的 width/height/padding，不再靠加载顺序。
 *   观感同步回上一版：实心 --accent 底、--accent-text 图标、无描边、0 6px 18px 阴影，图标在 template 里回 20px。 */
.btn.btn-icon.btt-btn {
  position: fixed;
  right: 24px;
  bottom: 28px;
  width: 44px;
  height: 44px;
  padding: 0;
  z-index: var(--z-hint);
  border-radius: 50%;
  background: var(--accent);
  color: var(--accent-text);
  border: none;
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.536 · 统一阴影向浅对齐：硬编码浓投影改用共享浅阴影 token */
  box-shadow: var(--shadow);
  transition: filter 0.16s ease, transform 0.16s ease;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.478 · 上一版 hover：亮度微调 + 上移，
 * 选择器同样提权到 (0,4,0) 压住全局 .btn:hover 的 ghost 底（否则 hover 会褪成浅灰）；transform 保留位移反馈 */
.btn.btn-icon.btt-btn:hover {
  background: var(--accent);
  color: var(--accent-text);
  filter: brightness(1.06);
  transform: translateY(-2px);
}
.btt-fade-enter-active,
.btt-fade-leave-active { transition: opacity 0.18s, transform 0.18s; }
.btt-fade-enter-from,
.btt-fade-leave-to { opacity: 0; transform: translateY(6px); }
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.476 · wire 主题覆盖从 App.vue scoped 迁本组件：
 * 原覆盖只在主程序生效（独立窗缺），现内置后三个窗口一致；白底墨色描边，与主程序原观感不变。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.478 · 选择器同步提权到 (0,4,0)：
 * 覆盖块必须压过 .btn.btn-icon.btt-btn（0,3,0），否则 wire 主题下会退回实心墨圆。 */
[data-theme='wire'] .btn.btn-icon.btt-btn {
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--text);
}
</style>
