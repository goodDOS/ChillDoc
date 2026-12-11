<template>
  <!-- ★ Beta.328：「数据存储」页顶部统计块 ★
   *
   * 【用户需求】「顶部添加统计板块，用横条统计当前数据储存盘与所有数据库的体积占比」。
   *
   * 【为什么是两条横条，而不是一条】
   *   一条「数据库 / 整盘」的比例没有信息量：500 GB 的盘上放 12 MB 的库，
   *   占比 0.002%，横条上连 1px 都画不出，用户只会觉得"这功能没生效"。
   *   但两级的答案确实是两个不同的问题：
   *     ① 本盘还剩多少 —— 回答"我要不要清理 / 换盘"
   *     ② 数据目录里谁在占地方 —— 回答"这 200 MB 是什么"
   *   所以给两条：上条讲盘（数据库 / 其它已用 / 剩余），下条讲目录（数据库 / 其它文件）。
   *   数据库段设 6px 最小宽度：占比再小也画得出来（2px 只是一个点，认不出是一段），
 *   真实百分比写在图例里，不靠眼睛量。
   *
   * 【为什么不在页面上算体积】所有数字来自主进程 storage:volume 一次查询：
   *   磁盘容量只有 Node 侧拿得到（fs.statfs），前端算不了；
   *   而且"所有数据库"= 数据目录里递归找到的全部 .db（主库 + 共享副本 + 备份库），
   *   这份清单也只有主进程能准确给。
   -->
  <div class="card sec usage">
    <h3>
      {{ t('settings.usageTitle') }}
      <button v-if="canRefresh" class="btn btn-sm usage-refresh" :disabled="loading" @click="load">
        <Icon name="refresh" :size="14" /> {{ loading ? t('settings.usageMeasuring') : t('settings.usageRefresh') }}
      </button>
    </h3>

    <!-- 加载中 / 失败：不画假横条。数字没拿到就显示"测量中"，错误如实说明 -->
    <p class="dim" v-if="loading && !v">{{ t('settings.usageMeasuring') }}</p>
    <p class="dim warn" v-else-if="err">{{ err }}</p>

    <template v-else-if="v">
      <!-- ▍第一级：本盘 -->
      <div class="u-head">
        <span class="u-label">{{ t('settings.usageVolume', { drive: v.drive || '—' }) }}</span>
        <span class="u-val"
          >{{ v.freeText }} <i>{{ t('settings.usageFree') }}</i> / {{ v.totalText }}</span
        >
      </div>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 段类 seg → pbar-seg（避免与全局分段切换器撞车带回圆角） -->
      <div class="pbar" :aria-label="t('settings.usageVolume', { drive: v.drive || '—' })">
        <span class="pbar-seg db" :style="{ width: pct(v.dbOfVolume, 6) }" :title="dbSegTitle"></span>
        <span class="pbar-seg other" :style="{ width: pct(v.usedOfVolume - v.dbOfVolume) }"></span>
        <span class="pbar-seg rest" :style="{ width: pct(1 - v.usedOfVolume) }"></span>
      </div>
      <div class="u-legend">
        <span class="lg"
          ><s class="db"></s>{{ t('settings.usageDb') }} {{ v.dbText }} · {{ pctText(v.dbOfVolume) }}</span
        >
        <span class="lg"><s class="other"></s>{{ t('settings.usageOtherUsed') }} {{ otherUsedText }}</span>
        <span class="lg"><s class="rest"></s>{{ t('settings.usageFree') }} {{ v.freeText }}</span>
      </div>

      <!-- ▍第二级：数据目录内 -->
      <div class="u-head u-head-2">
        <span class="u-label">{{ t('settings.usageDir') }}</span>
        <span class="u-val">{{ v.dbText }} / {{ v.dirText }}</span>
      </div>
      <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 同上：数据目录内一段也改 pbar-seg -->
      <div class="pbar">
        <span class="pbar-seg db" :style="{ width: pct(v.dbOfDir, 6) }"></span>
        <span class="pbar-seg other" :style="{ width: pct(1 - v.dbOfDir) }"></span>
      </div>
      <div class="u-legend">
        <span class="lg"><s class="db"></s>{{ t('settings.usageDb') }} {{ v.dbText }} · {{ pctText(v.dbOfDir) }}</span>
        <span class="lg"><s class="other"></s>{{ t('settings.usageOtherFiles') }} {{ v.otherText }}</span>
      </div>

      <!-- ▍明细：每个 .db 各占多少。数据库不止一个（主库 + 共享副本 + 备份库），
           只给合计的话用户看到"12 MB"却找不到它们在哪。 -->
      <details class="u-files" v-if="v.dbCount > 1">
        <summary>{{ t('settings.usageFileCount', { n: v.dbCount }) }}</summary>
        <div class="u-file" v-for="f in v.dbFiles" :key="f.rel">
          <span class="u-fname" :title="f.rel">{{ f.rel }}</span>
          <span class="u-fsize">{{ f.bytesText }}</span>
        </div>
      </details>

      <p class="dim u-note">{{ t('settings.usageNote') }}</p>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import Icon from '../Icon.vue';
