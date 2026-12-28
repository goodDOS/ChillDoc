# 规格 · CloseBook.536 · 统一所有阴影，向浅阴影对齐

> 清单号 `CloseBook.536` = 轮次号 `Beta.536` · 型号 Tencent Hunyuan Hy（`hy4flash-free`）· 分支 `product`
> 用户要求：「统一所有阴影，向浅阴影对齐」

## 一、概念对齐（先联网后立规，可核对）

| 概念 | 权威结论 | 本轮落点 |
|---|---|---|
| 阴影是层级语言 | 阴影表达 z 轴高度，不是装饰；同一产品锁定单一光源方向 | 只保留表达"浮起"的投影，语义辉光/描边环不混入 |
| 浅阴影配方 | 低透明(5–15%)+小偏移+小模糊+双层叠加（key+ambient）更真实 | 统一为 `0 1px 3px rgba(16,24,40,.07), 0 1px 2px rgba(16,24,40,.04)` 双层 |
| 深底不入黑影 | 深色背景上黑影不可见，应靠表面色/边框表达层级 | 深色主题改浅阴影后近乎隐形，层级由 `--border` 承担 |
| Elevation token 化 | 组件按语义角色取 token，不写一次性 `box-shadow` | 投影一律 `var(--shadow)` / `var(--shadow-lg)` |

来源：Material Design Shadows & elevation、shadow-design / elevation 规范（github.com/Blushyes/skills、Ashutos1997/claude-design-auditor-skill）。结论入本清单与代码注释。

## 二、阴影分类与处置（三类严格区分）

| 类别 | 定义 | 处置 |
|---|---|---|
| **投影（depth）** | 表达浮起层级、四向/单向 offsets 的投影 | ✅ 统一到 `var(--shadow)` / `var(--shadow-lg)` |
| **描边环 / 焦点环 / inset** | `0 0 0 Npx`、`inset ...`，是"线"不是"影" | ⛔ 不动（焦点可见性、选中态语义） |
| **语义辉光** | danger 色 `color-mix` 发光 + 脉冲动画，表达告警注意力 | ⛔ 不动（告警语义，非层级） |

## 三、视觉系统契约

- `--shadow`（浅层级：卡片、控件）：`0 1px 3px rgba(16,24,40,0.07), 0 1px 2px rgba(16,24,40,0.04)`
- `--shadow-lg`（高层级：弹窗、浮窗、抽屉）：`0 10px 32px rgba(16,24,40,0.14)`
- 8 套彩色主题（light/dark/cs16/forest/latte/aqua/halflife/dusk）三值完全一致；wire 线框主题 `none`（刻意无影）。

## 四、改动清单

1. **主题 token（themes.css）**：dark/cs16/halflife/dusk 的单层浓黑阴影（`rgba(0,0,0,.35–.55)`）改为与浅色系一致的双层浅阴影；light/forest/latte/aqua 本就是浅阴影不变；wire 保持 `none`。
2. **硬编码投影收敛（6 处）**：
   - `BackToTop.vue` 悬浮按钮 → `var(--shadow)`
   - `FloatShell.vue` 浮窗 → `var(--shadow-lg)`
   - `components.css` 开关球 → `var(--shadow)`
   - `SharePanel.vue` 开关滑块 → `var(--shadow)`、侧滑抽屉（原方向性 `-8px 0 28px`）→ `var(--shadow-lg)`
   - `App.vue` 只读气泡 → `var(--shadow)`（保留 danger 语义辉光动画）
3. **不属投影、保留**：所有 `0 0 0 Npx` 焦点/选中环、inset 内描边、ColorPicker 手柄描边（固定色盘场景）、danger 语义辉光、`electron/services/export-text.js` 导出报告卡影（导出物独立样式）。
4. **契约/台账/文档**：`beta536-shadow-unification.test.mjs`、`ROUND_MODEL[536]`+`R536`、规格+清单。

## 五、验收与证据

见 `验收清单-CloseBook.536-阴影统一向浅对齐.md`。门禁：`beta536-shadow-unification.test.mjs` + 归因门禁 + 全量 `npm test` / `npm run lint` / `npm run build`。
