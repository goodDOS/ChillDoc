<!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 新建「静态站源」面板（主窗弹窗内）：
 *   取代已删除的「网站导出」工具（SiteExportPanel）——只把文档库整理成静态网站编辑器可直接编辑的内容源
 *   （content/posts/<slug>.md + content/site.json + admin/config.yml + admin/index.html + assets/media/<hash>.<ext> + site-manifest.json），
 *   页面渲染与站点生成交给专业静态网站编辑器/生成器（「专业事给专业软件干」）。
 *   版式：左侧设置栏（细线分区、无框）+ 右侧导出源实时预览（内存构建，不写盘）+ 底部固定导出操作栏。 -->
<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 面板根：纵向三段（主体双栏 / 底部操作栏），撑满弹窗主体不另套外框 -->
  <div class="ss">
    <div class="ss-main">
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 左栏：方案 / 文档范围 / 站点信息 / 站点结构 / 交接提示词，细线分区 -->
      <section class="ss-pane ss-form" :aria-label="t('tools.siteConfigTitle')">
        <!-- 导出方案 -->
        <div class="ss-sec">
          <div class="ss-sec-title">{{ t('tools.plans') }}</div>
          <div class="ss-plan-row">
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 方案选择：选中即载入；无方案时占位「还没有保存的方案」 -->
            <Dropdown
              class="ss-plan-pick"
              :model-value="activePlan"
              :options="planOptions"
              :placeholder="plans.length ? t('tools.loadPlan') : t('tools.noPlans')"
              @change="onPickPlan"
            />
            <button
              v-if="activePlan"
              class="btn btn-sm btn-icon"
              type="button"
              :title="t('tools.deletePlan')"
              :aria-label="t('tools.deletePlan')"
              @click="askDeletePlan(activePlan)"
            >
              <Icon name="trash" :size="14" />
            </button>
          </div>
          <div class="ss-plan-row">
            <input
              v-model="planName"
              class="input ss-plan-name"
              type="text"
              :placeholder="t('tools.planName')"
              :aria-label="t('tools.planName')"
              @keydown.enter="savePlan"
            />
            <button class="btn btn-sm" type="button" :disabled="!planName.trim()" @click="savePlan">
              <Icon name="save" :size="14" /> {{ t('tools.savePlan') }}
            </button>
          </div>
        </div>

        <!-- 文档范围 -->
        <div class="ss-sec">
          <div class="ss-sec-title">{{ t('tools.scopeLabel') }}</div>
          <div class="ss-field">
            <DocPicker :posts="posts" v-model="pickedIds" />
          </div>
          <label class="ss-check">
            <input v-model="cfg.includeDrafts" type="checkbox" />
            <span>{{ t('tools.includeDrafts') }}</span>
          </label>
          <p class="ss-hint">{{ t('tools.includeDraftsHint') }}</p>
        </div>

        <!-- 站点信息 -->
        <div class="ss-sec">
          <div class="ss-sec-title">{{ t('tools.siteSettings') }}</div>
          <div class="ss-grid2">
            <label class="ss-field">
              <span class="ss-label">{{ t('tools.siteTitle') }}</span>
              <input v-model="cfg.siteTitle" class="input" type="text" />
            </label>
            <label class="ss-field">
              <span class="ss-label">{{ t('tools.siteDesc') }}</span>
              <input v-model="cfg.siteDesc" class="input" type="text" />
            </label>
          </div>
        </div>

        <!-- 站点结构 -->
        <div class="ss-sec">
          <div class="ss-sec-title">{{ t('tools.structure') }}</div>
          <div class="ss-grid2">
            <div class="ss-field">
              <span class="ss-label">{{ t('tools.navMode') }}</span>
              <Dropdown v-model="cfg.navMode" :options="navModeOptions" />
            </div>
            <label class="ss-field">
              <span class="ss-label">{{ t('tools.perPage') }}</span>
              <input v-model.number="cfg.perPage" class="input ss-num" type="number" min="1" max="500" />
            </label>
          </div>
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · 目标编辑器下拉：声明支持 Sveltia/Decap CMS 与 Gridea Pro，切换后导出源布局与提示词同步变化 -->
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · Gridea 附加菜单输入：仅目标=Gridea Pro 时显示，每行「名称|链接」，随方案保存 -->
          <div class="ss-field ss-target">
            <span class="ss-label">{{ t('tools.targetEditor') }}</span>
            <Dropdown v-model="cfg.target" :options="targetOptions" />
            <p class="ss-hint">{{ t('tools.targetHint') }}</p>
          </div>
          <label v-if="cfg.target === 'gridea'" class="ss-field">
            <span class="ss-label">{{ t('tools.grideaMenus') }}</span>
            <textarea
              v-model="cfg.grideaMenus"
              class="input ss-menus"
              rows="3"
              :placeholder="t('tools.grideaMenusHint')"
              :aria-label="t('tools.grideaMenus')"
            ></textarea>
          </label>
          <div class="ss-checks">
            <label class="ss-check"><input v-model="cfg.withHome" type="checkbox" /><span>{{ t('tools.withHome') }}</span></label>
            <label class="ss-check"><input v-model="cfg.withCats" type="checkbox" /><span>{{ t('tools.withCats') }}</span></label>
            <label class="ss-check"><input v-model="cfg.showMeta" type="checkbox" /><span>{{ t('tools.showMeta') }}</span></label>
          </div>
        </div>

        <!-- 交接提示词 -->
        <div class="ss-sec">
          <div class="ss-sec-title">{{ t('tools.promptTitle') }}</div>
          <p class="ss-hint">{{ t('tools.promptDesc') }}</p>
          <div class="ss-btn-row">
            <button class="btn btn-sm" type="button" :disabled="busy" @click="buildPrompt">
              <Icon name="star" :size="14" /> {{ t('tools.promptGen') }}
            </button>
            <button class="btn btn-sm" type="button" :disabled="!promptText" @click="copyPrompt">
              <Icon name="copy" :size="14" /> {{ t('tools.promptCopy') }}
            </button>
            <button class="btn btn-sm" type="button" :disabled="!promptText" @click="downloadPrompt">
              <Icon name="save" :size="14" /> {{ t('tools.promptSave') }}
            </button>
          </div>
          <textarea
            v-if="promptText"
            class="input ss-prompt"
            :value="promptText"
            readonly
            rows="8"
            :aria-label="t('tools.promptTitle')"
          ></textarea>
        </div>
      </section>

      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 右栏：导出源预览（文件清单 + 文本内容，来自 siteExportPreviewSource 内存构建，编辑即刷新） -->
      <section class="ss-pane ss-preview" :aria-label="t('tools.previewSourceTitle')">
        <div class="ss-pv-head">
          <span class="ss-sec-title">{{ t('tools.previewSourceTitle') }}</span>
          <span v-if="!previewErr && preview.files.length" class="ss-pv-meta">{{
            t('tools.previewSourceMeta', { count: preview.count, files: preview.files.length })
          }}</span>
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 差异摘要：选定输出目录后展示本次新增/修改/不变/清理条数（siteExportPreviewDiff，不写盘） -->
          <span v-if="diff" class="ss-pv-meta ss-pv-diff">{{
            t('tools.diffSummary', { added: diff.added, changed: diff.changed, same: diff.unchanged, removed: diff.removed })
          }}</span>
          <span class="ss-pv-hint">{{ t('tools.previewHint') }}</span>
        </div>
        <div v-if="previewErr" class="ss-pv-empty">{{ previewErr }}</div>
        <div v-else-if="!preview.files.length" class="ss-pv-empty">
          {{ previewBusy ? t('tools.previewGenerating') : t('tools.previewEmpty') }}
        </div>
        <div v-else class="ss-pv-body">
          <div class="ss-pv-list" role="listbox" :aria-label="t('tools.previewSourceTitle')">
            <button
              v-for="f in preview.files"
              :key="f.path"
              type="button"
              class="ss-pv-file"
              :class="{ on: activePath === f.path }"
              role="option"
              :aria-selected="activePath === f.path"
              :title="f.path"
              @click="activePath = f.path"
            >
              <Icon :name="fileIcon(f)" :size="13" class="ss-pv-ficon" />
              <span class="ss-pv-fpath">{{ f.path }}</span>
              <span class="ss-pv-fsize">{{ fmtSize(f.size) }}</span>
            </button>
          </div>
          <div class="ss-pv-view">
            <template v-if="activeFile">
              <div class="ss-pv-path">{{ activeFile.path }}</div>
              <div v-if="activeFile.binary" class="ss-pv-note">{{ t('tools.previewBinary') }}</div>
              <template v-else>
                <pre class="ss-pv-code">{{ activeFile.text }}</pre>
                <div v-if="activeFile.truncated" class="ss-pv-note">{{ t('tools.previewTruncated') }}</div>
              </template>
            </template>
          </div>
        </div>
      </section>
    </div>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 底部操作栏：选目录 / 导出进度与取消 / 导出结果与打开目录 -->
    <footer class="ss-foot">
      <div class="ss-foot-info">
        <template v-if="busy">
          <span class="ss-prog-text">{{
            cancelling ? t('tools.exportCancelling') : t('tools.exportingProgress', { done: prog.done, total: prog.total })
          }}</span>
          <progress class="ss-prog" :max="prog.total || 1" :value="prog.done"></progress>
          <button class="btn btn-sm" type="button" :disabled="cancelling" @click="cancelExport">{{ t('tools.cancelExport') }}</button>
        </template>
        <template v-else-if="result">
          <span class="ss-res-main">{{ t('tools.exportResultSummary', { count: result.count, files: result.files }) }}</span>
          <span class="ss-res-sub" :title="result.outDir">{{ result.outDir }}</span>
          <span v-if="result.removed" class="ss-res-sub">{{ t('tools.exportResultRemoved', { removed: result.removed }) }}</span>
        </template>
        <template v-else>
          <button class="btn" type="button" @click="chooseDir">
            <Icon name="folder-open" :size="15" /> {{ t('tools.chooseDir') }}
          </button>
          <span class="ss-dir" :class="{ 'is-empty': !outDir }" :title="outDir">{{ outDir || t('tools.noOutDir') }}</span>
        </template>
      </div>
      <div class="ss-foot-actions">
        <button v-if="result" class="btn" type="button" @click="openDir">
          <Icon name="folder-open" :size="15" /> {{ t('tools.openDir') }}
        </button>
        <button class="btn btn-primary" type="button" :disabled="busy || !outDir" @click="runExport">
          <Icon name="download" :size="15" /> {{ busy ? t('tools.exporting') : t('tools.exportBtn') }}
        </button>
      </div>
    </footer>
  </div>
