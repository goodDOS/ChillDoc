<template>
  <!-- 软件说明正文：声明式块树 → Markdown 风格标记。渲染器零业务判断，块类型只有有限几种。 -->
  <div class="gd">
    <!-- sticky 目录：从块树的 h1/h2 现场派生，不手抄第二份章节清单（global-thinking-code §2）。 -->
    <aside class="gd-toc">
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.469 · 左上角「$ TOC」被用户判为不明文字：$ 是终端提示符装饰、TOC 是英文缩写，均无可读语义；改为语义图标 list（目录）＋本地化文案，读屏与视觉都可读 -->
      <div class="gd-toc-h"><Icon name="list" :size="13" /> {{ t('guide.tocTitle') }}</div>
      <nav>
        <a
          v-for="h in headings"
          :key="h.id"
          :href="'#' + h.id"
          class="gd-toc-link"
          :class="{ on: activeId === h.id }"
          @click.prevent="go(h.id)"
          >{{ h.text }}</a
        >
      </nav>
    </aside>

    <article ref="body" class="gd-body" @scroll.passive="onScroll">
      <template v-for="(b, i) in blocks" :key="i">
        <h1 v-if="b.t === 'h1'" :data-anchor="b.id" class="gd-h1">{{ b.text }}</h1>
        <p v-else-if="b.t === 'lead'" class="gd-lead">{{ b.text }}</p>

        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.469 · 标题前「##/###」被用户判为不明文字：这是 Markdown 源码标记，渲染成品里不该暴露；改用 CSS 竖线/缩进表达层级（见 .gd-h2/.gd-h3 的 ::before），正文只留可读标题 -->
        <h2 v-else-if="b.t === 'h2'" :data-anchor="b.id" class="gd-h2">{{ b.text }}</h2>
        <h3 v-else-if="b.t === 'h3'" class="gd-h3">{{ b.text }}</h3>

        <p v-else-if="b.t === 'p'" class="gd-p"><InlineText :text="b.text" /></p>

        <div v-else-if="b.t === 'code'" class="gd-code-wrap">
          <div v-if="b.lang" class="gd-code-bar"><span class="gd-dots"><i></i><i></i><i></i></span>{{ b.lang }}</div>
          <pre class="gd-code"><code>{{ b.text }}</code></pre>
        </div>

        <ol v-else-if="b.t === 'ol'" class="gd-list">
          <li v-for="(x, j) in b.items" :key="j"><InlineText :text="x" /></li>
        </ol>
        <ul v-else-if="b.t === 'ul'" class="gd-list gd-list-ul">
          <li v-for="(x, j) in b.items" :key="j"><InlineText :text="x" /></li>
        </ul>

        <table v-else-if="b.t === 'table'" class="gd-table">
          <thead>
            <tr><th v-for="(h, j) in b.head" :key="j">{{ h }}</th></tr>
          </thead>
          <tbody>
            <tr v-for="(row, j) in b.rows" :key="j">
              <td v-for="(cell, k) in row" :key="k"><InlineText :text="cell" /></td>
            </tr>
          </tbody>
        </table>

        <div v-else-if="b.t === 'callout'" class="gd-callout" :class="'gd-' + b.level">
          <div class="gd-callout-t"><span class="gd-callout-badge">{{ b.title }}</span></div>
          <div class="gd-callout-b"><InlineText :text="b.text" /></div>
        </div>

        <dl v-else-if="b.t === 'kv'" class="gd-kv">
          <div v-for="(r, j) in b.rows" :key="j" class="gd-kv-row">
            <dt><InlineText :text="r.k" /></dt>
            <dd><InlineText :text="r.v" /></dd>
          </div>
        </dl>

        <div v-else-if="b.t === 'feature'" class="gd-feature">
          <div class="gd-feature-h">
            <span class="gd-feature-n">{{ b.n }}</span><b>{{ b.title }}</b>
          </div>
          <p class="gd-feature-b"><InlineText :text="b.body" /></p>
          <div class="gd-feature-limit"><InlineText :text="b.limit" /></div>
        </div>

        <table v-else-if="b.t === 'paths'" class="gd-table gd-paths">
          <tbody>
            <tr v-for="(r, j) in b.rows" :key="j">
              <td class="gd-paths-k">{{ r[0] }}</td>
              <td><code>{{ r[1] }}</code></td>
            </tr>
          </tbody>
        </table>
      </template>

      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.493 · 删除正文末尾「打开日志目录」按钮：与故障排查 c5 文案（已给出完整路径+设置页入口）、设置页能力重复，属多余入口。 -->
    </article>
  </div>
