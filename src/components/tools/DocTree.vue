<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 文章多选结构树：
     * 分区(rname) → 分类(cname) → 文档(title) 三级树，WAI-ARIA tree 多选语义。 -->
<!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 结构树加搜索过滤（可搜索模式）：过滤是视图（保留匹配项与祖先、匹配路径自动展开、不改持久 expanded 与选中集），匹配片段高亮；模板锚点 -->
<template>
  <div ref="rootEl" class="doc-tree-wrap" :class="{ 'is-embedded': embedded }">
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 搜索框：仅 searchable 模式显示；Escape 先清查询（非空时），空查询冒泡给弹层关闭 -->
    <div v-if="searchable" class="field-inline doc-tree-search">
      <Icon name="search" :size="14" />
      <input
        ref="searchEl"
        v-model="q"
        class="input"
        type="text"
        autocomplete="off"
        :placeholder="t('tools.docSearchPlaceholder')"
        :aria-label="t('tools.docSearchPlaceholder')"
        @keydown="onSearchKeydown"
      />
    </div>
    <div class="doc-tree-bar">
      <button class="btn btn-sm" type="button" :disabled="!canSelectAll" @click="selectAll">{{ t('tools.selectAll') }}</button>
      <button class="btn btn-sm" type="button" :disabled="!canClear" @click="clearAll">{{ t('tools.clearAll') }}</button>
      <span class="doc-tree-count" role="status" aria-live="polite">{{ t('tools.selectedCount', { n: modelValue.length }) }}</span>
    </div>
    <div
      v-if="displayTree.length"
      class="doc-tree"
      role="tree"
      aria-multiselectable="true"
      :aria-label="t('tools.docTreeTitle')"
      @keydown="onKeydown"
    >
      <DocTreeNode
        v-for="node in displayTree"
        :key="node.key"
        :node="node"
        :level="1"
        :expanded="viewExpanded"
        @toggle="toggleNode"
        @toggle-expand="toggleExpand"
      />
    </div>
    <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 空态拆分：有查询且无匹配显示「没有匹配的文档」，否则沿用「没有可导出的文档」 -->
    <div v-else-if="query && posts.length" class="dim doc-tree-empty">{{ t('tools.docSearchEmpty') }}</div>
    <div v-else class="dim doc-tree-empty">{{ t('tools.noDocs') }}</div>
  </div>
</template>

<script setup>
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 树从 posts 现场派生（分区→分类→文档），单一来源不手抄；
 * 选中态 state 从叶子派生（true/false/mixed）写到节点上，父态无独立副本、不自证。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 引入 ref/watch 与 Icon：搜索过滤视图（filter is a VIEW：不改持久展开态/不改选中集） + 过滤态展开表与容器引用 */
import { computed, reactive, ref, watch } from 'vue';
import { t, lang } from '../../i18n';
import Icon from '../Icon.vue';
import DocTreeNode from './DocTreeNode.vue';

const props = defineProps({
  posts: { type: Array, default: () => [] },
  modelValue: { type: Array, default: () => [] },
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · searchable：显示搜索框并启用过滤视图（DocPicker 传入）；embedded：嵌在弹层内时不画自身外框（皮肤由弹层卡片提供） */
  searchable: { type: Boolean, default: false },
  embedded: { type: Boolean, default: false }
});
const emit = defineEmits(['update:modelValue']);

const UNREGION = '__no_region__';
const UNCAT = '__no_cat__';
const expanded = reactive({});
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 过滤态展开表（与持久 expanded 分离，查询变化即清空 → 匹配路径自动展开）；rootEl/searchEl 限定本实例键盘导航与开层聚焦 */
const filterExpanded = reactive({});
const rootEl = ref(null);
const searchEl = ref(null);
const q = ref('');
const query = computed(() => q.value.trim().toLowerCase());

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 原始树构建：分区→分类→文档，registry 与 tree 同源派生不残留 */
/* 原始树：分区 → 分类 → 文档；registry 供按 key 找后代（与 tree 同源，每次重算不残留） */
let registry = {};
function buildRawTree() {
  registry = {};
  const regions = new Map();
  for (const p of props.posts) {
    const rk = p.rname || UNREGION;
    const ck = p.cname || UNCAT;
    if (!regions.has(rk)) regions.set(rk, new Map());
    const cats = regions.get(rk);
    if (!cats.has(ck)) cats.set(ck, []);
    cats.get(ck).push(p);
  }
  const out = [];
  for (const [rk, cats] of regions) {
    const catNodes = [];
    for (const [ck, docs] of cats) {
      const children = docs.map(d => ({ key: `doc:${d.id}`, label: d.title || t('tools.untitled'), kind: 'doc', id: String(d.id), children: [] }));
      const node = {
        key: `cat:${rk}::${ck}`,
        label: ck === UNCAT ? t('tools.siteUncategorized') : ck,
        kind: 'category', children
      };
      for (const c of children) registry[c.key] = c;
      registry[node.key] = node;
      catNodes.push(node);
    }
    const node = {
      key: `region:${rk}`,
      label: rk === UNREGION ? t('tools.siteNoRegion') : rk,
      kind: 'region', children: catNodes
    };
    registry[node.key] = node;
    out.push(node);
  }
  return out;
}