</template>

<script setup>
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 静态站源面板脚本：
 *   配置 → payload（与旧面板同口径：pickedIds 空=全部、非空=选中集）；未保存快照判据；预览防抖 + 请求序号防乱序；
 *   导出进度按 taskId 过滤、可取消；对外 expose { load, status, dirty, saved } 供主窗卡片/弹窗头部单一来源读取。 */
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import Icon from '../Icon.vue';
import Dropdown from '../Dropdown.vue';
import DocPicker from './DocPicker.vue';
import { A } from '../../api';
import { t, lang } from '../../i18n';
import { toast, toastErr, toastOk, okMsg, run } from '../../feedback';
import { confirm } from '../../composables/useConfirm';
import { siteSourceStatusDef, statusView } from '../../utils/toolStatus';

const posts = ref([]);
const pickedIds = ref([]);
const cfg = reactive({
  siteTitle: '',
  siteDesc: '',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · 新增目标编辑器字段（默认 Sveltia/Decap，可选 Gridea Pro），随方案保存/载入
  target: 'sveltia',
  navMode: 'flat',
  withHome: true,
  withCats: false,
  showMeta: true,
  perPage: 20,
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · Gridea 附加菜单（每行「名称|链接」），随方案保存/载入 */
  grideaMenus: '',
  includeDrafts: false
});
const navModeOptions = computed(() => [
  { value: 'flat', label: t('tools.navFlat') },
  { value: 'category', label: t('tools.navCategory') },
  { value: 'region', label: t('tools.navRegion') },
  { value: 'tagcloud', label: t('tools.navTagCloud') }
]);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · 支持的目标编辑器清单（与 site-export-prompt.js 的 SUPPORTED_EDITORS 声明同口径） */
const targetOptions = computed(() => [
  { value: 'sveltia', label: t('tools.targetSveltia') },
  { value: 'gridea', label: t('tools.targetGridea') }
]);

