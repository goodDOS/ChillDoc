<template>
  <Modal ref="modalRef" v-if="state.open" :title="state.title" icon="lock" :danger="true" max-width="420px" @close="cancel">
    <template #default>
      <p class="oc-msg">
        <Icon name="warn" :size="16" /><span>{{ state.message }}</span>
      </p>

      <!-- 取不到会话：连设置都做不了，只能放弃 -->
      <div class="oc-note" v-if="state.reason === 'no-login'">
        <Icon name="warn" :size="16" />
        <span>{{ t('settings.gateNoLogin') }}</span>
      </div>

      <!-- 尚无操作码：就地设置。不经设置页 —— 用户此刻正卡在删除动作上，
           把他甩到设置页再让他自己走回来，等于把动作丢了。 -->
      <template v-else-if="state.mode === 'set'">
        <div class="oc-note">
          <Icon name="info" :size="16" />
          <span>{{ t('settings.gateSetHint') }}</span>
        </div>
        <label class="field-label">{{ t('settings.gateSetNew') }}<span class="req">*</span></label>
        <SecretInput
          class="oc-inp"
          v-model="newCode"
          :maxlength="11"
          ref="newEl"
          mono
          :disabled="state.busy"
          :placeholder="t('settings.gateSetNewPh')"
          @enter="focusRepeat"
        />
        <label class="field-label oc-l2">{{ t('settings.gateSetRepeat') }}<span class="req">*</span></label>
        <SecretInput
          class="oc-inp"
          v-model="repeatCode"
          :maxlength="11"
          ref="repeatEl"
          mono
          :disabled="state.busy"
          :placeholder="t('settings.gateSetRepeatPh')"
          @enter="doSet"
        />
      </template>

      <!-- 正常校验 -->
      <template v-else>
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.555 · 操作码校验的字段标签改用专用键 opGatePwdLabel（原误借密码键 pwdLabel） -->
        <label class="field-label">{{ t('settings.opGatePwdLabel') }}<span class="req">*</span></label>
        <SecretInput
          class="oc-inp"
          v-model="code"
          :maxlength="11"
          ref="codeEl"
          mono
          :disabled="state.busy"
          :placeholder="t('settings.pwdPh')"
          @enter="verify"
        />
        <p class="oc-hint" v-if="state.hint">
          {{ t('settings.gateHintLabel') }} <code class="oc-mask">{{ state.hint }}</code>
        </p>
      </template>

      <p class="oc-err" v-if="state.error">{{ state.error }}</p>
    </template>

    <!-- ★ Beta.352 ★ footer 固定层（modal-foot-fixed，不随内容滚动）：
         左下角「忘了操作码？重置」链接 + 右下角主按钮。
         ★ 这是「校验 ↔ 弹窗重置」的入口，不是关闭按钮 ★
         全站 Modal 只留右上 × 一个关闭按钮（beta348-ui-polish 契约）。 -->
    <template #foot>
      <div class="modal-foot oc-foot" v-if="state.reason !== 'no-login'">
        <button
          type="button"
          class="oc-link"
          v-if="state.mode !== 'set' && hasResetWay"
          @click="openReset"
        >
          {{ t('settings.gateResetLink') }}
        </button>
        <button class="btn btn-danger" @click="onPrimary" :disabled="state.busy || !canSubmit">
          {{ primaryLabel }}
        </button>
      </div>
    </template>
  </Modal>

  <!-- ★ CloseBook.403：重置操作码浮窗已全局化到 App.vue 顶层（与设置页共用同一实例）。
       重置成功 → onResetDone 回调 markVerified + 关闭验证弹窗放行本次操作。 -->
</template>

<script setup>
import { ref, computed, nextTick, watch } from 'vue';
import { useGuardState, markVerified } from '../composables/useGuard';
import { A } from '../api';
import Icon from './Icon.vue';
import SecretInput from './SecretInput.vue';
import Modal from './Modal.vue';
import { openOpcodeReset } from '../composables/useGlobalDialogs';
import { t } from '../i18n';
import { errText, toastOk } from '../feedback';
import { buildIssuePayload } from '../utils/opcodeIssue';

const state = useGuardState();
/* 操作码区分大小写由后端统一大写化处理（normalizeOpCode 会 toUpperCase），
 * 这里保持用户原样输入，便于他对照手抄的码。 */
const code = ref('');
const newCode = ref('');
const repeatCode = ref('');
const codeEl = ref(null);
const newEl = ref(null);
const repeatEl = ref(null);
const modalRef = ref(null);
/* 重置操作码浮窗（CloseBook.403）：已全局化到 App.vue 顶层，这里只发起。
 * onResetDone 作为成功回调随 openOpcodeReset 传入——它是本组件局部闭包，
 * 需要 markVerified + 关闭验证弹窗放行本次操作，逻辑留在本组件不搬走。 */
function openReset() {
  openOpcodeReset({ mode: 'reset', context: 'gate', onDone: onResetDone });
}

const hasResetWay = computed(() => state.canResetByPwd || state.canResetByAnswers);

/* ★ 退场时序（Beta.337）★
 * pendingOk 暂存「本次关闭应当兑现的结果」：验证/设置/重置成功时置 true 再启动退场，
 * 取消/点遮罩/Esc 保持 false。Modal @close 触发的 cancel() 读它兑现 Promise。
 * state.open 的关闭也收口在 cancel()——那里退场动画已经播完，卸载不再跳帧。 */
let pendingOk = false;

/** 启动退场动画（Modal 已 expose requestClose；动画播完后 @close → cancel） */
function requestClose() {
  modalRef.value && modalRef.value.requestClose();
}

