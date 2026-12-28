<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 结构树递归节点：role=treeitem + aria-checked 三态 + aria-expanded；勾选框与展开器 tabindex=-1，整行是唯一 tab 停点（WAI-ARIA 单一 tab stop）。 -->
<template>
  <div class="dt-branch">
    <div
      class="dt-node"
      role="treeitem"
      tabindex="0"
      :data-key="node.key"
      :aria-level="level"
      :aria-checked="node.state"
      :aria-expanded="isBranch ? (isOpen ? 'true' : 'false') : undefined"
      :style="{ paddingLeft: `${(level - 1) * 18 + 4}px` }"
    >
      <button
        v-if="isBranch"
        class="dt-exp"
        type="button"
        tabindex="-1"
        :aria-label="isOpen ? t('tools.treeCollapse') : t('tools.treeExpand')"
        @click.stop="$emit('toggle-expand', node.key)"
      >
        <Icon :name="isOpen ? 'chevron-down' : 'chevron-right'" :size="13" />
      </button>
      <span v-else class="dt-exp dt-leaf"><Icon name="file-text" :size="13" /></span>
      <button
        class="dt-check"
        :class="`is-${node.state}`"
        type="button"
        tabindex="-1"
        :aria-label="node.label"
        @click.stop="$emit('toggle', node)"
      >
        <Icon v-if="node.state === 'checked'" name="check" :size="12" />
        <Icon v-else-if="node.state === 'mixed'" name="minus" :size="12" />
      </button>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 搜索高亮：节点带 parts 片段时按匹配片段包 <mark>（VIEW 层，不改 label 本身） -->
      <span class="dt-label" :title="node.label">
        <template v-if="node.parts">
          <template v-for="(p, i) in node.parts" :key="i">
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 命中片段高亮 -->
            <mark v-if="p.hit" class="dt-hl">{{ p.text }}</mark>
            <template v-else>{{ p.text }}</template>
          </template>
        </template>
        <template v-else>{{ node.label }}</template>
      </span>
    </div>
    <div v-if="isBranch && isOpen" role="group">
      <DocTreeNode
        v-for="child in node.children"
        :key="child.key"
        :node="child"
        :level="level + 1"
        :expanded="expanded"
        @toggle="$emit('toggle', $event)"
        @toggle-expand="$emit('toggle-expand', $event)"
      />
    </div>
  </div>
</template>

<script setup>
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 递归节点：分支态由 kind 派生（单一来源），展开态从父级 expanded 表读取 */
import { computed } from 'vue';
import Icon from '../Icon.vue';
import { t } from '../../i18n';

const props = defineProps({
  node: { type: Object, required: true },
  level: { type: Number, default: 1 },
  expanded: { type: Object, required: true }
});
defineEmits(['toggle', 'toggle-expand']);

const isBranch = computed(() => props.node.kind !== 'doc');
const isOpen = computed(() => props.expanded[props.node.key] !== false); // 默认展开
</script>

<style scoped>
.dt-branch { width: 100%; }
.dt-node { display: flex; align-items: center; gap: 6px; min-height: 30px; border-radius: var(--radius-sm); padding-right: 6px; }
.dt-node:hover { background: var(--accent-weak); }
.dt-node:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.dt-exp { flex: none; width: 18px; height: 24px; display: inline-flex; align-items: center; justify-content: center; background: none; border: 0; color: var(--text-2); cursor: pointer; padding: 0; }
.dt-leaf { color: var(--text-3); cursor: default; }
.dt-check { flex: none; width: 18px; height: 18px; border: 1px solid var(--border); border-radius: 4px; background: var(--surface); color: var(--surface); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; }
.dt-check.is-checked, .dt-check.is-mixed { background: var(--accent); border-color: var(--accent); color: var(--surface); }
.dt-label { flex: 1; min-width: 0; font-size: var(--fs-sm); color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.529 · 搜索命中片段高亮：强调色弱底，沿用主题 token */
.dt-hl { background: color-mix(in srgb, var(--accent) 26%, transparent); color: inherit; border-radius: 2px; padding: 0 1px; }
</style>
