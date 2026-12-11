<template>
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 新增 PhaseIcon：闹钟 + 独立徽章两枚图标，状态装饰不再画进闹钟画布 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.425 · 徽章放大 + 描边环 + 双编码（该形态已被后续轮次取代，标注仅作历史追溯） -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.428 · 改为「闹钟 + 旁边并排的状态图标」：不再覆盖，闹钟保持库原形满幅 -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 收敛为单枚闹钟：删掉并排的第二枚 mark-clock，三态只靠颜色区分（该方案已被 439 取代：用户要求形状也要区分） -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 四态同源自绘：灰空心(未设置) / 空心(未到) / 实心强调色+感叹号+快速跳动(准备到) / 红空心+大叉(过期)；形状数据在 phase-alarm-shapes.js -->
  <!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.443 · 新增 paper 纸底模式：固定浅色纸底（便签卡）上四态色改继承父容器 currentColor，避免主题 token 在深色主题变浅白、叠浅纸看不见 -->
  <span class="phase-ico" :class="['phase-' + state, { 'phase-paper': paper }]" :style="box" aria-hidden="true">
    <svg class="phase-svg" :width="px" :height="px" viewBox="0 0 24 24" fill="none" focusable="false">
      <!-- 闹钟骨架：表盘 + 两条铃铛腿 + 两只脚（Lucide alarm-clock 原值） -->
      <g class="pa-body">
        <circle :cx="FACE.cx" :cy="FACE.cy" :r="FACE.r" />
        <path v-for="d in LEGS" :key="d" :d="d" />
      </g>
      <!-- 表盘中心符号：指针 / 感叹号 / 大叉，由相位决定 -->
      <g class="pa-mark">
        <path v-for="d in mark" :key="d" :d="d" />
      </g>
    </svg>
  </span>
</template>

<script setup>
/**
 * 已设提醒的闹钟图标（含未设置态）：四态同源。
 *
 * ★ 436 → 439：为什么从「只靠颜色」改成「形状也编码」
 *   436 把并排的第二枚图标删掉，是因为 13~18px 的位里塞不下两枚圆形图标。
 *   但用户 2026-12-02 明确要求按形状区分：
 *     「灰=未设置、空心=未到、实心强调色指针改为感叹号+快速跳动=准备到、
 *       红空心，指针改为大叉叉=过期」
 *   这与 436 不冲突：436 反对的是「在闹钟旁边再挤一枚图标」，
 *   439 是「同一枚闹钟里换中心符号」—— 图形仍然只有一枚，不会撞。
 *
 * ★ 四态编码（形状 × 颜色 × 动效，任一维度都能独立区分）
 *   none    空心 + 指针   --text-3  无动效   （未设置：最弱，灰）
 *   future  空心 + 指针   --text    无动效   （未到：普通色，空心）
 *   soon    实心 + 感叹号  --accent  快速跳动 （准备到：最抢眼）
 *   overdue 空心 + 大叉   --danger  无动效   （过期：红色 + 叉）
 *
 *   「灰」只给未设置 —— 未到用正文色，否则两者混成同一档（用户报过「分不清」那类问题）。
 *
 * ★ 实心态的感叹号为什么用 --surface
 *   表盘被强调色填满后，符号必须是「挖空」才看得见。--surface 就是卡片底色，
 *   视觉上等于镂空；比写死白色更适应深浅主题。
 *
 * ★ 整组 aria-hidden：状态在各页面都有文字标签，这里再读一遍是噪音。
 */
import { computed } from 'vue';
import { ALARM_FACE as FACE, ALARM_LEGS as LEGS, ALARM_MARKS, MARK_OF_PHASE } from './phase-alarm-shapes';

