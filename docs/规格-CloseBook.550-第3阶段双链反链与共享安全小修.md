# 规格 · CloseBook.550 · 第 3 阶段：文档级双链与反链 + 局域共享安全小修 + 条件项判断

> 对应发展方案：`docs/发展方案-CloseBook.544.md` §四「第 3 阶段」（任务 3.1 / 3.2 / 3.3）。
> 轮次：Beta.550（台账 `R550`）。追溯模型：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）。

## 一、概念对齐（concept-web-align，先联网后落笔）

| 概念 | 权威定义（联网结论） | 本轮落点 |
| --- | --- | --- |
| 双链 / wikilink | Obsidian 风格：正文写 `[[目标标题]]`，可带别名 `[[标题\|显示文字]]` 与锚点 `[[标题#小节]]`；**重命名目标文件时，仓库内指向它的链接自动更新**（这是「改标题后反链不丢」的语义来源） | 支持 `[[标题]]`、`[[标题\|别名]]`、`[[标题#锚点]]`、`[[id:<数字>\|别名]]`（重名标题消歧用文档 ID 兜底，**不依赖标题唯一**）；保存时解析入 `post_links`；改标题时重写全库引用正文 + 重建链接表 |
| 反向链接（backlink） | 列出「哪些文档引用了当前文档」，带来源标题/片段，可点击跳转 | `post_links` 按 `target_id` 反查，`post:backlinks` IPC + PostView 查看态底部反链区 |
| 分享链接撤销 / 过期 | 持链即可读的分享链接需具备生命周期：到期自动失效、可主动撤销（撤销即轮换令牌，旧链立刻失效） | `lan.linkExpireAt` 过期时刻（0 = 永不过期）；过期后 `/api/*` 返回 403 + 明确文案；新增 `lan:revokeLink`（轮换令牌 + 清过期 + 写审计）与 `lan:setLinkExpire` |
| 访问日志聚合 | 把原始访问明细按「日 / 路径类别 / 来源 IP」聚合成计数，用于安全巡检 | `lanShare.visitorSummary(days)`：按日 total/ok/denied、按来源 IP Top、按文档/接口分类；`lan:visitorSummary` IPC |
| 浏览器阅读页图片白名单 | 不把整篇正文的 data: 图片内联进 JSON，而是只允许经授权令牌从白名单图片路由 `/api/img/:id` 读取；协议/类型白名单（只 `image/png\|jpeg\|gif\|webp\|bmp`） | 共享副本库不再把正文 hydrate 成 data:，保留 `chilldoc-img://id` 短链并另存 `post_images` 表；阅读页 JS 把短链改写成 `/api/img/<id>?token=…`；`/api/img` 需令牌、限 `browserRead` 开启、只认副本表里的图与图片 mime 白名单 |
| MCP Tasks 扩展（2026-07-28） | `io.modelcontextprotocol/tasks`：需客户端在 `_meta.io.modelcontextprotocol/clientCapabilities.extensions` 声明，服务器才可返回 `CreateTaskResult`；新增 `tasks/get`、`tasks/update`、`tasks/cancel`；客户端轮询 `tasks/get`；`server/discover` 的 `capabilities.extensions` 广告后才可发任务结果 | **本轮不切 2026-07-28 新信封、不广告 Tasks**（见 §四 3.3 判断）；仅记录触发条件与复核口径，不虚假广告 |

## 二、任务 3.1 文档级双链与反链

### 数据模型（幂等迁移，`core.migrate()`）
```sql
CREATE TABLE IF NOT EXISTS post_links(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id INTEGER NOT NULL,   -- 引用方文档
  target_id INTEGER,            -- 解析到的目标文档 id（未解析为 NULL）
  target_title TEXT NOT NULL,   -- 链接指向的标题（标题形式）；id 形式存目标标题或 'id:<n>'
  raw TEXT NOT NULL,            -- 正文中的原始 [[…]] 内容
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_links_source ON post_links(source_id);
CREATE INDEX IF NOT EXISTS idx_links_target ON post_links(target_id);
CREATE INDEX IF NOT EXISTS idx_links_title ON post_links(target_title);
```

### 解析规则（`electron/db/links.js`，单一来源）
- 从正文 HTML 去标签后的文本里提取 `[[…]]`（内容不含 `[` `]` `<` `>` 与换行，最长 200 字）。
- 拆解：`raw = 标题[#锚点][|别名]`；`id:<数字>` 形式按 id 解析（重名消歧兜底）；否则按标题精确匹配：优先已发布、id 最小的一篇，**不假定标题唯一**。
- `syncLinks(postId, html)`：删除该文档旧出链 → 逐条插入新出链（未解析的保留 `target_title` 待补链）。
- `resolvePendingLinks(title, id)`：新建/改名后把 `target_title=? AND target_id IS NULL` 的待解析行补上 `target_id`。

