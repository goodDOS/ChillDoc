<template>
  <!-- ★ Beta.353：toast 宿主自 App.vue 抽成组件 ★
       原先 toast-wrap 内联在 App.vue，全局搜索窗（独立渲染实例）挂不到它 ——
       用户在搜索窗切皮肤，「已切换到 X」的 toast 只写进 store、永远没人渲染。
       抽成组件后主窗 / 搜索窗各挂一个，样式与层级语义（--z-toast 档）单一来源。
       ★ Teleport 到 body 的理由与 AppTooltip 相同 ★
       毛玻璃模式 html[data-glass='on'] #app{z-index:1} 会把挂在 #app 内的
       .toast-wrap 关在 z=1 门里，被 Teleport 到 body 的 UserMenu(z=5000) 盖住
       （Beta.349 举一反三的原始结论，随组件迁移保留）。 -->
  <Teleport to="body">
    <div class="toast-wrap" v-if="store.toast">
      <div class="toast" :class="store.toast.type">{{ store.toast.msg }}</div>
    </div>
  </Teleport>
</template>

<script setup>
import { store } from '../store';
</script>
