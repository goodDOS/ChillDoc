<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移向导弹窗（发展方案第 1 阶段任务 1.2：导出迁移包 / 导入迁移包，复用全量备份与恢复核心） -->
  <Modal :title="t('settings.migrateTitle')" icon="database" max-width="600px" @close="$emit('close')">
    <div class="mg">
      <p class="dim mg-desc">{{ t('settings.migrateDesc') }}</p>

      <section class="mg-step">
        <h4>{{ t('settings.migrateOldTitle') }}</h4>
        <p class="dim mg-note">{{ t('settings.migrateOldDesc') }}</p>
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 迁移包强制口令：两次输入（必填、≥8 位、一致），整包 AES-256-GCM 加密后才允许导出 -->
        <label class="field-label" for="mg-export-pass">{{ t('settings.migratePassExportLabel') }}</label>
        <input
          id="mg-export-pass"
          class="input"
          type="password"
          v-model="exportPass"
          autocomplete="new-password"
          :placeholder="t('settings.migratePassExportLabel')"
        />
        <label class="field-label" for="mg-export-pass2">{{ t('settings.migratePassExportAgain') }}</label>
        <input
          id="mg-export-pass2"
          class="input"
          type="password"
          v-model="exportPass2"
          autocomplete="new-password"
          :placeholder="t('settings.migratePassExportAgain')"
          @keydown.enter.prevent="doExport"
        />
        <p class="dim mg-note">{{ t('settings.migratePassExportHint') }}</p>
        <button class="btn btn-primary" type="button" :disabled="busy" @click="doExport">
          <Icon name="upload" :size="16" /> {{ t('settings.migrateExportBtn') }}
        </button>
        <p class="dim mg-note">{{ t('settings.migrateExportNote') }}</p>
      </section>

      <section class="mg-step">
        <h4>{{ t('settings.migrateNewTitle') }}</h4>
        <p class="dim mg-note">{{ t('settings.migrateNewDesc') }}</p>
        <p v-if="picked" class="mg-picked">
          <Icon name="folder" :size="14" />
          <span>{{ pickedInfo }}</span>
          <em class="badge-off">{{
            picked.kind === 'backup' ? t('settings.migrateKindBackup') : t('settings.migrateKindMigration')
          }}</em>
        </p>
        <template v-if="picked && picked.needPass">
          <label class="field-label" for="mg-pass">{{ t('settings.migratePassLabel') }}</label>
          <input
            id="mg-pass"
            class="input"
            type="password"
            v-model="pass"
            autocomplete="off"
            :placeholder="t('settings.migratePassPlaceholder')"
            @keydown.enter.prevent="doImport"
          />
        </template>
        <button class="btn" type="button" :disabled="busy" @click="doPickOrImport">
          <Icon name="download" :size="16" />
          {{ picked ? t('settings.migrateImportConfirm') : t('settings.migrateImportBtn') }}
        </button>
        <p class="dim mg-note">{{ t('settings.migrateImportDesc') }}</p>
      </section>
    </div>
  </Modal>
</template>

<script setup>
import { ref, computed } from 'vue';
import Modal from '../Modal.vue';
import Icon from '../Icon.vue';
import { A } from '../../api';
import { toastOk, toastErr } from '../../feedback';
import { t } from '../../i18n';

const emit = defineEmits(['close', 'done']);

const busy = ref(false);
const picked = ref(null);
const pass = ref('');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 导出口令状态（与导入口令 pass 分开：导出必填、导入按 needPass 才出现） */
const exportPass = ref('');
const exportPass2 = ref('');

const pickedInfo = computed(() => {
  const p = picked.value;
  if (!p) return '';
  return t('settings.migratePickedInfo', {
    file: p.file,
    accounts: p.accounts,
    ver: p.appVersion || '—'
  });
});

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 导出前本地校验口令（必填 / ≥8 位 / 两次一致），主进程二次校验；成功后清空口令字段 */
async function doExport() {
  if (busy.value) return;
  const p1 = exportPass.value || '';
  if (!p1) {
    toastErr(t('common.errMigratePassRequired'));
    return;
  }
  if (p1.length < 8) {
    toastErr(t('settings.errPassMin8'));
    return;
  }
  if (p1 !== exportPass2.value) {
    toastErr(t('settings.packPassMismatch'));
    return;
  }
  busy.value = true;
  try {
    const r = await A.migrateExport({ pass: p1 });
    if (r && r.path) {
      toastOk(t('settings.migrateExportDone', { path: r.path }));
      exportPass.value = '';
      exportPass2.value = '';
    }
  } catch (e) {
    toastErr(e);
  } finally {
    busy.value = false;
  }
}

/* 导入：第一次点击只选包并探测（要口令则停在口令步）；填好口令/无需口令后再次点击才真导入。
   口令错时导入失败但待导入文件留在主进程，用户可直接改口令重试。 */
async function doImport() {
  if (busy.value || !picked.value) return;
  busy.value = true;
  try {
    const r = await A.migrateImport({ pass: pass.value || '' });
    if (r && r.ok) {
      toastOk(t('settings.migrateImportDone'));
      emit('done', r);
    }
  } catch (e) {
    toastErr(e);
  } finally {
    busy.value = false;
  }
}

async function doPickOrImport() {
  if (busy.value) return;
  if (picked.value) {
    await doImport();
    return;
  }
  busy.value = true;
  let p;
  try {
    p = await A.migratePick();
  } catch (e) {
    toastErr(e);
    busy.value = false;
    return;
  }
  busy.value = false;
  if (!p) return;
  picked.value = p;
  if (!p.needPass) await doImport();
}
</script>

<style scoped>
.mg {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.mg-desc {
  margin: 0;
}
.mg-step {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-2);
}
.mg-step h4 {
  margin: 0;
  font-size: var(--fs-base);
  color: var(--text);
}
.mg-note {
  margin: 0;
  font-size: var(--fs-xs);
}
.mg-picked {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--text);
  word-break: break-all;
}
</style>
