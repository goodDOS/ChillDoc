<template>
  <div class="card sec">
    <h3>{{ t('settings.aiCodeTitle') }}</h3>
    <p class="dim">{{ t('settings.aiCodeDesc') }}</p>

    <!-- 4 条风险：必须在开开关之前读完并勾选，不能让"点一下就好了"成为默认路径 -->
    <div class="ai-warn">
      <b><Icon name="warn" :size="14" /> {{ t('settings.aiCodeWarnTitle') }}</b>
      <ol>
        <li>{{ t('settings.aiCodeWarn1') }}</li>
        <li>{{ t('settings.aiCodeWarn2') }}</li>
        <li>{{ t('settings.aiCodeWarn3') }}</li>
        <li>{{ t('settings.aiCodeWarn4') }}</li>
      </ol>
      <label class="ai-ack">
        <span class="switch" :class="{ on: acked }">
          <input type="checkbox" v-model="acked" :disabled="busy" />
          <span class="ball"></span>
        </span>
        <span>{{ t('settings.aiCodeRiskAck') }}</span>
      </label>
    </div>

    <!-- 当前状态：has / allowed / canWrite 三者由主进程算好，前端只显示 -->
    <div class="sec-status">
      <span class="badge" :class="st.canWrite ? 'ok' : 'warn'">
        {{ st.canWrite ? t('settings.aiCodeStatusCanWrite') : t('settings.aiCodeStatusCannotWrite') }}
      </span>
      <span class="badge" v-if="st.has">{{ st.mask }}</span>
      <span class="badge" v-else>{{ t('settings.opNotSet') }}</span>
    </div>

    <div class="ai-actions">
      <button class="btn" :disabled="busy" @click="reset">
        {{ st.has ? t('settings.aiCodeReset') : t('settings.aiCodeSet') }}
      </button>
      <button class="btn btn-danger" v-if="st.has" :disabled="busy" @click="revoke">
        {{ t('settings.aiCodeRevoke') }}
      </button>
    </div>

    <!-- 开关：必须已有码且已勾风险确认才能点亮 -->
    <label class="ai-switch">
      <span class="switch" :class="{ on: st.allowed }">
        <input
          type="checkbox"
          :checked="st.allowed"
          :disabled="busy || (!st.allowed && (!st.has || !acked))"
          @change="toggle($event.target.checked)"
        />
        <span class="ball"></span>
      </span>
      <span>{{ t('settings.aiCodeEnable') }}</span>
      <span class="dim" style="margin-left: 8px">{{
        st.allowed ? t('settings.aiCodeOn') : t('settings.aiCodeOff')
      }}</span>
    </label>
    <p class="dim" v-if="!st.has" style="margin-top: 6px">{{ t('settings.aiCodeNeedSet') }}</p>

    <p class="dim" style="margin-top: 10px">{{ t('settings.aiCodeMaskTip') }}</p>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · 一次性新码展示改由全局 OpCodeResetDialog 承担
         （与人工操作码同一套：自填+重复+验身份+抄录确认），本卡片不再自写 issued 面板。 -->

    <!-- 可粘贴给 AI 的说明：省得用户自己想怎么交代"要索要码、别复述" -->
    <div class="ai-prompt" v-if="st.has">
      <div class="ai-prompt-head">
        <b>{{ t('settings.aiCodePromptHint') }}</b>
        <button class="btn btn-icon" @click="copyPrompt" :aria-label="t('common.copy')" :title="t('common.copy')">
          <Icon name="copy" :size="14" />
        </button>
      </div>
      <code class="ai-prompt-body">{{ promptText }}</code>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { A } from '../../api';
import Icon from '../Icon.vue';
import { t } from '../../i18n';
import { toast, toastOk, toastErr } from '../../feedback';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · AI 码设置/重置复用全局操作码弹窗（kind=aicode），
 * 不再本卡片自写一次性展示面板；删去 TokenField import（面板已移到弹窗）。 */
