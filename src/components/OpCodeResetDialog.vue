<template>
  <!-- ★ Beta.352 ★ 更换/重置合并为「重置」的统一弹窗：设置页与验证弹窗共用这一个组件。
       身份验证只留密码 / 安全问答（用户拍板：知道码不需要重置，「当前操作码」入口取消）。
       payload 组装与必填校验走 buildIssuePayload 单一来源（utils/opcodeIssue.js），
       与验证弹窗首次设置（mode=set）共用同一份契约，三处入口不再各写一份。 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.416 · 重置浮窗 elevated：从操作码验证门内打开时须盖住验证门，修正「重置弹窗跑后面」 -->
  <Modal
    v-if="open"
    elevated
    :title="mode === 'set' ? t('settings.opSet') : t('settings.opReset')"
    icon="lock"
    max-width="460px"
    @close="$emit('close')"
  >
    <template #default>
      <!-- ---------- 首次设置（无码，直接设） ---------- -->
      <template v-if="mode === 'set'">
        <div class="oc-note">
          <Icon name="info" :size="16" />
          <span>{{ t('settings.gateSetHint') }}</span>
        </div>
        <label class="field-label">{{ t('settings.opNewCode') }}<span class="req">*</span></label>
        <SecretInput
          v-model="newCode"
          :maxlength="11"
          ref="newEl"
          mono
          :disabled="busy"
          :placeholder="t('settings.gateSetNewPh')"
          @enter="focusRepeat"
        />
        <label class="field-label oc-l2">{{ t('settings.gateSetRepeat') }}<span class="req">*</span></label>
        <SecretInput
          v-model="repeatCode"
          :maxlength="11"
          ref="repeatEl"
          mono
          :disabled="busy"
          :placeholder="t('settings.gateSetRepeatPh')"
          @enter="submit"
        />
        <p class="oc-hint">{{ t('settings.opFormatTip') }}</p>
      </template>

      <!-- ---------- 重置（先身份验证，再设新码） ---------- -->
      <template v-else>
        <div class="oc-note">
          <Icon name="info" :size="16" />
          <span>{{ t('settings.gateResetHint') }}</span>
        </div>

        <template v-if="hasWay">
          <label class="field-label">{{ t('settings.opByIdentity') }}</label>
          <div class="pwd-row">
            <!-- 自建 Dropdown：原生 <select> 的弹出面板由 OS 绘制，主题管不了 -->
            <Dropdown v-model="by" :options="byOptions" :disabled="busy" style="max-width: 100%" />
          </div>

          <template v-if="by === 'password'">
            <label class="field-label oc-l2">{{ t('settings.opByPassword') }}</label>
            <SecretInput
              v-model="pwd"
              :maxlength="64"
              ref="pwdEl"
              :disabled="busy"
              :placeholder="t('settings.pwdPh2')"
              @enter="focusNew"
            />
          </template>
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · aicode 的 by=current：输入当前 AI 码验身份 -->
          <template v-else-if="by === 'current'">
            <label class="field-label oc-l2">{{ t('settings.opByCurrent') }}</label>
            <SecretInput
              v-model="oldCode"
              :maxlength="16"
              ref="oldEl"
              :disabled="busy"
              :placeholder="t('settings.gateSetNewPh')"
              @enter="focusNew"
            />
          </template>
          <template v-else>
            <!-- ★ 问题不再用 disabled input 渲染（旧版加载中/未设置一律是空白框）。
                 三态：loading → 禁用占位行；none → 明确提示；list → 只读文本 + 答案输入。 -->
            <div class="qa-block oc-l2">
              <template v-if="qState === 'loading'">
                <div class="qa-item" v-for="i in 3" :key="i">
                  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 补可访问名称/状态：同一行 label 用 aria-labelledby 关联，文案复用既有 i18n -->
                  <input class="input dim" disabled :placeholder="t('settings.qaQuestionN', { n: i })" :aria-label="t('settings.qaQuestionN', { n: i })" />
                  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 补可访问名称/状态：文案复用既有 i18n，一处定义两处引用 -->
                  <input class="input dim" disabled :aria-label="t('settings.qaAnswerN', { n: i })" />
                </div>
              </template>
              <div class="oc-note" v-else-if="qState === 'none'">
                <Icon name="warn" :size="16" />
                <span>{{ t('settings.noQANoneText') }}</span>
              </div>
              <template v-else>
                <div class="qa-item" v-for="(q, i) in questions" :key="i">
                  <p class="qa-q">{{ q.q }}</p>
                  <input
                    class="input"
                    v-model="answers[i].a"
                    :placeholder="t('settings.qaAnswerN', { n: i + 1 })"
                    :disabled="busy"
                  :aria-label="t('settings.qaAnswerN', { n: i + 1 })" />
                </div>
              </template>
            </div>
          </template>

          <label class="field-label oc-l2">{{ t('settings.opNewCode') }}<span class="req">*</span></label>
          <SecretInput
            v-model="newCode"
            :maxlength="11"
            ref="newEl"
            mono
            :disabled="busy"
            :placeholder="t('settings.gateSetNewPh')"
            @enter="focusRepeat"
          />
          <label class="field-label oc-l2">{{ t('settings.gateSetRepeat') }}<span class="req">*</span></label>
          <SecretInput
            v-model="repeatCode"
            :maxlength="11"
            ref="repeatEl"
            mono
            :disabled="busy"
            :placeholder="t('settings.gateSetRepeatPh')"
            @enter="submit"
          />
          <p class="oc-hint">{{ t('settings.opFormatTip') }}</p>
        </template>

        <!-- 没有任何重置出路：给明确指引，不留一个填不满的空白面板 -->
        <div class="oc-note" v-else>
          <Icon name="warn" :size="16" />
          <span>{{ t('settings.gateResetNoWay') }}</span>
        </div>
      </template>

      <!-- ---------- 重置/设置成功：明文码只在此出现一次，必须让用户抄下再走 ----------
           后端返回的是规范化后的码（大写 / 去连字符），以返回值为准。
           复用既有 opShowOnce* / opSaved 文案，12 语现成，不新增字典键。 -->
      <template v-if="issued">
        <div class="oc-note">
          <Icon name="info" :size="16" />
          <span>{{ t('settings.opShowOnceBody') }}</span>
        </div>
        <h4 class="oc-issued-title">{{ t('settings.opShowOnceTitle') }}</h4>
        <!-- ★ CloseBook.402：与设置页一次性新码同款 TokenField(hero)，补上复制入口 -->
        <TokenField
          :value="issued"
          :copy-label="t('common.copyToken')"
          :hero="true"
          @copied="toastOk(t('common.copied'))"
          @copy-failed="toastErr($event, t('common.opFailedRetry'))"
        />
      </template>

      <p class="oc-err" v-if="error">{{ error }}</p>
    </template>

    <template #foot>
      <!-- 成功态：footer 只剩「我已抄下」；表单态：唯一提交按钮。
           直接放在 foot 插槽里（modal-foot-fixed 已是 footer 布局），不包 .modal-foot。 -->
      <button v-if="issued" class="btn btn-primary" @click="finishIssued">{{ t('settings.opSaved') }}</button>
      <button v-else class="btn" :class="context === 'gate' ? 'btn-danger' : 'btn-primary'" :disabled="busy || !canSubmit" @click="submit">
        {{ busy ? t('settings.submitting') : submitLabel }}
      </button>
    </template>
  </Modal>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue';