const canSubmit = computed(() => {
  if (state.mode === 'set') return !!newCode.value.trim() || !!repeatCode.value;
  return !!code.value;
});

const primaryLabel = computed(() => {
  if (state.mode === 'set') return t('settings.gateSetBtn');
  return t('settings.confirmAction', { action: state.action });
});

function onPrimary() {
  if (state.mode === 'set') return doSet();
  return verify();
}

// 弹窗打开 / 模式切换时自动聚焦到当前该填的那一格
watch(
  () => [state.open, state.mode],
  () => {
    nextTick(() => {
      const el = state.mode === 'set' ? newEl.value : codeEl.value;
      el && el.focus();
    });
  }
);

function clearAll() {
  code.value = '';
  newCode.value = '';
  repeatCode.value = '';
}

function focusRepeat() {
  repeatEl.value && repeatEl.value.focus();
}

async function verify() {
  if (!code.value || state.busy) return;
  state.busy = true;
  state.error = '';
  try {
    await A.opcodeVerify({ code: code.value });
    clearAll();
    markVerified(); // 记录通过时间，供「5 分钟内免重复输入」
    pendingOk = true;
    requestClose(); // 播完退场动画后由 cancel() 兑现 resolve(true)
  } catch (e) {
    /* NO_OP_CODE：状态查询那一瞬还没有码，但用户已经在这里输过了 ——
     * 说明是并发/时序问题，切到设置流程比让他反复输更合理。 */
    if (e && e.code === 'NO_OP_CODE') {
      state.reason = 'no-opcode';
      state.mode = 'set';
      clearAll();
    } else {
      state.error = errText(e, t('settings.verifyFailed'));
      code.value = '';
    }
  } finally {
    state.busy = false;
  }
}

async function doSet() {
  if (state.busy) return;
  const a = newCode.value.replace(/[\s-]/g, '');
  const b = repeatCode.value.replace(/[\s-]/g, '');
  /* 只填一格：视为「让程序按这一格的值来」，但两格都填就必须一致，
   * 否则用户以为自己设成了 A，实际存的是 B。 */
  if (a && b && a.toUpperCase() !== b.toUpperCase()) {
    state.error = t('settings.gateSetMismatch');
    return;
  }
  /* 首次设置也走 buildIssuePayload：has=false 时只带 code、不带 by，
   * 与统一重置弹窗共用同一份 payload 契约，不再各写一份。 */
  const { payload } = buildIssuePayload({ has: false, code: a || b });
  state.busy = true;
  state.error = '';
  try {
    await A.opcodeIssue(payload);
    clearAll();
    markVerified();
    toastOk(t('settings.gateSetDone'));
    pendingOk = true;
    requestClose(); // 播完退场动画后由 cancel() 兑现 resolve(true)
  } catch (e) {
    state.error = errText(e, t('settings.verifyFailed'));
  } finally {
    state.busy = false;
  }
}

/** 统一重置弹窗成功回调：重置完成即视为通过验证，关闭验证弹窗放行本次操作 */
function onResetDone() {
  // 重置浮窗的关闭由 App.vue 顶层统一处理；这里只管验证门的放行链路
  clearAll();
  markVerified();
  pendingOk = true;
  requestClose();
}

/** 退场动画播完后由 Modal @close 触发：兑现 Promise 并关闭弹窗 */
function cancel() {
  const ok = pendingOk;
  pendingOk = false;
  const resolve = state.resolve;
  clearAll();
  state.resolve = null;
  state.open = false; // 此时退场动画已播完，卸载不再跳帧
  resolve && resolve(ok);
}
</script>

<style scoped>
/* 红 banner：左侧警示条 + 警示图标 + 文本（与 useConfirm 的危险弹窗同款克制风格） */
.oc-msg {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--danger);
  background: var(--danger-weak);
  border-left: 3px solid var(--danger);
  border-radius: 0 8px 8px 0;
  padding: 10px 12px;
  margin: 0 0 14px;
}
.oc-msg svg {
  flex: none;
  margin-top: 2px;
}
.oc-msg span {
  flex: 1;
}

/* footer 布局：链接居左（margin-right:auto 把主按钮推到右侧），主按钮居右。
   .modal-foot-fixed（base.css）负责固定层本身，这里只管内部排布。 */
.oc-foot {
  display: flex;
  align-items: center;
  width: 100%;
}

/* 重置入口：视觉是文字链接、语义是 button，键盘可达。
   ★ 左下角（用户明确要求）：margin-right:auto 占据剩余空间，主按钮被推到右下角。
   不是关闭按钮 —— 全站 Modal 的关闭入口只有右上 ×，故不摆第二颗按钮。 */
.oc-link {
  border: none;
  background: none;
  padding: 0;
  margin-right: auto;
  font: inherit;
  font-size: 12px;
  color: var(--accent);
  cursor: pointer;
  text-align: left;
}
.oc-link:hover {
  text-decoration: underline;
}
.oc-link:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  border-radius: 2px;
}

.oc-mask {
  font-family: var(--font-mono);
  letter-spacing: var(--tracking-wider);
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 1px 6px;
  color: var(--text);
}
/* .oc-note / .oc-l2 / .oc-hint / .oc-err 共用样式已提升到 styles/components.css
   （Beta.352：与 OpCodeResetDialog 同一流程，单一来源）；
   ★ CloseBook.402：原 .pwd-row 的 margin-top 已改为 .oc-inp ——
   .pwd-row 现在是 SecretInput 组件内部的根类，父组件 scoped 够不到它；
   布局间距属于调用方职责，故给组件传一个本页专用的类来承载。 */
.oc-inp {
  margin-top: 6px;
}
</style>
