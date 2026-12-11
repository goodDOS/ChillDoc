<template>
  <div>
    <div class="page-head">
      <div>
        <h1>{{ t('shell.favTitle') }}</h1>
        <div class="desc">{{ headDesc }}</div>
      </div>
      <div class="spacer"></div>
      <!-- 批量管理入口：与页头其它动作同一套 .btn 规格（不新造按钮样式）。
           没有收藏时不渲染 —— 一个空清单没有可整理的东西，按钮摆在那里只是噪音。 -->
      <template v-if="list.length">
        <button v-if="!selectMode" class="btn" type="button" @click="toggleSelectMode">
          {{ t('shell.favManage') }}
        </button>
        <template v-else>
          <button class="btn" type="button" @click="toggleAll">
            {{ allInPage ? t('shell.favSelectNone') : t('common.selectAll') }}
          </button>
          <button class="btn btn-danger" type="button" :disabled="!picked.length" @click="removePicked">
            {{ t('shell.favRemoveN', { n: picked.length }) }}
          </button>
          <button class="btn" type="button" @click="toggleSelectMode">{{ t('common.done') }}</button>
        </template>
      </template>
    </div>

    <!-- 列表：与大区页 / 所有文档页同一条结构 —— 分节标题 + .grid.grid-2 + PostCard。
         收藏夹原先是「一行标题 + 一个时间」的细行清单，看起来像设置项而不是文档；
         同一份内容在同一个应用里应当有同一套扫读方式（标题 / 摘要 / 分区 / 作者 / 时间）。
         ★ 分节文案直接用 region.docList：它就是「文档列表（n）」，同一句话不存两份。 -->
    <template v-if="loaded && list.length">
      <div class="section-title">{{ t('region.docList', { n: list.length }) }}</div>
      <div class="grid grid-2">
        <div
          v-for="it in paged"
          :key="it.id"
          class="fav-cell"
          :class="{ 'is-picked': isPicked(it.id), 'is-select': selectMode }"
        >
          <PostCard v-if="postsById[it.id]" :post="postsById[it.id]" @open="onOpen(it)" />
          <!-- 文档已删除 / 进了回收站：收藏记录还在，用占位卡保住「能被整理掉」的入口。
               不静默过滤 —— 悄悄少一条比明说「不存在」更让人怀疑收藏夹丢东西。 -->
          <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素补 AI 可读语义（role/tabindex/键盘/名称） -->
          <div v-else class="card fav-gone lift" @click="onOpen(it)" v-agent-click :aria-label="nameOf(it)">
            <b class="fav-gone-title">{{ nameOf(it) }}</b>
            <div class="fav-gone-meta">{{ t('post.notFound') }}</div>
          </div>
          <!-- 批量态：勾选框压在卡片右上角。点卡片任意处也能勾选（onOpen 分流），
               不必精准点中 14px 的方框 —— 与大区页「点卡片打开」同一套手感。 -->
          <label v-if="selectMode" class="fav-check" :title="nameOf(it)">
            <input type="checkbox" :checked="isPicked(it.id)" :aria-label="nameOf(it)" @change="togglePick(it.id)" />
          </label>
        </div>
      </div>
    </template>

    <div v-if="loaded && !list.length" class="empty card">{{ t('shell.favEmpty') }}</div>

    <!-- 分页：所有列表都要有（ui-theme-rules 第 6 条）。
         ★ 用全局 Pager 与 usePageSize，不自己算页数 —— 页面文件里只留
           pages / nav 两个薄封装（Pager 的契约是 pages + navigate）。 -->
    <Pager v-if="pages > 1" :page="page" :pages="pages" @navigate="page = $event" />
  </div>
</template>