import { A } from '../api';
import { store } from '../store';
import Icon from './Icon.vue';
import SecretInput from './SecretInput.vue';
import Modal from './Modal.vue';
import Dropdown from './Dropdown.vue';
import TokenField from './TokenField.vue';
import { t } from '../i18n';
import { toastOk, toastErr, errText } from '../feedback';
import { useSecurityQuestions } from '../composables/useSecurityQuestions';
import { buildIssuePayload } from '../utils/opcodeIssue';

const props = defineProps({
  open: { type: Boolean, default: false },
  /* 'set' = 首次直接设（不经身份验证） | 'reset' = 身份验证后重设 */
  mode: { type: String, default: 'reset' },
  /* 'gate' = 验证弹窗内打开（危险主按钮） | 'settings' = 设置页打开（主色按钮） */
  context: { type: String, default: 'settings' },
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · kind=opcode(人工码) | aicode(AI专用码)，
   * 一套弹窗服务两种码；默认 opcode 保持人工码行为不变。aicode 多一条「当前AI码」验身份途径。 */
  kind: { type: String, default: 'opcode' }
});
const emit = defineEmits(['close', 'done']);

const st = ref({ has: false, canResetByPwd: false, canResetByAnswers: false });
const by = ref('password');
const pwd = ref('');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · oldCode：aicode 的 by=current 输入当前 AI 码验身份 */
const oldCode = ref('');
const newCode = ref('');
const repeatCode = ref('');
const answers = ref([{ a: '' }, { a: '' }, { a: '' }]);
const busy = ref(false);
const error = ref('');
const issued = ref(''); // 后端返回的规范化明文码，只在成功面板出现一次

