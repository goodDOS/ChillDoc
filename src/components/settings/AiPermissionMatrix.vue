<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 新建 AI 权限矩阵面板（发展方案 2.1）：分区 × 字段 × 操作 × 确认票；默认最严；改动立即生效 -->
  <section class="tool-sec ai-perm" role="region" :aria-label="t('settings.aiPermTitle')">
    <h3 class="tool-sec-title" style="margin: 0">{{ t('settings.aiPermTitle') }}</h3>
    <p class="tool-desc">{{ t('settings.aiPermDesc') }}</p>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 默认层：读/写/删 + 是否需确认（每行 checkbox 带 aria-label，改动即 permission:set 并实时生效） -->
    <div class="ai-perm-scroll">
      <table class="tbl ai-perm-tbl">
        <thead>
          <tr>
            <th>{{ t('settings.aiPermColOperation') }}</th>
            <th style="width: 90px">{{ t('settings.aiPermColAllowed') }}</th>
            <th style="width: 110px">{{ t('settings.aiPermColConfirm') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="kind in kinds" :key="kind">
            <td>
              <span class="badge" :class="kind">{{ kindLabel(kind) }}</span>
            </td>
            <td>
              <input
                type="checkbox"
                :aria-label="t('settings.aiPermDefaultPrefix') + ' ' + kindLabel(kind) + ' ' + t('settings.aiPermColAllowed')"
                :checked="!!matrix.defaults[kind]"
                :disabled="kind === 'read'"
                @change="setDefault(kind, $event.target.checked)"
              />
            </td>
            <td>
              <input
                v-if="kind !== 'read'"
                type="checkbox"
                :aria-label="t('settings.aiPermDefaultPrefix') + ' ' + kindLabel(kind) + ' ' + t('settings.aiPermColConfirm')"
                :checked="!!matrix.defaults[kind === 'delete' ? 'confirmDelete' : 'confirmWrite']"
                @change="setConfirmDefault(kind, $event.target.checked)"
              />
              <span v-else class="dim">—</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 分区级覆写（每行一张小卡；未覆写 = 继承默认，停用即可清掉该分区覆写） -->
    <div class="ai-perm-regions">
      <div class="ai-perm-subtitle">{{ t('settings.aiPermRegionPrefix') }}</div>
      <p class="tool-tip">{{ t('settings.aiPermRegionDesc') }}</p>
      <div class="ai-perm-grid">
        <div v-for="row in regionRows" :key="row.id" class="ai-perm-card">
          <div class="ai-perm-card-head">
            <span class="ai-perm-name">{{ row.name }}</span>
            <input
              type="checkbox"
              :aria-label="row.name + ' ' + t('settings.aiPermColAllowed')"
              :checked="row.write"
              :title="row.write ? t('settings.aiPermWrite') : t('settings.aiPermWrite')"
              @change="setRegionFlag(row.id, 'write', $event.target.checked)"
            />
          </div>
          <div class="ai-perm-card-foot">
            <label class="ai-perm-inline">
              <input
                type="checkbox"
                :aria-label="row.name + ' ' + t('settings.aiPermColConfirm')"
                :checked="row.confirmWrite"
                @change="setRegionFlag(row.id, 'confirmWrite', $event.target.checked)"
              />
              <span>{{ t('settings.aiPermColConfirm') }}</span>
            </label>
          </div>
        </div>
        <p v-if="!regionRows.length" class="tool-tip">{{ t('settings.aiReportEmpty') }}</p>
      </div>
    </div>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 字段级覆写（按 field_defs；默认写关，勾选即对该字段放行写） -->
    <div class="ai-perm-fields">
      <div class="ai-perm-subtitle">{{ t('settings.aiPermFieldPrefix') }}</div>
      <p class="tool-tip">{{ t('settings.aiPermFieldDesc') }}</p>
      <div class="ai-perm-grid">
        <div v-for="f in fieldRows" :key="f.code" class="ai-perm-card">
          <div class="ai-perm-card-head">
            <span class="ai-perm-name">{{ f.name }} <i class="dim mono">{{ f.code }}</i></span>
            <input
              type="checkbox"
              :aria-label="f.name + ' ' + t('settings.aiPermWrite')"
              :checked="f.write === true"
              @change="setFieldFlag(f.code, 'write', $event.target.checked)"
            />
          </div>
          <div class="ai-perm-card-foot">
            <label class="ai-perm-inline">
              <input
                type="checkbox"
                :aria-label="f.name + ' ' + t('settings.aiPermColConfirm')"
                :checked="f.confirmWrite === true"
                :disabled="f.write !== true"
                @change="setFieldFlag(f.code, 'confirmWrite', $event.target.checked)"
              />
              <span>{{ t('settings.aiPermColConfirm') }}</span>
            </label>
          </div>
        </div>
        <p v-if="!fieldRows.length" class="tool-tip">{{ t('settings.aiReportEmpty') }}</p>
      </div>
    </div>

    <div class="ai-perm-actions">
      <button class="btn btn-sm" type="button" :disabled="busy" @click="reset">
        <Icon name="refresh" :size="14" /> {{ t('settings.aiPermReset') }}
      </button>
    </div>
  </section>
</template>

<script setup>
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 新建：AI 权限矩阵设置面板（发展方案 2.1 任务：分区×字段×操作×确认票，默认最严，实时生效） */
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue';
import { A } from '../../api';
import Icon from '../Icon.vue';
import { t } from '../../i18n';
import { toastOk, toastErr } from '../../feedback';
import { bus } from '../../store';

const st = reactive({ matrix: { version: 1, defaults: {}, regions: {}, fields: {} }, tools: [] });
const busy = ref(false);
const regions = ref([]);
const fields = ref([]);
const kinds = ['read', 'write', 'delete'];

const matrix = computed(() => st.matrix || { version: 1, defaults: {}, regions: {}, fields: {} });

function kindLabel(k) {
  if (k === 'read') return t('settings.aiPermRead');
  if (k === 'write') return t('settings.aiPermWrite');
  return t('settings.aiPermDelete');
}

const regionRows = computed(() =>
  (regions.value || []).map((r) => {
    const o = (st.matrix && st.matrix.regions && st.matrix.regions[String(r.id)]) || {};
    return {
      id: r.id,
      name: r.name,
      write: o.write === true,
      confirmWrite: o.confirmWrite === true
    };
  })
);

const fieldRows = computed(() =>
  (fields.value || []).map((f) => {
    const o = (st.matrix && st.matrix.fields && st.matrix.fields[f.code]) || {};
    return {
      code: f.code,
      name: f.name,
      write: o.write === true,
      confirmWrite: o.confirmWrite === true,
      defined: Object.keys(o).length > 0
    };
  })
);

function cloneMatrix() {
  return JSON.parse(JSON.stringify(st.matrix || { version: 1, defaults: {}, regions: {}, fields: {} }));
}

async function apply(next) {
  if (busy.value) return;
  busy.value = true;
  try {
    const r = await A.permissionSet({ matrix: next });
    if (r) Object.assign(st, r);
    toastOk(t('settings.aiPermSaved'));
  } catch (e) {
    toastErr(e, t('settings.aiPermSaved'));
    await load();
  } finally {
    busy.value = false;
  }
}

function setDefault(kind, on) {
  const m = cloneMatrix();
  m.defaults = m.defaults || {};
  m.defaults[kind] = !!on;
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 关掉写/删时不自动改确认位（确认票独立维度，UI 保留原值） */
  apply(m);
}

function setConfirmDefault(kind, on) {
  const m = cloneMatrix();
  m.defaults = m.defaults || {};
  m.defaults[kind === 'delete' ? 'confirmDelete' : 'confirmWrite'] = !!on;
  apply(m);
}

function setRegionFlag(id, key, on) {
  const m = cloneMatrix();
  m.regions = m.regions || {};
  const k = String(id);
  const o = { ...(m.regions[k] || {}) };
  o[key] = !!on;
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 分区覆写：写开时默认仍需确认票（若用户勾了确认）；停写时确认位保持可改 */
  m.regions[k] = o;
  apply(m);
}

function setFieldFlag(code, key, on) {
  const m = cloneMatrix();
  m.fields = m.fields || {};
  const o = { ...(m.fields[code] || {}) };
  o[key] = !!on;
  m.fields[code] = o;
  apply(m);
}

async function reset() {
  if (busy.value) return;
  busy.value = true;
  try {
    const r = await A.permissionReset();
    if (r) Object.assign(st, r);
    toastOk(t('settings.aiPermResetDone'));
  } catch (e) {
    toastErr(e, t('settings.aiPermResetDone'));
  } finally {
    busy.value = false;
  }
}

async function load() {
  try {
    const r = await A.permissionStatus();
    if (r) Object.assign(st, r);
  } catch (e) {
    /* 读不到按最严呈现（界面不伪造放行） */
  }
  try {
    regions.value = (await A.regions()) || [];
  } catch (e) {
    regions.value = [];
  }
  try {
    fields.value = (await A.fields()) || [];
  } catch (e) {
    fields.value = [];
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 实时联动（realtime-linkage）：主进程 permission:changed 广播进来时重拉（矩阵改了别处也同步） */
let offPerm = null;
function onChanged() {
  load();
}

onMounted(() => {
  load();
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 监听主进程 permission:changed 广播（实时联动） */
  if (typeof window !== 'undefined' && window.arch && typeof window.arch.onPermissionChanged === 'function') {
    /* preload 暴露的事件订阅（主进程广播 permission:changed）；存在才用（测试环境无 electron 时不报错） */
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 订阅主进程 permission:changed 广播（实时联动重拉） */
    offPerm = window.arch.onPermissionChanged(onChanged);
  }
  bus.on('permission:changed', onChanged);
});
onBeforeUnmount(() => {
  if (typeof offPerm === 'function') offPerm();
  bus.off('permission:changed', onChanged);
});

defineExpose({ load, status: computed(() => ({ on: !!st.matrix })) });
</script>

<style scoped>
.ai-perm-scroll {
  overflow-x: auto;
  margin: 8px 0 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}
.ai-perm-tbl {
  width: 100%;
  min-width: 420px;
}
.ai-perm-subtitle {
  font-size: 12px;
  font-weight: var(--fw-semibold);
  color: var(--text-2);
  margin: 10px 0 4px;
}
.ai-perm-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 8px;
  margin: 6px 0 12px;
}
.ai-perm-card {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 6px 8px;
  background: var(--surface-2);
}
.ai-perm-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ai-perm-name {
  font-size: 12px;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ai-perm-card-foot {
  margin-top: 4px;
  font-size: 11px;
  color: var(--text-3);
}
.ai-perm-inline {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.ai-perm-actions {
  margin-top: 6px;
}
.mono {
  font-family: var(--font-mono);
  font-size: 11px;
}
.dim {
  color: var(--text-3);
}
</style>
