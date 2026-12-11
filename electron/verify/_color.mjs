/**
 * WCAG 对比度计算 · verify 共享工具（单一来源）
 *
 * 【为什么抽出来】
 *   原先 4 个契约各自抄了一份 lum/cr（beta360 / beta361 / beta363 / beta366），
 *   且口径不一：前三份按 hex 字符串算，beta366 按 rgb 数组算。
 *   同一件事写四遍，改一处忘三处，正是 no-duplicate-code 规矩要拦的形态。
 *   新契约一律从这里取；既有文件暂未改动，避免一次动四个已绿的测试（见文件尾注）。
 *
 * 【口径】
 *   · 输入统一为 [r, g, b]（0–255 整数/浮点皆可）。
 *   · 相对亮度按 WCAG 2.x 定义：先 sRGB 反伽马，再 0.2126R + 0.7152G + 0.0722B。
 *   · 对比度 = (L亮 + 0.05) / (L暗 + 0.05)。
 */

/** '#rrggbb' → [r, g, b] */
export function hexToRgb(hex) {
  const h = String(hex || '').trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(h)) return null;
  return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
}

/** 从一段 CSS 里取 hex 型变量，如 --surface: #ffffff → '#ffffff' */
export function cssHex(css, key) {
  const m = new RegExp(`--${key}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  return m ? m[1] : null;
}

/** 从一段 CSS 里取 rgba 型变量，如 --accent-weak: rgba(1,2,3,0.18) → [1,2,3,0.18] */
export function cssRgba(css, key) {
  const m = new RegExp(`--${key}:\\s*rgba?\\(([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+)\\)`).exec(css);
  return m ? m.slice(1).map(Number) : null;
}

/**
 * 半透明前景按不透明度合成到背景上。
 * rgba 型 --accent-weak（cs16 就是 rgba(152,134,50,0.18)）必须先合成才能算对比度，
 * 直接当 hex 解析会得到 null 再抛错 —— beta366 第一版踩过这个坑。
 */
export function composite(fgRgb, alpha, bgRgb) {
  return fgRgb.map((c, i) => c * alpha + bgRgb[i] * (1 - alpha));
}

/** WCAG 相对亮度 */
export function luminance(rgb) {
  const f = c => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = rgb.map(f);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 对比度：两个 [r,g,b] → 比值（≥1，1 表示完全相同） */
export function contrast(a, b) {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/**
 * CIE76 ΔE：两个 [r,g,b] 的感知色差（Beta.368 新增，单一来源）。
 *
 * 【为什么必须有它】WCAG 亮度对比度只衡量「明暗」，衡量不了「色相/饱和度」。
 *   实心黄底 #ffe58f 叠在白卡 #ffffff 上，亮度对比只有 1.25（按对比度看近乎隐形），
 *   但 ΔE 高达 46 —— 业内搜索高亮之所以一眼可见，靠的正是这块色差，不是明暗差。
 *   Beta.367 漏验「高亮块 vs 卡片底」时只用了亮度口径，才会把弱底判成「可接受」。
 *   故高亮块可见性一律改用 ΔE 兜底，亮度对比只作「不是完全相同」的辅助底线。
 *
 * 【口径】sRGB → 线性 RGB → XYZ(D65) → CIE L*a*b* → 欧氏距离。
 *   ΔE ≈ 2–3 为可察觉，> 5 为明显不同色；本项目取 ≥ 5 作可见性底线。
 */
const _lin = c => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
function _xyz([r, g, b]) {
  const R = _lin(r), G = _lin(g), B = _lin(b);
  return [
    R * 0.4124564 + G * 0.3575761 + B * 0.1804375,
    R * 0.2126729 + G * 0.7151522 + B * 0.0721750,
    R * 0.0193339 + G * 0.1191920 + B * 0.9503041
  ];
}
function _lab([X, Y, Z]) {
  const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(X / 0.95047), fy = f(Y), fz = f(Z / 1.08883);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
export function deltaE(rgbA, rgbB) {
  const [L1, a1, b1] = _lab(_xyz(rgbA));
  const [L2, a2, b2] = _lab(_xyz(rgbB));
  return Math.hypot(L1 - L2, a1 - a2, b1 - b2);
}

/**
 * 按主题名切出 themes.css 里的独立变量块。
 *
 * ★ 不能直接 indexOf(`[data-theme='x']`)：halflife / dusk 先以
 *   `[data-theme='halflife'] .note-card,` 这种组合选择器出现在前文，
 *   直接取首次命中会切到一个不含变量的 .note-card 块（beta366 踩过）。
 *   这里只认「独立块头」——`[data-theme='x'] {`，后紧跟左花括号。
 */
export function themeBlock(css, name) {
  const head = new RegExp(`\\[data-theme='${name}'\\]\\s*\\{`);
  const m = head.exec(css);
  if (!m) return '';
  const start = m.index;
  const j = css.indexOf('[data-theme=', start + m[0].length);
  return css.slice(start, j > 0 ? j : css.length);
}

/* 后续可选收敛：beta360 / beta361 / beta363 的 hex 版 lum/cr 可改为
 *   import { hexToRgb, contrast } from './_color.mjs'
 * 一次只动一个文件、每改一个跑一次全量，避免同时改四个已绿的契约造成难以归因的回归。 */
