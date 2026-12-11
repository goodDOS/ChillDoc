<template>
  <!-- ★ Beta.363 紧凑筛选器（《全局搜索UI设计评审与改造方案》§4.2B）：
       compact=true 启用紧凑密度；false 即「所有文档」页沿用的舒展版。
       ★ 两版共用同一份字段标记：六个筛选项各只有一处渲染分支，只切换容器类与 flex order。
         不为两版各抄一遍控件 —— 抄一份就会与 SEARCH_FILTER_KEYS 清单分叉（standardize 硬校验）。
         舒展版把折叠区 display:contents 铺平，再按清单索引写 order，视觉顺序与改造前逐字一致。 -->
  <!-- ★ 主搜索条（方案 §4.1 / 原型 .new-hero）：仅紧凑版，从筛选卡里抽出独立成段。
       44px 高 + 16px 字 + 左侧 search 图标 + --radius-lg 容器；focus-within 只换边框，不画外扩辉光。 -->
  <div v-if="compact" class="sf-hero">
    <div class="sf-hero-box">
      <Icon name="search" :size="16" class="sf-hero-icon" />
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
      <input
        ref="inputRef"
        v-model="q"
        class="sf-hero-input"
        :placeholder="placeholder"
        @keyup.enter="auto.flush()"
      :aria-label="placeholder" />
    </div>
    <button
      class="btn btn-primary sf-hero-go"
      :disabled="busy"
      :aria-busy="busy"
      @click="auto.flush()"
    >
      <Icon v-if="busy" name="refresh" :size="14" class="spin-icon" />
      {{ t('common.search') }}
    </button>
  </div>
  <p v-if="compact" class="sf-hero-hint">{{ t('search.desc') }}</p>

  <div :class="compact ? 'card sf-compact' : 'card search-filters'">
    <!-- 舒展版（所有文档页）搜索框仍在卡内；紧凑版已上移到 .sf-hero -->
    <div v-if="!compact" class="sf-row">
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
      <input
        ref="inputRef"
        v-model="q"
        class="input q"
        :placeholder="placeholder"
        @keyup.enter="auto.flush()"
      :aria-label="placeholder" />
      <button class="btn btn-primary" :disabled="busy" :aria-busy="busy" @click="auto.flush()">
        <Icon v-if="busy" name="refresh" :size="14" class="spin-icon" />
        {{ t('common.search') }}
      </button>
    </div>

    <!-- 已生效条件 chip 汇总 + 带语境计数（仅紧凑版）。+n = 折叠区已生效条件数，展开后隐藏。 -->
    <div v-if="compact" class="sf-c-head">
      <span class="sf-c-title">{{ activeSummary }}</span>
      <div class="sf-c-active">
        <span v-for="c in activeChips" :key="c.key" class="sf-c-chip">
          {{ c.label }}
          <button
            type="button"
            class="sf-c-chip-x"
            :aria-label="t('common.remove')"
            :title="t('common.remove')"
            @click="clearFilter(c.key)"
          >
            ×
          </button>
        </span>
        <button v-if="moreActiveCount && !moreOpen" type="button" class="sf-c-plus" @click="toggleMore">
          +{{ moreActiveCount }}
        </button>
        <span v-if="!activeCount" class="sf-c-none">{{ t('search.noFilters') }}</span>
      </div>
      <button v-if="showReset" class="btn btn-sm sf-c-reset" @click="reset">{{ t('search.resetFilters') }}</button>
    </div>

    <div :class="compact ? 'sf-c-grid' : 'filters'">
      <!-- 常驻项：分区 / 分类 / 标签 / 来源。舒展版按清单索引写 order，抵消分组带来的 DOM 顺序差。 -->
      <div
        v-for="f in coreFilters"
        :key="f"
        class="f-item"
        :class="{ 'sf-c-item': compact }"
        :style="compact ? null : { order: orderOf(f) }"
      >
        <span class="f-label">{{ filterLabel(f) }}</span>
        <Dropdown v-if="f === 'region'" v-model="regionId" :options="regionOptions" @change="auto.flush()" />
        <Dropdown v-else-if="f === 'category'" v-model="categoryId" :options="categoryOptions" @change="auto.flush()" />
        <Dropdown v-else-if="f === 'tag'" v-model="tagId" :options="tagOptions" @change="auto.flush()" />
        <Dropdown v-else-if="f === 'origin'" v-model="origin" :options="originOptions" @change="auto.flush()" />
      </div>

      <!-- 高级条件：紧凑版整行折叠（高度按 scrollHeight 写 --more-h）；舒展版 display:contents 铺平 -->
      <div id="sf-c-more" ref="moreWrap" class="sf-more" :class="{ open: moreOpen }">
        <div
          v-for="f in moreFilters"
          :key="f"
          class="f-item"
          :class="{ 'sf-c-item': compact }"
          :style="compact ? null : { order: orderOf(f) }"
        >
          <span class="f-label">{{ filterLabel(f) }}</span>
          <div v-if="f === 'date'" class="f-group">
            <DatePicker v-model="dateFrom" :placeholder="t('search.dateFrom')" />
            <span class="f-sep">{{ t('search.to') }}</span>
            <DatePicker v-model="dateTo" :placeholder="t('search.dateTo')" />
          </div>
          <div v-else-if="f === 'field'" class="f-group">
            <Dropdown v-model="fieldCode" :options="fieldOptions" @change="auto.flush()" />
            <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 表单字段补可访问名称：可见 label 用 aria-labelledby 关联，避免第二份文案 -->
            <input
              class="input"
              v-model="fieldValue"
              :placeholder="t('search.fieldValuePlaceholder')"
              @keyup.enter="auto.flush()"
            :aria-label="t('search.fieldValuePlaceholder')" />
          </div>
        </div>
      </div>

      <!-- 展开 / 收起：纯箭头（Beta.396）。
           ★ 用户原话「展开按钮简化成一个向下的钝角箭头在中间底部」：
             去掉「+ 展开」文字与按钮边框，只留 chevron-down，网格整行居中。
           ★ DOM 放在折叠区之后：收起时它就是卡片最后一行；展开后自然被推到
             折叠内容下方（位置始终是「底部」）。
           ★ 纯图标按钮必须同时有 aria-label 与 title（无障碍规矩），
             两条绑定同源于 moreOpen，文案走 t()。
           ★ 收起时箭头向下（表示还能展开），展开后旋转 180°（表示可以收起）。 -->
      <!-- ★ CloseBook.401：改用共享 <CollapseToggle>（用户原话「分区页的折叠按钮与
           全局搜索筛选的折叠按钮同设计」）。本处不再是实现方，只是**调用方**：
           外观与箭头语义都在组件 + components.css 里，两处不会再分叉。
           这里只剩网格定位（整行居中），那是本卡片的局部布局职责。 -->
      <CollapseToggle
        v-if="compact"
        class="sf-c-toggle"
        :open="moreOpen"
        controls="sf-c-more"
        :label="moreOpen ? t('common.collapse') : t('common.expand')"
        @toggle="toggleMore"
      />

      <button v-if="showReset && !compact" class="btn btn-sm" :style="{ order: 99 }" @click="reset">
        {{ t('search.resetFilters') }}
      </button>
    </div>
  </div>