const plans = ref([]);
const activePlan = ref('');
const planName = ref('');
const planOptions = computed(() => plans.value.map(p => ({ value: p.name, label: p.name })));

const outDir = ref('');
const busy = ref(false);
const cancelling = ref(false);
const prog = reactive({ done: 0, total: 0 });
const result = ref(null);
let taskId = '';

const promptText = ref('');

/* 未保存/已保存判据：快照 JSON 对比（加载/保存/导出后重置快照） */
const snap = ref('');
const savedOnce = ref(false);
const curSnap = computed(() => JSON.stringify({ cfg, pickedIds: pickedIds.value.map(String) }));
const dirty = computed(() => !!snap.value && curSnap.value !== snap.value);
function markClean(saved) {
  snap.value = curSnap.value;
  if (saved) savedOnce.value = true;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 站点文案随界面语言（site.json labels 与提示词 lang 同源） */
function labels() {
  return {
    lang: lang.value,
    skip: t('tools.siteSkip'),
    uncategorized: t('tools.siteUncategorized'),
    footer: t('tools.siteFooter'),
    tagArchive: t('tools.tagArchive')
  };
}

function currentConfig() {
  const picked = pickedIds.value.map(String);
  return {
    scope: picked.length ? 'ids' : 'all',
    picked,
    pickedIds: picked,
    cfg: JSON.parse(JSON.stringify(cfg)),
    outDir: outDir.value
  };
}

function applyConfig(c) {
  if (!c || typeof c !== 'object') return;
  if (c.cfg && typeof c.cfg === 'object') Object.assign(cfg, c.cfg);
  const ids = Array.isArray(c.pickedIds) ? c.pickedIds : Array.isArray(c.picked) ? c.picked : [];
  pickedIds.value = ids.map(String);
}

function buildPayload() {
  const picked = pickedIds.value.map(String);
  return {
    scope: picked.length ? 'ids' : 'all',
    ids: picked,
    opts: { ...JSON.parse(JSON.stringify(cfg)), labels: labels() }
  };
}

/* ---------- 方案 ---------- */
async function loadPlans() {
  try {
    plans.value = await A.siteExportListPlans();
  } catch (e) {
    plans.value = [];
  }
}
async function onPickPlan(name) {
  if (!name) return;
  await run(
    async () => {
      const c = await A.siteExportLoadPlan({ name });
      applyConfig(c);
      activePlan.value = name;
      planName.value = name;
      markClean(true);
      result.value = null;
      toast(t('tools.planLoaded'), 'info');
    },
    { errPrefix: t('tools.planLoadFail') }
  );
}
async function savePlan() {
  const name = planName.value.trim();
  if (!name) return;
  await run(async () => {
    await A.siteExportSavePlan({ name, config: currentConfig() });
    activePlan.value = name;
    markClean(true);
    await loadPlans();
    toastOk(t('tools.planSaved'));
  });
}
function askDeletePlan(name) {
  confirm(t('tools.deletePlanConfirm', { name }), { danger: true }).then(async ok => {
    if (!ok) return;
    await run(async () => {
      await A.siteExportDeletePlan({ name });
      if (activePlan.value === name) {
        activePlan.value = '';
        planName.value = '';
      }
      await loadPlans();
      toastOk(t('tools.planDeleted'));
      return true;
    });
  });
}

/* ---------- 导出源实时预览（防抖 + 序号防乱序） ---------- */
const preview = reactive({ count: 0, files: [] });
const previewErr = ref('');
const previewBusy = ref(false);
const activePath = ref('');
let previewSeq = 0;
let previewTimer = null;

const activeFile = computed(() => {
  const files = preview.files;
  if (!files.length) return null;
  return files.find(f => f.path === activePath.value) || files[0] || null;
});

function fmtSize(n) {
  const v = Number(n) || 0;
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
  return `${(v / 1024 / 1024).toFixed(1)} MB`;
}
function fileIcon(f) {
  if (f.binary) return 'image';
  const p = String(f.path || '');
  if (p.endsWith('.md')) return 'file-markdown';
  if (p.endsWith('.html')) return 'code-block';
  if (p.endsWith('.json') || p.endsWith('.yml') || p.endsWith('.yaml')) return 'file-text';
  return 'file';
}

function previewErrText(e) {
  const m = String((e && e.message) || e || '');
  if (/No documents/i.test(m)) return t('tools.noDocs');
  return t('tools.previewFailed');
}

async function refreshPreview() {
  const seq = ++previewSeq;
  previewBusy.value = true;
  try {
    const r = await A.siteExportPreviewSource(buildPayload());
    if (seq !== previewSeq) return;
    preview.count = Number(r && r.count) || 0;
    preview.files = Array.isArray(r && r.files) ? r.files : [];
    previewErr.value = '';
    if (!preview.files.some(f => f.path === activePath.value)) {
      const first = preview.files.find(f => !f.binary && /\.md$/.test(f.path)) || preview.files.find(f => !f.binary) || preview.files[0];
      activePath.value = first ? first.path : '';
    }
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 预览刷新后同步刷新差异摘要（已选输出目录时） */
    void refreshDiff();
  } catch (e) {
    if (seq !== previewSeq) return;
    preview.files = [];
    preview.count = 0;
    previewErr.value = previewErrText(e);
  } finally {
    if (seq === previewSeq) previewBusy.value = false;
  }
}

function schedulePreview() {
  if (previewTimer) clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    previewTimer = null;
    void refreshPreview();
  }, 260);
}

