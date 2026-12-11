<template>
  <!-- ★ Beta.349：Teleport 到 body，脱离 #app 的永久层叠上下文 ★
       毛玻璃模式 html[data-glass='on'] #app{z-index:1} 会把挂在 #app 内的
       .app-tip(z=6000) 关在 z=1 门里；UserMenu Teleport 到 body 是 z=5000，
       于是菜单盖住 tips。移到 body 后两者回到同一根层叠上下文，
       --z-toast(6000) > --z-dropdown(5000) 才真正生效。样式在 base.css 全局，
       Teleport 后不会丢；useTooltip 靠 getElementById('app-tip') 定位，同样不受影响。 -->
  <Teleport to="body">
    <Transition name="app-tip">
      <div
        v-if="visible && text"
        id="app-tip"
        class="app-tip"
        :class="`at-${pos.placement}`"
        role="tooltip"
        :style="{ left: pos.left + 'px', top: pos.top + 'px' }"
      >
        {{ text }}
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
/**
 * 提示层的展示部分（Beta.324，#437）。
 *
 * 逻辑全在 src/composables/useTooltip.js：那里负责「谁该弹、弹什么、弹在哪」，
 * 这里只负责「长什么样」。分开是为了让定位/延时这类易错逻辑可以单测，
 * 不必渲染整棵组件树。
 *
 * 为什么挂在 App.vue 根上、又 Teleport 到 body：
 *   ① 142 处提示如果各建一个 div，DOM 节点数白涨，且 z-index 会互相打架；
 *   ② 提示层要盖在所有弹窗之上（含 Modal 的 mask），只有根级、且 z-index
 *      高于弹窗层才能做到 —— 写在各弹窗内部永远盖不住别的弹窗。
 *   ③ ★ Beta.349 容器层级根因 ★ 毛玻璃模式下
 *      html[data-glass='on'] #app{position:relative;z-index:1} 创建永久层叠上下文，
 *      把 #app 内的 .app-tip(z=6000) 关在 z=1 门里；UserMenu Teleport 到 body
 *      后是 z=5000，于是 5000 > 1，用户菜单盖住 tips。这与 z-index 数值无关，
 *      调数值永远修不好。Teleport 到 body 才让全局刻度真正生效。
 *      #app 的 z-index:1 必须保留（它要压住流光层）。
 */
import { onMounted, onBeforeUnmount } from 'vue';
import { useTooltip } from '../composables/useTooltip';

const { visible, text, pos, bind, unbind } = useTooltip();

onMounted(bind);
onBeforeUnmount(unbind);
</script>
