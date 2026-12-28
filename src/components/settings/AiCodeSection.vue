<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · AI 操作码面板重构：用共享 .tool-sec/.warn-box/.tool-row/.tool-tip 取代页面卡片，
       * 信息层级：说明 → 当前状态徽标 → 风险确认 → 设置/撤销动作 → 启用开关 → 提示词；警告块保留但改用程序既有 .warn-box 样式。 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 向静态站源面板看齐：分区标题改共享 .tool-sec-title（12px / text-2），启用行去卡片框（扁平细线风格） -->
  <section class="tool-sec ai-code" role="region" :aria-label="t('settings.aiCodeTitle')">
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 区标题由 <h3 class="tool-head"><Icon key/></h3> 改为共享 .tool-sec-title 纯标题（去图标与旧标题样式，对齐静态站源 .ss-sec-title） -->
    <h3 class="tool-sec-title ai-title">{{ t('settings.aiCodeTitle') }}</h3>
    <p class="tool-desc">{{ t('settings.aiCodeDesc') }}</p>

    <!-- 当前状态：has / allowed / canWrite 三者由主进程算好，前端只显示 -->
    <div class="tool-badges">
      <span class="badge" :class="st.canWrite ? 'ok' : 'warn'">
        {{ st.canWrite ? t('settings.aiCodeStatusCanWrite') : t('settings.aiCodeStatusCannotWrite') }}
      </span>
      <span class="badge" v-if="st.has">{{ st.mask }}</span>
      <span class="badge" v-else>{{ t('settings.opNotSet') }}</span>
    </div>

    <!-- 4 条风险：必须在开开关之前读完并勾选，不能让"点一下就好了"成为默认路径 -->
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 风险块改用共享 .warn-box（与安全边界提示同源），只保留列表与勾选行的局部样式 -->
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 风险列表保留为纯提示（去勾选后不再拦路） -->
    <div class="warn-box ai-warn" role="note">
      <b><Icon name="warn" :size="14" /> {{ t('settings.aiCodeWarnTitle') }}</b>
      <ol>
        <li>{{ t('settings.aiCodeWarn1') }}</li>
        <li>{{ t('settings.aiCodeWarn2') }}</li>
        <li>{{ t('settings.aiCodeWarn3') }}</li>
        <li>{{ t('settings.aiCodeWarn4') }}</li>
      </ol>
    </div>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 取消风险确认勾选与「撤销 AI 专用码」按钮：风险列表只作提示不拦路；重置已有验身份（改码验证）兜底，撤销属多余路径 -->
    <div class="ai-actions tool-actions">
      <button class="btn" :disabled="busy" @click="reset">
        <Icon name="edit" :size="15" /> {{ st.has ? t('settings.aiCodeReset') : t('settings.aiCodeSet') }}
      </button>
    </div>

    <!-- 开关：必须已有码即可开；风险确认勾选 B522 起取消，点开关即生效 -->
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 开关行卡片化（左标题+状态说明、右滑动开关），与 MCP 开关行同一套 .tool-row -->
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 启用开关行去卡片框（原 .tool-row 边框/底色移除），改为扁平行，对齐静态站源细线风格 -->
    <div class="ai-switch-row">
      <div class="ai-switch-main">
        <span class="ai-switch-title">{{ t('settings.aiCodeEnable') }}</span>
        <span class="tool-desc">{{ st.allowed ? t('settings.aiCodeOn') : t('settings.aiCodeOff') }}</span>
      </div>
      <label class="ai-switch">
        <span class="switch" :class="{ on: st.allowed }">
          <input
            type="checkbox"
            role="switch"
            :aria-checked="!!st.allowed"
            :aria-label="t('settings.aiCodeEnable')"
            :checked="st.allowed"
            :disabled="switchDisabled"
            @change="toggle($event.target.checked)"
          />
          <span class="ball"></span>
        </span>
      </label>
    </div>
    <p class="tool-tip" v-if="!st.has">{{ t('settings.aiCodeNeedSet') }}</p>

    <p class="tool-tip">{{ t('settings.aiCodeMaskTip') }}</p>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · 一次性新码展示改由全局 OpCodeResetDialog 承担
         * （与人工操作码同一套：自填+重复+验身份+抄录确认），本卡片不再自写 issued 面板。 -->

    <!-- 可粘贴给 AI 的说明：省得用户自己想怎么交代"要索要码、别复述" -->
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.532 · 用户「说明文复制按钮移到方框里」：标题独占一行，复制按钮从标题右侧移进说明方框内（右上角浮层，文本右侧留白避让） -->
    <div class="ai-prompt" v-if="st.has">
      <b class="ai-prompt-title">{{ t('settings.aiCodePromptHint') }}</b>
      <div class="ai-prompt-box">
        <code class="ai-prompt-body">{{ promptText }}</code>
        <button class="btn btn-icon ai-prompt-copy" type="button" @click="copyPrompt" :aria-label="t('common.copy')" :title="t('common.copy')">
          <Icon name="copy" :size="14" />
        </button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { A } from '../../api';
import Icon from '../Icon.vue';
import { t } from '../../i18n';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 取消撤销码按钮后不再用 toast()，只保留 toastOk/toastErr（lint 无未使用导入） */
import { toastOk, toastErr } from '../../feedback';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · AI 码设置/重置复用全局操作码弹窗（kind=aicode），
 * 不再本卡片自写一次性展示面板；删去 TokenField import（面板已移到弹窗）。 */
import { openOpcodeReset } from '../../composables/useGlobalDialogs';

const st = reactive({ has: false, mask: '', allowed: false, canWrite: false });
const busy = ref(false);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 开关禁用条件单一来源：风险确认勾选（acked）取消后只依赖「忙」或「无码」；有码即可直接开 */
const switchDisabled = computed(() => busy.value || (!st.allowed && !st.has));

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
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 局部样式只留风险列表/勾选行/提示词框；外框与开关行交给共享 .warn-box/.tool-row */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 启用开关行去卡片框：扁平行（左文右开关），对齐静态站源细线分隔风格 */
.ai-title {
  margin: 0;
}
.ai-switch-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.ai-switch-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ai-switch-title {
  font-size: 12px;
  font-weight: var(--fw-semibold);
  color: var(--text-2);
}
.ai-warn ol {
  margin: 2px 0 8px;
  padding-left: 20px;
  font-size: var(--fs-sm);
  line-height: 1.65;
}
.ai-warn li {
  margin-bottom: 5px;
}
.ai-warn li:last-child {
  margin-bottom: 0;
}
.ai-switch {
  display: inline-flex;
  align-items: center;
  flex: none;
  cursor: pointer;
}
.ai-actions {
  margin: 0;
}
.ai-prompt {
  border-top: 1px dashed var(--border);
  padding-top: 12px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.532 · 说明标题独立成行；方框内左上文本 + 右上复制按钮（按钮 32×32 走全局 .btn-icon） */
.ai-prompt-title {
  display: block;
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: var(--fw-semibold);
  color: var(--text);
}
.ai-prompt-box {
  position: relative;
}
.ai-prompt-copy {
  position: absolute;
  top: 4px;
  right: 4px;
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
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.532 · 右侧留 42px 给方框内复制按钮，长文本不压按钮 */
  padding: 8px 42px 8px 10px;
  min-height: 34px;
  box-sizing: border-box;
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