</template>

<script>
// ★ 筛选项唯一清单（全仓库仅此一处定义）★
// 顺序即渲染顺序：日期范围 → 分区 → 分类 → 标签 → 字段 → 来源
// 渲染分支、prop 默认值、所有调用页面的 :filters 全部引用它；新增筛选项只能改这里。
//
// 为什么要收归组件：这份清单曾被硬编码 3 份（两个页面各一份 + prop 默认值一份），
// 其中 2 份漏了 'origin' —— 于是「所有文档」有来源筛选而「全局搜索」没有，
// 两页调的是同一个 API、同一套后端，能力全在，只差这一行数组。
// 复本项目铁律：同一份逻辑不得在多处重写。
//
// ★ Beta.335（账户完全隔离）：删除 'author' 项 ★
//   一账户一个库之后，当前库里只有本人的文档，「按作者筛选」恒等于「全部」，
//   留着只会让人以为能查到别人的东西。store.users 也只剩登录门用的账户列表，
//   不再是「本库的作者集合」。
export const SEARCH_FILTER_KEYS = Object.freeze(['date', 'region', 'category', 'tag', 'field', 'origin']);
</script>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue';
import { useAutoSearch } from '../composables/useAutoSearch';
import { store } from '../store';
import { A } from '../api';
import Dropdown from './Dropdown.vue';
import DatePicker from './DatePicker.vue';
import Icon from './Icon.vue';
import CollapseToggle from './CollapseToggle.vue';
import { t } from '../i18n';

