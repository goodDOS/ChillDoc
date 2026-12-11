<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 网站导出工具 UI：按极优网站标准导出静态站点 -->
<template>
  <div class="card sec site-export">
    <h3>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 图标语义重构：标题用 code-block 表「生成站点代码」，与导出按钮的 download 区分（一形一义） -->
      <Icon name="code-block" :size="16" /> {{ t('tools.siteExportTitle') }}
    </h3>
    <p class="dim">{{ t('tools.siteExportDesc') }}</p>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 去除「导出范围」栏 scope 单选 + 文档勾选列表：
         * 用户实测「选中的文档 / 单篇文档」两选项本质重复且没有结构树，属多余交互；导出范围收敛为全部文档，
         * 服务端 site-export 仍支持 scope/ids（MCP export_site 工具按需传参），UI 不再暴露这组控件。 -->
    <!-- 1. 皮肤与配色 -->
    <div class="section-title">{{ t('tools.skinLabel') }}</div>
    <label class="se-switch">
      <input type="checkbox" v-model="useSkin" />
      <span>{{ t('tools.applySkin') }}</span>
    </label>
    <div class="field-inline se-inline" v-if="useSkin">
      <label class="field-label">{{ t('tools.themeLabel') }}</label>
      <Dropdown
        v-model="themeKey"
        :options="themeOptions"
        :placeholder="t('tools.themeCurrent')"
      />
    </div>

    <!-- 3. 站点信息 -->
    <div class="section-title">{{ t('tools.siteSettings') }}</div>
    <div class="se-grid">
      <div class="field-inline se-inline">
        <label class="field-label">{{ t('tools.siteTitle') }}</label>
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · label 与 input 分行时补 aria-label：同一 i18n key 两处引用，不复写文案 -->
        <input v-model="cfg.siteTitle" class="se-input" type="text" :aria-label="t('tools.siteTitle')" />
      </div>
      <div class="field-inline se-inline">
        <label class="field-label">{{ t('tools.siteDesc') }}</label>
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 同上：站点描述输入框的可访问名称复用 label 的 i18n key -->
        <input v-model="cfg.siteDesc" class="se-input" type="text" :aria-label="t('tools.siteDesc')" />
      </div>
    </div>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 恢复文章多选 + 新增导航模式：
         导出范围收敛为「选中集」单一来源（pickedIds 空=全部，非空=选中的 ids），结构树按分区/分类/文档三级派生。 -->
    <!-- 3.5 文章选择（结构树，可多选） -->
    <div class="section-title">{{ t('tools.docTreeTitle') }}</div>
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 挂载文章多选结构树，posts/pickedIds 单一来源 -->
    <DocTree :posts="posts" v-model="pickedIds" />

    <!-- 3.6 导航模式 -->
    <div class="section-title">{{ t('tools.navMode') }}</div>
    <Dropdown v-model="cfg.navMode" :options="navModeOptions" :placeholder="t('tools.navFlat')" />

    <!-- 4. 站点结构 -->
    <div class="section-title">{{ t('tools.structure') }}</div>
    <div class="se-checks">
      <label><input type="checkbox" v-model="cfg.withHome" /> {{ t('tools.withHome') }}</label>
      <label><input type="checkbox" v-model="cfg.withCats" /> {{ t('tools.withCats') }}</label>
      <label><input type="checkbox" v-model="cfg.showMeta" /> {{ t('tools.showMeta') }}</label>
      <label class="se-perpage">
        {{ t('tools.perPage') }}
        <input v-model.number="cfg.perPage" class="se-input se-num" type="number" min="1" max="500" />
      </label>
    </div>

    <!-- 5. SEO 与统计 -->
    <div class="section-title">{{ t('tools.seoStats') }}</div>
    <div class="se-grid">
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 补可访问名称/状态：文案复用既有 i18n，一处定义两处引用 -->
      <div class="field-inline se-inline"><label class="field-label">{{ t('tools.favicon') }}</label><input v-model="cfg.favicon" class="se-input" type="text" :aria-label="t('tools.favicon')" /></div>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 补可访问名称/状态：文案复用既有 i18n，一处定义两处引用 -->
      <div class="field-inline se-inline"><label class="field-label">{{ t('tools.domain') }}</label><input v-model="cfg.domain" class="se-input" type="text" :aria-label="t('tools.domain')" /></div>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 补可访问名称/状态：文案复用既有 i18n，一处定义两处引用 -->
      <div class="field-inline se-inline"><label class="field-label">{{ t('tools.analytics') }}</label><textarea v-model="cfg.analytics" class="se-input" rows="2" :aria-label="t('tools.analytics')" ></textarea></div>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 补可访问名称/状态：文案复用既有 i18n，一处定义两处引用 -->
      <div class="field-inline se-inline"><label class="field-label">{{ t('tools.customHead') }}</label><textarea v-model="cfg.customHead" class="se-input" rows="2" :aria-label="t('tools.customHead')"></textarea></div>
    </div>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 去除「主题色与字体」栏：accent/fontBody/fontHeading
         * 三项目前由皮肤 token 全量接管（Beta.458 起 buildThemeCss 从主题现场解析），此处手填既重复又会被皮肤覆盖，属多余栏。 -->
    <p class="dim se-note">{{ t('tools.standardNote') }}</p>

    <!-- 方案管理 -->
    <div class="section-title">{{ t('tools.plans') }}</div>
    <div class="field-inline se-inline">
      <input v-model="planName" class="se-input" type="text" :placeholder="t('tools.planName')" :aria-label="t('tools.planName')" />
      <button class="btn" type="button" :disabled="!planName" @click="savePlan">{{ t('tools.savePlan') }}</button>
    </div>
    <div class="se-plans" v-if="plans.length">
      <div v-for="n in plans" :key="n" class="se-plan">
        <button class="btn btn-sm" type="button" @click="loadPlan(n)">{{ t('tools.loadPlan') }} · {{ n }}</button>
        <button class="btn btn-sm btn-icon" type="button" :title="t('tools.deletePlan')" :aria-label="t('tools.deletePlan')" @click="deletePlan(n)">
          <Icon name="trash" :size="14" />
        </button>
      </div>
    </div>
    <div v-else class="dim">{{ t('tools.noPlans') }}</div>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 总设置提示词生成：把当前配置导出为可交给 MCP 的交接 prompt（人机思路对齐） -->
    <div class="section-title">{{ t('tools.promptTitle') }}</div>
    <p class="dim se-note">{{ t('tools.promptDesc') }}</p>
    <div class="btns se-actions">
      <button class="btn" type="button" :disabled="busy" @click="buildPrompt">
        <Icon name="star" :size="16" /> {{ t('tools.promptGen') }}
      </button>
      <button class="btn" type="button" :disabled="!promptText" @click="copyPrompt">
        <Icon name="copy" :size="15" /> {{ t('tools.promptCopy') }}
      </button>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 图标语义重构：保存提示词用 save（贴合「保存为 md」），与站点导出的 download 区分，消除 download 一词三用 -->
      <button class="btn" type="button" :disabled="!promptText" @click="downloadPrompt">
        <Icon name="save" :size="15" /> {{ t('tools.promptSave') }}
      </button>
    </div>
    <textarea
      v-if="promptText"
      class="se-input se-prompt"
      :value="promptText"
      readonly
      rows="12"
      :aria-label="t('tools.promptTitle')"
    ></textarea>

    <!-- 导出按钮 -->
    <div class="btns se-actions">
      <button class="btn" type="button" @click="chooseDir">{{ t('tools.chooseDir') }}</button>
      <button class="btn btn-primary" type="button" :disabled="busy || !outDir" @click="runExport">
        <Icon name="download" :size="16" /> {{ busy ? t('tools.exporting') : t('tools.exportBtn') }}
      </button>
      <span v-if="outDir" class="dim se-dir">{{ outDir }}</span>
    </div>
  </div>
