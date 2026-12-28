<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 新建 AI 操作报告卡（发展方案 2.2）：数据只读 audit_log（单一来源）+ 链状态告警 + 确认回执 + 导出 Markdown -->
  <div class="card sec ai-report-sec">
    <h3>
      {{ t('settings.aiReportTitle') }}
      <span class="badge">{{ rep.total }} {{ t('common.items') }}</span>
    </h3>
    <p class="dim">{{ t('settings.aiReportDesc') }}</p>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 链状态条：链断红字告警（与全局告警一致，显示 brokenAt/detail） -->
    <div class="chain-status" :class="chainOk ? 'ok' : 'broken'" role="status" aria-live="polite">
      <span class="cs-icon">
        <Icon :name="chainOk ? 'check' : 'warn'" :size="18" />
      </span>
      <div class="cs-body">
        <b>{{ chainOk ? t('settings.chainOk') : t('settings.chainBad') }}</b>
        <span class="dim">{{ chainOk ? rep.chain && rep.chain.detail : (rep.chain && rep.chain.detail) || brokenDetail }}</span>
      </div>
    </div>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 汇总四格（写入/删除/已确认/被拒）与导出按钮 -->
    <div class="ai-rep-stats">
      <span class="badge ok">{{ t('settings.aiReportWrites') }}：{{ summary.writes }}</span>
      <span class="badge warn">{{ t('settings.aiReportDeletes') }}：{{ summary.deletes }}</span>
      <span class="badge">{{ t('settings.aiReportConfirmations') }}：{{ summary.confirmations }}</span>
      <span class="badge" :class="summary.denials ? 'danger' : ''">{{ t('settings.aiReportDenials') }}：{{ summary.denials }}</span>
      <button class="btn btn-sm ai-rep-export" type="button" :disabled="exporting" @click="exportMd">
        <Icon name="download" :size="14" /> {{ t('settings.aiReportExport') }}
      </button>
    </div>

    <div class="ai-rep-scroll">
      <table class="tbl ai-rep-tbl">
        <thead>
          <tr>
            <th style="width: 150px">{{ t('settings.auditColTime') }}</th>
            <th style="width: 130px">{{ t('settings.aiReportColAction') }}</th>
            <th style="width: 120px">{{ t('settings.aiReportColTool') }}</th>
            <th style="width: 150px">{{ t('settings.auditColEntity') }}</th>
            <th>{{ t('settings.aiReportColReceipt') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rep.rows" :key="r.id">
            <td class="dim">{{ r.time }}</td>
            <td><span class="badge">{{ actionLabel(r.action) }}</span></td>
            <td class="mono">{{ r.tool || '—' }}</td>
            <td class="dim">{{ r.entity || '—' }}{{ r.entityId ? ' #' + r.entityId : '' }}</td>
            <td class="dim">
              <template v-if="r.receipt">
                <span class="badge" :class="r.receipt.via === 'ask' ? 'ok' : ''">{{ r.receipt.via || '—' }}</span>
                <span v-if="r.receipt.title"> {{ r.receipt.title }}</span>
              </template>
              <span v-else>{{ t('settings.aiReportNoReceipt') }}</span>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="!rep.rows.length" class="dim ai-rep-empty">{{ t('settings.aiReportEmpty') }}</p>
    </div>

    <Pager :page="rep.page" :pages="Math.max(1, Math.ceil(rep.total / rep.pageSize))" @navigate="load" />
  </div>
</template>

<script setup>
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 新建：AI 行为可验报告组件（读 aiReport:list；导出走 aiReport:export → saveFile） */
import { ref, reactive, computed, onMounted } from 'vue';
import { A } from '../../api';
import Icon from '../Icon.vue';
import Pager from '../Pager.vue';
import { t } from '../../i18n';
import { toastErr, toastOk } from '../../feedback';

const rep = reactive({ rows: [], total: 0, page: 1, pageSize: 50, chain: { ok: true, detail: '' }, summary: { writes: 0, deletes: 0, confirmations: 0, denials: 0 } });
const exporting = ref(false);
const chainOk = computed(() => !!(rep.chain && rep.chain.ok));
const summary = computed(() => rep.summary || { writes: 0, deletes: 0, confirmations: 0, denials: 0 });
const brokenDetail = computed(() => (rep.chain && rep.chain.detail) || '');

/* 动作文案：直接显示落库的中文 action（auditText 未收录新动作时原样展示，不空白） */
function actionLabel(a) {
  return a || '';
}

async function load(page) {
  if (page) rep.page = page;
  try {
    const r = await A.aiReportList({ page: rep.page, pageSize: rep.pageSize });
    if (r) Object.assign(rep, r);
  } catch (e) {
    /* 读不到保持上一次快照；首次失败时链状态标为不可读 */
    if (!rep.rows.length) rep.chain = { ok: false, detail: String((e && e.message) || e) };
  }
}

async function exportMd() {
  if (exporting.value) return;
  exporting.value = true;
  try {
    const p = await A.aiReportExport({});
    if (p) toastOk(t('settings.aiReportExportDone', { path: p }));
  } catch (e) {
    toastErr(e, t('settings.aiReportExportTitle'));
  } finally {
    exporting.value = false;
  }
}

onMounted(() => load(1));
defineExpose({ load });
</script>

<style scoped>
.ai-rep-stats {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin: 10px 0;
}
.ai-rep-export {
  margin-left: auto;
}
.ai-rep-scroll {
  max-height: 380px;
  overflow: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}
.ai-rep-tbl {
  width: 100%;
  min-width: 640px;
}
.ai-rep-empty {
  padding: 14px;
  text-align: center;
}
.mono {
  font-family: var(--font-mono);
  font-size: 11px;
}
.chain-status {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 10px 0;
  padding: 10px 12px;
  border-radius: var(--radius);
  border: 1px solid var(--border);
  background: var(--surface-2);
  flex-wrap: wrap;
}
.chain-status.ok {
  border-color: var(--c-green);
  background: var(--c-green-weak);
}
.chain-status.broken {
  border-color: var(--danger);
  background: var(--danger-weak);
  color: var(--danger);
}
.chain-status .cs-icon {
  display: grid;
  place-items: center;
  flex: none;
}
.chain-status.ok .cs-icon {
  color: var(--c-green);
}
.chain-status.broken .cs-icon {
  color: var(--danger);
}
.chain-status .cs-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
</style>
