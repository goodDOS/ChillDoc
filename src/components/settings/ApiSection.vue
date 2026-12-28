<!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · MCP 面板向静态站源面板看齐：细线分区、无框排版；取消「配置内容与令牌」「运行诊断」两处折叠（仅保留「工具目录」折叠），折叠内容直出 -->
<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.525 · MCP 内容页重做为「状态 → 连接概况 → 1 复制客户端配置 → 2 访问令牌 → 折叠诊断」四段式任务流；
       *   主路径只突出一个主 CTA，长配置 JSON 与 36 条工具目录默认折叠（详见 docs/规格-CloseBook.525-工具内容页重做.md）。 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 去掉外层 .card.sec，改用 .tool-sec 共享区块样式 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 设置页重设计：整块变成有名字的 region，状态进 aria-live -->
  <section class="tool-sec api-sec" role="region" :aria-label="t('settings.apiTitle')">
    <!-- 0 状态区：启停开关与真实运行态同源；细线分区首段无卡片框 -->
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 状态区包入 .api-group 细线分区容器（无卡片框，对齐静态站源 .ss-sec） -->
    <div class="api-group">
      <div class="api-enable-row">
        <div class="api-enable-main">
          <span class="tool-sec-title">
            {{ t('settings.apiEnable') }}
            <span class="badge" :class="st.running ? 'ok' : 'warn'" role="status" aria-live="polite">{{
              st.running ? t('settings.apiRunning') : t('settings.apiStopped')
            }}</span>
          </span>
          <span class="tool-desc">{{ t('settings.apiDesc') }}</span>
        </div>
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 开关 role=switch + aria-checked：AI 快照直接读开关 -->
        <label class="api-switch">
          <span class="switch" :class="{ on: st.enabled }">
            <input type="checkbox" role="switch" :aria-checked="!!st.enabled" :aria-label="t('settings.apiEnable')" :checked="st.enabled" :disabled="busy" @change="toggle($event.target.checked)" />
            <span class="ball"></span>
          </span>
        </label>
      </div>
    </div>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 全权身份只读说明（AI 测试账户） -->
    <div v-if="fullDebug.active" class="full-identity" role="status" aria-live="polite" :aria-label="t('settings.fullIdentityTitle')">
      <Icon name="key" :size="14" />
      <span>{{ t('settings.fullIdentityTip') }}</span>
      <code class="full-identity-id">{{ String(fullDebug.id).slice(0, 8) }}</code>
    </div>

    <template v-if="st.enabled">
      <!-- 1 连接概况：只读状态 + 就地调整，细线分区去外框（内容与旧版一致） -->
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · MCP 页重排：连接概况独立成块（api-overview 锚点保留） -->
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 连接概况版面重做（解决两列网格的问题）：改单列纵向 kv 行（标签左对齐、值左对齐、控件紧跟值同行），
           *   不再用 auto-fit 两列网格与右对齐 code；修掉「写入通道左对齐、其余右对齐」的锯齿阅读和条件行缺格失衡。
           *   项序按语义三段：接口（服务地址/访问范围）→ 通道（端口/写入通道）→ 身份（当前接入/接入模型）。 -->
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 连接概况包入 .api-group 细线分区（与状态区/诊断区相邻处 16px + 1px 分隔线） -->
      <div class="api-group">
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 连接概况新增分区标题（.tool-sec-title / 新键 settings.apiOverview），对齐静态站源分区标题 -->
        <div class="tool-sec-title">{{ t('settings.apiOverview') }}</div>
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · 连接概况独立成块锚点保留；Beta.540 在其上方新增 tool-sec-title 分区标题（标注紧贴锚点，保持归因可定位） -->
        <div class="kv api-overview api-stats" role="list">
          <div class="kv-row" role="listitem">
            <span>{{ t('settings.apiEndpoint') }}</span>
            <code class="api-val">{{ st.url || t('settings.apiNotListening') }}</code>
          </div>
          <div class="kv-row" role="listitem">
            <span>{{ t('settings.apiScope') }}</span>
            <span class="api-val">{{ t('settings.apiScopeVal') }}</span>
          </div>
          <div class="kv-row" role="listitem">
            <span>{{ t('settings.apiPort') }}</span>
            <span class="api-port-row">
              <input v-model.number="portInput" class="input api-port-input" type="number" min="1" max="65535" :aria-label="t('settings.apiPort')" :disabled="portBusy" />
              <button class="btn btn-sm" type="button" :disabled="portBusy || Number(portInput) === Number(st.port)" @click="applyPort">
                {{ t('settings.apiPortApply') }}
              </button>
            </span>
          </div>
          <div class="kv-row" role="listitem">
            <span>{{ t('settings.apiWriteChannel') }}</span>
            <span class="api-wc-row">
              <span class="badge" :class="wc.paused ? 'warn' : 'ok'">{{ wc.paused ? t('settings.apiWcPaused') : t('settings.apiWcWritable') }}</span>
              <button v-if="st.running" class="btn btn-sm" type="button" @click="togglePause">
                <Icon :name="wc.paused ? 'rotate-cw' : 'pause'" :size="13" />
                {{ wc.paused ? t('tools.mcpResume') : t('tools.mcpPause') }}
              </button>
            </span>
          </div>
          <div class="kv-row" role="listitem">
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 连接信息加接入方（程序/模型）快照 -->
            <span>{{ t('settings.apiPeer') }}</span>
            <code class="api-val">{{ (st.peer && (st.peer.tool || st.peer.program)) || t('settings.apiPeerNone') }}</code>
          </div>
          <div class="kv-row" role="listitem" v-if="st.peer && (st.peer.tool || st.peer.program)">
            <span>{{ t('settings.apiPeerModel') }}</span>
            <code class="api-val">{{ st.peer.declared && st.peer.model ? st.peer.model : t('settings.apiPeerUnset') }}</code>
          </div>
        </div>
      </div>

      <!-- 2 主操作：目标客户端 + 配置内容与令牌（原折叠展开直出，唯一主 CTA 不变） -->
      <div class="api-step">
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 用户「1 字标是多余的」：删掉步骤编号圆标，只留「目标客户端」分区标签 -->
        <div class="api-step-head">
          <span class="field-label">{{ t('settings.apiClientLabel') }}</span>
        </div>
        <div class="api-cfg-row field-inline">
          <Dropdown class="api-client" :model-value="client" :options="clientOpts" :placeholder="t('settings.apiClientPick')" @update:model-value="pickClient" />
          <button class="btn btn-primary" type="button" :aria-label="t('settings.apiCopyConfig')" @click="copyConfig">
            <Icon name="copy" :size="16" /> {{ t('settings.apiCopyConfig') }}
          </button>
        </div>
        <div class="api-config">
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.532 · 用户「配置文件位置是多余的，表述错误的」：折叠标题改名「配置内容与令牌」（不再把仅文件名的 mcp.json 当位置，也不重复展示）；删掉折叠内重复的「配置文件位置」kv 行 -->
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 「配置内容与令牌」折叠取消，改作小标题直出（原折叠内三块直接可见） -->
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.532 · 该标题沿用配置内容与令牌文案（apiConfigDetail），折叠取消后仍由本条标注承接 Beta.532 语义 -->
          <span class="api-subtitle">{{ t('settings.apiConfigDetail') }}</span>
          <div class="kv api-gui" v-if="cfg && cfg.gui">
            <p class="tool-tip">{{ t('settings.apiConfigGuiHint') }}</p>
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · 界面型客户端（千问/豆包）逐项展示字段值 -->
            <div class="kv-row">
              <span>{{ t('settings.apiFieldName') }}</span><code>{{ cfg.serverKey || 'chilldoc' }}</code>
            </div>
            <div class="kv-row">
              <span>{{ t('settings.apiFieldType') }}</span><code>streamableHttp / HTTP</code>
            </div>
            <div class="kv-row">
              <span>{{ t('settings.apiFieldUrl') }}</span><code>{{ cfg.url }}</code>
            </div>
            <div class="kv-row">
              <span>{{ t('settings.apiFieldAuth') }}</span><code>Bearer {{ token }}</code>
            </div>
          </div>
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.532 · 配置文件型客户端只展示配置片段（文件名不再当「位置」显示）；GUI 型走上方逐项字段 -->
          <template v-else-if="cfg">
            <pre class="tool-code api-code" :aria-label="t('settings.apiClientLabel')">{{ cfg.text }}</pre>
          </template>
          <p class="tool-tip api-note" v-if="noteKey">{{ t(noteKey) }}</p>
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.527 · 令牌整合进目标客户端折叠详情：
 *   Bearer 已含在上方配置片段/GUI 字段里，不再单独展示明文块；重置入口与后果提示就近放置（纯文字按钮，与 TokenField 同源语义） -->
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 原折叠详情改为直出区块，令牌重置区随区块行内展示（保留细线分隔） -->
          <div class="api-token-inline">
            <button class="btn btn-sm" type="button" :disabled="busy" @click="resetToken">{{ t('common.refreshToken') }}</button>
            <p class="tool-tip">{{ t('settings.apiTokenTip') }}</p>
          </div>
        </div>
        <p class="tool-tip">{{ t('settings.apiConfigTip') }}</p>
      </div>

      <!-- 3 运行诊断：原折叠整体展开；仅「工具目录」保留折叠（长清单按需展开） -->
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 诊断区去折叠框直接可见，仅内部工具目录 details 保留 -->
      <div class="api-group api-diag">
        <div class="tool-sec-title">{{ t('settings.apiDiagTitle') }}</div>
        <div class="api-block">
          <div class="api-subhead">
            <span class="field-label">{{ t('settings.apiSelfCheck') }}</span>
            <button class="btn btn-sm" type="button" :disabled="selfCheck.busy" @click="runCheck">
              <Icon name="shield" :size="13" /> {{ selfCheck.busy ? t('settings.apiSelfCheckRunning') : t('settings.apiSelfCheck') }}
            </button>
          </div>
          <div v-if="selfCheck.ran" class="api-check-list" role="list">
            <div v-for="it in selfCheck.items" :key="it.id" class="api-check-row" role="listitem">
              <Icon :name="it.ok ? 'check' : 'x'" :size="13" />
              <span class="api-check-label">{{ checkLabels[it.id] ? t(checkLabels[it.id]) : it.id }}</span>
              <span class="badge" :class="it.ok ? 'ok' : 'warn'">{{ it.ok ? t('settings.apiCheckOk') : t('settings.apiCheckBad') }}</span>
              <code v-if="it.detail" class="api-check-detail">{{ it.detail }}</code>
            </div>
          </div>
        </div>

        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 唯一保留的折叠：工具目录（长清单按需展开）；其余两处折叠已取消直出 -->
        <details class="api-catalog" v-if="catalog.total">
          <summary>{{ t('settings.apiCatalogTitle', { n: catalog.total }) }}</summary>
          <p class="tool-tip">{{ t('settings.apiCatalogDesc') }}</p>
          <div v-for="g in catalogGroups" :key="g.id" class="api-catalog-group">
            <div class="tool-head">{{ t(g.labelKey) }} <span class="badge">{{ g.rows.length }}</span></div>
            <ul class="api-catalog-list">
              <li v-for="r in g.rows" :key="r.name">
                <code>{{ r.name }}</code><span>{{ r.description }}</span>
              </li>
            </ul>
          </div>
        </details>

        <div class="api-block api-recent">
          <div class="api-subhead">
            <span class="field-label">{{ t('settings.apiRecentTitle') }}</span>
            <button class="btn btn-sm" type="button" @click="openAudit">
              <Icon name="clock" :size="13" /> {{ t('settings.apiRecentViewAudit') }}
            </button>
          </div>
          <div v-if="recent.length" class="api-recent-list" role="list">
            <div v-for="(r, i) in recent" :key="i" class="api-recent-row" role="listitem">
              <span class="badge" :class="r.ok ? 'ok' : 'warn'">{{ r.ok ? t('settings.apiCheckOk') : t('settings.apiCheckBad') }}</span>
              <code class="api-recent-tool">{{ r.tool || r.method }}</code>
              <span class="api-recent-ms">{{ r.ms }} ms</span>
              <span class="api-recent-time">{{ fmtTime(r.time) }}</span>
            </div>
          </div>
          <p v-else class="tool-tip">{{ t('settings.apiRecentEmpty') }}</p>
        </div>

        <p class="tool-tip">{{ t('settings.apiModelTip') }}</p>
      </div>
    </template>

    <div class="warn-box warn-box--warn" role="note">
      <b><Icon name="warn" :size="14" /> {{ t('settings.apiLimitTitle') }}</b>
      <span>{{ t('settings.apiLimitBody') }}</span>
    </div>
  </section>
