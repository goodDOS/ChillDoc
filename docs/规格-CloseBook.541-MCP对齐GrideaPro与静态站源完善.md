# 规格 · CloseBook.541 · MCP 对齐 Gridea Pro · 静态站源完善

> 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 新建规格：按用户「就按你的方案全部执行」落地
> Beta.540 之后提出的优先级 1–5：MCP Resources/Prompts + 工具描述使用时机 + 未开启能力不上 tools/list +
> 静态站源差异预览/校验和/动态字段 + Gridea Pro 映射补全 + 删除确认可读回执统一。
>
> 概念对齐（concept-web-align）：对照 Gridea Pro 官方文档 https://gridea.pro/docs/ 与仓库
> https://github.com/Gridea-Pro/gridea-pro（README：42 个 MCP 工具 / 5 个内置工作流提示词 / 3 个 Resources 的设计理念；
> 文章「Gridea Pro MCP 的设计理念与技术取舍」）；静态站源定位保持 Beta.538 决策「专业事给专业软件干」——
> ChillDoc 只做内容源，不做整站渲染/主题/发布。

## 1. MCP 协议能力（向 Gridea Pro 看齐的协作协议层）

| 项 | 实现 | 说明 |
|---|---|---|
| 能力声明 | `initialize.capabilities` 增 `resources: {}`、`prompts: {}` | 保留 `tools: { listChanged: false }` |
| Resources（3） | `chilldoc://site/info`（库概况）、`chilldoc://taxonomy`（分区/分类/标签/字段体系）、`chilldoc://recent`（最近更新的文档） | `resources/list` + `resources/read`；读前走 `precondition()`（锁定/未登录拒），未知 URI → `-32002` |
| Prompts（5） | `write_post`（写作助手）、`notes_to_post`（便签整理成文档）、`review_post`（内容审查）、`library_health`（库健康检查）、`translate_post`（文章翻译） | `prompts/list` + `prompts/get`（参数代入返回 guidance 文本）；未知名称 → `-32602` |
| 工具可见性过滤 | `tools.js` 新增 `visibleTools()`：写总开关 `api.allowAiCode` 未开且非全权调试时，`tools/list` 只返回只读工具（12 个），写工具不出现 | `tools/call` 仍走原闸门（纵深防御：即使知道名字也拒绝） |
| 工具描述使用时机 | `sys.mcpDesc*` 关键只读/写工具补「何时用 / 先用哪个工具」 | 12 语同步；繁体由 `gen-zhtw.mjs --write` 机械转写 |

## 2. 静态站源（可验证 + 可编辑 + Gridea 映射）

| 项 | 实现 | 说明 |
|---|---|---|
| manifest 校验和 | `buildSourceExport` 在 `site-manifest.json` 新增 `checksums: { <path>: { sha256, size } }` | 覆盖除 manifest 自身外全部文件；`files` 仍为字符串数组（不回退旧契约） |
| 差异预览 | `site-export-fs.js` 新增 `diffExport(outDir, files)`；`cleanStale` 与 diff 共用同一份「可清理候选」扫描（不重复实现） | 返回 `{ added:[], changed:[], unchanged, removed:[] }`（各列表上限 200 条） |
| 导出前差异 IPC + UI | 新增 `siteExport:previewDiff`（ipc + preload + `A.siteExportPreviewDiff`）；`SiteSourcePanel` 预览头部显示「新增/修改/不变/清理」摘要（选了输出目录才显示，配置变化随预览防抖刷新） | 12 语新键 |
| 动态自定义字段 | `buildAdminConfig(ctx)` 读 `ctx.fieldDefs`（`ipc/site-export.js` 的 `buildFromPayload` 从 `db.listFieldDefs()` 取），在 `admin/config.yml` 为 `fields` 对象追加 `widget: object` 子字段（text/url→string、textarea→text、number→number、date→datetime、select→select+options） | 无字段定义时不输出该 widget（内容不变） |
| Gridea Pro 映射 | 自定义字段 `cover` → frontmatter `feature`；`top` 为真（1/true/yes/是）→ `isTop: true`；`grideaMenus`（方案里的附加菜单，每行 `名称\|链接`）追加到 `config/menus.json` | 字段约定写进提示词；分类描述仍留空（ChillDoc 无分类描述源，不编造） |

## 3. 删除确认可读回执统一

- `tools-write.js` 的 `consumeConfirm` 返回 `{ ticket, via, title }`（`via: 'ask' | 'token'`，`title` 来自 `entityLabel.describe`）。
- 9 个删除/恢复类工具（delete_post / purge_post / restore_version / delete_region / delete_category / delete_tag / delete_field / delete_note / delete_reminder）成功返回体统一附带 `confirmed: { via, title }`，AI 可据此转述「已由用户确认删除《标题》」。
- 工具描述（`sys.mcpConfirmSuffix`，12 语 + 繁体重算）同步写明：成功时返回体附带 `confirmed: { via: 'ask' | 'token', title }`，并说明「被拒或超时则不执行、不要重试」——此前只写了「需人确认」，AI 收到回执也不知怎么用（写而不用）。
- 同时清理两条零引用的死键：`sys.mcpConfirmPending`、`tools.mcpConfirmDenied`（全仓含契约/文档零引用，避免后续误以为还在用）。

## 4. 验证点（新契约 `beta541-mcp-extras-and-site-source.test.mjs`）

1. 文档与 12 语新键存在、繁体 = 简体转写。
2. MCP 协议声明与分发存在；`resources/list` / `prompts/list` / `prompts/get` 可运行返回；`resources/read` 未登录态拒绝；未知资源 -32002。
3. `visibleTools()` 在写开关未开时只返回只读工具（数量 = `READ_ONLY.size`）；静态断言 `tools/list` 使用 `visibleTools()`。
4. 工具描述含使用时机词（`先`/`from list_regions` 等）。
5. manifest `checksums` 覆盖每个非 manifest 文件且 sha256 与实测一致。
6. `admin/config.yml` 动态声明自定义字段（object widget + 类型映射 + select options）；未传 `fieldDefs` 不输出。
7. Gridea：`cover` → `feature`、`top` → `isTop: true`、附加菜单追加；默认三项不变。
8. `diffExport` 在临时目录验证 added/changed/unchanged/removed。
9. IPC / preload / 面板接线存在。
10. 9 个删除类返回带 `confirmed`；`consumeConfirm` 返回 title/via。
11. 台账（ROUND_MODEL[541] / R541）与 run-tests 注册；规格 / 验收清单存在。

## 5. 影响面与回退

- 受影响历史契约：`mcp-api.test.mjs`（`tools/list` 默认只读 12 个，写开关开启后 34 个——按新口径更新）；`beta538` / `beta539` 仍应通过（manifest 只加字段、config.yml 追加段、Gridea 默认无 cover/top 时输出与旧一致）。
- 回退：各功能互相独立；`visibleTools()` 是单点过滤，去掉即可恢复全量列表；`checksums` / `diffExport` 为新增字段与方法，不影响旧消费。
