<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 文章多选结构树：
     分区(rname) → 分类(cname) → 文档(title) 三级树，WAI-ARIA tree 多选语义。 -->
<template>
  <div class="doc-tree-wrap">
    <div class="doc-tree-bar">
      <button class="btn btn-sm" type="button" :disabled="!posts.length" @click="selectAll">{{ t('tools.selectAll') }}</button>
      <button class="btn btn-sm" type="button" :disabled="!modelValue.length" @click="clearAll">{{ t('tools.clearAll') }}</button>
      <span class="doc-tree-count" role="status" aria-live="polite">{{ t('tools.selectedCount', { n: modelValue.length }) }}</span>
    </div>
    <div
      v-if="tree.length"
      class="doc-tree"
      role="tree"
      aria-multiselectable="true"
      :aria-label="t('tools.docTreeTitle')"
      @keydown="onKeydown"
    >
      <DocTreeNode
        v-for="node in tree"
        :key="node.key"
        :node="node"
        :level="1"
        :expanded="expanded"
        @toggle="toggleNode"
        @toggle-expand="toggleExpand"
      />
    </div>
    <div v-else class="dim doc-tree-empty">{{ t('tools.noDocs') }}</div>
  </div>
</template>

<script setup>
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 树从 posts 现场派生（分区→分类→文档），单一来源不手抄；
 * 选中态 state 从叶子派生（true/false/mixed）写到节点上，父态无独立副本、不自证。 */
import { computed, reactive } from 'vue';
import { t, lang } from '../../i18n';
import DocTreeNode from './DocTreeNode.vue';

const props = defineProps({
  posts: { type: Array, default: () => [] },
  modelValue: { type: Array, default: () => [] }
});
const emit = defineEmits(['update:modelValue']);

const UNREGION = '__no_region__';
const UNCAT = '__no_cat__';
const expanded = reactive({});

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

function toggleNode(node) {
  const leaves = collectLeaves(registry[node.key] || node);
  const target = node.state !== 'checked';
  const next = new Set(props.modelValue.map(String));
  for (const id of leaves) target ? next.add(id) : next.delete(id);
  emit('update:modelValue', [...next]);
}
function toggleExpand(key) { expanded[key] = !expanded[key]; }
function isExpanded(key) { return expanded[key] !== false; }
function selectAll() { emit('update:modelValue', props.posts.map(p => String(p.id))); }
function clearAll() { emit('update:modelValue', []); }

/* 键盘：方向键在可见节点间移动焦点，空格/回车切换选中（WAI-ARIA tree 推荐模型） */
function onKeydown(e) {
  const row = e.target && e.target.closest ? e.target.closest('.dt-node') : null;
  if (!row || !row.dataset.key) return;
  const visible = [];
  const walk = (node, level) => {
    visible.push({ key: node.key, node, level });
    if (node.kind !== 'doc' && isExpanded(node.key)) for (const c of node.children) walk(c, level + 1);
  };
  for (const n of tree.value) walk(n, 1);
  const i = visible.findIndex(x => x.key === row.dataset.key);
  if (i < 0) return;
  const cur = visible[i];
  let target = -1;
  if (e.key === 'ArrowDown') target = Math.min(i + 1, visible.length - 1);
  else if (e.key === 'ArrowUp') target = Math.max(i - 1, 0);
  else if (e.key === 'ArrowRight') {
    if (cur.node.kind !== 'doc' && !isExpanded(cur.node.key)) expanded[cur.node.key] = true;
    else target = Math.min(i + 1, visible.length - 1);
  } else if (e.key === 'ArrowLeft') {
    if (cur.node.kind !== 'doc' && isExpanded(cur.node.key)) expanded[cur.node.key] = false;
    else target = Math.max(i - 1, 0);
  } else if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault(); toggleNode(cur.node); return;
  } else return;
  e.preventDefault();
  if (target >= 0) {
    const key = visible[target].key;
    requestAnimationFrame(() => {
      /* 不用 CSS.escape：key 含中文/冒号，用 dataset 逐行比对更稳，也不依赖浏览器 CSS 全局（eslint no-undef） */
      const rows = Array.from(document.querySelectorAll('.dt-node[data-key]'));
      const el = rows.find(r => r.dataset.key === key);
      if (el) el.focus();
    });
  }
}
</script>

<style scoped>
.doc-tree-wrap { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 10px; margin: 8px 0; }
.doc-tree-bar { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; flex-wrap: wrap; }
.doc-tree-count { font-size: var(--fs-sm); color: var(--text-2); margin-left: auto; }
.doc-tree { max-height: 320px; overflow-y: auto; }
.doc-tree-empty { padding: 8px 0; }
@media (prefers-reduced-motion: reduce) { .dt-node { transition: none; } }
</style>
