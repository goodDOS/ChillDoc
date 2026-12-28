<!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 新建 MCP 面板（两栏，同「静态站源」版式）：
 *   左栏 .ss-pane.ss-form：AI 接口（ApiSection）/ AI 操作码（AiCodeSection）/ AI 权限矩阵（AiPermissionMatrix），细线分区无卡片框；
 *   右栏 .ss-pane.ss-preview：AI 工具与权限总览——列出工具目录里的全部工具（catalog × permissionStatus），
 *     逐项显示 允许/拒绝 与 需确认票 徽标；数据来自主进程单一来源（apiToolCatalog / permissionStatus），
 *     权限变更经 onPermissionChanged + bus('permission:changed') 实时刷新（realtime-linkage 规矩）。 -->
<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 面板根 .ss：撑满弹窗主体，主体两栏（与 SiteSourcePanel 同版式） -->
  <div class="ss">
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 主体 .ss-main 两栏容器（同 SiteSourcePanel） -->
    <div class="ss-main">
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 左栏：设置区（细线分区），挂接管三块既有面板 -->
      <section class="ss-pane ss-form" :aria-label="t('tools.cardMcpTitle')">
        <div class="ss-sec">
          <ApiSection ref="apiRef" />
        </div>
        <div class="ss-sec">
          <AiCodeSection ref="codeRef" />
        </div>
        <div class="ss-sec">
          <AiPermissionMatrix ref="permRef" />
        </div>
      </section>

      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 右栏：AI 工具与权限总览（全量工具 × 当前生效权限，实时联动） -->
      <section class="ss-pane ss-preview" :aria-label="t('settings.aiToolsPanelTitle')">
        <div class="ss-pv-head">
          <span class="ss-sec-title">{{ t('settings.aiToolsPanelTitle') }}</span>
          <span v-if="!loadErr && permRows.length" class="ss-pv-meta">{{
            t('settings.aiToolsPanelSummary', { total: permRows.length, allow: summary.allow, deny: summary.deny })
          }}</span>
          <span class="ss-pv-hint">{{ t('settings.aiToolsPanelDesc') }}</span>
        </div>

        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 加载失败降级：不伪造放行，明示读取失败 -->
        <div v-if="loadErr" class="ss-pv-empty" role="alert">{{ loadErr }}</div>
        <div v-else-if="!permRows.length" class="ss-pv-empty">{{ loading ? '…' : t('settings.aiToolsEmpty') }}</div>
        <div v-else class="ait-wrap" role="list" :aria-label="t('settings.aiToolsPanelTitle')">
          <div v-for="grp in permGroups" :key="grp.id" class="ait-group">
            <div class="ait-group-head">
              <Icon :name="grp.icon" :size="13" class="ait-gicon" />
              <span class="ait-gtitle">{{ t(grp.labelKey) }}</span>
              <span class="badge">{{ grp.rows.length }}</span>
            </div>
            <div v-for="r in grp.rows" :key="r.name" class="ait-row" role="listitem" :class="{ 'is-deny': !r.allow }">
              <span class="ait-ic">
                <Icon :name="grp.icon" :size="13" />
              </span>
              <span class="ait-main">
                <code class="ait-name">{{ r.name }}</code>
                <span class="ait-desc">{{ r.desc }}</span>
              </span>
              <span class="ait-badges">
                <span class="badge" :class="r.allow ? 'ok' : 'warn'" :title="r.allow ? t('settings.aiToolsAllowed') : t('settings.aiToolsDenied')">{{ r.allow ? t('settings.aiToolsAllowed') : t('settings.aiToolsDenied') }}</span>
                <span v-if="r.confirm" class="badge info" :title="t('settings.aiToolsConfirm')">{{ t('settings.aiToolsConfirm') }}</span>
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · MCP 两栏面板：左栏三块既有组件 ref，右栏工具与权限总览 */
import { computed, onMounted, onBeforeUnmount, reactive, ref } from 'vue';
import ApiSection from '../settings/ApiSection.vue';
import AiCodeSection from '../settings/AiCodeSection.vue';
import AiPermissionMatrix from '../settings/AiPermissionMatrix.vue';
import Icon from '../Icon.vue';
import { t } from '../../i18n';
import { bus } from '../../store';
import { A } from '../../api';

