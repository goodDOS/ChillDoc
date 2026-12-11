<template>
  <!-- 纯内容组件：外壳（.panel + 标题）由 StatCards 统一提供，本组件只负责指标与心跳图，
       避免「卡套卡」和两套 panel 样式。 -->
  <div class="ls-body">
    <!-- 一账户一库后，「今天几个人登录」「谁登录最多」恒为一个人，没有信息量。
         改成本人的登录次数：今日 / 近 7 日 / 今日失败，仍是安全相关的有效读数。 -->
    <div class="ls-pane">
      <div class="lmetrics">
        <div class="lmetric">
          <b>{{ d.today }}</b
          ><span>{{ t('home.loginTimesToday') }}</span>
        </div>
        <div class="lmetric">
          <b>{{ d.week }}</b
          ><span>{{ t('home.loginTimes7') }}</span>
        </div>
        <div class="lmetric">
          <b :class="d.failCls">{{ d.failToday }}</b
          ><span>{{ t('home.loginFailToday') }}</span>
        </div>
      </div>
    </div>

    <!-- ★ Beta.376：近 7 日登录心跳图（用户给样式重绘）
         · 小标题「近 7 日登录统计」已删（用户要求），图本身不再带文案；
         · 两条坐标线 = 极细灰线，且在交点处**双向出头**（完整十字，不是 L 形贴边）；
         · 心跳线 = 极细主题色线（当前主题下为蓝）；
         · 坐标线内侧画极细灰色刻度线（像尺子）：x 轴刻度对齐每天，y 轴刻度按时段档位。
         ★ Beta.391：节点恢复悬停取值。Beta.376 当时判「不画节点、取值靠整卡详情浮窗」，
           用户实测反馈「鼠标放在折线图节点上没有显示信息」—— 图上根本没有触发点。
           现在每个节点都是一块热区，悬停即出「第几天 · 日期 · 几次」。 -->
    <div class="ls-pane">
      <div v-if="!d.total" class="lempty empty-row">{{ t('home.loginTodayEmpty') }}</div>
      <div v-else class="spark" role="img" :aria-label="t('home.loginSparkLabel')">
        <svg class="spark-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <!-- 刻度先画，压在轴线下方；x 刻度向上（内侧），y 刻度向右（内侧） -->
          <g class="spark-ticks">
            <line
              v-for="(x, i) in d.xTicks"
              :key="'x' + i"
              :x1="x"
              :x2="x"
              y1="94"
              y2="91.2"
              vector-effect="non-scaling-stroke"
            />
            <!-- ★ Beta.379：Y 刻度长度按「视觉像素」定，不按 viewBox 单位。
                 本图 viewBox 宽 100 但被 preserveAspectRatio:none 横向拉伸到实际约 2 倍，
                 原来的 x2="6"（4 单位）视觉上约 8px，7 档排下来像一排长钉子（用户截图反馈）。
                 改 x2="3.4"（1.4 单位 → 视觉约 3px），与原设计意图「短小如尺子」一致。 -->
            <line
              v-for="(y, i) in d.yTicks"
              :key="'y' + i"
              x1="2"
              x2="3.4"
              :y1="y"
              :y2="y"
              vector-effect="non-scaling-stroke"
            />
          </g>
          <!-- 十字轴：垂直轴 M2 0 V100、水平轴 M0 94 H100，交于 (2,94)，上下左右均出头 -->
          <path class="spark-axis" d="M2 0 V100 M0 94 H100" vector-effect="non-scaling-stroke" />
          <!-- 心跳线：极细 -->
          <path class="spark-line" :d="d.linePath" vector-effect="non-scaling-stroke" />
        </svg>

        <!-- ★ Beta.391 节点热区：用 HTML 绝对定位，不画在 SVG 里。
             ① 本图 viewBox 100×100 被 preserveAspectRatio:none 横向拉伸约 2 倍，
                画在 SVG 里的圆会变成横向椭圆；节点只有 4px，变形一眼看得出。
             ② 百分比位置与模板里的绘图区基准同源（x 从 2% 到 98%、y 基线 94%），
                所以热区与折线顶点严格重合，不需要再量一次尺寸。
             ③ title 由全站提示层接管（useTooltip 事件委托），悬停即弹，
                与其它 142 处提示同一套观感；aria-label 给读屏同一条信息。
             ★ Beta.392：热区**完全透明**，不渲染任何可见圆点。
               Beta.376 用户就要求过「节点不画圆点」，Beta.391 为做出悬停又加回
               5px 小点，Beta.392 再次被否 —— 悬停靠透明热区，不靠可见标记。
               图中的可见元素只有折线与坐标轴。 -->
        <span
          v-for="(p, i) in d.sparkPoints"
          :key="p.key"
          class="spark-hit"
          :style="{ left: p.xPct + '%', top: p.yPct + '%' }"
          :class="{ edgeFirst: i === 0, edgeLast: i === d.sparkPoints.length - 1 }"
          :title="t('home.loginNodeTip', { day: i + 1, date: p.label, n: p.count })"
          :aria-label="t('home.loginNodeTip', { day: i + 1, date: p.label, n: p.count })"
        ></span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { t } from '../../i18n';

const props = defineProps({ stats: { type: Object, required: true } });