const props = defineProps({
  /** 'none' | 'overdue' | 'soon' | 'future'；空串/未知一律按 none（灰空心）处理 */
  phase: { type: String, default: 'none' },
  /** 图标边长（px） */
  size: { type: [Number, String], default: 16 },
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.443 · paper 纸底模式：true 时四态色继承父容器 currentColor、实心盘反白改用 --paper；供固定浅底（便签卡）使用 */
  paper: { type: Boolean, default: false }
});

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · state 归一化：空串与未知相位落到 none，避免出现 .phase-（无配色）的裸图标 */
const state = computed(() => (MARK_OF_PHASE[props.phase] ? props.phase : 'none'));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.428 · 单枚图标边长派生式（并排期两枚同尺寸，形态已被 436 取代，标注仅作历史追溯） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 只保留闹钟尺寸派生式，删除 mark / markSize / PHASE_ICON 依赖 */
const px = computed(() =>
  typeof props.size === 'number' || /^\d+(\.\d+)?$/.test(String(props.size)) ? parseFloat(props.size) : 16
);
const box = computed(() => ({ height: `${px.value}px` }));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 中心符号由相位查表得到（pointer / excl / cross），组件内不再写死指针路径 */
const mark = computed(() => ALARM_MARKS[MARK_OF_PHASE[state.value]] || ALARM_MARKS.pointer);
</script>

<style scoped>
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.425 · 徽章放大 + --surface 描边环 + 配色双编码（形态已被后续轮次取代，标注仅作历史追溯） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.428 · 容器改横向 flex 并排（并排形态已被 436 取代，标注仅作历史追溯） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 容器保留 inline-flex（行内切换不跳位），删除 gap 与两枚图标定位 */
.phase-ico {
  display: inline-flex;
  align-items: center;
  flex: none;
  vertical-align: -3px;
  line-height: 0;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · SVG 自绘（取代 <Icon name="alarm">）；overflow:visible 让跳动时不被自身视口裁切 */
.phase-svg {
  display: block;
  overflow: visible;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 骨架与符号统一描边规格（2px，与 Icon.vue 的 Lucide 线条一致；线头圆角） */
.pa-body circle,
.pa-body path,
.pa-mark path {
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 四态唯一配色处；「灰」只给未设置，未到用正文色，否则两态混成同一档 */
.phase-ico.phase-none .phase-svg {
  color: var(--text-3);
}
.phase-ico.phase-future .phase-svg {
  color: var(--text);
}
.phase-ico.phase-soon .phase-svg {
  color: var(--accent);
}
.phase-ico.phase-overdue .phase-svg {
  color: var(--danger);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.443 · paper 纸底模式：四态色不再用主题 token，改继承父容器 currentColor。
 * 由来：便签卡是固定浅色纸底、不随主题翻转（见 NotesBoard .note-card 注释），
 * 深色主题下 var(--text)=浅白会叠在浅纸上成「浅底浅字」；父按钮已有四态固定墨色，继承即可。
 * 选择器 specificity 高于上面的 .phase-ico.phase-xxx .phase-svg（多一个 .phase-paper），故能覆盖。 */
.phase-ico.phase-paper .phase-svg {
  color: inherit;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.443 · paper 模式实心盘反白感叹号用便签纸底色（--paper），
 * 不用主题 --surface；否则深色主题下 --surface=深底，反白成「琥珀盘上的深色点」。 */
.phase-ico.phase-paper.phase-soon .pa-mark path {
  stroke: var(--paper, var(--surface));
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 准备到＝实心表盘（强调色填满）+ 反白感叹号（--surface 等效镂空） */
.phase-ico.phase-soon .pa-body circle {
  fill: currentColor;
}
.phase-ico.phase-soon .pa-mark path {
  stroke: var(--surface);
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 2.4→2.8：14px 下反白感叹号只有 1.4px 宽，实测偏糊；加粗后仍不糊住表盘 */
  stroke-width: 2.8;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 准备到＝快速跳动（0.5s 一轮，全站同源；不再由 ScheduleCard 各写一条 ax-shake） */
.phase-ico.phase-soon .phase-svg {
  animation: ax-hop 0.5s cubic-bezier(0.3, 0.7, 0.4, 1) infinite;
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 减少动效下停跳（只关动效，不关颜色与形状） */
@media (prefers-reduced-motion: reduce) {
  .phase-ico.phase-soon .phase-svg {
    animation: none;
  }
}
</style>
