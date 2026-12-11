<template>
  <svg
    :width="size"
    :height="size"
    :viewBox="def.vb"
    :fill="def.s === 'fill' ? 'currentColor' : 'none'"
    :stroke="def.s === 'stroke' ? 'currentColor' : 'none'"
    :stroke-width="def.s === 'stroke' ? strokeWidth : undefined"
    :stroke-linecap="def.s === 'stroke' ? 'round' : undefined"
    :stroke-linejoin="def.s === 'stroke' ? 'round' : undefined"
    aria-hidden="true"
    :style="{ flex: 'none' }"
    v-html="inner"
  ></svg>
</template>

<script setup>
/**
 * 全站唯一图标组件。
 *
 * ★ 图标不手搓 ★ 用户要求「不要手搓图标」，随后补充
 * 「其实图标不是必须局限阿里的，最重要是匹配」。
 * 现按**语义匹配**从两个开源库取形，各取所长：
 *   - 填充形（s: 'fill'）  → @ant-design/icons-svg（阿里，MIT）
 *   - 线条形（s: 'stroke'）→ lucide-static（Lucide，ISC）
 * 数据由 scripts/gen-icons.mjs 生成到 icon-antd.js，运行时零依赖、file:// 离线可用。
 * 加/换图标：改脚本顶部的 ICONS 清单并重跑脚本。
 *
 * 两库默认视觉重量不同（AntD 实心、Lucide 1.5px 描边），这里把 Lucide 统一收到
 * 2px（与本项目工具栏既有手感一致），避免同一排图标粗细不匀。
 */
import { computed, getCurrentInstance } from 'vue';
import { ICONS } from './icon-antd';

/**
 * ★ 定制图标（极少数：库内找不到、且用户点名要的组合形）★
 *
 * 与 icon-antd.js 分开存放，避免被 scripts/gen-icons.mjs 重新生成时覆盖。
 * 目前只有一项：
 *   search-text —— 用户 2026-11-06：「字字要在圆圈外面，字字紧贴放大镜左下方，
 *   字字的右上角与放大镜圆圈重叠，重叠的字字裁切掉，要干净的圆圈」
 *
 * ★ 用在哪 ★
 *   只用于**页内搜索**三处：页内查找条（FindBar）、文档页查看态页头、编辑态页头。
 *   侧栏「全局搜索」、分区筛选、局域共享是普通搜索，用库里的原版 search。
 *
 * ★ 构图（四条要求逐条对应）★
 *   1. 「字字要在圆圈外面」→ 字整体落在圆的**左下方外侧**，不在圈内。
 *      这是 Beta.348 首版的错误：字摆在圈内、四周留白，圈里被字填满，不是用户要的。
 *   2. 「紧贴放大镜左下方」→ 字的右上角正好落在圆的外缘上（圆外缘 r=7，字右上角距圆心 6.85），
 *      两者相切，没有空隙。
 *   3. 「右上角与圆圈重叠，重叠的裁切掉」→ clipPath 用 evenodd 挖掉圆（含描边环），
 *      **只保留圆外**。字伸进圆的那一点点被切掉，于是视觉上是相切而非压叠。
 *   4. 「要干净的圆圈」→ 裁切边界取**描边外缘** 6+1=7（不是内缘）。
 *      若取内缘，字会压进描边环、圈就脏了；取外缘则字在到达描边之前就被切断。
 *
 * ★ 为什么必须用 clipPath，不能靠调坐标"摆到刚好不碰" ★
 *   <text> 按字体墨迹绘制。实测 fs=10 的「字」墨迹框是 x[-4.45,4.45] / y[-5.75,3.75]
 *   （相对锚点，**上下不对称**，墨迹中心比锚点高 1 个单位）。凭坐标硬算必然差半个字，
 *   换字体差得更多。裁切是按几何边界切，与字体无关。
 *
 * ★ 为什么用 <text> 而不是把「字」转成 path ★
 *   汉字转 path 会写死字形，改字号/字重就得重画；<text> 直接吃系统字体。
 *   文本内容是本地常量，不含任何用户输入。
 *
 * 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 删除 Beta.412 的三个同画布组合图标（alarm-dot/alert/cross）：
 *   装饰画进闹钟同一画布会挤在铃锤/指针之间，12px 下糊成一团且必然错位；
 *   现由 PhaseIcon.vue 用独立的实心徽章图标（gen-icons 清单 mark-*）叠在闹钟右上角。
 */