</template>

<script setup>
/**
 * 极客风说明渲染器（Beta.465）。
 * 目录从块树派生、滚动高亮用 scroll-spy，二者都不写死章节清单；
 * 所有正文经 InlineText 以模板拼装渲染（非 v-html），天然免疫 XSS。
 */
import { computed, ref, onMounted, onBeforeUnmount } from 'vue';
import InlineText from './InlineText.vue';
import Icon from '../Icon.vue';
import { t } from '../../i18n';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.493 · 删除 openLogDir 后不再需要 A / toast，移除死 import（no-duplicate-code 无死代码）。 */

const props = defineProps({
  blocks: { type: Array, default: () => [] }
});

const body = ref(null);
const activeId = ref('');

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 目录从块树 h1/h2 现场派生，不手抄章节清单 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.493 · TOC 只取 h2：原含 h1「软件说明」点击等同回顶，与右下角 BackToTop 重复，去掉首项 */
const headings = computed(() => props.blocks.filter(b => b.t === 'h2').map(b => ({ id: b.id, text: b.text })));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · scroll-spy：目录高亮跟随正文滚动，锚点从 DOM data-anchor 派生 */
function onScroll() {
  const root = body.value;
  if (!root) return;
  const anchors = [...root.querySelectorAll('[data-anchor]')];
  if (!anchors.length) return;
  let cur = anchors[0].dataset.anchor;
  const top = root.scrollTop + 32;
  for (const el of anchors) {
    if (el.offsetTop <= top) cur = el.dataset.anchor;
    else break;
  }
  activeId.value = cur;
}

function go(id) {
  const root = body.value;
  const el = root && root.querySelector(`[data-anchor="${id}"]`);
  if (root && el) root.scrollTo({ top: Math.max(0, el.offsetTop - 12), behavior: 'smooth' });
}

onMounted(() => {
  activeId.value = headings.value[0] ? headings.value[0].id : '';
  onScroll();
});
onBeforeUnmount(() => {
  /* 滚动监听走模板 @scroll.passive，随组件卸载自动解绑，无需手工清理。 */
});

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 暴露 gd-body 滚动元素给独立窗口的「返回顶部」按钮：
 * 说明窗的滚动容器在本组件内部（.gw-main 是 overflow:hidden），父级无法直接选中，故显式暴露。 */
defineExpose({ scrollEl: body });
</script>

<style scoped>
.gd {
  display: grid;
  grid-template-columns: 168px minmax(0, 1fr);
  gap: 28px;
  max-width: 1080px;
  margin: 0 auto;
  height: 100%;
  min-height: 0;
}

/* ---------- sticky 目录 ---------- */
.gd-toc {
  position: sticky;
  top: 0;
  align-self: start;
  max-height: 100%;
  overflow: auto;
  padding: 4px 12px 4px 0;
  border-right: 1px solid var(--border);
  font-family: var(--font-mono);
  font-size: 12px;
}
.gd-toc-h {
  color: var(--text-3);
  letter-spacing: 0.06em;
  margin-bottom: 10px;
  padding-left: 8px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.469 · .gd-prompt 随「$ TOC」移除而删除（无死代码） */
.gd-toc-h svg {
  color: var(--accent);
  margin-right: 6px;
  vertical-align: -2px;
}
.gd-toc nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.gd-toc-link {
  display: block;
  padding: 5px 8px;
  border-radius: var(--radius-sm);
  color: var(--text-2);
  text-decoration: none;
  border-left: 2px solid transparent;
  transition: background 0.14s, color 0.14s, border-color 0.14s;
}
.gd-toc-link:hover {
  background: var(--surface-2);
  color: var(--text);
}
.gd-toc-link.on {
  color: var(--accent);
  background: var(--accent-weak);
  border-left-color: var(--accent);
}

/* ---------- 正文滚动容器 ---------- */
.gd-body {
  position: relative;
  min-height: 0;
  overflow: auto;
  padding: 4px 6px 60px 0;
  font-family: var(--font-mono);
  font-size: 13px;
  line-height: 1.85;
  color: var(--text-2);
}

.gd-h1 {
  font-size: 24px;
  line-height: 1.3;
  color: var(--text);
  margin: 0 0 6px;
  letter-spacing: -0.01em;
}
.gd-lead {
  color: var(--text-3);
  font-size: 12px;
  margin: 0 0 20px;
  padding-bottom: 14px;
  border-bottom: 1px dashed var(--border);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.469 · 标题层级改由 CSS 表达：h2 左侧强调竖线、h3 左侧短横线，替代原「##/###」源码标记（用户判为不明文字）；.gd-mark 随之删除，无死代码 */
.gd-h2 {
  display: flex;
  align-items: center;
  font-size: 16px;
  color: var(--text);
  margin: 28px 0 12px;
  padding: 0 0 6px 12px;
  border-bottom: 1px solid var(--border);
  border-left: 3px solid var(--accent);
}
.gd-h3 {
  display: flex;
  align-items: center;
  font-size: 14px;
  color: var(--text);
  margin: 20px 0 8px;
  padding-left: 12px;
}
.gd-h3::before {
  content: '';
  width: 12px;
  height: 2px;
  margin-right: 8px;
  background: var(--accent);
  opacity: 0.7;
}
.gd-p {
  margin: 0 0 12px;
}

/* ---------- 代码块 ---------- */
.gd-code-wrap {
  margin: 12px 0 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
  background: var(--surface-2);
}
.gd-code-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  font-size: 11px;
  color: var(--text-3);
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}
.gd-dots {
  display: inline-flex;
  gap: 4px;
}
.gd-dots i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--border);
}
.gd-dots i:first-child {
  background: var(--warn);
}
.gd-code {
  margin: 0;
  padding: 12px 14px;
  overflow: auto;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.75;
  color: var(--text);
  white-space: pre;
}

