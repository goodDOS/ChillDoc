# 规格 · CloseBook.507 · 书写设置白名单 + 列表工具返回形态

> 轮次 Beta.507，型号 deepseek-v4.1-flash。用户贴出 AI 客户端（MCP）实测报告：
> ① 运行日志 `[ERROR] IPC settings:set 失败 (0ms): settings.errUnsupportedSetting`
> ② `[新发现] list_fields 返回空，但字段实际存在`（get_stats 报 fields=4，字段值能写入/读回）
> ③ `[已修复] 缺陷 4：无效字段 code 静默丢弃`（复述已验证的 Beta.490 修复，本轮不动）
> 按 Superpowers 方法论：规格 → RED 契约 → GREEN 实现 → 门禁 → 验收。

## 1. 问题一：`settings:set` → `settings.errUnsupportedSetting`（根因已坐实）

**根因**：`src/components/settings/WritingSection.vue` 写三个设置键：

| 常量 | 键 | 引入 |
|---|---|---|
| `KEY_ON` | `writing.autoSave` | Beta.502 |
| `KEY_INTERVAL` | `writing.autoSaveInterval` | Beta.502 |
| `KEY_TYPEWRITER` | `writing.typewriter` | Beta.503 |

但 `electron/db/settings.js` 的 `SETTING_KEYS` 白名单从未登记这三个键 → `setSettingSafe` 抛 `settings.errUnsupportedSetting`。

**影响链（feature-linkage 规矩）**：
- 设置页切「自动保存」开关 / 改间隔 / 切「打字机模式」→ `persist()` 内 `await A.setSetting({ k, v })` 抛错 → `catch` toast「保存失败」，且 `syncStore(k, v)` 不执行。
- 但 `setOn` / `setInterval` / 打字机开关先做了乐观赋值 `on.value = v` → **界面看着切换了，实际没落库**，重启回到旧值。
- 编辑页状态条读 `store.settings['writing.autoSave']` / `'writing.autoSaveInterval'` / `'writing.typewriter'` —— 同源 store 未同步，状态条也跟着显示旧值。
- 这正是 Beta.502 注释里写的「漏登记 → 开关看着打开了、实际没生效」第二例（上一例是 `api.allowAiCode`）。

**修法**：在 `SETTING_KEYS` 中登记三个 `writing.*` 键（带就近追溯注释）。

## 2. 问题二：`list_fields` 返回空（复现结论 + 修复方向）

**代码链路核对**：
- `list_fields` → `tools.listFields()` → `db.listFieldDefs()` → `SELECT *, (...) AS post_count FROM field_defs ORDER BY sort,id` → `.map(code/name/type)`；
- `get_stats` → `db.homeStats()` 的 `fields` 来自 `SELECT COUNT(*) FROM field_defs` —— **与 list_fields 同一张表**，不存在「一个读得到、一个读不到」的库层分叉。
- 本地用真实 db 夹具复现（建 4 个字段定义、直接调用 `TOOL_MAP.get('list_fields').run({})` 与 `mcp.dispatch`）：返回 4 条且序列化正常。

**判断**：库层与工具层均正常，问题在**返回形态**——`list_fields` 返回**顶层 JSON 数组** `JSON.stringify([...])`。全仓 8 个 list_* 工具里，只有 `list_regions` / `list_tags` / `list_fields` 三个是裸数组，其余（`list_posts` / `list_trash` / `list_versions` / `list_notes` / `list_reminders`）都返回 `{ count, rows }` 对象。客户端/中间层若按「JSON-RPC result 应为对象」解析，顶层数组会被吞成空——与报告「（或返回体被吞）」一致。

**修法（举一反三）**：把 `list_regions` / `list_tags` / `list_fields` 三个工具的返回统一为 `{ count, rows }` 对象，与其余 5 个 list_* 工具一致。元素内容不变（regions 仍带 categories；fields 仍是 code/name/type）。

## 3. 缺陷 4 复核（不动代码）

`tools-write.js` 的 `assertFieldsDefined(fields)`（Beta.490）：`save_post` / `update_post` 写入前用 `db.listFieldDefs()` 的 code 集合校验，未知且非空的 code 抛 `sys.mcpUnknownFieldCodes` 并列出具体编码，整次拒绝、无部分写入。与用户复述的复测结果一致，本轮不改。

## 4. 验收点（契约 beta507）

1. `SETTING_KEYS` 含 `writing.autoSave` / `writing.autoSaveInterval` / `writing.typewriter`。
2. 端到端：`db.setSettingSafe('writing.typewriter', true, uid)` 不抛错、`getSetting` 读回 true；另两键同理；未知 key 仍抛 `errUnsupportedSetting`（白名单没被放成通配）。
3. `TOOL_MAP.get('list_fields').run({})` 返回 `{ count: 4, rows: [...] }`，rows 项为 `{ code, name, type }`。
4. `list_regions` / `list_tags` 同为 `{ count, rows }` 对象（不再是顶层数组）。
5. 台账 R507 + ROUND_MODEL 507 登记；契约注册进 `run-tests.mjs`。
