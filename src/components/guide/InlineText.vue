<template>
  <!-- 行内 Markdown 子集：仅 `code` 反引号，走模板拼装而非 v-html，天然免疫 XSS（data-security-rules §4）。 -->
  <span><template v-for="(seg, i) in segs" :key="i"><code v-if="seg.code" class="gd-inline-code">{{ seg.text }}</code><template v-else>{{ seg.text }}</template></template></span>
</template>

<script setup>
/** 把 `code` 切成 [{text},{text,code:true}]，无反引号时原样单段返回。 */
import { computed } from 'vue';

const props = defineProps({
  text: { type: String, default: '' }
});

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 行内 `code` 反引号切分，模板拼装非 v-html（免疫 XSS） */
const segs = computed(() => {
  const src = props.text || '';
  const out = [];
  const re = /`([^`]+)`/g;
  let last = 0;
  let m;
  while ((m = re.exec(src))) {
    if (m.index > last) out.push({ text: src.slice(last, m.index) });
    out.push({ text: m[1], code: true });
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ text: src.slice(last) });
  return out.length ? out : [{ text: src }];
});
</script>

<style scoped>
.gd-inline-code {
  font-family: var(--font-mono);
  font-size: 0.92em;
  color: var(--accent);
  background: var(--accent-weak);
  padding: 1px 5px;
  border-radius: var(--radius-sm);
}
</style>
