# 规格 · CloseBook.515 · 工具浮窗化 + 全部工具面板 UI/排版/内容重构

> 清单号 CloseBook.515，轮次 Beta.515，型号 deepseek-v4.1-flash。
> 用户原话（2026-12-15）：「把工具打开页面改为浮窗式显示，且认真重构所有工具的UI与排版、内容，使用程序已有样式。mcp工具、网站导出工具还有哪些功能需要补完？」

## 0. 路线判定（UI/UX Router）

- **分支**：`product`（交互工具页，不是品牌/平面）。
- **模式**：Devtool / AI workspace（桌面工具工作台；用户高频停留、需要边看配置边对照状态）。
- **主视觉谱系**：**沿用 ChillDoc 现有设计系统**（`docs/design-system/local-first/MASTER.md`：克制的企业工具、细边框、浅层级、毛玻璃浮窗、主题 token 唯一）。
  不引入新风格、不新增颜色/字体、不做营销式大图。**唯一辅助参照**是浮窗外壳既有的玻璃材质（`--glass-fill-float` / `--glass-blur-float`），不复制任何外部产品皮肤。
- **核心目标**：点击工具卡 → 以非模态浮窗打开对应工具；工具面板变成「浮窗内可读、可扫、可操作」的紧凑设置面，不再是一张把页面顶掉的详情页。

## 1. 概念联网对齐（concept-web-align）

| 概念 | 权威定义（联网核对） | 本次落点 |
| --- | --- | --- |
| **Floating panel / 悬浮面板** | 浮在页面上方的小窗，非模态（背后页面照常可用）；标题栏可拖动、右下角可缩放、可收起到标题栏；会被父容器/视口边界钳制；可关闭时 Esc 关闭（Caliper UI Floating panel；Apple HIG Panels）。 | 工具浮窗 `ToolFloat` 复用 `FloatShell`（已有拖动/收放/缩放/视口钳制/Esc 关闭）；正文区 `role="region"` + 标题。 |
| **Non-modal dialog（非模态）** | 不阻塞背景页面，用户可同时查看卡片、切换页面；与模态弹窗（强制聚焦）相反。 | 卡片列表始终可见；点击卡片切换浮窗显隐；不遮罩、不锁焦点。 |
| **Progressive disclosure / 信息层级** | 把高频状态与动作放前面，长配置收进清晰分区（NN/g）。 | MCP：状态开关行 → 连接信息 → 令牌 → 客户端配置 → 安全边界 → AI 专用码；网站导出：皮肤 → 站点信息 → 文档树/导航 → 结构 → SEO → 方案 → 提示词 → 底部导出执行区。 |

> 对齐结论：**不把浮窗做成「保留整页控件再套个框」的变体**，而是保留工具页卡片作为入口，工具本身以独立浮窗承载；浮窗复用程序唯一外壳，交互语义与运行日志浮窗 / MCP 连接器一致。

## 2. 现状与问题（重构前）

| 问题 | 证据 | 影响 |
| --- | --- | --- |
| 点击工具卡 → 主窗内换页（`goto('tools',{detail:id})`），信息架构上「工具」变成了「子页面」 | `ToolsPage.vue`（Beta.470 契约） | 与用户预期（浮窗）不符；离开工具页即离开工具 |
| 三个面板各自是从设置页搬来的 `.card.sec` 页面卡片：标题重复、区块无层级、按钮堆叠 | `ApiSection.vue` / `AiCodeSection.vue` / `SiteExportPanel.vue` | 放进浮窗会「卡片套卡片」；长表单在有限高度里难扫读 |
| 网站导出用自造 `.se-input` / `.se-grid` / `.se-plan` 等局部样式，与全局 `.input` / `.field-inline` 不一致 | `SiteExportPanel.vue` | 页面风格分叉、维护两份样式 |
| MCP 连接信息展示只读 `peer.program` / `peer.model`，未消费 Beta.513/514 新增的 `peer.tool` / `peer.declared` | `ApiSection.vue` | 功能联动断链：面板里仍显示 bridge 名/旧模型 |
| 文案滞后：`apiDesc` 仍说只读；`apiLimitBody` 提已删除的「全权调试模式」；`apiConfigTip` 写死 WorkBuddy；`fullIdentityTip` 与实际显示不符 | `settings.zh-CN.js` | 用户按旧口径理解权限/身份 |
| 工具浮窗正文若直接套 `FloatShell`，`.fl-body` 等宽字体会让中文表单难读；且原外壳用 `v-if` 关闭即卸载插槽，面板会随之卸载 → 卡片状态/刷新断链 | `FloatShell.vue` | 需要外壳变体与常驻能力 |

## 3. 设计契约（可执行）

