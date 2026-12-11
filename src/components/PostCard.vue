<template>
  <!-- data-newtab-*：只给全局右键菜单读，不改点击逻辑（左键仍走父组件的 open）。 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 非原生可点元素补 AI 可读语义（role/tabindex/键盘/名称） -->
  <div
    class="card pc lift"
    data-newtab-page="post"
    :data-newtab-params="JSON.stringify({ id: post.id })"
    @click="$emit('open', post.id)" v-agent-click :aria-label="post.title">
    <div class="pc-head">
      <b v-if="!query" class="pc-title">{{ post.title }}</b>
      <b v-else class="pc-title" v-html="hl(post.title)"></b>
      <span class="badge" v-if="post.status === 'draft'">{{ t('posts.draft') }}</span>
      <span class="badge badge-imp" v-if="post.imported_at" :title="t('posts.importedFromPack')">{{
        t('common.import')
      }}</span>
      <span class="badge badge-copy" v-if="post.copied_at" :title="t('posts.copiedFromLan')">{{
        t('posts.copy')
      }}</span>
      <!-- ★ Beta.362：收藏与提醒的**状态标记**（用户原话「文档列表应当体现文档是否收藏与设置提醒」）。
           放在标题行末尾、用图标而非文字 badge：两个都是布尔态，badge 会让标题行拥挤；
           span 而非 button —— 卡片整体是「打开文档」的点击区，卡内再放可点按钮
           会出现「点星标却打开了文档」这类误触，故这里只做展示，入口仍在文档页。
           二者都带 title 与 aria-label：图标本身 aria-hidden，
           读屏只能靠 aria-label 知道「已收藏 / 已设提醒」。 -->
      <span class="pc-mark" v-if="isFav" :title="t('shell.favAdd')" :aria-label="t('shell.favAdd')">
        <Icon name="star" :size="13" class="pc-mark-fav" />
      </span>
      <span class="pc-mark" v-if="remind" :title="remindTip" :aria-label="remindTip">
        <!-- 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 已设提醒标记改用 PhaseIcon（闹钟 + 独立徽章），不再把装饰画进闹钟画布 -->
        <!-- Beta.408 需求④：已设提醒标记按相位换图标（warn/alarm/clock），title 带三态文案 -->
        <PhaseIcon :phase="phaseOfRemind(remind)" :size="14" class="pc-mark-remind" />
      </span>
    </div>
    <p class="pc-snip" v-if="!query">{{ post.content_text }}</p>
    <p class="pc-snip" v-else v-html="hl(snip(post.content_text))"></p>
    <p class="pc-field" v-if="post.fvalues" v-html="query ? hl(post.fvalues) : post.fvalues"></p>
    <div class="pc-meta">
      <span v-if="post.rname">{{ post.rname }} / {{ post.cname || t('common.unclassified') }}</span>
      <span v-else>{{ post.cname || t('common.unclassified') }}</span>
      <!-- 作者：纯文本展示。
           Beta.335（账户完全隔离）起取消「点击跳按作者筛选」—— 一账户一个库，
           库里只有本人的文档，按作者筛选恒等于全部，跳过去只会得到一个同义的空动作。
           署名本身仍保留（author_name 是写入时的快照，改名后老文档仍显示当时署名）。 -->
      <span class="pc-author" v-if="post.author_name">@{{ post.author_name }}</span>
      <span v-if="post.no" class="pc-no">{{ post.no }}</span>
      <span class="pc-time">{{ withTz(post[dateKey]) }}</span>
    </div>
  </div>
</template>

<script setup>
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.408 · 已设提醒标记按三态（未到/准备到/过期）换图标 */
import { computed } from 'vue';
import { highlight, snippet } from '../utils/highlight';
import { localTime, withTz, localMinuteTz } from '../utils/timefmt';
// 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 不再引入 PHASE_ICON（图标键映射只在 PhaseIcon 内使用）
import { phaseOf } from '../utils/schedule';
import { isFavorite } from '../store';
import { useReminders } from '../composables/useReminders';
import Icon from './Icon.vue';
/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 引入 PhaseIcon（三态图标的唯一渲染入口） */
import PhaseIcon from './PhaseIcon.vue';
import { t } from '../i18n';

const props = defineProps({
  post: { type: Object, required: true },
  query: { type: String, default: '' },
  dateKey: { type: String, default: 'updated_at' }
});
defineEmits(['open']);

/* ★ Beta.362：列表要体现「是否收藏 / 是否设了提醒」。
 *   收藏读 store.favorites（isFavorite 是唯一判据，不在这里自己 some 一遍）；
 *   提醒读 useReminders 的共享缓存（全列表共用一次 IPC，不每卡一问）。
 *   props.post 变了（翻页 / 换分区）这里自动重算，不需要 watch。 */