watch(() => JSON.stringify(cfg) + '|' + pickedIds.value.join(','), schedulePreview);

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 导出差异预览（不写盘）：选定输出目录后展示新增/修改/不变/清理条数，目录或配置变化即时刷新 */
const diff = ref(null);
let diffSeq = 0;
async function refreshDiff() {
  const seq = ++diffSeq;
  if (!outDir.value) {
    diff.value = null;
    return;
  }
  try {
    const d = await A.siteExportPreviewDiff({ ...buildPayload(), outDir: outDir.value });
    if (seq !== diffSeq) return;
    diff.value = {
      added: Array.isArray(d && d.added) ? d.added.length : 0,
      changed: Array.isArray(d && d.changed) ? d.changed.length : 0,
      unchanged: Number(d && d.unchanged) || 0,
      removed: Array.isArray(d && d.removed) ? d.removed.length : 0
    };
  } catch (e) {
    if (seq !== diffSeq) return;
    diff.value = null;
  }
}
watch(outDir, () => {
  void refreshDiff();
});

/* ---------- 提示词 ---------- */
async function buildPrompt() {
  await run(async () => {
    const r = await A.siteExportBuildPrompt({ config: currentConfig(), labels: labels() });
    promptText.value = (r && r.text) || '';
    toastOk(t('tools.promptGenDone'));
    return true;
  });
}
async function copyPrompt() {
  if (!promptText.value) return;
  await run(() => A.copyText({ text: promptText.value }), { then: () => toastOk(t('tools.promptCopied')) });
}
async function downloadPrompt() {
  if (!promptText.value) return;
  await run(
    async () => {
      const p = await A.siteExportSavePrompt({ text: promptText.value });
      if (p) toastOk(okMsg.exported(p));
      return true;
    },
    { errPrefix: t('tools.exportFail') }
  );
}

