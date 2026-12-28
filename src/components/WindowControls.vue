<template>
  <div class="window-controls">
    <button
      v-if="showPin"
      class="win-btn"
      :class="{ 'pin-on': pinned }"
      :aria-label="t(pinned ? pinLabels.off : pinLabels.on)"
      :title="t(pinned ? pinLabels.off : pinLabels.on)"
      @click="togglePin"
    >
      <Icon :name="pinned ? 'pin-off' : 'pin'" :size="16" />
    </button>
    <button class="win-btn" :aria-label="t(labels.min)" :title="t(labels.min)" @click="minimize">
      <Icon name="minus" :size="16" />
    </button>
    <button
      class="win-btn"
      :class="{ 'max-on': maximized }"
      :aria-label="t(maximized ? labels.restore : labels.max)"
      :title="t(maximized ? labels.restore : labels.max)"
      @click="toggleMax"
    >
      <Icon :name="maximized ? 'win-restore' : 'win-maximize'" :size="16" />
    </button>
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · 关闭点击：优先调用 closeFn（工具窗未保存守卫入口），无则回退通道 close -->
    <button class="win-btn close" :aria-label="t(labels.close)" :title="t(labels.close)" @click="onCloseClick">
      <Icon name="x" :size="16" />
    </button>
  </div>
</template>

<script setup>
/**
 * 窗口控制按钮：主界面 / 门禁页 / 全局搜索窗三处物理复用的**同一份**组件。
 *
 * Beta.358：由「主窗口专用」升格为可配置组件 —— 通道按 mode 注入
 * （主窗 win:* / 搜索窗 search:* / 说明窗 guide:*，分派落在 useWindowControls.js），
 * 组件内零底层窗口 API 硬编码，避免搜索窗 / 说明窗按钮误控主窗口。
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · mode 增列 guide（说明窗），
 * 组件本体零改动 —— 分派层扩展即可复用同一份按钮代码。
 *
 * 图标一律走 <Icon> 库图标（AGENTS.md §4.5：禁止在 .vue 内联 svg）；
 * 四枚纯图标按钮每枚都带 :aria-label + :title 双可读线索（ui-theme-rules §8）。
 *
 * ★ Beta.360：最大化 / 还原改用 win-maximize（单方框 □）/ win-restore（双方框 ❐），
 *   不再复用图片查看器「查看原图」的全屏符号 maximize / minimize-2 —— 角箭头表达的是
 *   「全屏 / 缩放」，不是窗口控制语义。两键定义在 scripts/gen-icons.mjs 的 ICONS 表。
 */
import { t } from '../i18n';
import Icon from './Icon.vue';
import { useWindowControls } from '../composables/useWindowControls';

const props = defineProps({
  mode: { type: String, default: 'main' },
  showPin: { type: Boolean, default: false },
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · 可选关闭处理器：工具窗用它先过未保存守卫再关，其它窗不传仍走通道 close */
  closeFn: { type: Function, default: null }
});

const { pinned, maximized, labels, pinLabels, minimize, close, toggleMax, togglePin } = useWindowControls(props.mode);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · 关闭按钮统一入口：closeFn 优先（工具窗守卫），否则走通道默认关闭 */
function onCloseClick() {
  if (props.closeFn) return props.closeFn();
  return close();
}
</script>

<style scoped>
/* 与标题栏 .titlebar-skin 一致：flex + gap:8px，保证按钮间距统一；
   容器统一 no-drag，使其在任意 drag 父级（主窗 / 门禁页 / 搜索窗顶栏）中均能点击。 */
.window-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  -webkit-app-region: no-drag;
}
/* 按钮本体沿用 base.css 全局 .win-btn（44×44、无边框、hover/close:hover），
   不在此重复定义，避免与全局类 specificity 冲突导致渲染差异。 */
/* 置顶 / 最大化两态强调：按钮点亮 accent，当前窗口状态一眼可见（同类状态同款配色）。 */
.win-btn.pin-on,
.win-btn.max-on {
  color: var(--accent);
}
</style>
