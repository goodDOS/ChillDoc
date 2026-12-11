<template>
  <Modal
    v-if="state.open"
    :title="state.title"
    :icon="state.danger ? 'warn' : 'info'"
    :danger="!!state.danger"
    max-width="420px"
    @close="onClosed"
  >
    <template #default="{ requestClose }">
      <div class="cm-body">{{ state.message }}</div>
      <div class="modal-foot">
        <!-- ★ 退场时序：按钮只调 requestClose 启动退场动画，动画播完后 Modal 的
             @close 才兑现 Promise 并关闭 open。不能在按钮里直接 resolveConfirm——
             那样 open=false 会瞬间卸载 Modal，退场动画被跳过（Beta.299 修复）。
             本次点击的结果（确定）先存进局部 ref，close 时读取。
             ★ Beta.348：弹窗只保留右上角 × 作为否定入口（footer 的「取消」已移除），
               故 × 必须恒为 false —— result 在每次打开时归零，见 script 的 watch。 -->
        <button
          class="btn"
          :class="state.danger ? 'btn-danger' : 'btn-primary'"
          @click="
            result = true;
            requestClose();
          "
        >
          {{ t('ui.confirmOk') }}
        </button>
      </div>
    </template>
  </Modal>
</template>

<script setup>
import { ref, watch } from 'vue';
import { useConfirmState, resolveConfirm } from '../composables/useConfirm';
import { t } from '../i18n';
import Modal from './Modal.vue';

const state = useConfirmState();
// 本次点击的结果：确定=true / 否定=false。× 关闭时保持 false。
const result = ref(false);

/* ★ Beta.348：本组件常驻挂载（App.vue 挂一次），result 不会随弹窗开关重建。
 * 删掉 footer 的「取消」后，右上角 × 成了唯一否定入口 —— 若上一次点过「确定」
 * （result 被置 true），下一次弹窗打开时 × 会错误地兑现 true。
 * 故每次 open 转 true 都把结果归零：× 恒为否定，与本次是否点过主按钮无关。 */
watch(
  () => state.open,
  open => {
    if (open) result.value = false;
  }
);

/** 退场动画播完后由 Modal 触发：兑现 Promise 并关闭弹窗 */
function onClosed() {
  resolveConfirm(result.value);
  state.open = false;
  result.value = false;
}
</script>

<style scoped>
.cm-body {
  font-size: var(--fs-base);
  color: var(--text-2);
  line-height: 1.7;
  white-space: pre-wrap;
}
</style>