</template>

<script setup>
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 引入 usePolling：当前接入轮询（卸载自动收尾，单一来源） */
import { ref, reactive, computed, onMounted } from 'vue';
import { usePolling } from '../../composables/usePolling';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.533 · 卡片状态派生收敛到 utils/toolStatus（与主窗 ToolsPage 同一份判据） */
import { mcpCardStatus } from '../../utils/toolStatus';
import Icon from '../Icon.vue';
import Dropdown from '../Dropdown.vue';
import { A } from '../../api';
import { t } from '../../i18n';
import { toast, toastOk, toastErr } from '../../feedback';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 最近调用区「查看审计」跳转到设置页审计分节 */
import { goto } from '../../store';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 最近调用时间显示复用 timefmt.padTime（前端时间格式单一来源，不内联 padStart） */
import { padTime } from '../../utils/timefmt';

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
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 浮层补完所需状态：端口草稿 / 写通道 / 自检结果 / 最近调用 / 工具目录 */
const portInput = ref(0);
const portBusy = ref(false);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.518 · 已保存态：本会话内至少应用过一次端口（或初始状态载入），且当前无未保存改动 */
const savedOnce = ref(false);
const wc = reactive({ owner: '', paused: false, epoch: 0, exclusive: false });
const selfCheck = reactive({ busy: false, ran: false, ok: true, items: [] });
const recent = ref([]);
const catalog = ref({ total: 0, counts: {}, rows: [] });
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 自检项 id → 文案 key 映射（静态表，未知 id 原样显示） */
const checkLabels = {
  running: 'settings.apiCheckRunning',
  token: 'settings.apiCheckToken',
  account: 'settings.apiCheckAccount',
  writeChannel: 'settings.apiCheckWriteChannel',
  tools: 'settings.apiCheckTools',
  loopback: 'settings.apiCheckLoopback'
};
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 工具目录按四组派生展示（顺序固定：只读→写入→删除确认→界面操作） */
const catalogGroups = computed(() => {
  const specs = [
    { id: 'read', labelKey: 'settings.apiCatalogRead' },
    { id: 'write', labelKey: 'settings.apiCatalogWrite' },
    { id: 'confirm', labelKey: 'settings.apiCatalogConfirm' },
    { id: 'ui', labelKey: 'settings.apiCatalogUi' }
  ];
  return specs
    .map(sp => ({ ...sp, rows: (catalog.value.rows || []).filter(r => r.group === sp.id) }))
    .filter(g => g.rows.length);
});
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
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · load 同步读端口草稿、写通道、最近调用与工具目录（与状态同一轮重读） */
    portInput.value = st.port;
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.518 · 应用端口成功后 load 重读回落：此时无未保存改动，视为「已保存」态 */
    savedOnce.value = true;
    const [wcRes, recentRes, catRes] = await Promise.all([A.apiWriteChannelStatus(), A.apiRecentCalls(), A.apiToolCatalog()]);
    Object.assign(wc, wcRes || {});
    recent.value = Array.isArray(recentRes) ? recentRes : [];
    if (catRes) catalog.value = catRes;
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

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 应用端口：校验 1–65535 → 主进程 setPort（运行中重启，失败回滚原端口）→ 重读状态 */
async function applyPort() {
  const n = Number(portInput.value);
  if (!Number.isInteger(n) || n < 1 || n > 65535) {
    toastErr(t('settings.apiPortInvalid'), t('settings.apiPortFailed'));
    return;
  }
  portBusy.value = true;
  try {
    const r = await A.apiSetPort({ port: n });
    if (!r || r.ok === false) {
      toastErr(t(r && r.code === 'PORT_IN_USE' ? 'settings.apiPortInUse' : 'settings.apiPortStartFailed'), t('settings.apiPortFailed'));
      await load();
      return;
    }
    await load();
    toastOk(t('settings.apiPortApplied', { port: r.port }));
  } catch (e) {
    toastErr(e, t('settings.apiPortFailed'));
    await load();
  } finally {
    portBusy.value = false;
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 写入通道快捷暂停/恢复（与工作浮窗同一组 IPC） */
async function togglePause() {
  try {
    if (wc.paused) await A.apiMcpResume();
    else await A.apiMcpPause();
    await load();
  } catch (e) {
    toastErr(e, t('settings.apiLoadFailed'));
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 运行连接自检并展示逐项结果 */
async function runCheck() {
  selfCheck.busy = true;
  try {
    const r = await A.apiSelfCheck();
    selfCheck.items = Array.isArray(r && r.items) ? r.items : [];
    selfCheck.ok = !!(r && r.ok);
    selfCheck.ran = true;
  } catch (e) {
    toastErr(e, t('settings.apiLoadFailed'));
  } finally {
    selfCheck.busy = false;
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 最近调用时间显示（本地时分秒，只用于面板摘要） */
function fmtTime(ms) {
  const d = new Date(Number(ms) || 0);
  return `${padTime(d.getHours())}:${padTime(d.getMinutes())}:${padTime(d.getSeconds())}`;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 跳转设置页审计分节（只读查看，navigation 走 goto 单一入口） */
function openAudit() {
  goto('settings', { sec: 'audit' });
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 删除 toggleFullDebug：全权不再有开关，身份由登录的 AI 账户决定 */

async function resetToken() {
  busy.value = true;
  try {
    const r = await A.apiResetToken();
    token.value = r.token;
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.527 · 重置令牌后立即重生成客户端配置：
     *   配置片段与「复制客户端配置」必须同步为新 Bearer（整合后配置是令牌唯一出口，不能留旧值） */
    await genConfig();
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

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 当前接入实时同步：接入方是程序外的 HTTP 客户端（无推送通道，数据源在程序外）→ 沿用 MCP 浮窗同节奏 1.5s 轮询兜底
 *   （realtime-linkage §4 合规例外：周期具名 + 走 usePolling + 卸载收尾）；只合并 peer，不整页重读，避免覆盖正在输入的端口草稿。 */
const PEER_POLL_MS = 1500;
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · peer 相等判据（仅变化时写 st.peer，避免每 1.5s 触发无意义重渲染）
function samePeer(a, b) {
  return JSON.stringify(a || null) === JSON.stringify(b || null);
}
async function refreshPeer() {
  try {
    const s = await A.apiStatus();
    if (s && !samePeer(s.peer, st.peer)) st.peer = s.peer;
  } catch (e) {
    /* 轮询兜错：单次失败不打断界面，下个周期再取 */
  }
}
const { start: startPeerPoll } = usePolling(refreshPeer, PEER_POLL_MS);
onMounted(() => {
  load();
  startPeerPoll();
});

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 工具页卡片化：暴露 load 供全局刷新广播重读，暴露 status 供卡片徽标单一来源展示（不另起一份状态读取）。 */
defineExpose({
  load,
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.533 · 卡片状态改走共享派生 mcpCardStatus（运行中/未启动口径不变，与主窗卡片同源） */
  status: computed(() => mcpCardStatus(st.running, t)),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 面板未保存判据：端口输入已改但未应用 */
  dirty: computed(() => Number(portInput.value) !== Number(st.port)),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.518 · 面板已保存态：端口已应用且当前无未保存改动（卡片标识单一来源） */
  saved: computed(() => Number(portInput.value) === Number(st.port) && savedOnce.value)
});
</script>

<style scoped>
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · MCP 面板样式向静态站源看齐：细线分区（.api-group）、去外框色块；删除折叠框 .api-disclosure 与卡片底色 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 面板局部样式收敛：只留开关盒、配置行、全权身份的局部排布；其余交给全局 .tool-* / .kv / .warn-box */
.api-switch {
  display: inline-flex;
  align-items: center;
  flex: none;
  cursor: pointer;
}
.api-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.api-block .field-label {
  margin: 0;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 细线分区容器（对齐静态站源 .ss-sec：10px 间距；相邻分区 16px + 1px 分隔线） */
.api-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.api-group + .api-group,
.api-group + .api-step,
.api-step + .api-group {
  padding-top: 16px;
  border-top: 1px solid var(--border);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 启停行去卡片框（原 .tool-row 边框与底色移除），扁平行布局 */
.api-enable-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.api-enable-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
/* 客户端选择 + 复制按钮同排；窄浮窗时按钮换行到下一行，不挤压下拉 */
.api-cfg-row {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
.api-client {
  flex: 1;
  min-width: 160px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 配置内容与令牌直出区块：小标题 + 字段表/配置片段 + 令牌重置 */
.api-config {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 直出小标题样式（12px / semibold / text-2，与 .tool-sec-title 同口径） */
.api-subtitle {
  font-size: 12px;
  font-weight: var(--fw-semibold);
  color: var(--text-2);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 字段表去外框（.kv 的 border/radius/底色置空，仅留行间细线） */
.api-gui {
  margin: 0;
  border: none;
  border-radius: 0;
  background: transparent;
}
.api-gui .kv-row {
  padding: 8px 0;
}
.api-code {
  max-height: 240px;
}
.api-note {
  color: var(--warn);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 全权身份只读说明：取代旧的全权调试开关（警示块）。
 * 只改语义与配色：AI 账户=全权是既定事实，用中性提示色而非危险色，表示这是身份说明而非高危开关。 */
.full-identity { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 10px; border: 1px solid var(--border); border-left: 3px solid var(--accent); border-radius: var(--radius-sm); background: var(--surface-2); font-size: var(--fs-xs); }
.full-identity-id { margin-left: auto; font-family: var(--font-mono); color: var(--text-3); }
/* .warn-box 已收敛到 styles/components.css（与解锁页/用户选择页共用） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 连接信息行在浮窗窄宽下允许换行、焦点环走主题强调色 */
.api-sec .kv-row > * {
  min-width: 0;
}
.api-sec :focus-visible {
  outline: 2px solid var(--accent, var(--ok));
  outline-offset: 2px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 补完区块排版：端口行/写通道行/自检清单/目录/最近调用（全部主题 token） */
.api-port-row,
.api-wc-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}
.api-port-input {
  width: 96px;
  flex: none;
}
.api-subhead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.api-check-list,
.api-recent-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.api-check-row,
.api-recent-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: var(--fs-xs);
  color: var(--text);
  padding: 4px 8px;
  border-radius: var(--radius-xs);
  background: var(--surface-2);
}
.api-check-label {
  flex: 1;
  min-width: 120px;
}
.api-check-detail,
.api-recent-ms,
.api-recent-time {
  font-family: var(--font-mono);
  color: var(--text-3);
  font-size: var(--fs-xs);
}
.api-recent-tool {
  flex: 1;
  min-width: 120px;
  font-size: var(--fs-xs);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 工具目录保留唯一折叠：标题对齐分区小标题（12px / text-2），去折叠框 */
.api-catalog summary {
  cursor: pointer;
  font-size: 12px;
  font-weight: var(--fw-semibold);
  color: var(--text-2);
  padding: 2px 0;
}
.api-catalog-group {
  margin-top: 8px;
}
.api-catalog-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 4px 0 0;
  padding: 0;
}
.api-catalog-list li {
  display: flex;
  gap: 8px;
  align-items: baseline;
  font-size: var(--fs-xs);
  color: var(--text-2);
  line-height: 1.55;
}
.api-catalog-list code {
  flex: none;
  color: var(--text);
  font-size: var(--fs-xs);
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.525 · 步骤化分区：细分隔线代替层层卡片，主操作只突出一个 btn-primary */
.api-overview {
  margin: 0;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · 状态卡曾改两列网格（历史轮次追溯） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 版面重做：单列纵向 kv（一列一项；标签 130px 走 .kv 默认、值左对齐、控件与值同行）；删掉 grid/右对齐/边框补丁 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 连接概况去外框（.kv 的边框/圆角/底色移除，仅保留行间 1px 细线） */
.api-stats {
  margin: 0;
  border: none;
  border-radius: 0;
  background: transparent;
}
.api-stats .kv-row {
  align-items: center;
  gap: 12px;
  padding: 8px 0;
}
.api-stats .kv-row > span:first-child {
  flex: none;
  color: var(--text-2);
  font-size: var(--fs-sm);
  white-space: nowrap;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 值单元格统一左对齐、可换行（长 URL 不截断） */
.api-stats .api-val {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--text);
  overflow-wrap: anywhere;
}
.api-stats .kv-row > code.api-val {
  text-align: left;
}
.api-stats .api-port-row,
.api-stats .api-wc-row {
  flex-wrap: wrap;
  min-width: 0;
}
.api-step {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.api-step-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.api-step-head .field-label {
  margin: 0;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · .field-label 全局规则只对 label 生效（span 版继承了正文字号），这里给步骤头/子标题的 span.field-label 指定 12px 灰字，与 .tool-sec-title 同口径 */
.api-step-head .field-label,
.api-subhead .field-label {
  font-size: 12px;
  font-weight: var(--fw-semibold);
  color: var(--text-2);
}
.api-diag .api-catalog summary {
  padding-left: 0;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.527 · 目标客户端折叠详情内的令牌重置区：与主配置左对齐，纯文字次要按钮，不抢主 CTA 层级 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 折叠取消后令牌重置区随配置区块直出：保留 1px 细分隔线 */
.api-token-inline {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--border);
}
.api-token-inline .tool-tip {
  margin: 0;
}
</style>
