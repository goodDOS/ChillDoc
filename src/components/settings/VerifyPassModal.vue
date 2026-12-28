<template>
  <Modal :title="title" icon="lock" max-width="420px" @close="$emit('close')">
    <template #default>
      <div class="modal-body">
        <p class="dim">{{ desc }}</p>
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 新建「验证登录密码」弹窗：账户级开关切换前必须验当前密码；SecretInput 复用（默认遮蔽可揭示） -->
        <label class="field-label">{{ t('settings.pwdLabel') }}<span class="req">*</span></label>
        <SecretInput
          v-model="password"
          :maxlength="64"
          ref="passEl"
          :placeholder="t('settings.pwdPh2')"
          :disabled="busy"
          :aria-label="t('settings.pwdLabel')"
          @enter="submit"
        />
        <p class="err" v-if="err">{{ err }}</p>
      </div>
    </template>
    <template #foot>
      <button class="btn btn-primary" :disabled="busy || !password" @click="submit">
        {{ busy ? t('settings.verifying') : t('common.confirm') }}
      </button>
    </template>
  </Modal>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import Modal from '../Modal.vue';
import SecretInput from '../SecretInput.vue';
import { t } from '../../i18n';

/**
 * 验证当前登录密码（只做输入；真正的校验由调用方在提交动作里用主进程完成）。
 * 用于账户级安全开关（如「登录绑定本机」）切换前的二次身份确认。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · props：title/desc 由调用方按场景给文案 */
defineProps({
  title: { type: String, default: '' },
  desc: { type: String, default: '' }
});
const emit = defineEmits(['confirmed', 'close']);

const password = ref('');
const busy = ref(false);
const err = ref('');
const passEl = ref(null);

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 确认时把密码交回调用方（真正校验在主进程） */
function submit() {
  if (busy.value || !password.value) return;
  err.value = '';
  emit('confirmed', password.value);
}

function setBusy(v) {
  busy.value = !!v;
  if (!v) password.value = '';
}

function setError(msg) {
  err.value = msg || '';
  busy.value = false;
}

defineExpose({ setError, setBusy, reset: () => { password.value = ''; err.value = ''; busy.value = false; } });

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 打开即聚焦密码框（与其它弹窗同节奏） */
onMounted(() => {
  passEl.value && passEl.value.focus && passEl.value.focus();
});
</script>