const d = computed(() => {
  const s = props.stats || {};
  const failToday = s.loginFailToday || 0;
  const days = Array.isArray(s.loginDays7) ? s.loginDays7 : [];
  // 折线图：一天一个点，y = 当日登录次数（左旧右新）
  const counts = days.map(day => (Array.isArray(day.times) ? day.times.length : 0));
  const total = counts.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...counts);
  /* 绘图区：左 2% 起、右 98% 止；底部轴 94%，顶部留 10% 呼吸（按 viewBox 100 计）
   * ★ Beta.391：同一组坐标额外给出「相对绘图区的百分比」，供 HTML 节点热区定位。
   *   viewBox 宽 100 是从 0 起算的，但绘图区只占 x∈[2,98]、y∈[0,94]，
   *   所以节点 left = (x−2)/96、top = y/94 —— 与下方 <svg> 的坐标一一对应，
   *   折线顶点与热区中心重合，不需要再测量任何盒尺寸。 */
  const sparkPoints = days.map((day, di) => {
    const x = days.length > 1 ? 2 + (di / (days.length - 1)) * 96 : 50;
    const y = 94 - (counts[di] / max) * 84;
    return {
      key: day.date || String(di),
      /* 提示里的日期用 MM-DD：卡片里空间只有一行，带年份会把「第几天」挤掉 */
      label: String(day.date || '').slice(5) || String(di + 1),
      count: counts[di],
      x,
      y,
      xPct: ((x - 2) / 96) * 100,
      yPct: (y / 94) * 100
    };
  });
  const linePath = sparkPoints.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
  /* 刻度：x 轴与每天的数据点同 x（几号就对几号），y 轴按 0/25/50/75/100% 五档。
     刻度长度固定 4 个 viewBox 单位（≈3px 视觉高度/宽度），极细、像尺子而不抢线。 */
  const xTicks = sparkPoints.map(p => p.x);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(f => 94 - f * 84);
  return {
    today: s.loginTodayTimes || 0,
    week: s.loginTimes7 || 0,
    failToday,
    failCls: failToday > 0 ? 'warn' : 'ok',
    total,
    sparkPoints,
    linePath,
    xTicks,
    yTicks
  };
});
</script>

<style scoped>
/* 两列：指标列 / 坐标图列（外壳 padding 由 StatCards 的 .panel 提供） */
.ls-body {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 0 16px;
}
.ls-pane {
  min-width: 0;
}
.ls-pane + .ls-pane {
  border-left: 1px dashed var(--border);
  padding-left: 16px;
}

/* 第一列：三指标竖排；数字固定宽保证标签左缘对齐 */
.lmetrics {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.lmetric {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}
.lmetric b {
  font-size: 19px;
  font-weight: var(--fw-bold);
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  min-width: 32px;
}
.lmetric b.warn {
  color: var(--warn);
}
.lmetric b.ok {
  color: var(--ok);
}
.lmetric span {
  font-size: var(--fs-xs);
  color: var(--text-2);
  white-space: nowrap;
}

/* ---------- 近 7 日登录心跳图 ----------
   十字轴 + 内侧刻度 + 折线，无节点圆点、无标题文案。
   viewBox 100×100 + preserveAspectRatio:none 拉伸铺满，
   线宽用 non-scaling-stroke 锁定，不随拉伸变形。 */
.spark {
  position: relative;
  height: 76px;
}

.spark-svg {
  display: block;
  width: 100%;
  height: 100%;
  /* 轴端出头在 viewBox 边缘，留一点溢出避免被 SVG 视口裁掉半像素 */
  overflow: visible;
}
/* 坐标线：极细灰线（用户要求），十字交叉处双向出头 */
.spark-axis {
  fill: none;
  stroke: var(--text-3);
  stroke-width: 0.75;
}
/* 刻度：极细灰线，短小如尺子 */
.spark-ticks line {
  stroke: var(--text-3);
  stroke-width: 0.6;
}
/* 心跳线：极细主题色线（当前主题下为蓝） */
.spark-line {
  fill: none;
  stroke: var(--accent);
  stroke-width: 1;
  stroke-linejoin: round;
  stroke-linecap: round;
}

/* ---------- 节点热区（Beta.391）----------
   20×20 的**透明**命中区（用户在 1px 的线上很难悬停；20px 是常见最小可点尺寸）。
   ★ Beta.392：不再渲染任何可见圆点。Beta.376 用户就要求「节点不画圆点」，
     Beta.391 为做出悬停又加回 5px 小点，被再次否掉 —— 悬停能力靠热区本身，
     不靠可见标记；图中的可见元素只有折线与坐标轴。
   注意：热区不得设 background / border / box-shadow，否则就是「换个形状的点」。 */
.spark-hit {
  position: absolute;
  width: 20px;
  height: 20px;
  margin: -10px 0 0 -10px; /* 以 (left, top) 为圆心 */
  cursor: default;
}
/* 首/末点钳在容器边缘：绘图区从 x=2 起、到 98 止，20px 热区以顶点为圆心，
   首点左半（末点右半）会落在容器外被相邻内容压住 —— 实测首点只剩半个圆、点不到。
   钳制牺牲 2% 的像素精度（约 5px），换来 7 个点全部可点。
   ★ 用 class 不用属性选择器 [data-edge='first']：实测该规则在构建/开发模式下
     不生效（选择器能匹配、规则也在表里，但 left 仍是内联的 0%），
     换成双 class 叠加（.spark-hit.edgeFirst）即可稳定生效。
     不深究原因，取能稳定生效的写法。 */
.spark-hit.edgeFirst {
  left: 10px !important;
}
.spark-hit.edgeLast {
  right: 10px !important;
}
.lempty {
  padding: 8px 4px;
  font-size: var(--fs-sm);
} /* 灰字来自 .empty-row（components.css） */
</style>
