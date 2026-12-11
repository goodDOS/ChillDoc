<template>
  <!-- 本地接口（MCP）：让外部 AI 客户端接入这台机器的文档库。
       放在「安全」栏目而不是「数据」栏目 —— 它本质是访问控制：
       谁能在没有人在场的情况下读走全库内容。 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 设置页重设计：整块变成有名字的 region，状态进 aria-live（AI 不需截图判断「开没开」） -->
  <div class="card sec api-sec" role="region" :aria-label="t('settings.apiTitle')">
    <h3>
      {{ t('settings.apiTitle') }}
      <span class="badge" :class="st.running ? 'ok' : 'warn'" role="status" aria-live="polite">{{
        st.running ? t('settings.apiRunning') : t('settings.apiStopped')
      }}</span>
    </h3>
    <p class="dim">{{ t('settings.apiDesc') }}</p>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 开关改 role=switch + aria-checked：AI 快照直接读到「开关/开或关」，不再从 checkbox 猜语义 -->
    <label class="api-switch">
      <span class="switch" :class="{ on: st.enabled }">
        <input type="checkbox" role="switch" :aria-checked="!!st.enabled" :aria-label="t('settings.apiEnable')" :checked="st.enabled" :disabled="busy" @change="toggle($event.target.checked)" />
        <span class="ball"></span>
      </span>
      <span>{{ t('settings.apiEnable') }}</span>
    </label>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 删除 MCP 全权调试开关：全权能力并入 AI 测试账户。
     *  登录 AI 账户即全权（mcp-debug.isActive() 读账户 kind），不再有独立开关。
     *  这里只保留一条只读状态说明，让 AI 账户用户知道自己当前的身份/权限边界；真人账户不显示。 -->
    <div v-if="fullDebug.active" class="full-identity" role="status" aria-live="polite" :aria-label="t('settings.fullIdentityTitle')">
      <Icon name="key" :size="14" />
      <span>{{ t('settings.fullIdentityTip') }}</span>
      <code class="full-identity-id">{{ String(fullDebug.id).slice(0, 8) }}</code>
    </div>

    <template v-if="st.enabled">
      <!-- 端点：只读展示，不从渲染层拼（端口唯一来源在主进程） -->
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 连接信息改语义列表：AI 快照能读出「这是四项键值」，不是一堆散文本 -->
      <div class="kv" role="list">
        <div class="kv-row" role="listitem">
          <span>{{ t('settings.apiEndpoint') }}</span>
          <code>{{ st.url || t('settings.apiNotListening') }}</code>
        </div>
        <div class="kv-row" role="listitem">
          <span>{{ t('settings.apiScope') }}</span>
          <code>{{ t('settings.apiScopeVal') }}</code>
        </div>
        <div class="kv-row" role="listitem">
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 工具页与浮窗同源展示「谁在接入、哪个模型」；模型未声明就写未声明，不拿 UA 猜 -->
          <span>{{ t('settings.apiPeer') }}</span>
          <code>{{ st.peer && st.peer.program ? st.peer.program : t('settings.apiPeerNone') }}</code>
        </div>
        <div class="kv-row" role="listitem" v-if="st.peer && st.peer.program">
          <span>{{ t('settings.apiPeerModel') }}</span>
          <code>{{ st.peer.model || t('settings.apiPeerUnset') }}</code>
        </div>
      </div>

      <p class="dim api-tip">{{ t('settings.apiReadOnlyTip') }}</p>

      <!-- ★ CloseBook.402：改用全局 TokenField（用户原话「所有令牌显示改为这种结构」）。
           原 .api-token-row 是 readonly input + 两个独立按钮，与共享抽屉的令牌
           长得不一样；现在两处共用同一个组合控件，复制逻辑也一并收归组件。
           重置仍走本页 resetToken（带后端换发），不绕过封装。 -->
      <label class="field-label">{{ t('settings.apiToken') }}</label>
      <TokenField
        :value="token"
        :copy-label="t('common.copyToken')"
        :refresh-label="t('common.refreshToken')"
        :busy="busy"
        @copied="toast(t('settings.apiCopied'))"
        @copy-failed="toastErr($event, t('settings.apiCopyFailed'))"
        @refresh="resetToken"
      />
      <p class="dim api-tip">{{ t('settings.apiTokenTip') }}</p>

      <!-- 按客户端生成配置：各家的字段名与传输类型写法不同，不能一份通用 -->
      <label class="field-label">{{ t('settings.apiClientLabel') }}</label>
      <!-- ★ CloseBook.402：接入全局 .field-inline，下拉与「复制配置」等高 -->
      <div class="api-cfg-row field-inline">
        <Dropdown
          class="api-client"
          :model-value="client"
          :options="clientOpts"
          :placeholder="t('settings.apiClientPick')"
          @update:model-value="pickClient"
        />
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 复制配置给可访问名称与原生 type，AI/读屏不必从图标猜动作 -->
        <button class="btn btn-primary" type="button" :aria-label="t('settings.apiCopyConfig')" @click="copyConfig">
          <Icon name="copy" :size="16" /> {{ t('settings.apiCopyConfig') }}
        </button>
      </div>

      <!-- 界面型客户端（千问/豆包）：没有可粘贴的文件，逐项给值 -->
      <div class="kv api-gui" v-if="cfg && cfg.gui">
        <p class="dim api-tip">{{ t('settings.apiConfigGuiHint') }}</p>
        <!-- 配置名改为 cfg.serverKey（带当前用户后缀），与生成的配置片段一致，多账户下可区分；未取到兜底 chilldoc -->
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · GUI 配置名显示带用户后缀的 serverKey -->
        <div class="kv-row">
          <span>{{ t('settings.apiFieldName') }}</span
          ><code>{{ cfg.serverKey || 'chilldoc' }}</code>
        </div>
        <div class="kv-row">
          <span>{{ t('settings.apiFieldType') }}</span
          ><code>streamableHttp / HTTP</code>
        </div>
        <div class="kv-row">
          <span>{{ t('settings.apiFieldUrl') }}</span
          ><code>{{ cfg.url }}</code>
        </div>
        <div class="kv-row">
          <span>{{ t('settings.apiFieldAuth') }}</span
          ><code>Bearer {{ token }}</code>
        </div>
      </div>

      <template v-else-if="cfg">
        <div class="kv api-gui" v-if="cfg.file">
          <div class="kv-row">
            <span>{{ t('settings.apiConfigPath') }}</span
            ><code>{{ cfg.file }}</code>
          </div>
        </div>
        <pre class="api-code" :aria-label="t('settings.apiClientLabel')">{{ cfg.text }}</pre>
      </template>

      <!-- 每个客户端的专属注意事项（桥接、字段名陷阱、云端不可达等） -->
      <p class="dim api-tip api-note" v-if="noteKey">{{ t(noteKey) }}</p>
      <p class="dim api-tip">{{ t('settings.apiConfigTip') }}</p>
    </template>

    <!-- 安全边界：把"它不能做什么"写在明面上，避免用户以为开了就能让 AI 改文档 -->
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 安全边界标为 note：AI 读到它就知道这是限制说明，不是按钮 -->
    <div class="warn-box warn-box--warn" role="note">
      <b><Icon name="warn" :size="14" /> {{ t('settings.apiLimitTitle') }}</b>
      <span>{{ t('settings.apiLimitBody') }}</span>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import Icon from '../Icon.vue';