function collectLeaves(node) {
  if (node.kind === 'doc') return [node.id];
  const acc = new Set();
  for (const c of node.children) for (const id of collectLeaves(c)) acc.add(id);
  return [...acc];
}

/* 带选中态的树：每次 modelValue/lang 变化重算，节点 state 由叶子与 checkedSet 派生 */
const tree = computed(() => {
  void lang.value; // 语言切换触发重算：节点占位文案（未分区/未分类/无标题）随 lang 重求值
  const checked = new Set(props.modelValue.map(String));
  const decorate = (node) => {
    const leaves = collectLeaves(node);
    const n = leaves.filter(id => checked.has(id)).length;
    const state = !leaves.length ? 'unchecked' : n === 0 ? 'unchecked' : n === leaves.length ? 'checked' : 'mixed';
    return { ...node, state, children: node.children.map(decorate) };
  };
  return buildRawTree().map(decorate);
});

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 过滤视图（联网对齐 TreePicker 口径）：分组标签命中保留整枝，否则递归过滤子节点、有命中才保留祖先；
 *   匹配片段切为 parts 供高亮；过滤只产出新树，不改原树/选中集（选中态仍由完整叶子派生，节点 checkbox 语义不变）。 */
function matchParts(label, needle) {
  const text = String(label || '');
  const at = text.toLowerCase().indexOf(needle);
  if (at < 0) return null;
  return [
    { text: text.slice(0, at), hit: false },
    { text: text.slice(at, at + needle.length), hit: true },
    { text: text.slice(at + needle.length), hit: false }
  ].filter(p => p.text);
}
function filterNode(node, needle) {
  const parts = matchParts(node.label, needle);
  if (node.kind === 'doc') return parts ? { ...node, parts } : null;
  if (parts) return { ...node, parts };
  const children = node.children.map(c => filterNode(c, needle)).filter(Boolean);
  return children.length ? { ...node, parts: null, children } : null;
}
const displayTree = computed(() => {
  if (!query.value) return tree.value;
  return tree.value.map(n => filterNode(n, query.value)).filter(Boolean);
});
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 查询变化清空过滤态折叠记录（新查询匹配路径全部自动展开），不触碰持久 expanded；视图展开表按查询态切换 */
watch(query, () => { for (const k of Object.keys(filterExpanded)) delete filterExpanded[k]; });
const viewExpanded = computed(() => (query.value ? filterExpanded : expanded));
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 当前可见叶子与可全选/可清空判据：全选/清空作用于「当前可见（过滤后）叶子」并保留其余选中项，无过滤时可见=全部（同一公式，不写分支） */
const checkedSet = computed(() => new Set(props.modelValue.map(String)));
const visibleLeafIds = computed(() => {
  const acc = new Set();
  const walk = (n) => {
    if (n.kind === 'doc') acc.add(n.id);
    else for (const c of n.children) walk(c);
  };
  for (const n of displayTree.value) walk(n);
  return [...acc];
});
const canSelectAll = computed(() => visibleLeafIds.value.some(id => !checkedSet.value.has(id)));
const canClear = computed(() => visibleLeafIds.value.some(id => checkedSet.value.has(id)));