import { openOpcodeReset } from '../../composables/useGlobalDialogs';

const st = reactive({ has: false, mask: '', allowed: false, canWrite: false });
const busy = ref(false);
const acked = ref(false);

const promptText = computed(() => t('settings.aiCodePromptBody'));

async function load() {
  try {
    Object.assign(st, (await A.aiCodeStatus()) || {});
  } catch (e) {
    /* 查不到按"不可写"呈现：宁可显示关闭，也不能显示可用但实际被拒 */
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · 设置/重置改为打开全局操作码弹窗（kind=aicode）：
 * 首次设置 mode=set（自填+重复），已有码 mode=reset（验当前AI码/密码/问答 + 自填+重复）；
 * 弹窗抄录确认后 onDone 回调才刷新状态，本卡片不再一键随机生成。 */
function reset() {
  if (busy.value) return;
  openOpcodeReset({
    kind: 'aicode',
    mode: st.has ? 'reset' : 'set',
    onDone: async () => {
      await load();
      toastOk(t('settings.opSaved'));
    }
  });
}

async function revoke() {
  if (busy.value) return;
  busy.value = true;
  try {
    await A.aiCodeRevoke();
    await load();
    toast(t('settings.aiCodeRevoked'), 'info');
  } catch (e) {
    toastErr(e, t('settings.verifyFailed'));
  } finally {
    busy.value = false;
  }
}

async function toggle(on) {
  busy.value = true;
  try {
    Object.assign(st, (await A.aiCodeSetEnabled({ enabled: on })) || {});
    toastOk(on ? t('settings.aiCodeOnToast') : t('settings.aiCodeOffToast'));
  } catch (e) {
    toastErr(e, t('settings.aiCodeNeedSet'));
    await load();
  } finally {
    busy.value = false;
  }
}

async function copyPrompt() {
  try {
    await A.copyText(promptText.value);
    toastOk(t('common.copied'));
  } catch (e) {
    toastErr(e, t('settings.apiCopyFailed'));
  }
}

onMounted(load);

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 工具页卡片化：暴露 load 供全局刷新广播重读，暴露 status 供卡片徽标单一来源展示（不另起一份状态读取）。 */
defineExpose({
  load,
  status: computed(() => ({
    on: !!st.canWrite,
    label: st.canWrite ? t('settings.aiCodeStatusCanWrite') : t('settings.aiCodeStatusCannotWrite')
  }))
});
</script>

<style scoped>
.ai-warn {
  font-size: var(--fs-sm);
  line-height: 1.65;
  color: var(--text-2);
  background: var(--danger-weak);
  border-left: 3px solid var(--danger);
  border-radius: 0 8px 8px 0;
  padding: 10px 14px;
  margin: 12px 0 0;
}
.ai-warn b {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--danger);
  font-weight: var(--fw-semibold);
}
.ai-warn ol {
  margin: 8px 0 10px;
  padding-left: 20px;
}
.ai-warn li {
  margin-bottom: 6px;
}
.ai-ack {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  color: var(--text);
}
.ai-actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}
.ai-switch {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  cursor: pointer;
}
.ai-prompt {
  margin-top: 14px;
  border-top: 1px dashed var(--border);
  padding-top: 12px;
}
.ai-prompt-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: 13px;
}
.ai-prompt-body {
  display: block;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-2);
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.413 · AI 提示框圆角 6px 归一到 --radius-xs */
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-xs);
  padding: 8px 10px;
  white-space: pre-wrap;
  word-break: break-word;
}
/* 与 OpCodeSection 的「只显示一次」面板共用同一套观感 */
.op-issued {
  margin-top: 16px;
  border-top: 1px dashed var(--border);
  padding-top: 16px;
}
.op-issued h4 {
  margin: 0 0 10px;
  font-size: 13px;
  font-weight: var(--fw-semibold);
}
/* ★ CloseBook.402：.op-code 随一次性新码改用 TokenField(hero) 一并删除。 */
</style>
