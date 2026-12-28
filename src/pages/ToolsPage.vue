<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 新建工具页：MCP 本地接口 + AI 专用操作码（从设置页迁入）+ 网站导出工具 -->
<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 卡片式入口重构：默认只展示工具卡，点击才展开面板，避免长表单平铺杂乱。 -->
<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 卡片改为平铺入口卡（图标+标题+描述+状态），点击卡片显示对应工具面板。 -->
<!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 工具全部改为主窗内弹窗展示（删除独立窗口 #tool 与站点预览窗）：
 *   卡片点击在本页挂载 Mask + .modal 弹窗（字号/边框/圆角/阴影沿用全局 Modal 样式），未保存改动关闭前经全局 confirm 确认；
 *   第二张工具卡由「网站导出」改为「静态站源」（只导内容源，页面渲染交给专业静态网站软件），文案与面板同步更新。 -->
<template>
  <div>
    <div class="page-head">
      <div>
        <h1>{{ t('shell.navTools') }}</h1>
        <div class="desc">{{ t('tools.pageDesc') }}</div>
      </div>
    </div>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 工具入口卡片网格（历史轮次追溯） -->
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 卡片点击改为在当前主窗内弹窗展示（aria-haspopup/aria-expanded 同步打开态，卡片本体即入口） -->
    <div class="tool-grid">
      <button
        v-for="tool in tools"
        :key="tool.id"
        class="tool-card"
        :class="{ 'is-open': tool.open }"
        type="button"
        :aria-label="tool.title + ' · ' + t('tools.openTool')"
        :aria-expanded="tool.open ? 'true' : 'false'"
        aria-haspopup="dialog"
        @click="openTool(tool.id)"
      >
        <span class="tool-ic" :class="tool.tone">
          <Icon :name="tool.icon" :size="22" />
        </span>
        <span class="tool-meta">
          <span class="tool-head-row">
            <span class="tool-title">{{ tool.title }}</span>
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · 状态徽标加 v-if：状态未就绪时 label 为空，不渲染无文字裸徽标 -->
            <span class="badge" v-if="tool.status.label" :class="tool.status.on ? 'ok' : 'warn'">{{ tool.status.label }}</span>
          </span>
          <span class="tool-desc">{{ tool.desc }}</span>
        </span>
      </button>
    </div>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 工具弹窗：主窗内 Mask + .modal；关闭（× / Esc / 双击遮罩）统一走 Mask.requestClose → guardClose（未保存先确认）→ onMaskClose -->
    <Mask v-if="activeId" ref="maskRef" :before-close="guardClose" @close="onMaskClose">
      <template #default="{ requestClose }">
        <div
          v-if="activeTool"
          class="modal tool-modal"
          :class="'tool-modal-' + activeTool.id"
          role="dialog"
          aria-modal="true"
          :aria-label="activeTool.title"
          :style="{ maxWidth: activeTool.maxWidth }"
        >
          <div class="modal-head">
            <span class="modal-icon">
              <Icon :name="activeTool.icon" :size="16" />
            </span>
            <h3 class="title">{{ activeTool.title }}</h3>
            <span v-if="activeTool.status.label" class="badge tool-modal-status" :class="activeTool.status.on ? 'ok' : 'warn'" role="status" aria-live="polite">{{
              activeTool.status.label
            }}</span>
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 未保存/已保存标识移到弹窗头部（面板 expose 单一来源，与旧卡片标识同判据） -->
            <span v-if="activeDirty" class="badge warn tool-modal-dirty" role="status" aria-live="polite">{{ t('tools.cardUnsaved') }}</span>
            <span v-else-if="activeSaved" class="badge ok tool-modal-saved" role="status" aria-live="polite">{{ t('tools.cardSaved') }}</span>
            <button class="modal-close" type="button" :aria-label="t('ui.modalClose')" :title="t('ui.modalClose')" @click="requestClose">
              <Icon name="x" :size="16" />
            </button>
          </div>
          <p class="tool-modal-desc">{{ activeTool.desc }}</p>
          <div class="modal-body tool-modal-body">
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 面板按工具挂载：MCP=接口+AI 操作码；静态站源=SiteSourcePanel（弹窗关闭即卸载，重开按最新数据重建） -->
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · AI 权限矩阵挂进 MCP 面板（发展方案 2.1） -->
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · MCP 分支改为 McpPanel 两栏（左设置栏含三块，右栏 AI 工具与权限总览；同 SiteSourcePanel 版式） -->
            <template v-if="activeTool.id === 'mcp'">
              <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 挂载两栏面板（左设置右工具权限总览） -->
              <McpPanel ref="mcpRef" />
            </template>
            <SiteSourcePanel v-else ref="siteRef" />
          </div>
        </div>
      </template>
    </Mask>
  </div>