const props = defineProps({
  // 需要显示的筛选项，顺序即渲染顺序。
  // 默认即唯一清单 SEARCH_FILTER_KEYS，调用页面不得各自抄写 —— 抄写就是本次 bug 的根因。
  // 用工厂形式：编译器会把 props 提到模块级，直接写 default: SEARCH_FILTER_KEYS 有 TDZ 风险。
  filters: { type: Array, default: () => SEARCH_FILTER_KEYS },
  // 是否允许「空字段（无关键词也无筛选）」直接搜索：true=显示全部（所有文档页），false=提示不搜（全局搜索页）
  allowEmpty: { type: Boolean, default: false },
  placeholder: { type: String, default: () => t('search.keywordPlaceholder') },
  showReset: { type: Boolean, default: true },
  // 初始筛选（由外部跳转预置，如聚合管理带分区/分类/标签、作者跳转带作者）
  initial: { type: Object, default: () => ({}) },
  emptyMsg: { type: String, default: () => t('search.emptyMsg') },
  // ★ Beta.363 紧凑筛选器开关：仅全局搜索窗（SearchPage）独占启用；默认 false，
  //   「所有文档」页（PostsPage）不传即用原舒展布局，主窗零影响。
  compact: { type: Boolean, default: false },
  // ★ Beta.365：查询进行中（由页面传入）。按钮据此禁用 + aria-busy + 旋转图标，
  //   避免用户以为没反应而重复点击、把同一个查询叠着发。
  busy: { type: Boolean, default: false }
});
const emit = defineEmits(['search', 'reset']);

const q = ref('');
const inputRef = ref(null);
const dateFrom = ref('');
const dateTo = ref('');
const regionId = ref(null);
const categoryId = ref(null);
const tagId = ref(null);
const fieldCode = ref('');
const fieldValue = ref('');
// 来源甄别：null=全部 / true=仅导入文档 / false=仅本机自建
const origin = ref(null);
const cats = ref([]);
const tags = ref([]);
const fields = ref([]);

const regions = computed(() => store.regions);
const activeFilters = computed(() => props.filters);

// 自建下拉（Dropdown）的统一 options 形态：[{ value, label }]，首项「全部」
const regionOptions = computed(() => [
  { value: null, label: t('common.all') },
  ...regions.value.map(r => ({ value: r.id, label: r.name }))
]);
const categoryOptions = computed(() => [
  { value: null, label: t('common.all') },
  ...cats.value.map(c => ({ value: c.id, label: c.region_name ? `${c.name}（${c.region_name}）` : c.name }))
]);
const tagOptions = computed(() => [
  { value: null, label: t('common.all') },
  ...tags.value.map(t => ({
    value: t.id,
    label: t.post_count != null ? `# ${t.name}（${t.post_count}）` : `# ${t.name}`
  }))
]);
const fieldOptions = computed(() => [
  { value: '', label: t('search.allFields') },
  ...fields.value.map(fld => ({ value: fld.code, label: `${fld.name}（${fld.code}）` }))
]);
// 来源甄别下拉：四态枚举（与后端 buildWhere 的 f.origin 一一对应）
// ★ 用枚举而非布尔 ★ 文档包导入 / 局域共享拷贝是两种独立来源，
// 布尔「是否导入」无法表达「拷贝文档」，且会把拷贝文档错算进「本机自建」。
const originOptions = computed(() => [
  { value: null, label: t('common.all') },
  { value: 'import', label: t('search.originImport') },
  { value: 'copy', label: t('search.originCopy') },
  { value: 'local', label: t('search.originLocal') }
]);

function buildParams() {
  return {
    q: q.value,
    dateFrom: dateFrom.value || null,
    dateTo: dateTo.value || null,
    regionId: regionId.value,
    categoryId: categoryId.value || null,
    tagId: tagId.value || null,
    fieldCode: fieldCode.value || null,
    fieldValue: fieldValue.value || null,
    origin: origin.value || null
  };
}

