<template>
  <div>
    <div class="section-title">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6" />
      </svg>
      {{ t('home.recentPosts') }}
    </div>
    <div class="r-list">
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素补 AI 可读语义（role/tabindex/键盘/名称） -->
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 用户「首页文档右键无新标签打开」：卡片补 data-newtab-page/params，全局右键菜单（useContextMenu.newTabItem）据此出现「在新标签页打开」 -->
      <div class="r-item lift" v-for="p in recent" :key="p.id" data-newtab-page="post" :data-newtab-params="JSON.stringify({ id: p.id })" @click="$emit('open', p.id)" v-agent-click :aria-label="p.title">
        <div class="r-main">
          <b>{{ p.title }}</b>
          <span class="r-meta"
            >{{ p.rname }} · {{ p.cname || t('common.unclassified') }} · {{ withTz(p.updated_at) }}</span
          >
        </div>
        <span class="badge" v-if="p.status === 'draft'">{{ t('home.draft') }}</span>
      </div>
      <div class="r-empty empty-row" v-if="!recent.length">{{ t('home.recentEmpty') }}</div>
    </div>
  </div>
</template>

<script setup>
import { withTz } from '../../utils/timefmt';
import { t } from '../../i18n';
defineProps({ recent: { type: Array, default: () => [] } });
defineEmits(['open']);
</script>

<style scoped>
/* 卡片式列表：复用局域共享页 PostCard 的设计语言（独立圆角卡片 + 悬停高亮），
   避免原先「单列在一张大卡内、末项悬停高亮溢出圆角」的裁切问题 */
.r-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
@media (max-width: 1280px) {
  .r-list {
    /* ★ Beta.398：断点从 1100 提到 1280，与 Home.vue 的 .home-cols **同源**。
     * 用户原话：「近期文章板块窄屏模式下改为单栏显示，不要把便签挤下去」。
     * 原先 .home-cols 在 ≤1280 就整页单列，而这里要到 ≤1100 才单列 ——
     * 1100~1280 这段（正是窗口 minWidth 960 与默认 1280 之间、唯一可用的窄窗区间）
     * 整页已是窄版式，文章区却仍是双列窄卡：每张被压到 350~500px、标题被省略号切掉，
     * 读者还要横向扫两列；一过 1100 又突然拔高，页面高度跳变。
     * 两个断点表达的是同一件事「窗口进入窄版式」，阈值必须同源，否则必然错配。
     * 单列写 minmax(0,1fr) 而不是裸 1fr：裸 1fr = minmax(auto,1fr)，最小尺寸取
     * min-content，长标题会撑破列（与 table-scroll-mask-dismiss.test.mjs 要禁的形态同源）。 */
    grid-template-columns: minmax(0, 1fr);
  }
}
.r-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition:
    border-color 0.12s,
    transform 0.12s,
    box-shadow 0.12s;
  min-width: 0;
}
/* 悬停抬升来自 .lift；本组件额外叠加投影（比 PostCard 多一层立体感） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 最近文档 hover 阴影统一走 --hover-shadow */
.r-item:hover {
  box-shadow: var(--hover-shadow);
}
.r-main {
  flex: 1;
  min-width: 0;
}
.r-main b {
  display: block;
  font-size: var(--fs-base);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.r-meta {
  display: block;
  font-size: var(--fs-xs);
  color: var(--text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 空态：本组件是 2 列网格（.r-list），空态需跨满整行并自带虚线卡片底，
   故用局部类 .r-empty 扩展；文字色/字号仍复用全局 .empty-row，不重复声明。 */
.r-empty {
  grid-column: 1 / -1;
  padding: 24px;
  text-align: center;
  font-size: 13px;
  background: var(--surface);
  border: 1px dashed var(--border);
  border-radius: var(--radius-sm);
}
</style>
