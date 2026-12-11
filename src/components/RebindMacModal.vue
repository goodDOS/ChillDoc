<template>
  <Modal :title="t('settings.rebindTitle')" icon="refresh" max-width="440px" @close="$emit('close')">
    <template #default>
      <div class="modal-body">
        <p class="dim">{{ t('settings.rebindDesc') }}</p>
        <div class="mac-box">
          <div>
            <b>{{ t('settings.rebindMacOld') }}</b>
            <code>{{ targetMac }}</code>
          </div>
          <div>
            <b>{{ t('settings.rebindMacNew') }}</b>
            <code>{{ localMac }}</code>
          </div>
        </div>

        <!-- 验证方式切换：密码 / 安全问答 -->
        <div class="verify-tabs">
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 页签类名 tab → verify-tab（原裸 .tab 撞上标签栏全局样式） -->
          <button class="verify-tab" :class="{ on: method === 'password' }" @click="switchMethod('password')">
            {{ t('settings.rebindByPassword') }}
          </button>
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 同上 -->
          <button class="verify-tab" :class="{ on: method === 'answers' }" @click="switchMethod('answers')">
            {{ t('settings.rebindByQA') }}
          </button>
        </div>

        <!-- 密码验证 -->
        <template v-if="method === 'password'">
          <label class="field-label" id="a11y-RebindMacModal-32">{{ t('settings.pwdLabel') }}</label>
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
          <input
            class="input"
            v-model="password"
            type="password"
            maxlength="64"
            :placeholder="t('settings.pwdPh2')"
            autocomplete="current-password"
            @keyup.enter="submit"
          aria-labelledby="a11y-RebindMacModal-32" />
        </template>

        <!-- 安全问答验证 -->
        <template v-else>
          <p class="dim" v-if="qaState === 'loading'">{{ t('settings.loadingQA') }}</p>
          <p class="dim" v-else-if="qaState === 'none'">{{ t('settings.errNoQA') }}</p>
          <template v-else>
            <div v-for="(q, i) in questions" :key="i">
              <label class="field-label" id="a11y-RebindMacModal-50">{{ q.q }}</label>
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
              <input class="input" v-model="answers[i]" :placeholder="t('settings.answerNPh', { n: i + 1 })" aria-labelledby="a11y-RebindMacModal-50" />
            </div>
          </template>
        </template>
      </div>

      <p class="err" v-if="err">{{ err }}</p>

      <div class="modal-foot">
        <button
          class="btn btn-primary"
          :disabled="busy || (method === 'answers' && qaState !== 'list')"
          @click="submit"
        >
          {{ busy ? t('settings.verifying') : t('settings.rebindConfirm') }}
        </button>
      </div>
    </template>
  </Modal>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import Modal from './Modal.vue';
import { A } from '../api';
import { t } from '../i18n';
import { errText } from '../feedback';
import { useSecurityQuestions } from '../composables/useSecurityQuestions';

const props = defineProps({
  // 目标账号：{ id, name, mac }
  target: { type: Object, required: true },
  // 本机 MAC
  localMac: { type: String, default: '' }
});
const emit = defineEmits(['done', 'close']);

const method = ref('password');
const password = ref('');
const answers = ref(['', '', '']);
const busy = ref(false);
const err = ref('');

// 安全问答「问题列表」的加载收敛到 useSecurityQuestions（与 RecoverForm 共用单一实现）
const { questions, state: qaState, load: loadQA } = useSecurityQuestions();

const targetMac = props.target && props.target.mac ? props.target.mac : '—';

async function loadQAWithReset() {
  err.value = '';
  await loadQA(props.target.id);
  if (qaState.value === 'list') answers.value = questions.value.map(() => '');
}

function switchMethod(m) {
  method.value = m;
  err.value = '';
  if (m === 'answers' && qaState.value === 'loading') loadQAWithReset();
}

onMounted(() => {
  if (method.value === 'answers') loadQAWithReset();
});

async function submit() {
  if (busy.value) return;
  err.value = '';
  let verify;
  if (method.value === 'password') {
    verify = { type: 'password', password: password.value };
  } else {
    if (answers.value.some(a => !a.trim())) {
      err.value = t('settings.errAnswerAll');
      return;
    }
    verify = { type: 'answers', answers: answers.value.map(a => a.trim()) };
  }
  busy.value = true;
  try {
    const u = await A.rebindMac({ name: props.target.name, verify });
    emit('done', u);
  } catch (e) {
    err.value = errText(e);
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · .mac-box 上收 components.css（两处同一份） */
.verify-tabs {
  display: flex;
  gap: 6px;
  margin-bottom: 12px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 页签类名 tab → verify-tab：不再继承标签栏全局 .tab（30px 高、180px 上限等）；
 * flex:1 是本弹窗自己要的两项等分，与标签栏无关，保留 */
.verify-tab {
  flex: 1;
  padding: 7px 10px;
  font-size: 13px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text-2);
  cursor: pointer;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 选中态选择器随类名同步 */
.verify-tab.on {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--accent-weak);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 删除本地 .err 覆盖：本块原为覆盖 margin-top: 8px —— 统一用 components.css 的 .err（12px 上距 / 12px 字号） */
</style>