/* ---------- 列表 ---------- */
.gd-list {
  margin: 0 0 16px;
  padding-left: 24px;
}
.gd-list li {
  padding: 4px 0;
}
.gd-list li::marker {
  color: var(--accent);
}
.gd-list-ul li::marker {
  color: var(--warn);
}

/* ---------- 表格 ---------- */
.gd-table {
  width: 100%;
  border-collapse: collapse;
  margin: 12px 0 16px;
  font-size: 12px;
}
.gd-table th,
.gd-table td {
  border: 1px solid var(--border);
  padding: 8px 10px;
  text-align: left;
  vertical-align: top;
}
.gd-table th {
  background: var(--surface-2);
  color: var(--text);
  font-weight: var(--fw-semibold);
}
.gd-paths td code {
  font-family: var(--font-mono);
  color: var(--accent);
  word-break: break-all;
}
.gd-paths-k {
  width: 132px;
  color: var(--text);
}

/* ---------- Callout（GitHub alerts 风格） ---------- */
.gd-callout {
  margin: 14px 0 18px;
  border: 1px solid var(--border);
  border-left: 3px solid var(--accent);
  border-radius: var(--radius);
  padding: 10px 14px;
  background: var(--surface-2);
}
.gd-callout-t {
  margin-bottom: 4px;
}
.gd-callout-badge {
  font-size: 11px;
  font-weight: var(--fw-bold);
  letter-spacing: 0.08em;
  color: var(--accent);
}
.gd-callout-b {
  white-space: pre-line;
  font-size: 12px;
  line-height: 1.85;
}
.gd-warn {
  border-left-color: var(--warn);
}
.gd-warn .gd-callout-badge {
  color: var(--warn);
}
.gd-danger {
  border-left-color: var(--danger, var(--warn));
}
.gd-danger .gd-callout-badge {
  color: var(--danger, var(--warn));
}
.gd-tip {
  border-left-color: var(--ok, var(--accent));
}
.gd-tip .gd-callout-badge {
  color: var(--ok, var(--accent));
}

/* ---------- 键值表 ---------- */
.gd-kv {
  margin: 0 0 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
}
.gd-kv-row {
  display: grid;
  grid-template-columns: 132px minmax(0, 1fr);
  gap: 14px;
  padding: 10px 14px;
}
.gd-kv-row + .gd-kv-row {
  border-top: 1px dashed var(--border);
}
.gd-kv dt {
  color: var(--text);
  font-weight: var(--fw-semibold);
}
.gd-kv dd {
  margin: 0;
}

/* ---------- 能力卡 ---------- */
.gd-feature {
  border-left: 2px solid var(--border);
  padding: 2px 0 2px 16px;
  margin: 0 0 18px;
}
.gd-feature-h {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 6px;
}
.gd-feature-n {
  font-size: 11px;
  color: var(--accent);
  background: var(--accent-weak);
  padding: 1px 7px;
  border-radius: var(--radius-sm);
}
.gd-feature-h b {
  color: var(--text);
  font-size: 14px;
}
.gd-feature-b {
  margin: 0 0 6px;
}
.gd-feature-limit {
  font-size: 11px;
  color: var(--text-3);
  border-top: 1px dashed var(--border);
  padding-top: 6px;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.493 · .gd-logbar 随按钮删除而移除，无死样式 */
</style>