<script setup>
/**
 * 收藏夹页面（Beta.388 页面化，Beta.390 结构对齐大区页）。
 *
 * 【为什么从浮层改成页面】
 *   用户原话：「收藏夹应当是页面而非浮窗」。
 *   浮层当初的设计前提是「收藏夹只是一个几十条的快捷清单」，但它实际上是一个
 *   **需要整理的个人资料**：批量移除、逐条打开、按时间回顾。这些动作在 340px 宽、
 *   420px 高、点外面就收起的浮层里，都要跟「浮层随时会消失」抢注意力 ——
 *   勾到一半点到外面，选中集合直接清空。页面化后它与「所有文档」「回收站」
 *   同一套交互模型（页头 + 列表 + 分页），刷新、返回、新标签页打开、
 *   滚动恢复全部自动继承，不必为浮层单独实现一遍。
 *
 * 【Beta.390 为什么又改一次列表形态】
 *   用户原话：「收藏夹的页面结构应当与大区页面一致」。
 *   页面化只解决了「在哪」，没解决「长什么样」：细行清单把文档降级成了一条标题，
 *   摘要、分区、分类、作者、更新时间全都不见了，和大区页的文档卡是两种信息模型。
 *   现在直接复用 PostCard + .grid.grid-2：卡片尺寸、hover 抬升、徽章、时间格式
 *   全部与其它文档列表同源，不再由本页维护一套只有这里才有的排版。
 *
 * 【为什么浏览记录仍是浮层，收藏夹是页面（不对称是刻意的）】
 *   浏览记录是「事后回看」的副产品，看一眼就走，浮层的轻量恰好合适；
 *   收藏夹是「主动维护」的清单，进出频繁且要整理。判断依据是**用户在这上面待多久**，
 *   不是「两者数据形状一样所以长得也要一样」。
 *   数据层仍共用 postList.js —— 去重、上限、持久化的规则只有一份。
 *
 * 【为什么不把文档正文也存进收藏记录】
 *   收藏记录只存 { id, title, at } 快照，标题/摘要会过期，且 300 条正文会把 settings
 *   撑成一个小数据库。改为渲染时按 id 批量取一次（post:list 的 ids 参数），
 *   文档改名、改内容后收藏夹跟着变，不需要任何后台同步。
 */
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { store, goto, bus, removeFavorites } from '../store';
import { run, toastInfo } from '../feedback';
import { A } from '../api';
import { t } from '../i18n';
import { confirm } from '../composables/useConfirm';
import { usePageSize } from '../composables/usePageSize';
import PostCard from '../components/PostCard.vue';
import Pager from '../components/Pager.vue';

const list = computed(() => store.favorites);

/* 分页走全局唯一实现（usePageSize + Pager），不在这里自己维护一套页码算法。
   收藏上限 300 条，默认每页 20（DEFAULT_PAGE_SIZE），与其它列表页同口径。 */
const { pageSize } = usePageSize();
const page = ref(1);
const pages = computed(() => Math.max(1, Math.ceil(list.value.length / pageSize.value)));
const paged = computed(() => {
  const start = (page.value - 1) * pageSize.value;
  return list.value.slice(start, start + pageSize.value);
});

/* 文档数据：一次把整份收藏夹的 id 取回来（≤300，远低于 post:list 的 500 上限）。
   ★ 不分页取：翻页是纯前端切片，若按页请求，切页瞬间「新页的 id 还没回来、
     旧页的文档还留在 map 里」，会出现一帧全是「文档不存在」占位卡 —— 本机 SQLite
     快到看不出来，但那是竞态，不该靠速度掩盖。 */
const postsById = ref({});
const loaded = ref(false);

async function loadPosts() {
  await run(async () => {
    const ids = list.value.map(x => x.id);
    if (!ids.length) {
      postsById.value = {};
      loaded.value = true;
      return true;
    }
    /* anyStatus：草稿也能被收藏，按 published 过滤会让草稿从收藏夹里消失。
       上限用 ids.length：只要这些文档，不要把整个库拉回来。 */
    const res = await A.posts({ ids, anyStatus: true, limit: ids.length });
    const map = {};
    for (const p of res.rows) map[p.id] = p;
    postsById.value = map;
    loaded.value = true;
    return true;
  });
}

/* 收藏集合变了就重取：新增/移除都只改数组，文档内容不在本地。
   用 id 拼串而不是数组：watch 对每次新建的数组永远判不等，会变成每次渲染都触发。 */
const idKey = computed(() => list.value.map(x => x.id).join(','));
watch(idKey, loadPosts);

/* 列表变短（移除若干项）后当前页可能越界：回到最后一页，而不是显示一个空列表。 */
watch(
  () => list.value.length,
  n => {
    const maxPage = Math.max(1, Math.ceil(n / pageSize.value));
    if (page.value > maxPage) page.value = maxPage;
  }
);

const headDesc = computed(() => t('shell.favPageDesc', { n: list.value.length }));

/* ── 批量模式 ── */
const selectMode = ref(false);
const picked = ref([]);

