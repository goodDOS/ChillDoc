<template>
  <Modal ref="modalRef" :title="title" icon="lock" max-width="420px" @close="close">
    <template #default>
      <div class="modal-body">
        <label class="field-label" id="a11y-SecurityModal-6">{{ t('settings.secCurrentPass') }}<span class="req">*</span></label>
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
        <input
          class="input"
          v-model="secForm.pass"
          type="password"
          maxlength="128"
          :placeholder="t('settings.secVerifyCurrent')"
          @keyup.enter="submit"
        aria-labelledby="a11y-SecurityModal-6" />
        <p class="dim warn">
          {{ props.mode === 'enable' ? t('settings.secEnableWarn') : t('settings.secDisableWarn') }}
        </p>
      </div>
      <p class="err" v-if="secError">{{ secError }}</p>
      <div class="modal-foot">
        <button class="btn btn-primary" :disabled="secBusy" @click="submit">
          {{ secBusy ? t('settings.processing') : t('common.confirm') }}
        </button>
      </div>
    </template>
  </Modal>
</template>

<script setup>
import { reactive, ref, computed, watch } from 'vue';
import { A } from '../../api';
import { toastOk, errText } from '../../feedback';
import Modal from '../Modal.vue';
import { t } from '../../i18n';
/**
 * 账户库加密开关弹窗（仅两种模式：enable / disable）。
 *
 * ★ 为什么没有「改密码」模式 ★
 *   一账户一库之后，加密口令 = 账户登录密码，不再是独立的一套口令。
 *   改密码的唯一入口是「设置 → 账户」（users:changePass），它同时更新
 *   pass_hash 与 dek_wrap，避免两处实现漂移。此处不再重复一份。
 *
 * ★ enable 为什么也只校验密码、不另设口令 ★
 *   见 electron/ipc/security.js 的 security:enable 说明：另设独立口令
 *   会让账户下次用登录密码解不开库，数据等于永久锁死。
 */
const props = defineProps({
  mode: { type: String, default: null }, // null | 'enable' | 'disable'
  secState: { type: Object, required: true }
});
const emit = defineEmits(['done', 'close']);

const title = computed(() =>
  props.mode === 'enable' ? t('settings.secModalEnable') : t('settings.secModalDisable')
);

const secForm = reactive({ pass: '' });
const secBusy = ref(false);
const secError = ref('');

/* ★ 成功路径走 requestClose 播退场动画（Beta.337，对齐退场时序范式）★
 * submit 成功后不能直接 close()（emit('close') 会让父级 v-if 瞬间卸载本组件、
 * 跳过退场动画）；先启动退场，动画播完后 Modal @close → close() → 父级卸载。 */
const modalRef = ref(null);
function requestClose() {
  modalRef.value && modalRef.value.requestClose();
}

function reset() {
  secForm.pass = '';
  secError.value = '';
}
watch(
  () => props.mode,
  () => {
    if (props.mode) reset();
  }
);

function close() {
  emit('close');
}

async function submit() {
  if (secBusy.value) return;
  secError.value = '';
  if (!secForm.pass) {
    secError.value = t('settings.errPassWrong');
    return;
  }
  secBusy.value = true;
  try {
    const r =
      props.mode === 'enable'
        ? await A.securityEnable({ pass: secForm.pass })
        : await A.securityDisable({ pass: secForm.pass });
    toastOk(props.mode === 'enable' ? t('settings.secEnabledToast') : t('settings.secDisabledToast'));
    emit('done', r);
    requestClose(); // 播完退场动画后由 Modal @close → close() → 父级卸载
  } catch (e) {
    secError.value = errText(e);
  } finally {
    secBusy.value = false;
  }
}
</script>

<style scoped>
/* .modal-body 的 display/flex-direction 由 base.css 全局定义，此处只补 gap（避免重复声明） */
.modal-body {
  gap: 4px;
}
.modal-body .input {
  margin-bottom: 6px;
}
/* .err / .dim.warn 见 styles/components.css，此处仅覆盖间距差异 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 删除本地 .err 覆盖：本块原为覆盖 margin-top: 8px —— 统一用 components.css 的 .err（12px 上距 / 12px 字号） */
</style>
