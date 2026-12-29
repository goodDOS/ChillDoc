# 规格 · CloseBook.554 · 首页状态卡轮播与拖拽排序、账户安全卡、便签日期与色选面板、全站 hover 阴影统一

> 轮次 Beta.554 ｜ 追溯模型：Tencent Hunyuan Hy（型号 hy4.1-flash）
> 流程：Superpowers（先规格 → 契约先红 → 最小实现 → 门禁）
> 概念对齐（concept-web-align）：

| 概念 | 权威定义 | 本轮落点 |
| --- | --- | --- |
| Carousel / Pagination（轮播分页） | 内容超出可视区时按页切换，需有上一页/下一页控制与「当前页」状态指示（WAI-ARIA carousel：aria-roledescription / aria-live / 当前页高亮） | 首页状态卡最多显示 2 排（3 列×2 排=6 卡）；第 7 张起进第 2 页（第 2 页只有 1 张时也只移动 1 列/1 卡）。底部左右按钮 + 页码点，当前页高亮（`aria-current`）。 |
| Drag-and-drop reorder（拖拽排序） | HTML5 DnD（dragstart/dragover/drop）或指针拖拽，用来重排列表后持久化；项目已有 `nav.layout`（CustomNavModal）先例 | 状态卡可拖拽排序，顺序持久化到 `settings.home.cardOrder`（不在 localStorage，避免 file:// 存储受限） |
| Hover elevation（悬停抬升/阴影） | 可点卡片 hover 用同一套抬升语言：border-color + 阴影 + 位移；主题变量化，wire 主题 `--shadow: none` 除外 | 新增 `--hover-shadow` 令牌：浅色主题沿用浅阴影，深色主题（cs16/dark/halflife/dusk）用更明显的高对比阴影，保证暗底下 hover 可见；`wire` 保持 none |
| 便签创建日期 | 便签是 note 实体，带 `created_at`（已有字段，NoteReader 已展示 dateOnly） | 便签卡底栏显示创建日期（dateOnly）；色选按钮从 6 个常显色点收进一个展开面板（点色板按钮弹出色板） |

## 二、任务与验收

### 1. 首页状态卡：最多两排 + 轮播 + 拖拽排序
- `StatCards.vue` 的 `.dash` 固定为 3 列 × 2 排视窗（`grid-template-columns: repeat(3,1fr)`、`grid-auto-rows`），卡片数组按顺序渲染；超出 6 张时第 7 张起为第 2 页，轮播只移动 1 列（按卡）。
- 卡片顺序可拖拽（HTML5 DnD），持久化 `home.cardOrder`（`SETTING_KEYS` 登记）。
- 底部轮播控制：上一页 / 下一页 按钮 + 页码点（当前页高亮 `aria-current="true"`），`aria-label` 走 i18n。

### 2. 添加账户安全卡片
- 新增「账户安全」卡（第 7 张，默认放最后）显示：当前账户、本机绑定状态（已开启/已关闭）、安全问答（已设/未设）、操作码（已设/未设）、最近登录时间。
- 数据源：`store.user`（macBound）+ `opcodeStatus()` + `hasSecurity()` + `stats.loginLastAt`。
- 加入 `STAT_META.security` 冲突：现 `security` 已被「安全与存储」占用 → 新卡 key `accountSec`。

### 3. 便签创建日期 + 色选浓缩为面板
- `NotesBoard.vue` 便签卡底栏加创建日期（`dateOnly(n.created_at)`，i18n 标题/aria）。
- 6 个色点收进一个「色板」按钮，点击展开小面板（复用 `ctx-menu` 皮肤）内含全部颜色，点色即换色并收起。

### 4. 统一 hover 阴影（除 wire 主题）
- 新增 `--hover-shadow`（浅色＝浅阴影；深色 cs16/dark/halflife/dusk＝高对比阴影），两份默认在 `:root`，深色主题块覆盖，`wire` 为 `none`。
- 全站可点卡片 `:hover`（`.panel:hover` / `.note-card:hover` / `.r-item:hover` / `.lift:hover`）统一消费 `--hover-shadow`（组件各自 `--shadow-lg` 走同一来源）。
- 同时给 `halflife`/`dusk` 便签亮纸底也纳入统一 hover 阴影（wire 除外）。

## 三、门禁
- 新增契约 `electron/verify/beta554-home-cards-carousel-accountsec-note-hover.test.mjs`
- `run-tests`、lint、build、归因门禁、i18n、standardize
