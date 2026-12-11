<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 新建工具页：MCP 本地接口 + AI 专用操作码（从设置页迁入）+ 网站导出工具 -->
<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 卡片式入口重构：默认只展示三张工具卡，点击才手风琴展开面板，避免三块长表单平铺杂乱。 -->
<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 卡片改为 WorkBuddy 连接器风格：三张平铺入口卡（图标+标题+描述+状态+配置入口），
     * 点击卡片在下方详情区显示对应工具面板 —— 不再是卡片内手风琴折叠。三个面板始终挂载（仅 CSS 隐藏），保证全局刷新广播能重读全部状态。 -->
<template>
  <div>
    <div class="page-head">
      <div>
        <h1>{{ t('shell.navTools') }}</h1>
        <div class="desc">{{ t('tools.pageDesc') }}</div>
      </div>
    </div>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 工具卡去齿轮 + 主窗内换页：无 detailId 时显示入口卡（两卡：MCP 接入含 AI 码 / 网站导出），点击整卡 goto(tools,{detail:id}) 换到详情页。 -->
    <template v-if="!detailId">
      <div class="tool-grid">
        <button
          v-for="tool in tools"
          :key="tool.id"
          class="tool-card"
          type="button"
          :aria-label="tool.title + ' · ' + t('tools.cardConfigure')"
          @click="openTool(tool.id)"
        >
          <span class="tool-ic" :class="tool.tone">
            <Icon :name="tool.icon" :size="22" />
          </span>
          <span class="tool-meta">
            <span class="tool-title">{{ tool.title }}</span>
            <span class="tool-desc">{{ tool.desc }}</span>
          </span>
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · 状态徽标加 v-if：面板尚未挂载时 label 为空，裸三角（▲）视觉无法表意、读屏无名称；有 label 才渲染 -->
          <span class="badge" v-if="tool.status.label" :class="tool.status.on ? 'ok' : 'warn'">{{ tool.status.label }}</span>
        </button>
      </div>
    </template>

    <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 工具详情页：顶部返回按钮回卡片列表；MCP 详情同时挂 ApiSection + AiCodeSection 两块。
         改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · 面板 section 常驻挂载（:hidden 切换，不再 v-else）：
         Beta.470 把面板塞进 v-else 分支 → 卡片列表时面板根本没挂载 → expose 的 status 恒为空 → 徽标渲染成裸三角（▲），
         全局刷新广播也读不到面板。恢复「常驻挂载、仅 hidden 切换」这一 Beta.464 原始设计意图，卡片 status 与刷新广播两头都接回真实来源。 -->
    <section class="tool-detail" :hidden="!detailId">
      <div class="tool-detail-head">
        <button class="btn btn-sm" type="button" @click="closeDetail">
          <Icon name="chevron-left" :size="14" /> {{ t('tools.backToTools') }}
        </button>
        <h2>{{ activeTitle }}</h2>
      </div>
      <div v-for="d in toolDefs" :key="d.id" class="tool-pane" :hidden="detailId !== d.id">
        <component
          v-for="(comp, ci) in d.panels"
          :key="ci"
          :is="comp"
          :ref="el => setRef(d.id + ':' + ci, el)"
        />
      </div>
    </section>
  </div>
</template>

<script setup>
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 工具页引入迁入的 MCP 两块 + 网站导出面板 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 工具定义收敛为 2 项：
 * AI 操作码并入 MCP 详情（panels 含 ApiSection + AiCodeSection），不再有独立 aicode 入口卡。 */
import { shallowReactive, computed, onMounted, onBeforeUnmount } from 'vue';
import ApiSection from '../components/settings/ApiSection.vue';
import AiCodeSection from '../components/settings/AiCodeSection.vue';
import SiteExportPanel from '../components/tools/SiteExportPanel.vue';
import Icon from '../components/Icon.vue';
import { t } from '../i18n';
import { store, bus, goto } from '../store';

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · shallowReactive 只跟踪实例引用，不深度代理组件实例（保留历史标注） */
/* 工具定义单一来源：图标/标题/描述/panels/状态引用都在这里；mcp 为两块面板的合集。 */
const panels = shallowReactive({});
function setRef(key, el) { if (el) panels[key] = el; }