</template>

<script setup>
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 工具页引入迁入的 MCP 两块 + 静态站源面板（原名网站导出） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 工具定义收敛为 2 项：MCP（ApiSection + AiCodeSection 同屏）与文档导出工具 */
import { computed, reactive, ref, onMounted, onBeforeUnmount } from 'vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · MCP 三块收敛进 McpPanel（两栏：左设置栏含三块，右栏工具与权限总览），ToolsPage 只挂一个组件 */
import McpPanel from '../components/tools/McpPanel.vue';
import SiteSourcePanel from '../components/tools/SiteSourcePanel.vue';
import Mask from '../components/Mask.vue';
import Icon from '../components/Icon.vue';
import { t } from '../i18n';
import { bus } from '../store';
import { A } from '../api';
import { confirm } from '../composables/useConfirm';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.533 · 卡片状态派生与面板 expose 共用 utils/toolStatus 单一来源 */
import { mcpCardStatus, siteSourceCardStatus } from '../utils/toolStatus';

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 工具定义（2 张）：静态站源图标 code-block→folder：
 *   folder = 导出的内容源目录（文件夹形态），与 code-block（生成站点代码，旧完整站点语义）区分，贴合「内容源」语义（icon-semantics：一形一义）。
 *   maxWidth：MCP 1180px（Beta.551 两栏化，同静态站源：左设置右工具权限总览）、静态站源 1180px（左设置右预览双栏）。 */
const toolDefs = [
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · MCP 合集：ApiSection（接口）+ AiCodeSection（AI 码）同屏 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · MCP 弹窗宽度 800px → 1180px（两栏布局，同站点源工具） */
  { id: 'mcp', icon: 'terminal', tone: 'mcp', titleKey: 'tools.cardMcpTitle', descKey: 'tools.cardMcpDesc', maxWidth: '1180px' },
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 网站导出 → 静态站源（导出内容源，页面渲染交给专业软件） */
  { id: 'site', icon: 'folder', tone: 'site', titleKey: 'tools.siteSourceTitle', descKey: 'tools.siteSourceDesc', maxWidth: '1180px' }
];

const activeId = ref('');
const maskRef = ref(null);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 单个 McpPanel ref（取代 mcpApiRef/mcpCodeRef/mcpPermRef 三个，expose load/status/dirty/saved） */
const mcpRef = ref(null);
const siteRef = ref(null);

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.533 · 主窗自取卡片状态（单一来源）：MCP 读 apiStatus().running；静态站源读 siteExportListPlans() 数量；null=未读取（显示加载中） */
const state = reactive({ mcp: null, site: null });