import { A } from '../../api';
import { t } from '../../i18n';
import { errText } from '../../feedback';

const v = ref(null);
const loading = ref(false);
const err = ref('');
/* 首屏自动测量一次；失败时显示错误但保留"刷新"按钮，不把用户锁死在错误态 */
const canRefresh = computed(() => true);

async function load() {
  loading.value = true;
  err.value = '';
  try {
    v.value = await A.storageVolume();
  } catch (e) {
    // 已有旧数据时不覆盖 —— 磁盘统计偶发失败（如网络盘断开）不该把横条清空
    err.value = errText(e) || t('settings.usageFailed');
  } finally {
    loading.value = false;
  }
}

/** 占比 → CSS 宽度。min 用于"数据库段最小可见宽度"（6px），否则 0.002% 会被画成 0 */
function pct(r, minPx = 0) {
  const n = Math.max(0, Math.min(1, Number(r) || 0));
  if (minPx && n > 0) return `max(${(n * 100).toFixed(4)}%, ${minPx}px)`;
  return `${(n * 100).toFixed(4)}%`;
}

/** 百分比文本：小于 0.01% 时显示「<0.01%」，避免"0%"让人误以为没占空间 */
function pctText(r) {
  const n = Math.max(0, Math.min(1, Number(r) || 0)) * 100;
  if (n === 0) return '0%';
  if (n < 0.01) return '<0.01%';
  return n >= 10 ? `${Math.round(n)}%` : `${n.toFixed(1)}%`;
}

/** 本盘「其它已用」= 已用 − 数据库。数据库那点量级几乎不影响它，但公式要真算 */
const otherUsedText = computed(() => {
  if (!v.value) return '';
  const b = Math.max(0, (v.value.usedBytes || 0) - (v.value.dbBytes || 0));
  return fmt(b);
});
const dbSegTitle = computed(() => (v.value ? `${t('settings.usageDb')} ${v.value.dbText}` : ''));