const { byEntity } = useReminders();
const isFav = computed(() => isFavorite(props.post.id));
const remind = computed(() => byEntity('post', props.post.id));
const remindTip = computed(() =>
  remind.value
    ? `${t('post.remindBadge')} · ${phaseLabel(remind.value)} · ${localMinuteTz(remind.value.remind_at)}`
    : ''
);
/* ★ Beta.408 需求④举一反三：文档卡片上的已设提醒标记也按三态换图标，
   与便签/日程行/文档页头同源（phaseOf；图标键映射在 PhaseIcon）。本地当前时间在计算时取，
   卡片重渲染（翻页/刷新/列表数据更新）即重算，无需定时器。 */
function phaseOfRemind(r) {
  return r ? phaseOf(r.remind_at, localTime()) : '';
}
/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · remindMarkIcon 删除：图标键映射已收归 PhaseIcon，模板直接用 phaseOfRemind 给相位 */
function phaseLabel(r) {
  const p = phaseOfRemind(r);
  return p === 'overdue' ? t('home.schOverdue') : p === 'soon' ? t('home.schToday') : p === 'future' ? t('home.schLater') : '';
}

function hl(t) {
  return highlight(t || '', props.query);
}
function snip(t) {
  return snippet(t || '', props.query);
}
</script>

<style scoped>
.pc {
  padding: 14px 16px;
  cursor: pointer;
} /* 悬停抬升交互来自 .lift（components.css） */
.pc-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.pc-title {
  font-size: var(--fs-md);
}
/* 收藏 / 提醒标记（Beta.362）：两个小图标，与标题同一行、紧随标题之后。
 * 用 --accent 而非「收藏黄」：全站强调色由主题给，写死金黄色在 dark / wire 下会刺眼。
 * 不放 button、不给 hover：它们是状态，不是动作（点击区是整张卡，见模板注释）。 */
.pc-mark {
  display: inline-flex;
  align-items: center;
  color: var(--accent);
  flex: none;
}
/* 收藏星填实：一张描边星图两态 —— 与文档页 .btn-fav.is-fav 同一手法
 * （CSS fill 覆盖 svg 的 presentation attribute），不另存一份实心路径。 */
.pc-mark-fav {
  fill: currentColor;
}
.pc-snip {
  color: var(--text-2);
  font-size: var(--fs-sm);
  margin: 6px 0;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.pc-field {
  margin-bottom: 6px;
  font-size: 12px;
  color: var(--accent);
}
/* 元信息行：align-items:center 让这一行里的各段文字**垂直居中对齐**。
 * 此前没写 align-items，flex 子项默认 stretch，而各段字体不同
 * （作者名 11.5px、编号 11px 等宽），行盒高度被撑开后基线就错开了。 */
.pc-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: var(--fs-xs);
  color: var(--text-3);
  flex-wrap: wrap;
}
/* 作者名：纯文本（Beta.335 起不再可点，见模板注释）。 */
.pc-author {
  color: var(--text-3);
}
/* 文档编号：与同行文字**同字号**。
 * 此前这里单独用 11px（比同行的 11.5px 小一号）还换成等宽字体，
 * 于是编号这一段明显比左右邻居小、且基线偏低 —— 用户报「文档编号没与同行对齐」。
 * 等宽字体保留（编号要能按位对齐、好核对），但字号必须跟同行一致。 */
.pc-no {
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: inherit;
}
/* 时间：靠 margin-left:auto 顶到行末（原来写在行内 style 上，这里收成 class 便于统一管控） */
.pc-time {
  margin-left: auto;
}
/* 来源甄别：由文档包导入的文档加一枚区分色徽章（用令牌，跟随主题）
 * 各主题可用 --badge-imp-bg / --badge-imp-fg 单独指定（wire 主题据此换成斜线底 + 墨字，
 * 从而不必再用 `[data-theme='wire'] .badge-imp{…!important}` 去压 scoped 特指度）。 */
.badge-imp {
  background: var(--badge-imp-bg, var(--accent));
  color: var(--badge-imp-fg, var(--accent-text));
  cursor: help;
}
/* 来源甄别：由局域共享拷贝的文档。用 --ok 与「导入」的 --accent 区分，避免两枚徽章混淆 */
.badge-copy {
  background: var(--badge-copy-bg, var(--ok));
  color: var(--badge-copy-fg, var(--accent-text));
  cursor: help;
}
</style>