</template>

<script setup>
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 网站导出脚本：皮肤 token 收集/方案持久化/导出
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 删除 scope/picked/docs/toggleDoc/loadDocs：
 * 导出范围固定全部，UI 不再暴露选文档控件（服务端仍支持 scope/ids 供 MCP 使用）。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 接入文章多选结构树 DocTree */
import { ref, reactive, computed, onMounted } from 'vue';
import Icon from '../Icon.vue';
import Dropdown from '../Dropdown.vue';
import DocTree from './DocTree.vue';
import { A } from '../../api';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.449 · 导入 lang：导出站点的 lang/skip/未分类/页脚文案按当前界面语言传入（一处来源，站点不再硬编码英文/zh-CN） */
import { t, lang } from '../../i18n';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 导入 okMsg：提示词下载复用的保存成功提示 */
import { toast, toastErr, toastOk, okMsg, run } from '../../feedback';
import { THEME_KEYS, THEME_LABEL_KEYS } from '../../store/modules/theme';

const useSkin = ref(true);
const themeKey = ref('');
const themeOptions = computed(() => [
  { value: '', label: t('tools.themeCurrent') },
  ...THEME_KEYS.map(k => ({ value: k, label: t(`shell.${THEME_LABEL_KEYS[k]}`) }))
]);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · cfg 去掉 accent/fontBody/fontHeading（typography 栏已删除，字体由主题 token 提供） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · cfg 增 navMode（导航方式）；pickedIds 独立于 cfg（选中集单一来源，空=全部文档） */
const cfg = reactive({
  siteTitle: '', siteDesc: '', withHome: true, withCats: false, showMeta: true, perPage: 20,
  favicon: '', domain: '', analytics: '', customHead: '', navMode: 'flat'
});
const navModeOptions = computed(() => [
  { value: 'flat', label: t('tools.navFlat') },
  { value: 'category', label: t('tools.navCategory') },
  { value: 'region', label: t('tools.navRegion') },
  { value: 'tagcloud', label: t('tools.navTagCloud') }
]);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 文章树数据 + 选中集：pickedIds 空=全部文档（单一来源） */
const pickedIds = ref([]);
const posts = ref([]);
const planName = ref('');
const plans = ref([]);
const outDir = ref('');
const busy = ref(false);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 交接提示词状态 */
const promptText = ref('');

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 删除前端手抄的 8 项 token 收集函数：
 * 主题 token 现由主进程 theme-tokens 从 themes.css 现场解析全量；前端只传 theme key（空=当前主题），
 * 彻底消灭「8 项白名单」这处硬编码（与 buildCss / 提示词三处一并收敛）。 */

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 方案恢复记录选中集 pickedIds（Beta.464 曾删，现需求要求可多选结构树）；
 * 旧方案缺该字段时回落空数组（=全部文档），不做历史数据迁移兼容层。 */