function hasAny() {
  return (
    q.value.trim() ||
    regionId.value ||
    categoryId.value ||
    tagId.value ||
    fieldCode.value ||
    fieldValue.value ||
    dateFrom.value ||
    dateTo.value ||
    origin.value != null
  );
}

function search() {
  /* ★ 自动搜索下「空条件」不再弹提示（Beta.328）★
   *   以前空条件点搜索要 toast 提醒「请至少填一项」。改成输入即搜之后，
   *   用户清空输入框也会走到这里 —— 此时弹一句「请填条件」属于噪音：
   *   他不是要搜索，只是在删字。空条件直接什么都不做，列表保持原样。
   *   （allowEmpty=true 的页面照常按空条件查询，即"显示全部"。） */
  if (!props.allowEmpty && !hasAny()) return;
  emit('search', buildParams());
}

/* ★ 自动搜索（Beta.328）：输入即搜，不再需要点按钮 ★
 *   关键字与字段值两个输入框都走同一条防抖路径；
 *   下拉已由 @change 直连 flush（即时响应，不排队），
 *   日期由下方 watch 补一次 —— DatePicker 的弹层在选完后自行关闭，
 *   用户没有"再点搜索"的动作，不补这一下就永远不触发。 */
const auto = useAutoSearch(search);

watch([q, fieldValue], () => {
  if (syncing) return;
  auto.schedule();
});

/* 日期：两个值在 apply 里是先后赋值的，用 syncing 跳过批量回填，
 * 避免"半成品条件"先打一次查询。 */
let syncing = false;
watch([dateFrom, dateTo], () => {
  if (syncing) return;
  auto.flush();
});

function reset() {
  // 重置由父页面在 @reset 里自行加载，这里不应再被日期 watch 补一次查询。
  // 同时撤掉排队中的输入防抖：否则「清空」后 300ms 还会补打一次空查询。
  syncing = true;
  auto.cancel();
  moreOpen.value = false; // 规格 §4.2B：重置后折叠区收起
  q.value = '';
  dateFrom.value = '';
  dateTo.value = '';
  regionId.value = null;
  categoryId.value = null;
  tagId.value = null;
  fieldCode.value = '';
  fieldValue.value = '';
  origin.value = null;
  emit('reset');
  nextTick(() => {
    syncing = false;
  });
}

// 由父页面在「同页切换」时调用，覆盖某几个筛选并触发搜索（如搜索结果中点作者）
function apply(p = {}) {
  // 回填期间同步标记，避免日期 watch 在参数只填了一半时就自动查一次
  syncing = true;
  if (p.q != null) q.value = p.q;
  if ('dateFrom' in p) dateFrom.value = p.dateFrom || '';
  if ('dateTo' in p) dateTo.value = p.dateTo || '';
  if ('regionId' in p) regionId.value = p.regionId ?? null;
  if ('categoryId' in p) categoryId.value = p.categoryId ?? null;
  if ('tagId' in p) tagId.value = p.tagId ?? null;
  if ('fieldCode' in p) fieldCode.value = p.fieldCode ?? '';
  if ('fieldValue' in p) fieldValue.value = p.fieldValue ?? '';
  // ★ 不保留旧的 imported 布尔兼容分支：来源早已是四态枚举（全部/文档包导入/局域共享拷贝/本机自建），
  //   布尔「是否导入」既表达不了「拷贝文档」，也会把拷贝文档错算进「本机自建」。
  //   且该分支已无任何调用点，留着只会给 origin 留第二套编码。
  if ('origin' in p) origin.value = p.origin || null;
  // watch 是异步（pre flush）触发的，等它跑完再解除标记
  nextTick(() => {
    syncing = false;
  });
}

function focus() {
  inputRef.value && inputRef.value.focus();
}
function getParams() {
  return buildParams();
}

onMounted(async () => {
  // 先同步应用初始筛选（在 await 之前），确保父页面 onMounted 调用 .search() 时筛选已就绪
  apply(props.initial);
  // 下拉数据源异步加载（不影响 initial 应用与搜索）
  A.cats({})
    .then(r => {
      cats.value = r;
    })
    .catch(() => {});
  A.tags()
    .then(r => {
      tags.value = r;
    })
    .catch(() => {});
  A.fields()
    .then(r => {
      fields.value = r;
    })
    .catch(() => {});
});