### 3.1 浮窗层

- **唯一外壳**：所有工具浮窗经 `ToolFloat.vue` 包裹 `FloatShell.vue`，不重写 `.float-log` 皮肤。
- **外壳增强（`FloatShell.vue`）**：
  - `v-if="visible"` → `v-show="visible"`：关闭时 DOM/插槽常驻，工具面板不卸载；打开时 `watch(visible)` 复位折叠态、位置回默认停靠、尺寸按视口钳制（承接 Beta.505 / Beta.512 语义）。
  - 新 props：`defaultWidth` / `defaultHeight`（默认仍 440×300，日志浮窗不变）、`bodyClass`（工具传 `tool-ui`）。
  - `.fl-body.tool-ui`：`padding: 14px 16px; font-family: var(--font-ui); font-size: var(--fs-sm); line-height: 1.6;`。
  - `Escape` 关闭仅当 `visible && closable`（MCP 工作浮窗 `closable=false` 不受影响）。
- **浮窗尺寸**：MCP 520×620；网站导出 584×680；右下停靠 24px；两扇同开时后来者停靠在另一扇左侧（宽度 + 24px 间距），避免完全重叠。
- **打开态**：`src/composables/useToolFloats.js` 的 `reactive({ mcp:false, site:false })` 为单一来源；卡片 `aria-expanded` / `aria-controls` 与 `ToolFloat :visible` 同读一份；卡片打开态 = 强调描边 + 「浮窗已打开」文字双通道。

### 3.2 卡片入口（`ToolsPage.vue`）

- 布局：`page-head` + `tool-grid`（两卡）+ 两扇 `ToolFloat`（常驻挂载在页面内）。
- 卡片结构：语义图标块（44×44）+ 主文（标题+状态徽标 / 描述 / 底行「打开浮窗 ›」或「浮窗已打开」）；hover 位移 + 描边，`prefers-reduced-motion` 关闭。
- 状态徽标仍从面板 `expose().status` 单一来源读取（面板常驻）；全局刷新广播仍遍历 `panels` 调用 `load()`。

### 3.3 面板共享样式（`components.css`，全部走主题 token）

`.tool-panel`（纵向 18px 间距）/ `.tool-sec`（分区，相邻自动分隔线）/ `.tool-head` / `.tool-desc` / `.tool-row`（左文右开关卡片行）/ `.tool-row-main` / `.tool-row-title` / `.tool-row-sub` / `.tool-badges` / `.tool-actions` / `.tool-tip` / `.tool-code`（等宽、限高 220px 滚动、整段可选）。

### 3.4 各面板信息层级

- **MCP（ApiSection + AiCodeSection）**
  1. `tool-row`：启用本地接口（标题+状态徽标 `role=status aria-live` + 说明，右滑动开关 `role=switch aria-checked`）。
  2. 只读 AI 身份说明（仅 AI 测试账户登录时显示）。
  3. `kv[role=list]`：服务地址 / 访问范围 / 当前接入 / 接入模型（`v-if` 有接入方时）；**展示与工作浮窗同源**：`tool || program`，模型只在 `declared && model` 时显示，否则「未声明」。
  4. 令牌：`TokenField`（全局唯一「值+复制+重置」控件）。
  5. 客户端配置：`Dropdown` + 复制按钮（`field-inline` 等高）；GUI 客户端走 `kv` 逐项值；文件型客户端显示路径 + `pre.tool-code`。
  6. `warn-box--warn`：接口不能做什么（安全边界常驻）。
  7. AI 操作码（`tool-sec` 分隔）：标题、说明、状态徽标、风险确认 `warn-box`（4 条风险 + 勾选）、设置/撤销动作、开关 `tool-row`、提示、可粘贴给 AI 的说明（`ai-prompt` 局部样式保留）。
- **网站导出（SiteExportPanel）**
  - 顶部：`code-block` 图标 + 「导出设置」+ 描述。
  - 分区（`.section-title` 自带分隔线）：皮肤（开关 + 主题下拉）→ 站点信息（两列 `input`）→ 文档树（`DocTree`，surface-2 容器限高 240）→ 导航模式 → 站点结构（复选 + 每页篇数）→ SEO 与统计（favicon/domain/analytics/customHead）→ 标准说明 → 方案（输入+保存，方案项：名称 + 载入 + 删除图标钮）→ 交接提示词（生成用 `message` 图标 / 复制 / 保存，只读 textarea）→ 底部 `se-runbar` 执行区（选择目录 + 导出主按钮 + 输出目录）。
  - 输入框统一 `.input`，删除自写 `.se-input` 皮肤；保留所有既有 id/绑定与 `DocTree` 接线。