### 标题重命名联动（`feature-linkage`：标题产出 → 全库 `[[ ]]` 消费端）
- `savePost` 更新分支：UPDATE 前取旧标题；保存后若 `旧标题 !== 新标题`，调用 `renameTitleLinks(oldTitle, newTitle, id)`：
  1. 遍历除本文档外未删除文档，把正文中 `[[旧标题]]` / `[[旧标题|别名]]` / `[[旧标题#锚点]]` 的**标题段**改写为 `[[新标题…]]`（保留别名与锚点），同步更新 `content_text`，并重建这些文档的 `post_links`；
  2. 更新 `post_links.target_title` / `target_id` 到新标题；
  3. 本应有审计：沿用既有「修改文档」审计，重写引用不额外堆审计噪音。
- 其它改正文/标题的写路径同样接入：`restoreVersion`（标题变则 rename，再 syncLinks）、`mergePost`（syncLinks）、`purgePost`（`removeFor` 清出链与被链）、`deletePost` 软删由 `backlinks` 查询过滤。
- **不丢判定**：改名后 `db.backlinks(targetId)` 仍包含每个引用方，`getPost(引用方).links` 的 `targetId` 仍指向目标。

### 读取与界面
- `getPost(id)` 附带 `links: [{ raw, title, alias, anchor, targetId, targetTitle }]`（仅 `targetId` 有效时 `targetId` 非空）。
- `db.backlinks(id)` / IPC `post:backlinks` / preload `postBacklinks`：返回 `[{ id, title, no, updated_at, raw, snippet }]`（按引用方去重，排除已删除与模板）。
- `PostView.vue` 查看态：`renderedHtml` 在 `safeHtml` 之后调用 `applyWikilinks(html, post.links)`：
  - 已解析：`[[raw]]` → `<a class="wikilink" href="#" data-wikilink="<targetId>">别名或目标标题</a>`（显示文本转义）；
  - 未解析：保留原文不生成链接。
  - `onContentClick` 优先拦截 `.post-content a.wikilink` → `preventDefault()` + `goto('post',{id})`。
  - 正文卡下方新增「反向链接（n）」区（有反链才渲染），点击条目跳转。
- 不做：编辑器 `[[` 自动补全、graph 视图（风险止损：可停在「解析 + 反链」）。

## 三、任务 3.2 局域共享安全小修

### 3.2.1 分享链接撤销 / 过期
- 设置键 `lan.linkExpireAt`（毫秒时间戳字符串；空/0 = 永不过期）。
- `lanShare.startShare({ ..., expireAt })` 运行时持有 `linkExpireAt`；`isLinkExpired()` 判定。
- 过期后所有 `/api/*`（除免鉴权的 `/health`、`/api/version`）在令牌校验通过后返回 **403** `{ error: '分享链接已过期' }`（`ERR_LINK_EXPIRED` 导出），并记 `recordVisitor` 失败访问；根阅读页壳仍可打开并显示错误。
- IPC：
  - `lan:setLinkExpire({ hours })`：`hours <= 0` 清空；否则 `Date.now() + hours*3600e3`；落库、重启共享、写审计「设置局域网分享链接有效期」；返回 `{ expireAt, browserLinks }`（过期时 `browserLinks()` 返回 `[]`）。
  - `lan:revokeLink()`：轮换令牌 + 清空过期时刻 + 重启共享 + 写审计「撤销局域网分享链接」；返回 `{ token, browserLinks }`，旧链立即 401。
  - `lan:getStatus` 增补 `linkExpireAt`、`linkExpired`（未就绪态 0 / false）。
- `browserLinks()` 为链接唯一下发口径：过期即返回 `[]`（UI 不展示失效链接）。

### 3.2.2 访问日志聚合
- `lanShare.visitorSummary(days = 7)`：按本地日聚合 `[{ day, total, ok, denied }]`（升序），`topIp: [{ ip, count }]`（前 5），`byKind`（`{ post, list, api, other }`），`total`；排除自访问与无效时间戳。
- IPC `lan:visitorSummary({ days })`；`SharePanel.vue` 展示「访问聚合（近 7 天）」简介区（按日行 + Top IP）。