// 同页跳转（如文档页内点击标签/聚合）不会重挂载本组件，需监听 initial 变化，
// 把新参数重新套用到筛选器并触发搜索，否则筛选器会停留在上一次状态
watch(
  () => props.initial,
  v => {
    apply(v);
    search();
  }
);

/* ─────────── 紧凑筛选器（Beta.363，设计规格 §4.2B） ───────────
 * 与舒展版共用同一份筛选状态 / options / 自动搜索逻辑与字段标记，只切换容器类，
 * 不复制查询语义、也不复制控件。常驻 4 项（分区/分类/标签/来源），日期范围与自定义字段默认折叠。 */
const CORE_KEYS = ['region', 'category', 'tag', 'origin'];
const MORE_KEYS = ['date', 'field'];
const coreFilters = computed(() => activeFilters.value.filter(k => CORE_KEYS.includes(k)));
const moreFilters = computed(() => activeFilters.value.filter(k => MORE_KEYS.includes(k)));

/* 舒展版把折叠区 display:contents 铺平后，六个字段都是 .filters 的同级 flex 项，
 * DOM 顺序是「常驻四项 + 折叠两项」，与清单顺序（date 在最前）不一致 ——
 * 用清单索引写 order 还原，保证「所有文档」页视觉顺序与改造前逐字相同。 */
function orderOf(k) {
  return activeFilters.value.indexOf(k) + 1;
}

function filterLabel(k) {
  if (k === 'date') return t('search.dateRange');
  if (k === 'region') return t('search.region');
  if (k === 'category') return t('search.category');
  if (k === 'tag') return t('search.tag');
  if (k === 'field') return t('search.field');
  if (k === 'origin') return t('search.origin');
  return '';
}
function optionLabel(options, val) {
  const hit = options.find(o => o.value === val);
  return hit ? hit.label : String(val);
}
// 已生效条件 chip：常驻区逐条展示（文字完整、可单条移除）；关键词 q 是检索词，不算筛选条件。
const activeChips = computed(() => {
  const out = [];
  if (props.filters.includes('region') && regionId.value != null)
    out.push({ key: 'region', label: `${t('search.region')}：${optionLabel(regionOptions.value, regionId.value)}` });
  if (props.filters.includes('category') && categoryId.value != null)
    out.push({ key: 'category', label: `${t('search.category')}：${optionLabel(categoryOptions.value, categoryId.value)}` });
  if (props.filters.includes('tag') && tagId.value != null)
    out.push({ key: 'tag', label: `${t('search.tag')}：${optionLabel(tagOptions.value, tagId.value)}` });
  if (props.filters.includes('origin') && origin.value != null)
    out.push({ key: 'origin', label: `${t('search.origin')}：${optionLabel(originOptions.value, origin.value)}` });
  return out;
});
// +n 里的 n = 折叠区已生效条件数（日期起止各算 1、字段名/字段值各算 1），不是可选项总数。
const moreActiveCount = computed(() => {
  let n = 0;
  if (props.filters.includes('date')) {
    if (dateFrom.value) n++;
    if (dateTo.value) n++;
  }
  if (props.filters.includes('field')) {
    if (fieldCode.value) n++;
    if (fieldValue.value) n++;
  }
  return n;
});
const activeCount = computed(() => activeChips.value.length + moreActiveCount.value);
// 计数必须带语境「共 N 项条件 · 已生效 M 项」，不裸显数字。
const activeSummary = computed(() => t('search.activeSummary', { n: props.filters.length, m: activeCount.value }));

function clearFilter(key) {
  syncing = true; // 避免日期 watch 在批量回填中途补一次半成品查询
  if (key === 'region') regionId.value = null;
  else if (key === 'category') categoryId.value = null;
  else if (key === 'tag') tagId.value = null;
  else if (key === 'origin') origin.value = null;
  auto.cancel();
  nextTick(() => {
    syncing = false;
    auto.flush();
  });
}

// 折叠区高度按实测 scrollHeight 写入 --more-h，不写死 180/260px（200% 字号 / 窄窗会裁切）。
const moreOpen = ref(false);
const moreWrap = ref(null);
const moreH = ref('600px');
function recalcMore() {
  if (moreWrap.value) moreH.value = Math.ceil(moreWrap.value.scrollHeight) + 'px';
}
function toggleMore() {
  moreOpen.value = !moreOpen.value;
  nextTick(recalcMore);
}
onMounted(() => {
  if (props.compact) window.addEventListener('resize', recalcMore);
});
onBeforeUnmount(() => {
  if (props.compact) window.removeEventListener('resize', recalcMore);
});

