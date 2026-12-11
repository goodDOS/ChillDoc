<template>
  <!-- ★ Beta.352 ★ 账户安全条目化：安全问答表单自 AccountSecuritySection 整体迁入
       （搬运而非重写：读取 getSecurity / 保存 setSecurity / 校验逻辑逐行对应）。
       打开时自动拉取当前问答，问题可改、答案留空待填。 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.416 · 全局目标浮窗统一 elevated，避免被其它弹窗遮挡 -->
  <Modal v-if="open" elevated :title="t('settings.qaTitle')" icon="shield" max-width="460px" @close="$emit('close')">
    <template #default>
      <p class="dim" style="margin: 0 0 10px">{{ t('settings.qaDesc') }}</p>
      <div class="sec-form">
        <div class="sec-row" v-for="(x, i) in qa" :key="i">
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
          <input class="input" v-model="x.q" :placeholder="t('settings.qaQuestionN', { n: i + 1 })" :disabled="busy" :aria-label="t('settings.qaQuestionN', { n: i + 1 })" />
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
          <input
            class="input"
            v-model="x.a"
            :type="show ? 'text' : 'password'"
            :placeholder="t('settings.qaAnswerN', { n: i + 1 })"
            :disabled="busy"
          :aria-label="t('settings.qaAnswerN', { n: i + 1 })" />
        </div>
        <label class="field-label" style="margin-top: 8px" id="a11y-QaDialog-21">{{ t('settings.qaOldPass') }}</label>
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
        <input
          class="input"
          v-model="oldPass"
          :type="show ? 'text' : 'password'"
          maxlength="64"
          :placeholder="t('settings.currentPassPh')"
          @keyup.enter="save"
        aria-labelledby="a11y-QaDialog-21" />
        <label class="field-label" style="display: flex; align-items: center; gap: 8px; cursor: pointer; margin-top: 8px">
          <input type="checkbox" v-model="show" /><span>{{ t('settings.showAnswers') }}</span>
        </label>
        <p class="oc-err" v-if="msg" :style="okFlag ? 'color: var(--ok)' : ''">{{ msg }}</p>
      </div>
    </template>
    <template #foot>
      <button class="btn btn-primary" :disabled="busy" @click="save">
        {{ busy ? t('settings.saving') : t('settings.saveQA') }}
      </button>
    </template>
  </Modal>
</template>

<script setup>
import { reactive, ref, watch } from 'vue';
import { store } from '../../store';
import { A } from '../../api';
import { toastOk, errText } from '../../feedback';
import Modal from '../Modal.vue';
import { t } from '../../i18n';

const props = defineProps({ open: { type: Boolean, default: false } });
const emit = defineEmits(['close', 'done']);

const qa = reactive([
  { q: '', a: '' },
  { q: '', a: '' },
  { q: '', a: '' }
]);
const oldPass = ref('');
const show = ref(false);
const busy = ref(false);
const msg = ref('');
const okFlag = ref(false);

/* 打开即拉取当前问答（题目回填、答案清空），关闭时清敏感输入不留 DOM */
watch(
  () => props.open,
  async v => {
    msg.value = '';
    oldPass.value = '';
    qa.forEach(x => {
      x.q = '';
      x.a = '';
    });
    if (!v || !store.user) return;
    try {
      const qs = await A.getSecurity({ userId: store.user.id });
      if (Array.isArray(qs) && qs.length) {
        qa.forEach((x, i) => {
          x.q = qs[i] ? qs[i].q : '';
          x.a = '';
        });
      }
    } catch (e) {
      /* 拉不到就给空白表单，保存时按全量设置走 */
    }
  }
);

async function save() {
  msg.value = '';
  okFlag.value = false;
  if (!qa.every(x => x.q.trim() && x.a.trim())) {
    msg.value = t('settings.errQAFillAll');
    return;
  }
  busy.value = true;
  try {
    await A.setSecurity({ oldPass: oldPass.value, qa: qa.map(x => ({ q: x.q, a: x.a })) });
    oldPass.value = '';
    qa.forEach(x => {
      x.a = '';
    });
    toastOk(t('settings.qaSaved'));
    emit('done');
  } catch (e) {
    msg.value = errText(e);
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.sec-form {
  text-align: left;
}
.sec-row {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
}
.sec-row .input {
  flex: 1;
}
.sec-row .input:first-child {
  flex: 1.2;
}
</style>