/* ---------- 导出 ---------- */
async function chooseDir() {
  const dir = await A.siteExportChooseDir();
  if (dir) outDir.value = dir;
}
let offProgress = null;
onMounted(() => {
  if (typeof A.onSiteExportProgress === 'function') {
    offProgress = A.onSiteExportProgress(d => {
      if (!d || d.taskId !== taskId) return;
      prog.done = Number(d.done) || 0;
      prog.total = Number(d.total) || 0;
    });
  }
});

async function runExport() {
  if (busy.value || !outDir.value) return;
  taskId = `ss-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  busy.value = true;
  cancelling.value = false;
  result.value = null;
  prog.done = 0;
  prog.total = 0;
  try {
    const r = await A.siteExportRun({ ...buildPayload(), outDir: outDir.value, taskId });
    result.value = r;
    markClean(true);
    toastOk(t('tools.exportDone', { dir: r.outDir }));
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 导出完成后刷新差异摘要（落盘后应全部转为不变） */
    void refreshDiff();
  } catch (e) {
    if (cancelling.value) toast(t('tools.exportCancelled'), 'info');
    else toastErr(e, t('tools.exportFail'));
  } finally {
    busy.value = false;
    cancelling.value = false;
  }
}
function cancelExport() {
  if (!busy.value || cancelling.value) return;
  cancelling.value = true;
  A.siteExportCancel({ taskId });
}
async function openDir() {
  if (!result.value || !result.value.outDir) return;
  await run(() => A.siteExportOpenDir({ dir: result.value.outDir }), { errPrefix: t('tools.openDirFailed') });
}

/* ---------- 数据装载 / 全局刷新 ---------- */
async function load() {
  await Promise.all([
    loadPlans(),
    (async () => {
      try {
        posts.value = await A.siteExportListPosts();
      } catch (e) {
        posts.value = [];
      }
    })()
  ]);
  await refreshPreview();
  return true;
}

onMounted(async () => {
  await load();
  markClean(false);
});
onBeforeUnmount(() => {
  if (previewTimer) clearTimeout(previewTimer);
  if (typeof offProgress === 'function') offProgress();
});

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · expose：{ load, status, dirty, saved } —— 主窗卡片状态徽标与弹窗头部未保存/已保存标识的单一来源 */
defineExpose({
  load,
  status: computed(() => statusView(siteSourceStatusDef(plans.value), t)),
  dirty,
  saved: computed(() => !dirty.value && savedOnce.value)
});
</script>

<style scoped>
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 静态站源版式：细线分区（无卡片框）、双栏主体（设置 / 预览）、底部固定操作栏；全部走主题 token，不写死色值 */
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
.ss-plan-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.ss-plan-pick {
  flex: 1;
  min-width: 0;
}
.ss-plan-name {
  flex: 1;
  min-width: 0;
}
.ss-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.ss-field > .input,
.ss-field > .dropdown {
  width: 100%;
}
.ss-label {
  font-size: 12px;
  color: var(--text-2);
}
.ss-grid2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.ss-num {
  max-width: 140px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · 目标编辑器字段独立成行，与两列网格区分，窄窗自动占满 */
.ss-target {
  margin-top: 12px;
}
.ss-checks {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
}
.ss-check {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: var(--fs-sm);
  color: var(--text);
  cursor: pointer;
}
.ss-hint {
  margin: 0;
  font-size: 12px;
  color: var(--text-2);
  line-height: 1.55;
}
.ss-btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.ss-prompt {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 12px;
  line-height: 1.6;
  resize: vertical;
  min-height: 120px;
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
.ss-pv-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr);
  gap: 0;
}
.ss-pv-list {
  overflow-y: auto;
  padding: 8px 10px 8px 0;
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-height: 0;
}
.ss-pv-file {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 5px 8px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-2);
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  transition: background 0.12s ease, color 0.12s ease;
}
.ss-pv-file:hover {
  background: var(--btn-ghost-hover);
  color: var(--text);
}
.ss-pv-file.on {
  background: var(--accent-weak);
  color: var(--accent);
}
.ss-pv-file:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
.ss-pv-ficon {
  flex: none;
}
.ss-pv-fpath {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ss-pv-fsize {
  flex: none;
  font-size: 11px;
  color: var(--text-2);
  opacity: 0.85;
}
.ss-pv-view {
  min-width: 0;
  min-height: 0;
  overflow: auto;
  padding: 8px 0 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ss-pv-path {
  font-size: 12px;
  color: var(--text-2);
  font-family: var(--font-mono, ui-monospace, monospace);
  flex: none;
}
.ss-pv-code {
  margin: 0;
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 12px;
  line-height: 1.6;
  color: var(--text);
  white-space: pre-wrap;
  word-break: break-word;
}
.ss-pv-note {
  font-size: 12px;
  color: var(--text-2);
}
.ss-foot {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
  min-width: 0;
}
.ss-foot-info {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.ss-foot-actions {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
}
.ss-dir {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--text-2);
  direction: rtl;
  text-align: left;
}
.ss-dir.is-empty {
  direction: ltr;
}
.ss-prog-text,
.ss-prog {
  font-size: 12px;
  color: var(--text-2);
}
.ss-prog {
  width: 160px;
  accent-color: var(--accent);
}
.ss-res-main {
  font-size: var(--fs-sm);
  color: var(--text);
  font-weight: var(--fw-semibold);
}
.ss-res-sub {
  max-width: 360px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--text-2);
}
/* 窄窗（< 860px）：双栏退化为纵向堆叠并整体可滚动，设置区不再被挤成细条 */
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
  .ss-pv-body {
    min-height: 280px;
  }
}
</style>
