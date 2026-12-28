# 规格 · CloseBook.537 · 标签「未保存」状态点放大到 8px

> 清单号 `CloseBook.537` = 轮次号 `Beta.537` · 型号 Tencent Hunyuan Hy（`hy4flash-free`）· 分支 `product`
> 用户反馈：「未保存的点太小了」（附截图：标签栏上的未保存圆点）

## 一、概念对齐（先联网后立规，可核对）

| 概念 | 权威结论 | 本轮落点 |
|---|---|---|
| 状态点尺寸 | Scale Design System、Wot Design：状态圆点 8–10px | 未保存点定为 8×8px |
| One-Pixel State Signal | Interface Lineage：标签未保存点要在外围视觉可察觉、又不喧宾夺主；占据标签自身而非独立面板 | 点在标签标题右侧、静止态可见 |
| 颜色非唯一信号 | Scale Design System：圆点不可作为唯一状态信号，需配文字/标签 | 保留 `title`/`aria-label` 文字线索 |

来源：scaledesignsystem.com/components/status-indicator、interfacelineage.com/one-pixel-state-signal、Wot Design Tabs badge 规范。结论入本清单与代码注释。

## 二、根因

`dot` 图标（lucide）在 24×24 viewBox 里 `circle r=1`，TabBar 以 `size=12` 渲染 → 实际视觉直径 = (2×1 + stroke 2)/24 × 12 ≈ **2px**，远低于 8px 标准。tabs.css 第 419 行注释早写「8px 圆点」，实现却是 2px，属历史遗留偏差。

## 三、修复方案

- 在 `.tab-state.warn` 容器用 CSS `::after` 画 **8×8px 实心圆**（`border-radius:50%`、`background:currentColor` = `--warn-text`）。
- 隐藏过小的 dot svg（`.tab-state.warn > svg { display:none }`），但**不动图标库定义、不动 TabBar 模板**（保持 beta520/523 契约稳定、图标一形一义）。
- 已保存态 `check` 图标不变。
- 溢出下拉列表 `.tabbar-list-pick .tab-state` 共用同一容器类，自动一并放大（举一反三）。
- 无障碍：`title`/`aria-label` 文字线索保留，颜色非唯一信号。

## 四、验收与证据

见 `验收清单-CloseBook.537-未保存状态点放大.md`。门禁：`beta537-unsaved-dot-size.test.mjs` + beta520/523/526 标签栏契约 + 归因门禁 + 全量 `npm test` / `npm run lint` / `npm run build`。