function isPicked(id) {
  return picked.value.includes(id);
}
function togglePick(id) {
  const i = picked.value.indexOf(id);
  if (i >= 0) picked.value.splice(i, 1);
  else picked.value.push(id);
}
/* 全选只针对**当前页**：300 条里一次勾中看不见的项，用户无法核对删的是什么。
   故「全选 / 取消全选」的判定基准也是当前页，不是整份清单。 */
const pageIds = computed(() => paged.value.map(x => x.id));
const allInPage = computed(() => pageIds.value.length > 0 && pageIds.value.every(id => picked.value.includes(id)));
function toggleAll() {
  if (allInPage.value) picked.value = picked.value.filter(id => !pageIds.value.includes(id));
  else picked.value = [...new Set([...picked.value, ...pageIds.value])];
}
function toggleSelectMode() {
  selectMode.value = !selectMode.value;
  if (!selectMode.value) picked.value = [];
}

async function removePicked() {
  const n = picked.value.length;
  if (!n) return;
  const ids = picked.value.slice();
  /* 确认文案刻意说明「不影响文档本身」：用户看到"移除"容易以为会删文档，
     而这个操作实际上只删引用 —— 说明清楚比多问一次密码更有用。 */
  if (!(await confirm(t('shell.favRemoveConfirm', { n }), { danger: true }))) return;
  const removed = removeFavorites(ids);
  picked.value = [];
  selectMode.value = false;
  if (removed) toastInfo(t('shell.favRemoved', { n: removed }));
}

/* ── 打开文档 ── */
function nameOf(it) {
  // 标题快照可能为空（导航时还没加载完，且之后没再打开过这篇）
  return it.title || t('post.untitled');
}
/* 批量态下卡片不是「打开」而是「勾选」：同一块面积两种语义，
   由当前模式决定，不给卡片再加一个只有批量态才出现的按钮。 */
async function onOpen(it) {
  if (selectMode.value) {
    togglePick(it.id);
    return;
  }
  await goto('post', { id: it.id });
}

/* 订阅全局刷新（标题栏刷新按钮 / 文档保存后广播）：摘要与标题可能已变。 */
onMounted(() => {
  loadPosts();
  bus.on('refresh', loadPosts);
});
onBeforeUnmount(() => bus.off('refresh', loadPosts));
</script>

<style scoped>
/* 本页只定义「卡片外面那一层」的排版，颜色一律走主题令牌
   （ui-theme-rules：主题只改色不改结构）。 */
.fav-cell {
  position: relative;
  min-width: 0;
}
/* 同一行卡片等高：.fav-cell 被栅格拉伸，但卡片默认按内容高度收，
   不加这一条会出现「同一行左边矮一截」。大区页里卡片是栅格的直接子元素，
   天然被拉伸；本页多包了一层定位容器，就要把这层拉伸传下去。 */
.fav-cell :deep(.card) {
  height: 100%;
}
/* 已勾选：整卡描边 + 外圈，与标签页选中同一套强调色语汇。
   :deep 是因为 .card 是 PostCard 的根节点（子组件作用域），不是本文件的元素。 */
.fav-cell.is-picked :deep(.card) {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px var(--accent-weak);
}
/* 批量态给勾选框让位：长标题不许钻到方框底下。 */
.fav-cell.is-select :deep(.pc-head) {
  padding-right: 26px;
}
.fav-check {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 1;
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface);
  box-shadow: var(--shadow);
  cursor: pointer;
}
/* 视觉 24px、热区 44px：多出来的部分落在卡片上，点哪里都是「勾选」，语义一致。 */
.fav-check::after {
  content: '';
  position: absolute;
  inset: -10px;
}
.fav-check input {
  margin: 0;
  cursor: pointer;
}
/* 已删除文档的占位卡：保持与 PostCard 相同的内边距与标题字号，
   混在网格里不会显得「短一截」。 */
.fav-gone {
  padding: 14px 16px;
  cursor: pointer;
}
.fav-gone-title {
  display: block;
  font-size: var(--fs-md);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fav-gone-meta {
  margin-top: 6px;
  font-size: var(--fs-xs);
  color: var(--text-3);
}
/* 批量态下卡片不做「抬升」：这里的 hover 语义是「将要勾选」，不是「将要打开」。 */
.fav-cell.is-select :deep(.lift:hover) {
  transform: none;
}
</style>