function statusOf(id) {
  if (id === 'mcp') {
    if (activeId.value === 'mcp' && mcpRef.value && mcpRef.value.status) return mcpRef.value.status;
    if (state.mcp === null) return { on: false, label: t('tools.cardStatusLoading') };
    return mcpCardStatus(!!state.mcp, t);
  }
  if (activeId.value === 'site' && siteRef.value && siteRef.value.status) return siteRef.value.status;
  if (state.site === null) return { on: false, label: t('tools.cardStatusLoading') };
  return siteSourceCardStatus(state.site, t);
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 卡片展示模型：标题/描述按当前语言惰性求值，状态从面板 expose 或已读状态派生 */
const tools = computed(() =>
  toolDefs.map(d => ({
    ...d,
    title: t(d.titleKey),
    desc: t(d.descKey),
    open: activeId.value === d.id,
    status: statusOf(d.id)
  }))
);
const activeTool = computed(() => tools.value.find(x => x.id === activeId.value) || null);

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 弹窗头部未保存/已保存标识：直接读当前面板 expose（与面板内一致，单一来源） */
const activeDirty = computed(() => {
  if (activeId.value === 'mcp') return !!(mcpRef.value && mcpRef.value.dirty);
  if (activeId.value === 'site') return !!(siteRef.value && siteRef.value.dirty);
  return false;
});
const activeSaved = computed(() => {
  if (activeId.value === 'mcp') {
    if (!mcpRef.value) return false;
    return !activeDirty.value && !!mcpRef.value.saved;
  }
  if (activeId.value === 'site') return !activeDirty.value && !!(siteRef.value && siteRef.value.saved);
  return false;
});

function openTool(id) {
  activeId.value = id;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 未保存守卫：弹窗关闭前（× / Esc / 双击遮罩）若有未保存改动，弹全局确认；取消则弹窗保留 */
async function guardClose() {
  if (!activeDirty.value) return true;
  return await confirm(t('tools.confirmDiscard'), { danger: true });
}

function onMaskClose() {
  activeId.value = '';
  void loadStatuses();
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.533 · 卡片状态自取（单一来源）：MCP 读 apiStatus().running；静态站源读 siteExportListPlans() 数量 */
async function loadStatuses() {
  const [mcp, site] = await Promise.allSettled([A.apiStatus(), A.siteExportListPlans()]);
  if (mcp.status === 'fulfilled') state.mcp = !!(mcp.value && mcp.value.running);
  if (site.status === 'fulfilled') state.site = Array.isArray(site.value) ? site.value : [];
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · Esc 关闭当前弹窗（子浮层 DocPicker/Dropdown 已自行处理并阻止冒泡时不会走到这里） */
function onKeydown(e) {
  if (e.key !== 'Escape' || !activeId.value) return;
  e.preventDefault();
  if (maskRef.value && typeof maskRef.value.requestClose === 'function') maskRef.value.requestClose();
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 全局刷新联动：重取卡片状态；若弹窗打开则同时重读打开中的面板数据（实时联动规矩） */
async function onGlobalRefresh() {
  await loadStatuses();
  if (activeId.value === 'mcp') {
    if (mcpRef.value && typeof mcpRef.value.load === 'function') await mcpRef.value.load();
  } else if (activeId.value === 'site' && siteRef.value && typeof siteRef.value.load === 'function') {
    await siteRef.value.load();
  }
  return true;
}

onMounted(() => {
  void loadStatuses();
  window.addEventListener('keydown', onKeydown);
  bus.on('refresh', onGlobalRefresh);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
  bus.off('refresh', onGlobalRefresh);
});
</script>

<style scoped>
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 工具卡网格与卡片排版重构：复用主题 token（--surface/--border/--radius/--accent），
 *   图标块 + 主文（标题+徽标 / 描述）；打开态用描边 + 文案双通道，不靠颜色单独表意。 */
.tool-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 16px;
  align-items: stretch;
}

.tool-card {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 18px;
  text-align: left;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  color: inherit;
  font: inherit;
  cursor: pointer;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease;
}
.tool-card:hover {
  border-color: var(--accent);
  box-shadow: var(--shadow-lg);
  transform: translateY(-2px);
}
.tool-card.is-open {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent), var(--shadow);
}
.tool-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

/* 语义图标底：一形一义，轻微色调区分（只改色，不改结构） */
.tool-ic {
  flex: none;
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
  background: var(--accent-weak);
  color: var(--accent);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 图标底色调一律从 --accent 用 color-mix 派生，不写死 hex（standardize 门禁 + 主题只改色规矩） */
.tool-ic.site {
  background: color-mix(in srgb, var(--accent) 22%, var(--surface));
  color: color-mix(in srgb, var(--accent) 92%, transparent);
}

.tool-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.tool-head-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.tool-title {
  font-size: 15px;
  font-weight: var(--fw-semibold);
  color: var(--text);
}
.tool-desc {
  font-size: 12px;
  color: var(--text-2);
  line-height: 1.55;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 工具弹窗：主窗内大弹窗（最大高 88vh，静态站源撑满高度容纳双栏预览）；头部徽标不压缩、描述小字 */
.tool-modal {
  width: 92vw;
  max-height: 88vh;
  overflow: hidden;
}
.tool-modal-site {
  height: 88vh;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · MCP 弹窗同静态站源：固定 88vh 高、主体不滚（滚动在左右栏各自容器内） */
.tool-modal-mcp {
  height: 88vh;
}
.tool-modal-desc {
  margin: -8px 0 12px;
  font-size: 12px;
  color: var(--text-2);
  line-height: 1.5;
  flex: none;
}
.tool-modal-status,
.tool-modal-dirty,
.tool-modal-saved {
  flex: none;
}
.tool-modal-body {
  overflow-y: auto;
}
.tool-modal-site .tool-modal-body {
  overflow: hidden;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · MCP 两栏主体由各栏自己滚动，弹窗主体不滚 */
.tool-modal-mcp .tool-modal-body {
  overflow: hidden;
}
/* 窄窗时双栏退化为上下堆叠可滚动，避免设置区被挤成细条 */
@media (max-width: 860px) {
  .tool-modal-site,
  .tool-modal-mcp {
    height: 90vh;
  }
}
</style>
