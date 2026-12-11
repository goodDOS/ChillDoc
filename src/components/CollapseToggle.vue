<template>
  <!--
    折叠开关（CloseBook.401）：全局唯一的「展开 / 收起」按钮。

    【为什么要抽成组件】
      用户原话：「分区页的各字段统计卡片折叠按钮与全局搜索筛选的折叠按钮同设计」。
      改动前两处各写一套：
        · 全局搜索筛选（.sf-c-toggle）—— 纯箭头、40×26、透明底、hover 变色、展开翻 180°；
        · 分区页字段统计（.stats-head）—— 整行可点、箭头在标题**左侧**、收起转 -90°、
          右侧还挂一句「展开 / 收起」文字，没有任何 hover 反馈。
      同一动作在同一产品里长成两种样子，用户每次都要重新认一遍。
      按「≥2 处重复必须抽单一来源」的规矩，这里收成一个组件 + 一份全局样式；
      两处只保留各自的**布局定位**（一个在网格底部居中，一个在卡片末尾居中）。

    【为什么不是 .btn .btn-icon】
      它不是工具按钮，而是「区块展开器」：无边框、无底色、hover 才显形。
      套 .btn 会把 32×32 的实心方块塞回设计里，与「去掉按钮边框」的既有要求冲突。
      但纯图标按钮的无障碍底线一样要守：aria-label 与 title 都必须有（由 props 传入，
      调用方走 t()，不在组件里硬编码文案）。
  -->
  <button
    type="button"
    class="collapse-toggle"
    :class="{ open }"
    :aria-expanded="open ? 'true' : 'false'"
    :aria-controls="controls || undefined"
    :aria-label="label"
    :title="label"
    @click="$emit('toggle')"
  >
    <Icon name="chevron-down" :size="16" :stroke="2" />
  </button>
</template>

<script setup>
/**
 * 折叠开关（受控组件，不持有状态）。
 *
 * 语义约定（与 Beta.396 的全局搜索筛选一致，两处不得再分叉）：
 *   · 收起时箭头朝下 —— 「下面还有内容，可以展开」；
 *   · 展开后旋转 180° —— 「可以收起」；
 *   · 只旋转 svg，不旋转按钮本身（否则 hover 底色块会跟着转，很怪）。
 *
 * 为什么是受控：两处调用方的状态来源不同（一个是 ref，一个在 store 之外），
 * 组件自己存一份就会与调用方不同步；只 emit('toggle') 让调用方决定。
 */
import Icon from './Icon.vue';

defineProps({
  /** 当前是否展开 */
  open: { type: Boolean, default: false },
  /** 被控制区域的 id（aria-controls 指向它；不传则不加这个属性） */
  controls: { type: String, default: '' },
  /** 无障碍文案：展开/收起二选一，调用方用 t() 求值后传入 */
  label: { type: String, required: true }
});
defineEmits(['toggle']);
</script>

<style scoped>
/* 尺寸与手感来自全局 .collapse-toggle（components.css）——
 * 这里只补「组件自身」的定位，不重复写颜色与尺寸（改一处会漏另一处）。 */
button {
  /* 单根组件默认继承父级排版；显式清掉按钮的字体上下文，
   * 避免父级 line-height 把它撑高（历史上 .btn 就因此被拉成长条）。 */
  font: inherit;
  line-height: 1;
}
</style>