const pwdEl = ref(null);
const oldEl = ref(null);
const newEl = ref(null);
const repeatEl = ref(null);

/* 安全问答的题目加载走公共件（与找回密码 / 改绑设备 / 设置页同源） */
const { questions, state: qStateRaw, load: loadQA } = useSecurityQuestions();
const qState = computed(() => qStateRaw.value);

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · aicode 有码时「当前AI码」也是一条验身份途径，
 * 与密码/问答并列；defaultBy 单一来源决定默认选中项，两处 watch 共用，避免口径漂移。 */
const hasCurrent = computed(() => props.kind === 'aicode' && st.value.has);
const hasWay = computed(() => hasCurrent.value || st.value.canResetByPwd || st.value.canResetByAnswers);
function defaultBy() {
  if (hasCurrent.value) return 'current';
  return st.value.canResetByPwd ? 'password' : 'answers';
}

const byOptions = computed(() => {
  const opts = [];
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · aicode 有「当前AI码」这条验身份途径
   * （人工码在验证门里靠 verify 通道，弹窗不提供 current）；两种码按各自凭据给选项。 */
  if (props.kind === 'aicode' && st.value.has) opts.push({ value: 'current', label: t('settings.opByCurrent') });
  if (st.value.canResetByPwd) opts.push({ value: 'password', label: t('settings.opByPassword') });
  if (st.value.canResetByAnswers) opts.push({ value: 'answers', label: t('settings.opByAnswers') });
  return opts;
});

const canSubmit = computed(() => {
  if (issued.value) return true;
  if (props.mode === 'set') return !!newCode.value.trim() || !!repeatCode.value;
  if (!hasWay.value) return false;
  if (!newCode.value.trim()) return false;
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · current 分支需填当前AI码 */
  if (by.value === 'current') return !!oldCode.value.trim();
  return by.value === 'password' ? !!pwd.value : answers.value.every(x => !!x.a.trim());
});

const submitLabel = computed(() => (props.mode === 'set' ? t('settings.gateSetBtn') : t('settings.gateResetSubmit')));

/* 打开时重置表单并拉取状态 / 问答；关闭时清输入，不留明文在 DOM */
watch(
  () => props.open,
  async v => {
    error.value = '';
    issued.value = '';
    pwd.value = '';
    newCode.value = '';
    repeatCode.value = '';
    answers.value = [{ a: '' }, { a: '' }, { a: '' }];
    if (!v) return;
    try {
      /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · 状态按 kind 取：aicode 走 aiCodeStatus
       * （返回同构的 has/canResetByPwd/canResetByAnswers），两种码共用后续表单逻辑，不另写一套。 */
      const s = props.kind === 'aicode' ? await A.aiCodeStatus() : await A.opcodeStatus();
      st.value = s || {};
    } catch (e) {
      st.value = { has: false, canResetByPwd: false, canResetByAnswers: false };
    }
    pwd.value = '';
    oldCode.value = '';
    if (props.mode === 'reset') {
      // 默认选第一个可用的身份方式（defaultBy 单一来源）；状态回来后若当前项不可用则纠正
      by.value = defaultBy();
      if (by.value === 'answers') loadQA(store.user && store.user.id);
    }
    nextTick(() => {
      const el = props.mode === 'set' ? newEl.value : by.value === 'password' ? pwdEl.value : newEl.value;
      el && el.focus();
    });
  }
);