### 3.2.3 浏览器阅读页图片走 `/api/img` 白名单
- 复制到副本库（`db/share.js`）时正文**保留 `chilldoc-img://id` 短链**（不再 `hydrateImages` 成 data:）；正文引用的图片从主库 `images` 复制进副本库 `post_images(id, mime, data)` 表；`rebuild` 清空时一并清 `post_images`；`getImage(id)` 只认 mime 白名单 `image/png|jpeg|gif|webp|bmp`。
- `lan-share.js` 新增路由 `GET /api/img/:id`：需 `browserRead` 开启（否则 404）、需有效令牌且链接未过期（走统一校验）、`id` 必须为纯数字（否则 400/404）、查副本库 `post_images` 不存在→404；响应二进制带 `Content-Type: <mime>`、`Content-Length`、`X-Content-Type-Options: nosniff`、`Cache-Control: private, max-age=60`。
- `lan-web.js` 阅读页 JS：`cleanNode` 的 `IMG src` 白名单扩展——`chilldoc-img://<id>` 改写成 `/api/img/<id>?token=<TOKEN>`；其余仅允许 `http(s)://` 与 `data:image/`（维持既有）。
- 本机 `LanShare.vue` 阅读远端：新增 IPC `lan:fetchImage({ url, token })`（返回 `{ dataUri }`，只收 `image/*` 且 ≤8MB），打开详情后把正文短链替换为 data: URI 再渲染（本机应用内不依赖浏览器路由）。

## 四、任务 3.3 按触发条件决定（不排死）——本轮结论

**结论：本轮不做 2026-07-28 信封切换、不实现 Tasks 扩展、不在 `server/discover` 虚假广告。**

判断依据（对照发展方案「触发条件：只认新信封的客户端出现，或长任务工具上线」）：
- 「只认新信封的客户端出现」：无证据（客户端生态仍普遍按现有 `initialize` 握手；强行无握手切换会打断现有客户端）→ **未触发**。
- 「长任务工具上线」：`check_archive` 已有进度通知（Beta.542/548/549：SSE `notifications/progress` + 桌面浮窗），但 Tasks 是另一套协议面（`tasks/get` 状态机 + 轮询/推送）；按方案「按触发条件决定，不排死」定位为**后续条件项**：待出现要求任务态轮询的客户端或第二个长任务工具时再评估，不在本轮超范围切换信封。
- 防虚假广告：`server/discover` / `capabilities.extensions` 不得声明 `io.modelcontextprotocol/tasks`（未实现 `tasks/*` 方法时广告 = 欺骗客户端）；契约对此做静态断言。
- 复核清单（条件满足时再排期）：① 出现只认新信封或声明 `io.modelcontextprotocol/tasks` 的客户端；② 长任务工具 ≥2 个或现有进度通知无法满足需求；③ 评估保持旧信封兼容的附加式实现（不破坏现有客户端）。

## 五、不变式与范围外

- 不变式：
  1. 每条 `post_links` 的 `source_id` 必须指向存在的文档；`purgePost` 后不留孤儿行。
  2. 标题重命名后，所有非删除引用方正文不含旧标题的 `[[旧标题]]` 形式（别名/锚点保留）。
  3. 分享链接过期或撤销后，旧令牌访问任一 `/api/*` 数据接口必失败（401/403）；`/api/img` 等价受保护。
  4. 副本库正文不含 `data:image` 内联（新复制的图片走短链）；`/api/img` 不透明地拒绝非图片 mime（尤其 `image/svg+xml`）。
- 范围外（明确不做）：双链编辑器自动补全、图谱视图、共享页双链跳转、SSE 通知改动、MCP 信封切换/Tasks 实现、加密协议、i18n 新语言。
- 回退：`post_links` 与 `post_images` 均为新增表，老库 `CREATE TABLE IF NOT EXISTS` 幂等；`lan.linkExpireAt` 缺省空 = 保持原「永不过期」行为；副本库 `rebuild` 自动切到新格式，不保留旧 data: 内联格式（按规矩不写旧数据兼容层）。

## 六、验收口径（对应发展方案第 3 阶段）

| 硬验收 | 证据 |
| --- | --- |
| 改标题后反链不丢 | `beta550` 契约：A 改名后 B 正文 `[[新标题]]`、`backlinks(A)` 仍含 B、B.links 仍指向 A |
| 重名消歧用 ID 兜底 | 两篇同名文档；`[[id:<id>]]` 精确指向，`[[同名]]` 不依赖唯一 |
| 分享链接可撤销 / 可过期 | 过期后 `/api/*` 403 明确文案；`lan:revokeLink` 轮换令牌、旧链 401 |
| 访问日志聚合 | `visitorSummary(7)` 返回按日/按 IP 聚合 |
| 图片 `/api/img` 白名单 | 副本正文短链 + `/api/img/:id` 令牌/开关/mime/id 校验，PNG 返回 200 |
| 3.3 判断落纸 | 规格 §四结论 + 不虚假广告的静态断言 |
| 门禁 | 现有 237 契约 + 新增 1 条 = 238/238；`model-attribution-gate` 全绿；lint/build 通过 |

---

*改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 新建：第 3 阶段规格（双链反链 + 共享安全小修 + 条件项判断）*
