<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.416 · elevated 时给遮罩加 modal-elevated 类，目标浮窗抬高一档盖住入口弹窗 -->
  <Mask ref="maskRef" :mask-class="elevated ? 'modal-mask modal-elevated' : 'modal-mask'" @close="$emit('close')">
    <template #default="{ requestClose }">
      <!--
        ★ 弹窗内部所有关闭入口都必须调 requestClose，而不是直接 $emit('close') ★
        直接 emit 会跳过退场动画（遮罩瞬间消失）；requestClose 先播完再 emit。
        双击遮罩空白处才关闭（Beta.350，见 Mask.vue），单击仍不关；这里不重复绑。
      -->
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 所有弹窗默认 role=dialog + aria-modal：
           可访问性树里「这是一个模态层」对读屏与 AI 都是结构性事实，不该靠视觉遮罩去猜。
           破坏性确认由调用方传 role=alertdialog 覆盖。 -->
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 标签起始行与追溯相邻：台账按行定位，注释不能塞进属性之间 -->
      <div class="modal" :class="{ 'modal-danger': danger }"
        :role="role"
        aria-modal="true"
        :aria-label="ariaLabel || title || undefined"
        :style="maxWidth ? { maxWidth } : null"
      >
        <div v-if="title" class="modal-head">
          <span v-if="icon" class="modal-icon" :class="{ danger }">
            <Icon :name="icon" :size="16" />
          </span>
          <h3 class="title">{{ title }}</h3>
          <button
            v-if="closable"
            class="modal-close"
            type="button"
            @click="requestClose"
            :aria-label="t('ui.modalClose')"
          >
            <Icon name="x" :size="16" />
          </button>
        </div>
        <div class="modal-body">
          <!-- 内容也拿得到 requestClose：需要主动关窗的主操作按钮（如导入完成）复用它，
               否则直接 emit('close') 会跳过退场动画。
               ★ Beta.348：footer 的取消/关闭按钮已删，右上 × 是唯一明确关闭入口
                 （Beta.350 起双击遮罩空白亦可关）。 -->
          <slot :requestClose="requestClose" />
        </div>
        <!-- ★ Beta.352：foot 具名插槽 ★ 渲染在 .modal-body 之后、固定不滚。
             解决「长表单弹窗主按钮跟内容一起被 overflow 裁掉/滚走」：
             重置操作码这类多段表单，footer 必须常驻可见。
             无 foot 的存量弹窗不传该插槽，渲染零变化。 -->
        <div v-if="$slots.foot" class="modal-foot-fixed">
          <slot name="foot" :requestClose="requestClose" />
        </div>
      </div>
    </template>
  </Mask>
</template>

<script setup>
import { ref } from 'vue';
import Icon from './Icon.vue';
import Mask from './Mask.vue';
import { t } from '../i18n';

defineProps({
  title: { type: String, default: '' },
  icon: { type: String, default: '' },
  closable: { type: Boolean, default: true },
  danger: { type: Boolean, default: false },
  maxWidth: { type: String, default: '460px' },
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · role/ariaLabel：弹窗语义单一来源，默认 dialog，破坏性确认可覆盖为 alertdialog */
  role: { type: String, default: 'dialog' },
  ariaLabel: { type: String, default: '' },
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.416 · 新增 elevated：目标浮窗（从别的弹窗内打开的表单）抬到 --z-modal-top，保证盖在入口弹窗之上 */
  elevated: { type: Boolean, default: false }
});
defineEmits(['close']);

/* ★ 把 requestClose 透出给宿主 ★
 * 插槽里的按钮能拿到 requestClose（播退场动画再关），但宿主的**异步成功路径**
 * （如 OpCodeGate 验证通过）在 script 里，够不到插槽作用域。没有这个 expose，
 * 宿主只能直接改 state.open —— 那会瞬间卸载 Modal、跳过退场动画。
 * 与 Beta.299 的退场时序范式配套。 */
const maskRef = ref(null);
function requestClose() {
  maskRef.value && maskRef.value.requestClose();
}
defineExpose({ requestClose });
</script>