watch(
  () => [st.value.has, st.value.canResetByPwd, st.value.canResetByAnswers],
  () => {
    /* opcodeStatus 是异步的：弹窗刚开那一下状态都还没回来，by 会被固化成默认值。
       状态回来后把不可用的选择纠正到可用项（defaultBy 单一来源），否则提交必被拒。
       改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · 纳入 st.value.has 以覆盖 aicode 的 current 途径。 */
    if (props.mode !== 'reset' || !hasWay.value) return;
    const available =
      by.value === 'current'
        ? hasCurrent.value
        : by.value === 'password'
          ? st.value.canResetByPwd
          : st.value.canResetByAnswers;
    if (!available) by.value = defaultBy();
  }
);

watch(by, v => {
  error.value = '';
  if (v === 'answers' && !questions.value.length) loadQA(store.user && store.user.id);
});

function focusRepeat() {
  repeatEl.value && repeatEl.value.focus();
}
function focusNew() {
  newEl.value && newEl.value.focus();
}

async function submit() {
  if (busy.value || issued.value) return;
  const a = newCode.value.replace(/[\s-]/g, '');
  const b = repeatCode.value.replace(/[\s-]/g, '');
  /* 只填一格：视为「让程序按这一格的值来」，但两格都填就必须一致 */
  if (a && b && a.toUpperCase() !== b.toUpperCase()) {
    error.value = t('settings.gateSetMismatch');
    return;
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · oldCode 透传给 buildIssuePayload（current 分支需要），
   * payload 组装与三条必填校验仍走 opcodeIssue 单一来源，两种码共用。 */
  const { payload, error: err } = buildIssuePayload({
    has: props.mode === 'reset',
    code: a || b,
    by: by.value,
    oldCode: oldCode.value,
    password: pwd.value,
    answers: answers.value.map(x => x.a)
  });
  if (err) {
    error.value = t(err);
    return;
  }
  busy.value = true;
  error.value = '';
  try {
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · 按 kind 选提交通道：aicode 走 A.aiCodeReset，
     * 人工码仍走 A.opcodeIssue；两者入参同构（payload），后端各自按凭据验身份。 */
    const r = props.kind === 'aicode' ? await A.aiCodeReset(payload) : await A.opcodeIssue(payload);
    const plain = (r && r.code) || '';
    // 明文新码转入成功面板，输入框里的原文立刻清掉，不留 DOM。
    pwd.value = '';
    oldCode.value = '';
    newCode.value = '';
    repeatCode.value = '';
    answers.value = [{ a: '' }, { a: '' }, { a: '' }];
    issued.value = plain;
    // 不在这里 emit done：由「我已抄下」收尾（finishIssued），用户必经抄录确认。
  } catch (e) {
    error.value = errText(e, t('settings.verifyFailed'));
  } finally {
    busy.value = false;
  }
}

/** 「我已抄下」：此刻才认定本次动作完成，交回父级（gate 场景凭此放行并关验证弹窗） */
function finishIssued() {
  issued.value = '';
  emit('done');
}
</script>

<style scoped>
/* 重置成功后的明文码：等宽大字、整块可选中，方便逐字符抄录。
   观感与设置页原 .op-code 同源（等宽 / 字距 / 主题色）。 */
.oc-issued-title {
  font-size: 13px;
  font-weight: var(--fw-semibold);
  margin: 14px 0 8px;
}
/* ★ CloseBook.402：.oc-plain 随一次性新码改用 TokenField(hero) 一并删除。 */
/* 问答条目：问题为只读文本（不再用 disabled input 渲染成空白框） */
.qa-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.qa-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.qa-q {
  font-size: var(--fs-sm);
  line-height: 1.5;
  color: var(--text);
  margin: 0;
}
.qa-item .input {
  max-width: 100%;
}
</style>