import Dropdown from '../Dropdown.vue';
import TokenField from '../TokenField.vue';
import { A } from '../../api';
import { t } from '../../i18n';
import { toast, toastOk, toastErr } from '../../feedback';

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · peer 初值：状态快照里带当前接入方（server.status 同源） */
const st = reactive({ enabled: false, running: false, port: 0, url: '', hasToken: false, peer: null });
const token = ref('');
const busy = ref(false);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 全权身份态（不再是开关）：登录 AI 测试账户时 active=true，
 * 由 apiFullDebugStatus 读取，仅用于显示「当前为 AI 全权身份」的只读说明。 */
const fullDebug = reactive({ active: false, id: null, debugErrors: false });
/* 当前选中的客户端 id 与生成结果。cfg 为 null 表示还没生成过。 */
const client = ref('workbuddy');
const clients = ref([]);
const cfg = ref(null);
/* 专属注意事项的 i18n key：客户端 id 首字母大写拼后缀，缺省则不显示 */
const noteKey = computed(() => (cfg.value && cfg.value.note ? `settings.apiNote${cfg.value.note}` : ''));

const clientOpts = computed(() =>
  clients.value.map(c => ({ value: c.id, label: t(`settings.apiClient${cap(c.id)}`) }))
);

/** id → i18n key 片段：'claudeBridge' → 'ClaudeBridge'，'vscode' → 'Vscode' */
function cap(id) {
  return id.charAt(0).toUpperCase() + id.slice(1);
}

async function pickClient(id) {
  client.value = id;
  await genConfig();
}

/** 只生成不复制：用户切换下拉时想要先看一眼，不该顺手塞进剪贴板 */
async function genConfig() {
  try {
    cfg.value = await A.apiClientConfig({ client: client.value });
  } catch (e) {
    cfg.value = null;
    toastErr(e, t('settings.apiLoadFailed'));
  }
}

async function load() {
  try {
    Object.assign(st, await A.apiStatus());
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 同步全权身份态（登录 AI 账户时为 true，只读展示） */
    Object.assign(fullDebug, await A.apiFullDebugStatus());
    token.value = (await A.apiToken()).token || '';
    if (!clients.value.length) {
      clients.value = await A.apiClients();
      /* 恢复到上次选的客户端，默认第一个（WorkBuddy） */
      const saved = client.value;
      if (!clients.value.some(c => c.id === saved) && clients.value.length) client.value = clients.value[0].id;
    }
    await genConfig();
  } catch (e) {
    toastErr(e, t('settings.apiLoadFailed'));
  }
}

