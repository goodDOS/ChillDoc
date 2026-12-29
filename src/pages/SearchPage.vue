<template>
  <div class="sw-page">
    <!-- ★ Beta.358 内容区重设计 / Beta.363 紧凑筛选器 + 主搜索条 + 结果区归位 ★
         · 标题栏已有「全局搜索」，内容区不重复 <h1>；
         · 主搜索条与说明由 SearchFilters 紧凑版提供（方案 §4.1，独立成段）；
         · 导出组从页头移到结果区右侧（与结果语义归位，方案 §4.3）；
         · 结果计数改左对齐数字强调，去掉纯装饰的左右细线；
         · 结果 / 空 / 未搜索用 v-if 互斥分支，不靠 [hidden] 叠加（方案 §7 #12）。
         复用主窗既有 .dim / .grid-2 / .empty 类，不新增近义类。 -->
    <SearchFilters
      ref="sf"
      :compact="true"
      :busy="searching"
      :filters="SEARCH_FILTER_KEYS"
      :allow-empty="false"
      :initial="searchInitial"
      @search="onSearch"
      @reset="onReset"
    />

    <div class="search-history" v-if="store.searchHistory.length">
      <span class="sh-label">{{ t('search.historyLabel') }}</span>
      <button v-for="h in store.searchHistory" :key="h" class="sh-chip" @click="useHistory(h)" :title="h">
        {{ h }}
      </button>
      <button class="sh-clear" @click="clearHistory" :title="t('search.clearHistoryTitle')">
        {{ t('common.clear') }}
      </button>
    </div>

    <!-- 结果区头：计数仍挂 .dim.list-meta（四页统一基线，standardize 硬校验口径），
         数字改用 .sw-count 强调，导出组收进本行右侧，去掉左右装饰细线。 -->
    <div class="sw-results-head">
      <div class="dim list-meta" v-if="searched">
        {{ t('search.found') }} <span class="sw-count">{{ total }}</span> {{ t('search.results') }}
        <span v-if="q" class="sw-results-note"> · {{ t('search.highlighted', { q }) }}</span>
      </div>
      <div class="dim list-meta" v-else>
        <span class="sw-results-note">{{ t('search.results') }}</span>
      </div>
      <!-- ★ Beta.370：三个并列导出按钮合并为同一个 ShareMenu 下拉（文档页/共享页共用模块）。
           · 下拉三项：导出文档包 / 导出 Markdown / 导出 PDF，文案随语言切换；
           · 文档包仍按当前筛选条件批量导出（语义不变），口令由下拉内嵌的口令框提供；
           · 修掉旧 @click="exportPack" 把 MouseEvent 当 pass 传进主进程的 bug
             （旧写法下 String(MouseEvent) 会变成一个无意义口令把包加密）。 -->
      <div class="sw-export-group">
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 接 txt 导出事件 -->
        <ShareMenu
          size="sm"
          :disabled="!rows.length"
          @export-pack="onExportPack"
          @export-txt="exportTxt"
          @export-pdf="exportPdf"
          @export-stdmd="exportStdMd"
        />
      </div>
    </div>

    <!-- 结果 / 空 / 未搜索三选一：互斥分支，避免 [hidden] 被作者 display:grid/flex 覆盖 -->
    <template v-if="searched && rows.length">
      <div class="grid grid-2">
        <PostCard v-for="p in rows" :key="p.id" :post="p" :query="q" date-key="created_at" @open="onOpenPost" />
      </div>
      <Pager :page="page" :pages="totalPages" @navigate="go" />
    </template>
    <div class="empty" v-else-if="searched">{{ t('search.noMatch') }}</div>
    <div class="empty" v-else>{{ t('search.startSearchHint') }}</div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { store, goto, bus, persistSearchHistory } from '../store';
import { run } from '../feedback';
import { useExports } from '../composables/useExports';
import { usePageSize } from '../composables/usePageSize';
import { A } from '../api';
import PostCard from '../components/PostCard.vue';
import Pager from '../components/Pager.vue';
import ShareMenu from '../components/post/ShareMenu.vue';
import SearchFilters, { SEARCH_FILTER_KEYS } from '../components/SearchFilters.vue';
import { t } from '../i18n';
import { IS_SEARCH_WINDOW } from '../utils/windowMode';

