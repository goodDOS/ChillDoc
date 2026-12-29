<template>
  <div class="card-stack">
    <!-- ★ Beta.328：存储占用统计置顶（用户要求「顶部添加统计板块，用横条统计
         当前数据储存盘与所有数据库的体积占比」）。
         先看"占了多少"，再看"存在哪 / 怎么换位置"，符合判断顺序。
         ★ 为什么放在本组件内部、而不是在 SettingsPage 里另包一层 ★
           `.card-stack > .card + .card` 是卡片间距的唯一来源，它只看**直接子元素**。
           在 SettingsPage 里包一层 <div class="card-stack"><StorageUsage/></div>，
           这个 div 与 DataSection 的根 .card-stack 是兄弟关系，两张卡之间就没人管间距，
           会零间距相贴 —— 正是 Beta.324「没做好间隔」的同一类坑。 -->
    <StorageUsage />
    <div class="card sec">
      <h3>{{ t('settings.dataTitle') }}</h3>
      <p class="dim">{{ t('settings.dataDesc') }}</p>
      <div class="kv">
        <div class="kv-row">
          <span>{{ t('settings.dataDirLabel') }}</span
          ><code>{{ info.dataDir || '…' }}</code>
        </div>
        <!-- ★ Beta.335：数据库文件不再由前端拼「数据目录 + /archive.db」★
             一账户一库之后，业务库在 <数据根>/accounts/<uid>/archive.db，
             拼出来的路径是错的（指向根层那个不存在的库）。
             路径由主进程直接给出（settings:getAll 的 dbFile / dbSigFile）。 -->
        <div class="kv-row">
          <span>{{ t('settings.dbFile') }}</span
          ><code>{{ info.dbFile || '…' }}</code>
        </div>
        <div class="kv-row">
          <span>{{ t('settings.integritySig') }}</span
          ><code>{{ info.dbSigFile || '…' }}</code>
        </div>
        <div class="kv-row">
          <span>{{ t('settings.flushMode') }}</span
          ><code>{{ t('settings.flushModeVal') }}</code>
        </div>
      </div>
      <div v-if="sysWarn" class="warn-box">
        <b>{{ t('settings.sysDriveWarn', { drive: info.systemDrive || 'C:' }) }}</b>
        <span>{{ t('settings.sysDriveWarnBody') }}</span>
      </div>
      <div class="btns">
        <button class="btn" @click="$emit('choose-dir')">
          <Icon name="folder" :size="16" /> {{ t('settings.chooseStoragePath') }}
        </button>
        <button class="btn" @click="$emit('open-dir')">
          <Icon name="folder-open" :size="16" /> {{ t('settings.openDataDir') }}
        </button>
        <button class="btn" @click="$emit('backup')">
          <Icon name="save" :size="16" /> {{ t('settings.fullBackup') }}
        </button>
        <button class="btn" @click="$emit('restore')">
          <Icon name="refresh" :size="16" /> {{ t('settings.restoreFromBackup') }}
        </button>
        <button class="btn" @click="$emit('open-db')">
          <Icon name="database" :size="16" /> {{ t('settings.openDb') }}
        </button>
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移向导入口（导出迁移包 / 新机导入迁移包） -->
        <button class="btn" @click="$emit('migrate')">
          <Icon name="database" :size="16" /> {{ t('settings.migrateEntry') }}
        </button>
      </div>
      <p class="dim" style="margin-top: 10px">{{ t('settings.openDbDesc') }}</p>
    </div>

    <div class="card sec">
      <h3>{{ t('settings.autoBackupTitle') }}</h3>
      <p class="dim">{{ t('settings.autoBackupDesc') }}</p>
      <div class="kv">
        <div class="kv-row">
          <span>{{ t('settings.backupDir') }}</span
          ><code>{{ bk.targetDir || t('settings.backupDirUnset') }}</code>
        </div>
        <div class="kv-row">
          <span>{{ t('settings.lastBackup') }}</span
          ><code>{{ fmtTime(lastAt) }}</code>
        </div>
      </div>
      <div class="btns">
        <button class="btn" @click="saveTarget">
          <Icon name="folder" :size="16" /> {{ t('settings.chooseBackupDir') }}
        </button>
        <button class="btn" :disabled="!bk.targetDir || bkBusy" @click="runNow">
          <Icon name="save" :size="16" /> {{ t('settings.backupNow') }}
        </button>
      </div>

      <label class="field-label" style="margin-top: 14px">{{ t('settings.backupSchedule') }}</label>
      <div class="seg">
        <button class="seg-btn" :class="{ on: bk.schedule === 'off' }" @click="setSchedule('off')">
          {{ t('common.close') }}
        </button>
        <button class="seg-btn" :class="{ on: bk.schedule === 'daily' }" @click="setSchedule('daily')">
          {{ t('settings.backupDaily') }}
        </button>
        <button class="seg-btn" :class="{ on: bk.schedule === 'weekly' }" @click="setSchedule('weekly')">
          {{ t('settings.backupWeekly') }}
        </button>
      </div>

      <label
        class="field-label"
        style="display: flex; align-items: center; gap: 8px; cursor: pointer; margin-top: 12px"
      >
        <input type="checkbox" v-model="bk.onExit" @change="setOnExit(bk.onExit)" /><span>{{
          t('settings.backupOnExit')
        }}</span>
      </label>

      <label class="field-label" style="margin-top: 12px" id="a11y-DataSection-106">{{ t('settings.backupRetain') }}</label>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
      <input
        class="input"
        type="number"
        min="1"
        max="50"
        v-model.number="bk.retain"
        @change="setRetain(bk.retain)"
        style="max-width: 120px"
      aria-labelledby="a11y-DataSection-106" />

      <p class="dim" style="margin-top: 10px">{{ t('settings.backupTip') }}</p>
    </div>

    <div class="card sec">
      <h3>{{ t('settings.packTitle') }}</h3>
      <p class="dim">{{ t('settings.packDesc1') }}<code>.chilldocpack</code>{{ t('settings.packDesc2') }}</p>
      <div class="btns">
        <button class="btn btn-primary" @click="$emit('import')">
          <!-- ★ CloseBook.401：download → upload。这里是把外部文档包**读进来**，
               而 download 是「向下箭头 = 落盘/保存」。举一反三排查时在设置页另发现一处。
               该箭头在需要「读入」的语境里一律指反方向，用户会先怀疑「这是在导出」。
               （文件选择器那一格用 folder-open 是对的，不动。） -->
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 导入改回 download（向下箭头=拿进本机），与右侧导出的 upload 成对，解决「撞图标」 -->
          <Icon name="download" :size="16" /> {{ t('settings.packImport') }}
        </button>
        <button class="btn" @click="$emit('export-pack')">
          <Icon name="upload" :size="16" /> {{ t('settings.packExport') }}
        </button>
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.441 · 用户「应当使用对应格式图标」：本页两个导出按钮原用 file-text / file（两枚白纸），改取 DOC_FORMAT_ICON —— 与文档页导出菜单同源，不各写一枚 -->
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 用户「把旧的 md 导出从所有地方删掉」：设置页旧 Markdown 导出按钮删除，仅留标准 Markdown（zip） -->
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 标准 Markdown 批量导出按钮（每篇 md + front matter + assets/ 图片，zip） -->
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 标准 Markdown 导出按钮（发展方案第 1 阶段任务 1.3；图标取自 DOC_FORMAT_ICON.stdmd 单一来源） -->
        <button class="btn" @click="$emit('export-stdmd')">
          <Icon :name="DOC_FORMAT_ICON.stdmd" :size="16" /> {{ t('settings.packExportStdMd') }}
        </button>
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 批量 txt 导出按钮（图标同源 DOC_FORMAT_ICON） -->
        <button class="btn" @click="$emit('export-txt')">
          <Icon :name="DOC_FORMAT_ICON.txt" :size="16" /> {{ t('settings.packExportTxt') }}
        </button>
        <button class="btn" @click="$emit('export-pdf')">
          <Icon :name="DOC_FORMAT_ICON.pdf" :size="16" /> {{ t('settings.packExportPdf') }}
        </button>
      </div>
      <div class="tip-box">
        <b>{{ t('settings.packNoteTitle') }}</b>
        <span class="dim">{{ t('settings.packNote1a') }}<code>.chilldocpack</code>{{ t('settings.packNote1b') }}</span>
        <span class="dim">{{ t('settings.packNote2') }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref, computed } from 'vue';