/** 本地格式化，与主进程 formatBytes 同口径（只在"已用−数据库"这一处用到） */
function fmt(bytes) {
  const b = Math.max(0, Number(bytes) || 0);
  if (b < 1024) return `${b} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let x = b / 1024;
  let i = 0;
  while (x >= 1024 && i < units.length - 1) {
    x /= 1024;
    i++;
  }
  return `${x.toFixed(x >= 100 ? 0 : 1)} ${units[i]}`;
}

onMounted(load);
</script>

<style scoped>
.usage h3 {
  display: flex;
  align-items: center;
  gap: 10px;
  justify-content: space-between;
}
.usage-refresh {
  margin-left: auto;
}

.u-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-top: 14px;
}
.u-head-2 {
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
}
.u-label {
  font-size: var(--fs-sm);
  color: var(--text-2);
}
.u-val {
  font-size: 13px;
  font-weight: var(--fw-semibold);
  color: var(--text);
  font-variant-numeric: tabular-nums;
}
.u-val i {
  font-style: normal;
  font-weight: var(--fw-normal);
  color: var(--text-3);
  margin-right: 2px;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 删 .u-bar 与 .seg 的几何声明（999px + inset 描边），轨道改挂 .pbar，与首页卡片同外观 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 分段类 seg → pbar-seg：原文类名与全局分段切换器 .seg 撞车，导致每段被套上 1px 描边 + 8px 圆角 */
/* ★ 为什么段类叫 .pbar-seg 而不是 .seg（用户：「数据条之间不要有圆角」）
 *   根因是**类名撞车**，不是这里少写了一条 border-radius:0：
 *     · components.css 的 `.seg` 是「分段切换器」容器（display:inline-flex +
 *       border:1px solid + border-radius:var(--radius-sm) + overflow:hidden）；
 *     · 本组件的段曾用 `class="seg db"`，于是每个数据段都被套上那套几何 —
 *       10px 高的条上 8px 圆角 = 每段都是胶囊，段间还多出 1px 描边缝；
 *     · base.css 的 `.pbar > * { border-radius:0 }` 与 `.seg` 特指度同为 0-1-0，
 *       而 components.css 在 base.css 之后加载 → 圆角赢。
 *   修法不是加选择器压制（那样任何全局 .seg 新规则还会继续污染进度条），
 *   而是把段类改成专属名：几何归属 .pbar，配色归属 .pbar-seg，职责不交叉。 */
/* 横条几何（两端圆角 / 段内直角 / 无缝 / 无描边）走全局 .pbar —— Beta.426 起与首页卡片
   同一外观（用户要求「储存进度条复用首页卡片的进度条样式」）。
   历史两版都不对，原因值得记下来：
     · Beta.328 之前：gap:1px + 父级 6px 圆角 + overflow:hidden →
       1px 缝隙露出底色，父级圆角正好切在每个接缝上，看着"每段都带圆角、条子还缺口"；
     · Beta.329 第一版：干脆全改直角 → 用户回「两端要圆角」。
   正确做法是只让**整条的两端**圆：外层 border-radius 负责裁形，
   内层每一段自己不带圆角、彼此紧贴（无缝）。这样两端是圆的，接缝是直的。
   本组件的两处 .pbar 只补上间距（其余全部继承全局几何）。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 组件内 .pbar 只留 margin-top，几何全部继承全局 */
.pbar {
  margin-top: 8px;
}
/* ★★★ 进度条配色：彩色是默认，线框主题走线框语汇 ★★★
 *
 * 【用户明确要求】「我要彩色进度条，怎么全灰了」「线框模式下进度条要线框样式」。
 *   上一版为了修「第一段对比不明显」把数据库段改成 --text-2（深灰蓝），
 *   结果整个控件失去了"分段"这件事的颜色信息 —— 三段全灰，用户只能靠图例猜。
 *   真正的病根是**宽度**（0.0018% 在 900px 条上只有 0.016px），不是颜色；
 *   宽度已经用 6px 最小可见宽度解决了，颜色就该回到"不同段不同色"。
 *
 * 【为什么用 --c-* 语义多色而不是 --accent】
 *   ① 分段需要**三个可区分**的颜色，而 --accent 只有一个；
 *   ② --c-* 是项目既有的「语义多色」变量族，各主题各自定义过，
 *      换主题时自动跟随，不必在这里再写一遍主题分支；
 *   ③ 线框主题下 --c-blue / --c-green 等全部收敛为墨色 #111 ——
 *      若直接用它们，线框模式下三段会变成三块同色黑，等于没分段。
 *      所以线框单独走下面的覆盖规则。
 *
 * 【对比度顺序】数据库 > 其它 > 剩余。数据库是本块主角，给最饱和的蓝；
 *   其它已用给绿（"占用了但不是我关心的"）；剩余给最淡的灰。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 配色段选择器随段类改名同步为 .pbar-seg.*，几何仍全部继承全局 .pbar */
.pbar-seg.db {
  background: var(--c-blue);
}
/* 其它已用 / 其它文件：次一级信息，用绿区分于数据库段 */
.pbar-seg.other {
  background: var(--c-green);
}
/* 剩余：极淡，读作"还空着" */
.pbar-seg.rest {
  background: var(--surface-3);
  flex: 1 1 auto;
}

.u-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  margin-top: 8px;
  font-size: var(--fs-xs);
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
.lg {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.lg s {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  display: block;
  flex: none;
  text-decoration: none;
}
/* 图例色块：与横条段同色同源（同一组 --c-* 变量，不另写一套色值） */
.lg s.db {
  background: var(--c-blue);
}
.lg s.other {
  background: var(--c-green);
}
.lg s.rest {
  background: var(--surface-3);
  box-shadow: inset 0 0 0 1px var(--border);
}

/* ★ 线框主题：整条改成线框语汇 ★
 *   用户要求「线框模式下进度条要线框样式」。线框主题里一切实心色块都该变成
 *   描边 + 斜线填充，项目已有唯一来源 --fill-line（themes.css 定义，
 *   45° 1px 线 / 7px 周期，墨量约 14%），这里直接用，不另造纹理。
 *   三段用不同的**疏密**而不是不同的色相来区分 —— 线框主题里没有颜色可用：
 *     · 数据库段：斜线填充（墨量最高，仍是主角）
 *     · 其它段：留白 + 墨色描边（"有线无墨"）
 *     · 剩余段：纯白，无描边（读作空） */
/* 线框主题的整条描边已由全局 [data-theme='wire'] .pbar 统一（Beta.426），此处不再重复 */
[data-theme='wire'] .pbar-seg.db {
  background: var(--fill-line);
}
[data-theme='wire'] .pbar-seg.other {
  background: var(--surface);
  box-shadow: inset 1px 0 0 var(--text); /* 只留左侧一条竖线做段间分隔 */
}
[data-theme='wire'] .pbar-seg.rest {
  background: var(--surface);
}
[data-theme='wire'] .lg s.db {
  background: var(--fill-line);
  box-shadow: inset 0 0 0 1px var(--text);
}
[data-theme='wire'] .lg s.other {
  background: var(--surface);
  box-shadow: inset 0 0 0 1px var(--text);
}
[data-theme='wire'] .lg s.rest {
  background: var(--surface);
  box-shadow: inset 0 0 0 1px var(--text);
}

/* 明细：默认折叠。数据库只有一个时整块不出现（没有"明细"可言） */
.u-files {
  margin-top: 14px;
  font-size: 12px;
  color: var(--text-2);
}
.u-files summary {
  cursor: pointer;
  color: var(--text-3);
  user-select: none;
}
.u-files summary:hover {
  color: var(--text);
}
.u-file {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 3px 0 3px 12px;
  /* 等宽走全站唯一来源 --font-mono（见 styles/themes.css 的 :root）。
     此处曾写死一整套 ui-monospace/Menlo 栈，被 standardize 拦下 ——
     字体栈散落会让「字体模式」切换对这块不生效。 */
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
}
.u-fname {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-3);
}
.u-fsize {
  flex: none;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}
.u-note {
  margin-top: 12px;
}
.warn {
  color: var(--warn);
}
</style>