const { pageSize, applyPageSize } = usePageSize();
// 筛选清单直接用 SearchFilters 导出的唯一常量 SEARCH_FILTER_KEYS —— 顺序只在组件里定义一次，本页不重写。
// ★ 本页此前自己抄了一份数组且漏掉 'origin'，导致「全局搜索」没有来源筛选而「所有文档」有。
//   两页调的是同一个 API、同一套后端查询，能力本就一致。

const sf = ref(null);
const rows = ref([]);
const total = ref(0);
const page = ref(1);
const searched = ref(false);
/* ★ Beta.365：查询生命周期状态，传给筛选器让主按钮进入 loading 态。
 *   只在这一页持有：查询由本页发起，筛选器不该自己猜什么时候查完。 */
const searching = ref(false);
const q = ref(''); // 当前关键词，用于结果高亮
const currentFilters = ref({}); // 最新一次筛选参数，供翻页/导出复用
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));

// 从全局跳转预置的初始筛选（聚合管理跳转带分区/分类/标签、搜索跳转带 q）
const searchInitial = computed(() => {
  const p = {};
  if (store.params.q) p.q = store.params.q;
  if (store.params.regionId) p.regionId = store.params.regionId;
  if (store.params.categoryId) p.categoryId = store.params.categoryId;
  if (store.params.tagId) p.tagId = store.params.tagId;
  return p;
});

function onSearch(params) {
  currentFilters.value = params;
  q.value = params.q;
  if (params.q) addHistory(params.q);
  doSearch(params);
}

// 历史搜索词：最新在前，限制数量，跨页面返回保持，可清除
const HISTORY_LIMIT = 10;
function addHistory(kw) {
  const k = (kw || '').trim();
  if (!k) return;
  const h = store.searchHistory;
  if (h[0] === k) return; // 已在最前：翻页等重复搜索时不再无意义重排
  store.searchHistory = [k, ...h.filter(x => x !== k)].slice(0, HISTORY_LIMIT);
  persistSearchHistory();
}
function clearHistory() {
  store.searchHistory = [];
  persistSearchHistory();
}
function useHistory(kw) {
  // 纯按该词搜索：先清空所有筛选（含当前关键词），再仅回填该词
  sf.value && sf.value.reset();
  sf.value && sf.value.apply({ q: kw });
  sf.value && sf.value.search();
}

async function doSearch(params) {
  /* try/finally：查询失败（断网、库忙）也必须把按钮从忙碌态放回来，
   * 否则一次失败会让搜索按钮永久禁用，用户只能重启窗口。 */
  searching.value = true;
  try {
    const r = await run(async () => {
      const r = await A.posts({ ...params, limit: pageSize.value, offset: (page.value - 1) * pageSize.value });
      rows.value = r.rows;
      total.value = r.total;
      searched.value = true;
      return true;
    });
    return r !== undefined;
  } finally {
    searching.value = false;
  }
}

function onReset() {
  searched.value = false;
  rows.value = [];
  total.value = 0;
  currentFilters.value = {};
  store.searchCache = null; // 清空缓存，返回时不再恢复已被清空的搜索
}

// 结果点击分流（Beta.348 第十六节）：搜索内容在独立窗口里，文档必须回主程序窗口打开。
// 独立窗口走主进程转发（search:openPost）；主窗口内的其它复用场景仍走原 goto(post)，
// 单一入口、行为不漂移。窗口模式从 windowMode.js 取，不在这里再判一遍 hash。
function onOpenPost(id) {
  if (IS_SEARCH_WINDOW) {
    /* 跨窗口跳转由主进程转发；主窗已销毁等情况下 invoke 会 reject，
     * 搜索窗不该因此弹错或留下未处理拒绝（会被 console 转发成 ERROR 日志）。 */
    A.searchOpenPost({ id }).catch(() => {});
  } else {
    goto('post', { id });
  }
}