async function toggle(on) {
  busy.value = true;
  try {
    const r = await A.apiSetEnabled({ enabled: on });
    if (on && r && r.ok === false) {
      // 端口全被占等启动失败：如实报错并回滚开关，不能显示"已开启"却连不上
      toastErr(new Error(r.error || ''), t('settings.apiStartFailed'));
      await load();
      return;
    }
    await load();
    if (on) toastOk(t('settings.apiStarted'));
    else toastOk(t('settings.apiStoppedToast'));
  } catch (e) {
    toastErr(e, t('settings.apiStartFailed'));
    await load();
  } finally {
    busy.value = false;
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 删除 toggleFullDebug：全权不再有开关，身份由登录的 AI 账户决定 */

async function resetToken() {
  busy.value = true;
  try {
    const r = await A.apiResetToken();
    token.value = r.token;
    toast(t('settings.apiTokenReset'));
  } catch (e) {
    toastErr(e, t('settings.apiResetFailed'));
  } finally {
    busy.value = false;
  }
}

async function copyConfig() {
  try {
    /* 界面型客户端没有可复制的配置，复制开关本身的地址即可 —— 比什么都不做有用 */
    if (!cfg.value) await genConfig();
    const text = cfg.value && cfg.value.text ? cfg.value.text : cfg.value ? cfg.value.url : '';
    if (!text) return;
    /* ★ CloseBook.402：复制走主进程 clipboard（沙盒 / file:// 下最可靠），
       不复用 TokenField 的 navigator.clipboard —— 那是令牌专用、且必须带
       copied/copy-failed 反馈；这里复制的是配置片段，成功文案也不同。
       两者是不同语义，不强行抽成一个。 */
    await A.copyText({ text });
    toast(t('settings.apiConfigCopied'));
  } catch (e) {
    toastErr(e, t('settings.apiCopyFailed'));
  }
}

/* ★ CloseBook.402：原 copy(text) 已删 —— 复制动作收归 TokenField（全站唯一实现），
   本页只通过 @copied / @copy-failed 给反馈。copyConfig 复制的是配置片段，仍保留。 */

onMounted(load);

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 工具页卡片化：暴露 load 供全局刷新广播重读，暴露 status 供卡片徽标单一来源展示（不另起一份状态读取）。 */
defineExpose({
  load,
  status: computed(() => ({
    on: !!st.running,
    label: st.running ? t('settings.apiRunning') : t('settings.apiStopped')
  }))
});
</script>

<style scoped>
.api-switch {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 12px 0;
  cursor: pointer;
  font-size: 13px;
}
/* ★ CloseBook.402：.api-token-row / .api-token 随实现一起删除 ——
   令牌值现在由全局 TokenField 的 .tf-value 承载（等宽、折行、不省略）。 */
.api-tip {
  margin-top: 6px;
  font-size: var(--fs-xs);
  line-height: 1.6;
}
/* 客户端选择 + 复制按钮同排；窄屏时按钮换行到下一行，不挤压下拉 */
.api-cfg-row {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.api-client {
  flex: 1;
  min-width: 200px;
}
/* 配置片段：等宽、可横向滚动、可整段选中复制 */
.api-code {
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  line-height: 1.6;
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px;
  margin: 0 0 10px;
  overflow-x: auto;
  white-space: pre;
  user-select: all;
}
.api-gui {
  margin-bottom: 10px;
}
.api-note {
  color: var(--warn);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 全权身份只读说明：取代旧的全权调试开关（警示块）。
 * 只改语义与配色：AI 账户=全权是既定事实，用中性提示色而非危险色，表示这是身份说明而非高危开关。 */
.full-identity { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 8px 0; padding: 8px 10px; border: 1px solid var(--border); border-left: 3px solid var(--accent); border-radius: var(--radius-sm); background: var(--surface-2); font-size: var(--fs-xs); }
.full-identity-id { margin-left: auto; font-family: var(--font-mono); color: var(--text-3); }
/* .warn-box 已收敛到 styles/components.css（与解锁页/用户选择页共用） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 设置页重设计：状态徽标与标题同行、开关成卡、连接信息成列表。
   只调间距/底色/边框，不改任何结构与主题色 —— 延续「主题只改色不改结构」。 */
.api-sec > h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.api-sec > .api-switch {
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}
.api-sec .kv[role='list'] .kv-row {
  padding: 5px 2px;
}
/* 截图实证：flex 里长地址/令牌不收缩会被裁，code 与 label 都要允许缩 */
.api-sec .kv-row > * { min-width: 0; }
.api-sec .kv[role='list'] .kv-row + .kv-row {
  border-top: 1px solid var(--border);
}
.api-sec :focus-visible {
  outline: 2px solid var(--accent, var(--ok));
  outline-offset: 2px;
}
</style>