import { store } from '../../store';
import { A } from '../../api';
import { toastInfo, toastErr, toastOk } from '../../feedback';
import Icon from '../Icon.vue';
import StorageUsage from './StorageUsage.vue';
import { localMinuteTz } from '../../utils/timefmt';
import { DOC_FORMAT_ICON } from '../../utils/docFormatIcons';
import { t } from '../../i18n';

const props = defineProps({
  info: { type: Object, required: true }
});
defineEmits([
  'choose-dir',
  'open-dir',
  'backup',
  'restore',
  'open-db',
  'import',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移向导事件 */
  'migrate',
  'export-pack',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · DataSection 新增 txt 导出事件 */
  'export-txt',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 旧 md 导出事件删除 */
  'export-pdf',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 标准 Markdown 导出事件 */
  'export-stdmd'
]);

const sysWarn = computed(() => !!(props.info && props.info.dataDirOnSystemDrive));

const init = (k, d) => (store.settings && store.settings[k] != null ? store.settings[k] : d);
/* ★ 「操作码验证」整卡（delSkipAuth 开关）已移到设置 › 账户 › 操作码板块 ★
   用户要求「数据储存的操作码验证移到账户的操作码里」：删除免验开关本质是
   操作码验证的一个策略，与操作码同卡才讲得通；留在数据页会让用户去一个
   只管路径/备份的栏目里找「要不要验码」。实现与读写逻辑只保留在
   OpCodeSection.vue 一处（见 beta348-account-usermenu 测试的单一来源断言）。 */