const toolDefs = [
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · MCP 合集：ApiSection（接口）+ AiCodeSection（AI 码）同屏 */
  { id: 'mcp', icon: 'terminal', tone: 'mcp', panels: [ApiSection, AiCodeSection], statusKey: 'mcp:0', titleKey: 'tools.cardMcpTitle', descKey: 'tools.cardMcpDesc' },
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · 网站导出卡图标 download→code-block：
   * download = 把单个文件拉到本地（获取动作），与本卡「生成完整静态站点」语义不符；
   * code-block 与 SiteExportPanel 标题同形同义（一义一形，icon-semantics 规矩）。导出动作按钮仍用 download（真·下载）。 */
  { id: 'site', icon: 'code-block', tone: 'site', panels: [SiteExportPanel], statusKey: 'site:0', titleKey: 'tools.siteExportTitle', descKey: 'tools.siteExportDesc' }
];
/* 纯值数组：文案随语言惰性求值，状态从首个面板 expose 单一来源读取。 */
const tools = computed(() => toolDefs.map(d => ({
  ...d,
  title: t(d.titleKey),
  desc: t(d.descKey),
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · 兜底 label 改为非空（面板尚未挂载时提示「读取状态中」，避免裸三角无文字） */
  status: panels[d.statusKey]?.status || { on: false, label: t('tools.cardStatusLoading') }
})));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 详情态判据来自 store.params.detail（主窗内换页单一来源），
 * 浏览器式前进/后退与 Tab 栈天然复用；不再用组件内 activeTool 局部态。 */
const detailId = computed(() => {
  const v = store.params && store.params.detail;
  return toolDefs.some(d => d.id === v) ? v : '';
});
const activeTitle = computed(() => {
  const d = toolDefs.find(x => x.id === detailId.value);
  return d ? t(d.titleKey) : t('tools.detailTitle');
});
function openTool(id) { goto('tools', { detail: id }); }
function closeDetail() { goto('tools', {}); }

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 全局刷新广播调用各面板 expose 的 load 重读状态（保留历史标注） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 全局刷新遍历所有挂载面板（键为 id:index），面板常驻挂载故隐藏时状态也被刷新；返回布尔数组供 bus.emit('refresh') 判定成败。 */
async function onGlobalRefresh() {
  const list = Object.values(panels).filter(p => p && typeof p.load === 'function');
  if (!list.length) return true;
  const results = await Promise.allSettled(list.map(p => p.load()));
  return !results.some(r => r.status === 'rejected' || (r.status === 'fulfilled' && r.value === false));
}

onMounted(() => bus.on('refresh', onGlobalRefresh));
onBeforeUnmount(() => bus.off('refresh', onGlobalRefresh));
</script>

<style scoped>
/* 工具卡网格：一屏概览三块工具，卡片等高对齐 */
.tool-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 16px;
  align-items: stretch;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 平铺入口卡（WorkBuddy 连接器风格）：
 * 整卡是可点按钮，图标 + 标题 + 描述 + 状态徽标 + 配置入口同排；选中态带强调色描边，交互有 hover 位移/描边动画（按钮不做按下缩放）。 */
.tool-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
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
.tool-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

/* 语义图标底：一形一义，三色轻微区分（只改色，不改结构） */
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
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 图标底三档色调一律从 --accent 用 color-mix 派生，不写死 hex（standardize 门禁 + 主题只改色规矩）；靠语义图标而非颜色类。 */
.tool-ic.aicode { background: color-mix(in srgb, var(--accent) 14%, var(--surface)); color: color-mix(in srgb, var(--accent) 82%, transparent); }
.tool-ic.site { background: color-mix(in srgb, var(--accent) 22%, var(--surface)); color: color-mix(in srgb, var(--accent) 92%, transparent); }

.tool-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.tool-title {
  font-size: 15px;
  font-weight: var(--fw-semibold);
  color: var(--text);
}
.tool-desc {
  font-size: 12px;
  color: var(--text-2);
  line-height: 1.45;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 删 .tool-enter/.tool-card.is-active（齿轮与选中态随换页移除）。 */

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 详情页：返回按钮 + 标题同排，面板常驻挂载仅 hidden 切换。 */
.tool-detail {
  margin-top: 4px;
}
.tool-detail-head {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 12px;
}
.tool-detail-head h2 {
  margin: 0;
  font-size: 18px;
}
.tool-pane[hidden] {
  display: none;
}
/* MCP 合集两块面板之间留间距 */
.tool-pane > .card + .card {
  margin-top: 16px;
}

@media (prefers-reduced-motion: reduce) {
  .tool-card { transition: none; }
  .tool-card:hover { transform: none; }
}
</style>