function currentConfig() {
  /* scope/picked 供交接提示词生成器（site-export-prompt 读 config.scope/config.picked）；
   * pickedIds 供方案存取；三者同源派生自 pickedIds.value，不各写一份。 */
  const picked = pickedIds.value.map(String);
  return {
    useSkin: useSkin.value, themeKey: themeKey.value,
    scope: picked.length ? 'ids' : 'all', picked,
    cfg: JSON.parse(JSON.stringify(cfg)), pickedIds: picked
  };
}

function applyConfig(c) {
  if (!c) return;
  useSkin.value = c.useSkin !== false;
  themeKey.value = c.themeKey || '';
  if (c.cfg) Object.assign(cfg, c.cfg);
  pickedIds.value = Array.isArray(c.pickedIds) ? c.pickedIds.map(String) : [];
}

async function loadPlans() {
  try { plans.value = await A.siteExportListPlans(); } catch (e) { plans.value = []; }
}
async function savePlan() {
  await run(async () => {
    await A.siteExportSavePlan({ name: planName.value, config: currentConfig() });
    await loadPlans();
    toastOk(t('tools.planSaved'));
  });
}
async function loadPlan(n) {
  await run(async () => {
    const c = await A.siteExportLoadPlan({ name: n });
    applyConfig(c);
    planName.value = n;
    toast(t('tools.planLoaded'), 'info');
  });
}
async function deletePlan(n) {
  await run(async () => {
    await A.siteExportDeletePlan({ name: n });
    await loadPlans();
  });
}
async function chooseDir() {
  const dir = await A.siteExportChooseDir();
  if (dir) outDir.value = dir;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 导出范围固定全部文档：
 * 删掉「未勾选文档」拦截与 scope/ids/accent 传参；MCP 侧 export_site 仍可按需传 scope/ids。 */
async function runExport() {
  busy.value = true;
  try {
    const opts = { ...JSON.parse(JSON.stringify(cfg)), useSkin: useSkin.value };
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.449 · 站点文案随界面语言：lang/skip/未分类/页脚走 tools 域 i18n，service 层不再硬编码 */
    const labels = {
      lang: lang.value,
      skip: t('tools.siteSkip'),
      uncategorized: t('tools.siteUncategorized'),
      footer: t('tools.siteFooter'),
      /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 标签云聚合页标题随界面语言 */
      tagArchive: t('tools.tagArchive')
    };
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 选中集驱动范围：pickedIds 空=全部(all)，非空=选中(ids)；
     * navMode 随 opts 传入让 buildSite 生成对应导航（平铺/分类/分区/标签云）。 */
    const picked = pickedIds.value.map(String);
    const scope = picked.length ? 'ids' : 'all';
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 只传 theme key，全量 token 由主进程现场解析（保留历史标注） */
    const r = await A.siteExportRun({
      scope, ids: picked, opts: { ...opts, labels, navMode: cfg.navMode },
      themeKey: themeKey.value, outDir: outDir.value
    });
    toastOk(t('tools.exportDone', { dir: r.outDir }));
  } catch (e) {
    toastErr(e, t('tools.exportFail'));
  } finally {
    busy.value = false;
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 生成交接提示词（把当前配置交给主进程纯函数产出） */
async function buildPrompt() {
  await run(async () => {
    const labels = {
      lang: lang.value,
      skip: t('tools.siteSkip'),
      uncategorized: t('tools.siteUncategorized'),
      footer: t('tools.siteFooter'),
      /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 标签云聚合页标题随界面语言 */
      tagArchive: t('tools.tagArchive')
    };
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 提示词按 theme key 现场解析全量 token，不再手抄 8 项 */
    const r = await A.siteExportBuildPrompt({ config: currentConfig(), labels });
    promptText.value = r.text || '';
    toastOk(t('tools.promptGenDone'));
  });
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 复制提示词（走主进程 clipboard，沙盒下可靠） */
async function copyPrompt() {
  if (!promptText.value) return;
  await run(() => A.copyText({ text: promptText.value }), { then: () => toastOk(t('tools.promptCopied')) });
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 下载提示词为 .md（经主进程保存对话框） */
async function downloadPrompt() {
  if (!promptText.value) return;
  await run(async () => {
    const r = await A.siteExportSavePrompt({ text: promptText.value });
    if (r) toastOk(okMsg.exported(r));
  });
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 抽出单一 load 供全局刷新广播重读（保留历史标注） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · load 重读方案列表 + 文章树数据（结构树来源），返回布尔供全局刷新判定；posts 为空时结构树显示「没有可导出的文档」。 */
async function load() {
  await Promise.all([
    loadPlans(),
    (async () => { try { posts.value = await A.siteExportListPosts(); } catch (e) { posts.value = []; } })()
  ]);
  return true;
}
onMounted(() => { load(); });

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 暴露 load 供全局刷新广播重读，暴露 status 供卡片徽标单一来源展示（方案数/输出目录就绪）。 */
defineExpose({
  load,
  status: computed(() => ({
    on: !!plans.value.length,
    label: plans.value.length ? t('tools.cardPlansReady', { n: plans.value.length }) : t('tools.cardPlansNone')
  }))
});
</script>

<style scoped>
.site-export h3 { display: flex; align-items: center; gap: 8px; }
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 删除 scope/文档勾选栏的专属样式；
 * .se-checks label 是站点结构复选框共用的，保留其规则（去掉已删除的 .se-radio 选择器部分）。 */
.se-checks label { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
.se-switch { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; margin: 8px 0; }
.se-inline { display: flex; align-items: center; gap: 8px; margin: 6px 0; }
.se-inline .field-label { min-width: 96px; margin: 0; }
.se-input { flex: 1; min-width: 0; background: var(--surface); color: var(--text); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 6px 9px; font: inherit; }
.se-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0 16px; }
.se-checks { display: flex; gap: 18px; flex-wrap: wrap; margin: 8px 0; align-items: center; }
.se-perpage { display: inline-flex; gap: 8px; align-items: center; }
.se-num { width: 72px; flex: none; }
.se-note { margin: 10px 0; }
.se-plans { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0; }
.se-plan { display: inline-flex; gap: 4px; align-items: center; }
.se-actions { align-items: center; margin-top: 12px; }
.se-dir { word-break: break-all; }
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 交接提示词只读展示框（等宽字体，便于阅读与复制） */
.se-prompt { display: block; width: 100%; margin-top: 8px; box-sizing: border-box; font-family: var(--font-mono); font-size: 12px; line-height: 1.6; resize: vertical; }
</style>