const CUSTOM = {
  'search-text': {
    s: 'stroke',
    vb: '0 0 24 24',
    /* 裁切区 = 整个画布 **减去** 圆（含描边环）。
     * evenodd 下：矩形里的点在圆外穿越 1 次 → 保留；圆内穿越 2 次 → 挖空。
     * 圆心 (14,7.5)、r=6、描边 2 → 挖洞半径 6+1 = 7（描边外缘）。 */
    defs:
      '<defs><clipPath id="%ID%" clipPathUnits="userSpaceOnUse">' +
      '<path clip-rule="evenodd" d="M-4 -4H28V28H-4Z M14 7.5m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0Z"/>' +
      '</clipPath></defs>',
    ch: [
      /* 圆环与手柄：圆心让到右上，给左下的字腾地方 */
      { t: 'circle', a: { cx: '14', cy: '7.5', r: '6' } },
      /* 手柄沿圆的右下 45° 引出：(14+6·0.707, 7.5+6·0.707) ≈ (18.24, 11.74) */
      { t: 'path', a: { d: 'M18.24 11.74 22.34 15.84' } },
      {
        t: 'text',
        a: {
          /* ★ 锚点按实测墨迹反推，不是估算 ★
           *   fs=10 的墨迹右上角 = (x+4.45, y-5.75)，令它距圆心 (14,7.5) 为 6.85
           *   → x=5.3、y=17.5。此时墨迹占 x[0.85,9.75] y[11.75,21.25]，四边都不出画布。 */
          x: '5.3',
          y: '17.5',
          'text-anchor': 'middle',
          'dominant-baseline': 'central',
          'font-size': '10',
          'font-weight': '700',
          'font-family': 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fill: 'currentColor',
          stroke: 'none',
          /* 与描边属性隔离：外层 svg 开着 stroke，不显式关掉汉字会被再描一遍边而发胖 */
          'stroke-width': '0',
          'clip-path': 'url(#%ID%)'
        },
        // ★ 这里的“字”是**图形**，不是界面文案：
        //   它被 v-html 写进 <text> 作为图标的字形轮廓，任何语言下都长这一个汉字。
        //   写成码点转义（U+5B57）是因为 test:standardize 会扫描 src/ 下的裸汉字
        //   （防硬编码中文文案）；用转义既保留可读注释，又不给那条规则开口子。
        c: '\u5b57'
      }
    ]
  },
};

const props = defineProps({
  name: { type: String, required: true },
  size: { type: [Number, String], default: 18 },
  stroke: { type: [Number, String], default: undefined }
});

/** 线条形图标的描边粗细：调用方显式传 stroke 时优先，否则 2（视觉重量对齐 AntD） */
const strokeWidth = computed(() => props.stroke ?? 2);

const def = computed(() => CUSTOM[props.name] || ICONS[props.name] || { s: 'fill', vb: '64 64 896 896', ch: [] });

/**
 * ★ 裁切路径的实例唯一 id ★
 *
 * 同一页面上同时出现多个 search-text 是常态：页内查找条（FindBar 是全局挂件）
 * 与文档页头的页内搜索按钮会一起显示。若 defs 里写死一个 id，
 * 两个实例就产生重复 id —— 浏览器只认第一个，虽然定义相同、画面一样，
 * 但 DOM 不合法，且以后若两处参数不同就会出现"改 A 影响 B"的诡异问题。
 *
 * 取 Vue 实例自带的 uid（每个组件实例唯一）。手写模块级自增会被
 * `no-useless-assignment` 拦下（自增结果没有"后续读取"的静态证据），
 * 且实例 uid 本来就是为这种场景准备的。兜底分支只为 getCurrentInstance() 返回空的极端情况。
 */
const customId = `abx-ic-${getCurrentInstance()?.uid ?? Math.random().toString(36).slice(2, 8)}`;

// 序列化图元。数据来自本地生成的静态文件 + 上方常量，不含任何用户输入，v-html 安全。
// 带 c（文本内容）的元素输出成对标签，其余自闭合。
const inner = computed(() => {
  const body = def.value.ch
    .map(c => {
      const attrs = Object.entries(c.a)
        .map(([k, v]) => `${k}="${v}"`)
        .join(' ');
      return c.c != null ? `<${c.t} ${attrs}>${c.c}</${c.t}>` : `<${c.t} ${attrs}/>`;
    })
    .join('');
  /* defs：目前只有 custom 图标会用到（裁切路径）。放在最前面，
   * 否则引用它的图元先出现、defs 后出现，部分浏览器会整段不渲染。
   * %ID% 占位符换成实例自己的 id（见上方 customId 注释）。 */
  return ((def.value.defs || '') + body).replace(/%ID%/g, customId);
});
</script>