function toggleNode(node) {
  const leaves = collectLeaves(registry[node.key] || node);
  const target = node.state !== 'checked';
  const next = new Set(props.modelValue.map(String));
  for (const id of leaves) target ? next.add(id) : next.delete(id);
  emit('update:modelValue', [...next]);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 展开态按当前视图分表：过滤态读写 filterExpanded，常态读写持久 expanded（默认展开） */
function toggleExpand(key) {
  const ex = query.value ? filterExpanded : expanded;
  ex[key] = !isExpanded(key);
}
function isExpanded(key) {
  const ex = query.value ? filterExpanded : expanded;
  return ex[key] !== false;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 全选/清空统一走可见叶子集合（见 visibleLeafIds 注释）；无过滤时与旧版「全选=全部/清空=空」等价 */
function selectAll() {
  const next = new Set(checkedSet.value);
  for (const id of visibleLeafIds.value) next.add(id);
  emit('update:modelValue', [...next]);
}
function clearAll() {
  const hide = new Set(visibleLeafIds.value);
  emit('update:modelValue', props.modelValue.map(String).filter(id => !hide.has(id)));
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 键盘导航改用过滤后显示树 + 本实例根内查询（多实例/弹层并存时不串行） */
/* 键盘：方向键在可见节点间移动焦点，空格/回车切换选中（WAI-ARIA tree 推荐模型） */
function onKeydown(e) {
  const row = e.target && e.target.closest ? e.target.closest('.dt-node') : null;
  if (!row || !row.dataset.key) return;
  const visible = [];
  const walk = (node, level) => {
    visible.push({ key: node.key, node, level });
    if (node.kind !== 'doc' && isExpanded(node.key)) for (const c of node.children) walk(c, level + 1);
  };
  for (const n of displayTree.value) walk(n, 1);
  const i = visible.findIndex(x => x.key === row.dataset.key);
  if (i < 0) return;
  const cur = visible[i];
  let target = -1;
  if (e.key === 'ArrowDown') target = Math.min(i + 1, visible.length - 1);
  else if (e.key === 'ArrowUp') target = Math.max(i - 1, 0);
  else if (e.key === 'ArrowRight') {
    if (cur.node.kind !== 'doc' && !isExpanded(cur.node.key)) toggleExpand(cur.node.key);
    else target = Math.min(i + 1, visible.length - 1);
  } else if (e.key === 'ArrowLeft') {
    if (cur.node.kind !== 'doc' && isExpanded(cur.node.key)) toggleExpand(cur.node.key);
    else target = Math.max(i - 1, 0);
  } else if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault(); toggleNode(cur.node); return;
  } else return;
  e.preventDefault();
  if (target >= 0) {
    const key = visible[target].key;
    requestAnimationFrame(() => {
      /* 不用 CSS.escape：key 含中文/冒号，用 dataset 逐行比对更稳，也不依赖浏览器 CSS 全局（eslint no-undef） */
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 只在当前实例根节点内找行：弹层与页面同时挂树时焦点不串到别的实例 */
      const host = rootEl.value || document;
      const rows = Array.from(host.querySelectorAll('.dt-node[data-key]'));
      const el = rows.find(r => r.dataset.key === key);
      if (el) el.focus();
    });
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 搜索框键盘：查询非空时 Escape 清查询并拦住冒泡（弹层保持打开）；空查询不拦截，交由弹层关闭 */
function onSearchKeydown(e) {
  if (e.key !== 'Escape') return;
  if (q.value) {
    e.preventDefault();
    e.stopPropagation();
    q.value = '';
  }
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 对外动作：开层聚焦搜索框并全选；关层清空查询（下次打开回到全量树） */
function focusSearch() {
  const el = searchEl.value;
  if (el) { el.focus(); el.select(); }
}
function resetSearch() { q.value = ''; }
defineExpose({ focusSearch, resetSearch });
</script>

<style scoped>
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 结构树容器改用程序既有卡片面（surface-2 + border + radius），限高更贴合浮窗滚动 */
.doc-tree-wrap { border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--surface-2); padding: 10px; margin: 0; }
.doc-tree-bar { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; flex-wrap: wrap; }
.doc-tree-count { font-size: var(--fs-sm); color: var(--text-2); margin-left: auto; }
.doc-tree { max-height: 240px; overflow-y: auto; }
.doc-tree-empty { padding: 8px 0; }
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 搜索框与嵌入态：嵌在弹层内时不画自身外框（皮肤由弹层 .card 提供），树区可滚动高度放大 */
.doc-tree-search { margin-bottom: 8px; color: var(--text-3); }
.doc-tree-search > .input { flex: 1; min-width: 0; }
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 嵌入浮层态：去外框/底色/内边距，树区加高 */
.doc-tree-wrap.is-embedded { border: 0; border-radius: 0; background: transparent; padding: 0; }
.doc-tree-wrap.is-embedded .doc-tree { max-height: 300px; }
@media (prefers-reduced-motion: reduce) { .dt-node { transition: none; } }
</style>
