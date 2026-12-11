<template>
  <!-- ★ Beta.352 ★ 账户安全条目化：修改密码表单自 AccountSecuritySection 整体迁入
       （搬运而非重写：校验、提交、提示逻辑与原版逐行对应）。 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.416 · 全局目标浮窗统一 elevated，避免被其它弹窗遮挡 -->
  <Modal v-if="open" elevated :title="t('settings.changePwdTitle')" icon="key" max-width="420px" @close="$emit('close')">
    <template #default>
      <label class="field-label" id="a11y-PasswordDialog-8">{{ t('settings.oldPass') }}</label>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
      <input
        class="input"
        v-model="form.oldPass"
        :type="show ? 'text' : 'password'"
        maxlength="64"
        :placeholder="t('settings.oldPassPh')"
      aria-labelledby="a11y-PasswordDialog-8" />
      <label class="field-label oc-l2" id="a11y-PasswordDialog-16">{{ t('settings.newPass') }}</label>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
      <input
        class="input"
        v-model="form.newPass"
        :type="show ? 'text' : 'password'"
        maxlength="64"
        :placeholder="t('settings.passMin6')"
      aria-labelledby="a11y-PasswordDialog-16" />
      <label class="field-label oc-l2" id="a11y-PasswordDialog-24">{{ t('settings.confirmNewPass') }}</label>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
      <input
        class="input"
        v-model="form.newPass2"
        :type="show ? 'text' : 'password'"
        maxlength="64"
        :placeholder="t('settings.newPassAgainPh')"
        @keyup.enter="changePwd"
      aria-labelledby="a11y-PasswordDialog-24" />
      <PasswordReqHint />
      <label class="field-label" style="display: flex; align-items: center; gap: 8px; cursor: pointer; margin-top: 10px">
        <input type="checkbox" v-model="show" /><span>{{ t('settings.showPass') }}</span>
      </label>
      <p class="oc-err" v-if="msg" :class="{ ok: okFlag }" :style="okFlag ? 'color: var(--ok)' : ''">{{ msg }}</p>
    </template>
    <template #foot>
      <button class="btn btn-primary" :disabled="busy" @click="changePwd">
        {{ busy ? t('settings.submitting') : t('settings.saveNewPass') }}
      </button>
    </template>
  </Modal>
</template>

<script setup>
import { reactive, ref, watch } from 'vue';
import { A } from '../../api';
import { toastOk, okMsg, errText } from '../../feedback';
import Modal from '../Modal.vue';
import PasswordReqHint from '../PasswordReqHint.vue';
import { t } from '../../i18n';

const props = defineProps({ open: { type: Boolean, default: false } });
const emit = defineEmits(['close', 'done']);

const form = reactive({ oldPass: '', newPass: '', newPass2: '' });
const show = ref(false);
const busy = ref(false);
const msg = ref('');
const okFlag = ref(false);

watch(
  () => props.open,
  v => {
    if (!v) return;
    form.oldPass = '';
    form.newPass = '';
    form.newPass2 = '';
    msg.value = '';
  }
);

async function changePwd() {
  msg.value = '';
  okFlag.value = false;
  if (form.newPass.length < 6) {
    msg.value = t('settings.errNewPassMin6');
    return;
  }
  if (form.newPass !== form.newPass2) {
    msg.value = t('settings.errNewPassMismatch');
    return;
  }
  busy.value = true;
  try {
    await A.changePassword({ oldPass: form.oldPass, newPass: form.newPass });
    form.oldPass = '';
    form.newPass = '';
    form.newPass2 = '';
    toastOk(okMsg.passwordChanged);
    emit('done');
  } catch (e) {
    msg.value = errText(e);
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
/* 行间距节奏复用 components.css 的 .oc-l2（本弹窗与操作码弹窗同族），不另起一套 */
</style>