### 3.5 文案修正（内容重构）

| key | 修正前问题 | 修正后口径 |
| --- | --- | --- |
| `settings.apiDesc` | 说「只读访问」 | 默认只读；设置 AI 专用操作码并开启后按规则写入 |
| `settings.apiConfigTip` | 写死「WorkBuddy 的 mcp.json」 | 随所选客户端（配置文件或逐项填写） |
| `settings.apiLimitBody` | 提已删除的「全权调试模式」 | 改为「AI 测试账户身份也不豁免」 |
| `settings.fullIdentityTip` | 说「显示程序名/模型名/版本」与实际界面不符 | 说明当前以 AI 测试账户（全权）运行，写入按该身份署名并审计，后附身份 ID |
| `tools.pageDesc` | 未说明浮窗交互 | 加「点击卡片以浮窗打开」 |

新增 4 键（12 语全补齐，繁体由 `toTw` 机械转写）：`tools.floatOpen` / `tools.floatOpened` / `tools.floatHint` / `tools.siteConfigTitle`。

## 4. 不变量

1. 工具浮窗只经 `ToolFloat → FloatShell`，不出现第二份 `.float-log` 皮肤定义。
2. 关闭浮窗不卸载面板（`FloatShell` 根节点 `v-show`），卡片状态与全局刷新不依赖「浮窗开着」。
3. 工具卡片点击不再产生 `store.params.detail` / `goto('tools')` 路由；卡片列表常驻。
4. 面板显示状态与 `expose().status` 同源；`ApiSection` 接入方显示与 `mcpPeer.snapshot()`（tool/declared）同源。
5. 主题 token 唯一：改动文件中无硬编码 hex 颜色。
6. 旧轮次台账锚点全部保留可定位（移除的模板锚点以等价新锚点替换并在验收清单列明）。

## 5. 改动文件

| 文件 | 类型 | 说明 |
| --- | --- | --- |
| `src/composables/useToolFloats.js` | 新建 | 浮窗打开态单一来源（open/close/toggle） |
| `src/components/tools/ToolFloat.vue` | 新建 | 工具浮窗外壳（复用 FloatShell，标题/状态/正文/尾注） |
| `src/components/FloatShell.vue` | 改 | v-show 常驻；打开复位；defaultWidth/Height、bodyClass；Esc 关闭；`.fl-body.tool-ui` |
| `src/pages/ToolsPage.vue` | 改 | 卡片常驻 + 点击切换浮窗 + 两扇 ToolFloat；移除 detail 路由/详情 section |
| `src/components/settings/ApiSection.vue` | 改 | 浮窗面板重排；peer 展示同源；共享样式；过时文案联动 |
| `src/components/settings/AiCodeSection.vue` | 改 | 浮窗面板重排；warn-box/tool-row 复用 |
| `src/components/tools/SiteExportPanel.vue` | 改 | 分组重构、.input/.tool-* 复用、方案项/底栏、图标语义修正 |
| `src/components/tools/DocTree.vue` | 改 | 容器改 surface-2 + 限高 240 |
| `src/styles/components.css` | 改 | 追加 `.tool-*` 共享面板样式 |
| `src/i18n/parts/tools.*.js`（12 语） | 改 | 新增 4 键 + pageDesc 更新；繁体同步 |
| `src/i18n/parts/settings.zh-CN.js` / `settings.en.js` / `settings.zh-TW.js` | 改 | 过时文案修正（TW 由同步脚本机械转写） |
| `electron/verify/beta515-tools-float-ui.test.mjs` | 新建 | 本轮契约 |
| `electron/verify/beta448/463/470/475-*.test.mjs` | 改 | 因用户新需求（浮窗替代换页）过时的断言按新行为重写，已在原文件标注 Beta.515 |
| `electron/verify/attribution-ledger.mjs` | 改 | `ROUND_MODEL[515]` + `R515`（14 锚点）；R470 原 `v-if="!detailId"` 锚点改为等价 `tool-grid` 锚点 |
| `scripts/run-tests.mjs` | 改 | 注册 beta515 契约 |
| `docs/功能缺口-CloseBook.515-MCP与网站导出.md` | 新建 | 用户第二问：两地待补功能清单 |
| `docs/规格-CloseBook.515-工具浮窗化与UI重构.md` / `验收清单-CloseBook.515-工具浮窗化与UI重构.md` | 新建 | 本规格与验收 |

## 6. 验收

见 `验收清单-CloseBook.515-工具浮窗化与UI重构.md`。

## 改动追溯

Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 工具浮窗化 + 三面板 UI/排版/内容重构：按 Floating panel / Non-modal 概念与现有设计系统（主题 token + FloatShell 唯一外壳）落地。