const bk = reactive({
  targetDir: init('backup.targetDir', ''),
  schedule: init('backup.schedule', 'off'),
  onExit: !!init('backup.onExit', false),
  retain: init('backup.retain', 5)
});
const lastAt = ref(init('backup.lastAt', 0));
const bkBusy = ref(false);

function syncStore(k, v) {
  if (!store.settings) store.settings = {};
  store.settings[k] = v;
}
async function saveTarget() {
  try {
    const dir = await A.backupChooseTarget();
    if (dir) {
      bk.targetDir = dir;
      syncStore('backup.targetDir', dir);
      toastInfo(t('settings.backupDirSet', { path: dir }));
    }
  } catch (e) {
    toastErr(e, t('settings.chooseFailed'));
  }
}
async function setSchedule(v) {
  bk.schedule = v;
  try {
    await A.setSetting({ k: 'backup.schedule', v });
    syncStore('backup.schedule', v);
  } catch (e) {
    toastErr(e, t('common.saveFailed'));
  }
}
async function setOnExit(v) {
  bk.onExit = !!v;
  try {
    await A.setSetting({ k: 'backup.onExit', v: bk.onExit });
    syncStore('backup.onExit', bk.onExit);
  } catch (e) {
    toastErr(e, t('common.saveFailed'));
  }
}
async function setRetain(v) {
  bk.retain = Math.max(1, parseInt(v, 10) || 5);
  try {
    await A.setSetting({ k: 'backup.retain', v: bk.retain });
    syncStore('backup.retain', bk.retain);
  } catch (e) {
    toastErr(e, t('common.saveFailed'));
  }
}
async function runNow() {
  if (!bk.targetDir) {
    toastInfo(t('settings.backupDirRequired'));
    return;
  }
  bkBusy.value = true;
  try {
    const r = await A.backupRun();
    lastAt.value = Date.now();
    syncStore('backup.lastAt', lastAt.value);
    toastOk(t('settings.offsiteBackupDone', { name: r.name, n: r.pruned }));
  } catch (e) {
    toastErr(e, t('settings.backupFailed'));
  } finally {
    bkBusy.value = false;
  }
}
function fmtTime(ts) {
  return localMinuteTz(ts, t('settings.neverBackedUp'));
}
</script>

<style scoped>
/* .sec / .kv / .btns / .seg 见 styles/components.css，此处仅保留特有样式与差异覆盖 */
.seg-btn {
  padding: 7px 18px;
}
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · .tip-box 上收 components.css（三处同一份），主题覆盖仍按全局类生效 */
/* .warn-box 已收敛到 styles/components.css（DataSection / UnlockGate / UserGate 共用） */
</style>