function go(p) {
  page.value = p;
  sf.value && sf.value.search();
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 接 txt 导出 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 解构标准 Markdown 批量导出 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 旧 exportMd 解构删除 */
const { exportPack, exportTxt, exportPdf, exportStdMd } = useExports(() => ({
  ...currentFilters.value,
  limit: pageSize.value,
  offset: (page.value - 1) * pageSize.value
}));

/* ★ Beta.370：文档包导出接下拉的 export-pack 事件。
 * 下拉内嵌口令框已把 pass 作为字符串 emit 出来，这里只做透传；
 * 旧写法 @click="exportPack" 会把 MouseEvent 当第一个参数传进去，
 * 主进程 String(p.pass) 得到一个无意义口令并据此加密文档包 —— 已修。 */
function onExportPack(pass) {
  exportPack(pass || '');
}

onMounted(() => {
  const p = store.params;
  const hasInitial = p.q || p.regionId || p.categoryId || p.tagId;
  if (hasInitial) {
    // 外部跳转预置（聚合管理/作者跳转）：用参数自动搜，覆盖上次缓存
    sf.value && sf.value.search();
  } else if (store.searchCache && store.searchCache.searched) {
    restoreFromCache(); // 纯返回搜索页：恢复上次搜索状态，不自动复位
  } else {
    sf.value && sf.value.focus();
  }
});

// 恢复上次搜索画面：筛选 UI 回到上次选中值，并直接还原结果列表（不重新请求）
function restoreFromCache() {
  const c = store.searchCache;
  if (!c) return;
  sf.value && sf.value.apply(c.filters);
  rows.value = c.rows;
  total.value = c.total;
  page.value = c.page;
  searched.value = c.searched;
  q.value = c.q;
  currentFilters.value = c.filters;
}

// 订阅全局刷新（标题栏刷新按钮）：复用当前筛选重搜
function onRefresh() {
  sf.value && sf.value.search();
}
bus.on('refresh', onRefresh);
// 订阅设置页「每页显示条数」变更，与其他文档列表页保持一致
function onExtPageSize(v) {
  applyPageSize(v);
  page.value = 1;
  sf.value && sf.value.search();
}
bus.on('display:pageSize', onExtPageSize);
onBeforeUnmount(() => {
  bus.off('refresh', onRefresh);
  bus.off('display:pageSize', onExtPageSize);
  // 离开搜索页时缓存当前状态，下次返回保持（不自动复位）
  if (searched.value) {
    store.searchCache = {
      filters: currentFilters.value,
      rows: rows.value,
      total: total.value,
      page: page.value,
      searched: searched.value,
      q: q.value
    };
  }
});
</script>

<style scoped>
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 计数行样式上收 components.css 的 .list-meta（四页同一份）；原先「左右外边距归零」的说明随之失效——全局已是 margin:14px 0 */
/* 结果分区（方案 §4.3）：左对齐数字强调，导出组归位右侧；去掉装饰性左右细线。
   .list-meta 的 margin:14px 0 仍由四页统一基线提供竖直间距。 */
.sw-results-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}
.sw-count {
  font-size: var(--fs-2xl);
  font-weight: var(--fw-bold);
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}
.sw-results-note {
  font-size: var(--fs-sm);
  color: var(--text-3);
}
.sw-export-group {
  margin-left: auto;
  display: flex;
  gap: 8px;
}
/* 历史搜索词：chips 横向排列，点击回填并搜索，右侧可一键清除。
   上间距改用 .sw-main 下发的主窗同源 --card-gap，不再各写一套数值。 */
.search-history {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin: var(--card-gap) 0 0;
}
.sh-label {
  font-size: 12px;
  color: var(--text-3);
  flex: none;
}
.sh-chip {
  max-width: 200px;
  padding: 4px 12px;
  border-radius: var(--radius-lg);
  cursor: pointer;
  background: var(--surface-2);
  border: 1px solid var(--border);
  color: var(--text-2);
  font-size: var(--fs-sm);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sh-chip:hover {
  background: var(--accent-weak);
  color: var(--accent);
  border-color: var(--accent);
}
.sh-clear {
  margin-left: auto;
  border: none;
  background: transparent;
  color: var(--text-3);
  cursor: pointer;
  font-size: var(--fs-sm);
  padding: 4px 8px;
  border-radius: var(--radius-sm);
}
.sh-clear:hover {
  background: var(--btn-ghost-hover);
  color: var(--text);
}
</style>