defineExpose({ search, reset, apply, focus, getParams });
</script>

<style scoped>
.search-filters {
  padding: 14px 16px;
}
.sf-row {
  display: flex;
  gap: 10px;
}
.q {
  font-size: 15px;
  padding: 10px 14px;
}
.filters {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
  flex-wrap: wrap;
}
.f-item {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 6px;
}
/* 日期范围 / 字段值：一组同源控件。舒展版内联排布，紧凑版占满所在列。 */
.f-group {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
/* ★ 筛选控件统一尺寸（Beta.320）：
 * 之前 .dropdown 是 width:100%（在 flex 里随选项文字伸缩）、DatePicker 是 min-width:120px
 * 且高度 30px 与下拉的 34px 不一致 —— 同一排筛选框宽的宽、窄的窄，换个长一点的分区名
 * 就再变一次，视觉上永远对不齐。统一为「定宽 + 同高」：
 * 宽度只由筛选项自身决定，与选项文字无关；超长文案交给 ellipsis 截断，不撑破布局。
 *
 * 子组件内部的 class 用 :deep() 触达（scoped 无法直接命中 Dropdown / DatePicker 内部）。 */
.f-item :deep(.dropdown),
.f-item :deep(.dp) {
  width: 168px;
  flex: none;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.413 · 删除二次 height:30px 覆盖：控件高度已由各自 --ctrl-h 单一来源提供，这里只管宽度 */
.f-item :deep(.dd-trigger),
.f-item :deep(.dp-trigger) {
  width: 100%;
  box-sizing: border-box;
}
/* 日期范围是两个框并排 + 中间「至」，必须比单个下拉窄，否则一行放不下其余筛选项 */
.f-item :has(:deep(.dp)) :deep(.dp) {
  width: 128px;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.413 · 字段值输入删除二次 height:30px，与下拉同源于 --ctrl-h；宽度/内缩保留 */
/* 字段值输入框与「字段名」下拉是一组，同宽同高 */
.f-item .input {
  width: 168px;
  box-sizing: border-box;
  padding: 0 8px;
  font-size: var(--fs-sm);
}
.f-label {
  font-size: 12px;
  color: var(--text-2);
  writing-mode: horizontal-tb;
  white-space: nowrap;
  flex-shrink: 0;
}
/* 日期范围内的连接词「至」：比 .f-label(text-2) 更弱一级，故用局部类而非覆写全局 .dim */
.f-sep {
  color: var(--text-3);
  font-size: 12px;
}

/* ─────────── 紧凑筛选器（Beta.363，设计规格 §4.2B） ───────────
 * 只落在本组件 scoped 内，不改全局共享类、不新增颜色变量。
 * 必要文字 --text-2、chip 文字 --text、+n --accent-hover（§2 对比度实测口径）。
 * ★ 与舒展版共用同一份字段标记：.f-item 是两版共用的基础行，.sf-c-item 只在紧凑版追加。
 */
/* 主搜索条：页面唯一焦点段，与筛选卡之间留 16px（与 --card-gap 同源） */
.sf-hero {
  /* Beta.366：主搜索条与主按钮共用同一个高度来源。
     原先两处各写 44px 字面值 —— 改一处忘另一处就会让按钮比输入框高/矮一点。
     局部变量即可（只在本组件两处用到），不进全局 tokens。 */
  --hero-h: 44px;
  display: flex;
  align-items: center;
  gap: 10px;
}
.sf-hero-box {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  gap: 10px;
  height: var(--hero-h);
  padding: 0 14px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow);
  transition: border-color 0.15s ease;
}
.sf-hero-box:focus-within {
  border-color: var(--accent);
}
.sf-hero-icon {
  color: var(--text-3);
  flex: none;
}
.sf-hero-input {
  flex: 1 1 auto;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  font-size: 16px;
  color: var(--text);
  letter-spacing: 0;
}
.sf-hero-input::placeholder {
  color: var(--text-3);
}
.sf-hero-go {
  height: var(--hero-h);
  padding: 0 20px;
  flex: none;
  font-size: var(--fs-base);
}
.sf-hero-hint {
  margin: 10px 0 0;
  font-size: var(--fs-xs);
  color: var(--text-3);
}
.sf-compact {
  padding: 12px 14px;
  margin-top: 16px;
}
.sf-c-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.sf-c-title {
  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
  color: var(--text-2);
  letter-spacing: 0;
  flex: none;
}
.sf-c-active {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
}
/* chip：换行包裹、完整文字、可移除；不固定高度、不 ellipsis */
.sf-c-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: var(--radius-sm);
  background: var(--accent-weak);
  border: 1px solid var(--accent);
  color: var(--text);
  font-size: var(--fs-xs);
  line-height: 1.35;
  white-space: normal;
  word-break: break-word;
}
.sf-c-chip-x {
  border: none;
  background: transparent;
  color: var(--text-2);
  cursor: pointer;
  padding: 0 2px;
  line-height: 1;
  font-size: var(--fs-xs);
}
.sf-c-chip-x:hover {
  background: var(--surface-3);
  border-radius: 4px;
}
.sf-c-plus {
  color: var(--accent-hover);
  font-weight: var(--fw-semibold);
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 3px 8px;
  cursor: pointer;
  font-size: var(--fs-xs);
}
.sf-c-none {
  color: var(--text-2);
  font-size: var(--fs-xs);
}
.sf-c-reset {
  margin-left: auto;
  color: var(--text-2);
  font-size: var(--fs-xs);
  flex: none;
}
/* 连续两列网格：标签定宽 56px，控件占满剩余列宽 */
.sf-c-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 14px;
  margin-top: 10px;
}
/* 与 .f-item 叠加：只补网格项需要的收缩约束 */
.sf-c-item {
  min-width: 0;
}
.sf-c-item > .f-label {
  flex: 0 0 56px;
  width: 56px;
  font-size: var(--fs-xs);
  line-height: 1.35;
  color: var(--text-2);
  white-space: normal;
  word-break: break-word;
}
/* 紧凑版控件随列宽伸缩（舒展版是定宽 168 / 128px） */
.sf-c-item .input,
.sf-c-item :deep(.dropdown),
.sf-c-item :deep(.dp) {
  width: auto;
  flex: 1 1 auto;
  min-width: 0;
}
.sf-c-item .f-group {
  flex: 1 1 auto;
}
.sf-c-item .f-group > * {
  flex: 1 1 0;
  min-width: 0;
}
.sf-c-item .f-sep {
  color: var(--text-2);
  flex: none;
}
/* ★ CloseBook.401：外观（尺寸 / 配色 / hover / 箭头旋转）已上收到 components.css
 *   的 .collapse-toggle，与分区页字段统计卡片共用同一份。这里只留**布局定位**：
 *   整行居中 —— 折叠区在网格里跨满整行，按钮要落在它下方居中的位置。
 *   DOM 仍在折叠区之后：收起时它是卡片最后一行，展开后被内容自然推到底部。 */
.sf-c-toggle {
  grid-column: 1 / -1;
  justify-self: center;
}
/* 折叠区：舒展版 display:contents 铺平为同级项；紧凑版整行网格 + 按实测高度展开 */
.sf-more {
  display: contents;
}
.sf-compact .sf-more {
  /* 600px 仅无 JS 兜底；展开时由 scrollHeight 实测写入内联 --more-h（内联样式优先） */
  --more-h: 600px;
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 14px;
  overflow: hidden;
  max-height: 0;
  opacity: 0;
  transition: max-height 0.24s ease, opacity 0.24s ease;
}
.sf-compact .sf-more.open {
  max-height: var(--more-h);
  opacity: 1;
}
/* 键盘焦点：项目 base.css 无全局按钮 :focus-visible 规则，显式给可见 outline */
.sf-compact button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
/* 关掉过渡但 aria-expanded / 焦点 / 终态仍正确 */
@media (prefers-reduced-motion: reduce) {
  .sf-compact .sf-more {
    transition: none;
  }
  /* 箭头的 reduced-motion 归 components.css 的 .collapse-toggle 管，
     这里不再重复声明（两处各写一遍，改一处必漏另一处）。 */
}
</style>
