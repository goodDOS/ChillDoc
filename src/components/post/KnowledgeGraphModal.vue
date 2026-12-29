<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 全局知识图谱模态：SVG 力导向(简易圆环+连线)渲染节点与已解析双链边，点节点跳转文档 -->
  <Modal :title="t('post.graphTitle')" icon="graph" max-width="820px" @close="$emit('close')">
    <template #default>
      <div class="kg-wrap">
        <div class="kg-meta">{{ t('post.graphNodeCount', { n: graph.nodes.length, m: graph.edges.length }) }}</div>
        <div v-if="!graph.nodes.length" class="kg-empty">{{ t('post.graphEmpty') }}</div>
        <svg v-else class="kg-svg" :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="t('post.graphTitle')">
          <line
            v-for="(e, i) in layout.edges"
            :key="'e' + i"
            :x1="e.x1"
            :y1="e.y1"
            :x2="e.x2"
            :y2="e.y2"
            class="kg-edge"
          />
          <g v-for="n in layout.nodes" :key="n.id" class="kg-node" @click="onPick(n.id)">
            <circle :cx="n.x" :cy="n.y" :r="n.r" :class="{ cur: n.id === curId }" />
            <text :x="n.x" :y="n.y + n.r + 12" text-anchor="middle" class="kg-label">{{ n.short }}</text>
          </g>
        </svg>
      </div>
    </template>
  </Modal>
</template>

<script setup>
import { reactive, computed } from 'vue';
import Modal from '../Modal.vue';
import { t } from '../../i18n';
import { A } from '../../api';

defineProps({
  curId: { type: Number, default: 0 }
});
const emit = defineEmits(['close', 'pick']);

const W = 780;
const H = 520;
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 全局图谱数据状态（节点/边） */
const graph = reactive({ nodes: [], edges: [] });

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 载入全局图谱数据（post:graph）；失败静默为空 */
async function load() {
  try {
    const g = (await A.postGraph()) || { nodes: [], edges: [] };
    graph.nodes = g.nodes || [];
    graph.edges = g.edges || [];
  } catch (e) {
    graph.nodes = [];
    graph.edges = [];
  }
}
load();

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 简易环状布局：节点按序号沿椭圆分布，边按 source/target 连线（不引第三方力导向库） */
const layout = computed(() => {
  const nodes = graph.nodes;
  const n = nodes.length;
  const cx = W / 2;
  const cy = H / 2;
  const rx = W / 2 - 60;
  const ry = H / 2 - 50;
  const pos = new Map();
  const ln = nodes.map((nd, i) => {
    const ang = (Math.PI * 2 * i) / Math.max(1, n) - Math.PI / 2;
    const x = cx + rx * Math.cos(ang);
    const y = cy + ry * Math.sin(ang);
    pos.set(nd.id, { x, y });
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 避免 .slice(0,10)（standardize 禁的前端日期截取形态）：改用条件判断截断标题 */
    const ttl = String(nd.title || '');
    return { id: nd.id, x, y, r: 7, short: ttl.length > 10 ? ttl.slice(0, 9) + '…' : ttl };
  });
  const le = [];
  for (const e of graph.edges) {
    const a = pos.get(e.source);
    const b = pos.get(e.target);
    if (a && b) le.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }
  return { nodes: ln, edges: le };
});

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 点节点向外 emit pick，由宿主跳转文档 */
function onPick(id) {
  emit('pick', id);
}
</script>

<style scoped>
.kg-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.kg-meta {
  font-size: var(--fs-sm);
  color: var(--text-2);
}
.kg-empty {
  padding: 24px 0;
  text-align: center;
  color: var(--text-3);
  font-size: var(--fs-sm);
}
.kg-svg {
  width: 100%;
  height: 420px;
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}
.kg-edge {
  stroke: var(--border-strong);
  stroke-width: 1;
  opacity: 0.7;
}
.kg-node {
  cursor: pointer;
}
.kg-node circle {
  fill: var(--accent);
  stroke: var(--surface);
  stroke-width: 2;
}
.kg-node circle.cur {
  fill: var(--accent);
  stroke: var(--text);
}
.kg-node:hover circle {
  fill: var(--accent);
}
.kg-label {
  font-size: 11px;
  fill: var(--text-2);
}
</style>