const apiRef = ref(null);
const codeRef = ref(null);
const permRef = ref(null);

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 右栏状态：catalog（名称/描述/分组）+ perm（allow/confirm 生效结论）；缺任一按未加载处理 */
const cat = ref(null);
const perm = reactive({ tools: [], matrix: null });
const loading = ref(false);
const loadErr = ref('');

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 分组规格：分组键由 catalog 派生（read/write/confirm/ui），展示标题与图标在此映射，不手抄工具清单；
 *   图标语义：read=search（查询）、write=edit（写入）、confirm=trash（删除需确认）、ui=wrench（界面操作） */
const GROUP_SPECS = [
  { id: 'read', labelKey: 'settings.aiToolsGroupRead', icon: 'search' },
  { id: 'write', labelKey: 'settings.aiToolsGroupWrite', icon: 'edit' },
  { id: 'confirm', labelKey: 'settings.aiToolsGroupConfirm', icon: 'trash' },
  { id: 'ui', labelKey: 'settings.aiToolsGroupUi', icon: 'wrench' }
];

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 权限结论索引：按工具名取 permissionStatus().tools 里 allow/confirm（单一来源，不自己重算） */
const permByName = computed(() => {
  const m = new Map();
  for (const p of perm.tools || []) m.set(p.name, p);
  return m;
});

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 逐工具行：以 catalog.rows 为全量源，权限从 permByName 取；未取到结论的工具按「未评估」显示为拒绝态（不伪造放行） */
const permRows = computed(() => {
  const rows = (cat.value && cat.value.rows) || [];
  return rows.map(r => {
    const p = permByName.value.get(r.name) || null;
    return {
      name: r.name,
      desc: r.description || '',
      group: r.group || 'write',
      allow: p ? !!p.allow : false,
      confirm: p ? !!p.confirm : false
    };
  });
});
const summary = computed(() => {
  let allow = 0;
  let deny = 0;
  for (const r of permRows.value) r.allow ? allow++ : deny++;
  return { allow, deny };
});
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 按四组分区展示（顺序固定；空组不显示），保持与左栏权限矩阵同一分组语义 */
const permGroups = computed(() =>
  GROUP_SPECS.map(sp => ({ ...sp, rows: permRows.value.filter(r => r.group === sp.id) })).filter(g => g.rows.length)
);

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 拉取右栏数据（catalog + permissionStatus）：两个接口独立容错，任一失败置 loadErr 并不显示假结论 */
async function loadToolsPerm() {
  loading.value = true;
  loadErr.value = '';
  try {
    const [c, p] = await Promise.all([A.apiToolCatalog(), A.permissionStatus()]);
    if (!c || !Array.isArray(c.rows)) throw new Error('catalog');
    cat.value = c;
    perm.tools = (p && Array.isArray(p.tools) && p.tools) || [];
    perm.matrix = (p && p.matrix) || null;
  } catch (e) {
    loadErr.value = t('settings.aiToolsEmpty');
    cat.value = null;
    perm.tools = [];
  } finally {
    loading.value = false;
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 权限变更实时联动（realtime-linkage A 级事件驱动）：主进程 permission:changed 广播 → 同时重拉左栏矩阵与右栏结论，同帧一致 */
let offPerm = null;
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 权限变更回调：左栏矩阵与右栏总览同帧重读
function onPermChanged() {
  if (permRef.value && typeof permRef.value.load === 'function') permRef.value.load();
  loadToolsPerm();
}

onMounted(() => {
  loadToolsPerm();
  if (typeof window !== 'undefined' && window.arch && typeof window.arch.onPermissionChanged === 'function') {
    offPerm = window.arch.onPermissionChanged(onPermChanged);
  }
  bus.on('permission:changed', onPermChanged);
});
onBeforeUnmount(() => {
  if (typeof offPerm === 'function') offPerm();
  bus.off('permission:changed', onPermChanged);
});

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 整体重载（全局刷新 / 重开面板）：三块左栏组件 + 右栏同轮重读，保持单一入口 */
async function load() {
  await Promise.all([
    apiRef.value && typeof apiRef.value.load === 'function' ? apiRef.value.load() : Promise.resolve(),
    codeRef.value && typeof codeRef.value.load === 'function' ? codeRef.value.load() : Promise.resolve(),
    permRef.value && typeof permRef.value.load === 'function' ? permRef.value.load() : Promise.resolve(),
    loadToolsPerm()
  ]);
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · ToolsPage 单一来源读状态：status 取 ApiSection（运行态）、dirty=任一未保存（api/code）、saved=无未保存且 api 已保存 */
const status = computed(() => (apiRef.value && apiRef.value.status) || { on: false, label: '' });
const dirty = computed(() => !!(apiRef.value && apiRef.value.dirty) || !!(codeRef.value && codeRef.value.dirty));
const saved = computed(() => !dirty.value && !!(apiRef.value && apiRef.value.saved));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 暴露 { load, status, dirty, saved }（ToolsPage 读此四项，不再直接摸三子组件） */
defineExpose({ load, status, dirty, saved });
</script>

<style scoped>
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 版式复用 SiteSourcePanel 同一套类名与 token：细线分区（无框）+ 双栏（设置 / 总览）+ 窄窗上下堆叠 */
.ss {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.ss-main {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  gap: 0;
}
.ss-pane {
  min-height: 0;
  min-width: 0;
}
.ss-form {
  overflow-y: auto;
  padding-right: 20px;
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.ss-preview {
  overflow: hidden;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
}
.ss-sec {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.ss-sec + .ss-sec {
  padding-top: 16px;
  border-top: 1px solid var(--border);
}
.ss-sec-title {
  font-size: 12px;
  font-weight: var(--fw-semibold);
  color: var(--text-2);
}
.ss-pv-head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border);
  flex: none;
}
.ss-pv-meta {
  font-size: 12px;
  color: var(--text);
}
.ss-pv-hint {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-2);
}
.ss-pv-empty {
  flex: 1;
  display: grid;
  place-items: center;
  font-size: var(--fs-sm);
  color: var(--text-2);
  padding: 24px;
  text-align: center;
}

/* 右栏工具列表：滚动容器（不挤占头部与外部弹窗） */
.ait-wrap {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 4px 4px 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.ait-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.ait-group-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 0 6px;
  font-size: 12px;
  font-weight: var(--fw-semibold);
  color: var(--text-2);
}
.ait-gicon {
  flex: none;
  color: var(--text-2);
}
.ait-gtitle {
  min-width: 0;
}
.ait-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 6px 8px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  transition: background 0.12s ease, border-color 0.12s ease;
}
.ait-row:hover {
  background: var(--btn-ghost-hover);
  border-color: var(--border);
}
.ait-row.is-deny {
  opacity: 0.92;
}
.ait-ic {
  flex: none;
  width: 22px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
  background: var(--accent-weak);
  color: var(--accent);
}
.ait-row.is-deny .ait-ic {
  background: var(--surface-2);
  color: var(--text-3);
}
.ait-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ait-name {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text);
  overflow-wrap: anywhere;
}
.ait-desc {
  font-size: 12px;
  color: var(--text-2);
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.ait-badges {
  flex: none;
  display: inline-flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;
  max-width: 46%;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 窄窗退化上下堆叠可滚动（同 SiteSourcePanel），避免右栏被挤成细条 */
@media (max-width: 860px) {
  .ss-main {
    display: flex;
    flex-direction: column;
    overflow-y: auto;
  }
  .ss-form {
    overflow: visible;
    padding-right: 0;
    border-right: none;
  }
  .ss-preview {
    padding-left: 0;
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid var(--border);
    min-height: 320px;
    overflow: visible;
  }
  .ait-wrap {
    overflow: visible;
  }
}
</style>
