# 选型评估 · CloseBook.516 · MCP 与网站编辑器有没有开源模块、是否适合引用

> 轮次 Beta.516（前置调研），型号 deepseek-v4.1-flash。用户问：「其实mcp与网站编辑器有无开源模块？是否适合引用？」
> 口径：联网核对 2026-12 当前公开资料 + 对照本仓库实际代码/约束；只给可核对的事实与结论，不编造体积/许可/能力数据。

## 一、结论速览

| 领域 | 有无开源模块 | 是否适合引用 | 建议 |
| --- | --- | --- | --- |
| MCP 协议层 | 有：官方 TS SDK v2（`@modelcontextprotocol/server` / `/node` / `/core`，ESM-only、Node 20+、Zod v4）、v1 `@modelcontextprotocol/sdk`（v2 发布后仅维护 6 个月）、Python/Go/C# 等 Tier 1 SDK | **当前不适合替换自研协议层**；可用开发期工具 | 服务端继续自研 CJS 轻量实现；**只引 MCP Inspector（npx，不打包进产品）做测试**；将来若需 2026-07-28 新协议族（会话/资源/提示词/进度）再单独立项评估 v2 SDK 适配层 |
| MCP 身份识别/展示 | 无现成模块（模型自报、UA 解析是项目定制规则） | — | 继续自研（`mcp-peer` 的 `tool`/`declared`/`UA_NOISE`） |
| 网站「页面/目录编辑器」 | 有几类，但都解决别的问题：GrapesJS（页面构建器框架，BSD-3-Clause）、Decap/Tina/Keystatic/Pages CMS（Git-backed CMS）、Publii（GPL-3.0 桌面整站 CMS）、Silex（AGPL-3.0） | **整站编辑器/CMS/页面构建器均不适合引入**；树拖拽有轻量候选 | 自研：以本次导出目录结构 + `site-manifest.json` 为真源做可视化目录/方案编辑器与校验器；拖拽如确需再评估 `vue-draggable-plus`（MIT）或 `@headless-tree/core`（MIT），默认不新增依赖 |

## 二、MCP：有哪些开源模块、为什么当前不换

### 2.1 公开资料核对（2026-12）

- 官方 TS SDK 已到 **v2**：拆分为 `@modelcontextprotocol/server`、`@modelcontextprotocol/client`、`@modelcontextprotocol/core`、适配器 `@modelcontextprotocol/node|express|fastify|hono`；**ESM-only、Node 20+、要求 Zod 4**；v1 单包 `@modelcontextprotocol/sdk` 进入维护（v2 后至少 6 个月安全/缺陷修复），有官方 codemod。[来源](https://lobehub.com/zh-TW/skills/yigitkonur-skills-by-yigitkonur-build-mcp-server-sdk-v2)、[构建指南（2026-10 更新，跟踪 2026-07-28 规范）](https://github.com/ai-curriculum-project/ai-agent-guidebook/raw/refs/heads/main/guides/mcp-servers/building.md)
- **MCP Inspector**（官方参考调试工具，`@modelcontextprotocol/inspector`，MIT）：浏览器 / CLI / TUI 三形态，CLI 可用于 CI，需 Node 22.19+，直接 `npx` 运行，无需装进被调程序。[官方文档](https://modelcontextprotocol.com.cn/docs/tools/inspector)、[GitHub](https://github.com/modelcontextprotocol/inspector)
- 还有官方一致性测试套件 `modelcontextprotocol/conformance`，专门校验自实现传输/协议处理的规范符合度（同样可作外部测试工具）。

### 2.2 本仓库现状与约束（证据）

| 事实 | 位置 | 含义 |
| --- | --- | --- |
| 服务端是自研 `node:http` + 手写 JSON-RPC，`require` 风格 CJS | `electron/api/server.js`、`electron/api/mcp.js` | 方法只有 `initialize` / `ping` / `tools/list` / `tools/call` + 通知；**无会话**（GET 直接 405，不提供 SSE 推送流） |
| 三道安全门 + 贯穿式审计/身份/写通道 | `server.js`：127.0.0.1 Host 白名单、拒绝 Origin、Bearer 令牌、写通道暂停 503、`actorCtx.run` 包住 dispatch 与 `auditCall` | 这些是产品安全边界，换 SDK 后**仍要全部自写**，SDK 只省协议编解码与 schema 校验 |
| Electron 30.5.1；主进程 CJS；运行时依赖仅 `sql.js`、`sanitize-html` | `package.json`、`node_modules/electron/package.json` | Electron 30 内置 Node 20.11，主进程是 `require()`；SDK v2 为 **ESM-only**，Node 20 不能同步 `require()`，只能动态 `import()` 且要处理 electron-builder/asar 打包与额外依赖树（Zod 4 等） |
| 现有依赖策略：单机、离线、零原生编译、无 UI 框架 | `AGENTS.md` §技术栈 | 引入 SDK 增加供应链与包体，却换不来新业务能力；协议面小且稳定，自研维护成本低 |
| 之前已刻意选择不做版本协商（"客户端升级后连不上"比缺新特性更伤） | `mcp.js` `initialize` 注释 | 与 SDK 主推 2026-07-28 新协议族的方向未必一致，升级反而是风险 |

### 2.3 结论与用法

1. **运行时：不引 SDK**。`mcp.js` / `server.js` 保持自研；`list_fields` 返回空已由 Beta.511 出参现场日志证实在**桥接/客户端侧**，换 SDK 不解决该问题。
2. **开发期：可选引工具，不打包**：
   - `npx @modelcontextprotocol/inspector --cli http://127.0.0.1:<port>/mcp --transport http --method tools/list`（CI/人工核对 tools/list 与 schema）；
   - 若想验证协议符合度，可跑 `modelcontextprotocol/conformance`；二者都要求 Node 22.19+，不满足时用本文档的手工 JSON-RPC 用例替代。
3. **将来触发条件**（满足才重新评估）：需要 resources/prompts、进度通知、elicitation/任务扩展、或 2026-07-28 现代请求信封（`Mcp-Method`/`Mcp-Name` 等）。届时以独立适配层引入 v2，而不是改造整个产品；同时保留现有安全门与审计包装。

## 三、网站编辑器：候选模块与适配结论

先澄清对象：本项目要的是**「已有方案的可视化网站目录编辑器」**——编辑导出方案的目录结构/文档映射/顺序/皮肤配置，并在选定目录时识别「是否本程序导出、结构是否符合本程序标准」。它不是通用页面搭建器。

| 候选 | 许可 | 它实际解决什么 | 适配判断（对照本项目） |
| --- | --- | --- | --- |
| **GrapesJS** 0.23.6（26k+ stars） | BSD-3-Clause | 框架无关的**页面构建器框架**：iframe 画布、组件/样式/图层管理器，输出自有 HTML/CSS/JSON；core 约 295 kB gzip；默认面板偏开发者向，需要重做皮肤；存储/发布/权限自建。[评估](https://www.editorstack.cc/libraries/grapesjs)、[对比](https://cn.gjs.market/drag-drop-page-builder) | **不适合**：会引入第二套内容真源（GrapesJS 组件 JSON vs 加密 SQLite 文档），破坏现有纯函数 `buildSite` + 主题 token + `MARK` 清理模型；默认 UI 与九套主题体系冲突。仅当未来要做"自由拖拽自定义落地页"再单独评估 |
| **Decap CMS** 3.19.0（2026-12） | MIT | 静态站点 `/admin` React 后台，按 `config.yml` 表单编辑 Markdown，通过 GitHub/GitLab API 提交 | **不适合**：依赖 Git 托管与 OAuth，数据在远端仓库；本程序是本地加密 sql.js + 单向静态导出，无 Git 服务端。[对比](https://decapcms.org/compare/git-based-cms) |
| **TinaCMS** 3.15.2 | Apache-2.0 | React 后台 + GraphQL 内容层 + 上下文可视化编辑；自托管需 Node 后端/数据库 | **不适合**：需服务端/React 技术栈，与「单机、不联网、无服务端」根约束冲突 |
| **Keystatic / Pages CMS / Sveltia CMS** | MIT | 同样是 Git 文件型 CMS（Astro/Next/Remix 或 GitHub 托管） | **不适合**：场景是团队协作编辑 Git 仓库，不是本地导出目录管理 |
| **Publii** 0.48.3 | GPL-3.0 | Electron 桌面静态站点 CMS（自带存储/主题/发布），是**完整产品**不是可引模块 | **不引代码**：GPL-3.0 与项目分发许可（CC-BY-NC-SA-4.0）混用需谨慎核对（非法律意见）；且它无法局部嵌入我们的导出流程。可借鉴交互（离线预览、块编辑） |
| **Silex** | AGPL-3.0 | 浏览器可视化静态站构建器，输出纯 HTML/CSS + Git 集成 | **不适合**：AGPL 传染性许可风险 + 独立编辑器内核，不匹配本地加密库 |
| **vue-draggable-plus**（~4k stars，最近推送 2026-03） | MIT | Vue 3/2.7 的 SortableJS 封装（组件/hook/指令），CJS+ESM，前端由 Vite 打包 | **可选，非必需**：仅当目录树需要平滑拖拽排序时引（devDependency、打包进渲染层，不进主进程依赖）；当前 `DocTree` + 原生交互是否够用先做原型再决定 |
| **@headless-tree/core** 1.7.0（2026-05） | MIT | 框架无关树内核（0 运行时依赖，全功能约 9.5 kB min+gzip；拖拽/键盘/搜索/重命名/a11y），官方只提供 React 绑定，Vue 需按文档自写集成层 | **可选，成本偏高**：Vue 适配要自己实现 feature 重映射；对目录编辑器这种规模收益有限，暂不引 |

### 建议的自研方案（无开源模块可直接替代的部分）

1. **导出清单 `site-manifest.json`（新增）**：导出时与 HTML/CSS/JS 一起写入，含 `schemaVersion`、`generator`（本程序标识与版本）、`exportedAt`、`config` 快照、`docs` 映射（id → 输出路径/标题/分区/分类/顺序）、`files` 清单与哈希。它同时是「是否本程序导出」的机器可读判据，补足现在只有分散在文件里的 `MARK` 文本标记。
2. **校验器单一来源**（主进程 service，UI 与 MCP 共用）：三种结论——本程序导出且结构完整（可编辑）/ 本程序导出但结构有偏差（列出偏差项并允许只读或修复）/ 非本程序目录（拒绝接管，不改不删）。校验内容：manifest 标识与版本、必需入口与 `assets/` 结构、文档路径存在性、未登记文件、以及现有 `site-export-fs.js` 的 `MARK`/冲突保护规则保持一致。
3. **可视化目录编辑器**：只编辑「方案 + 目录映射/顺序/展示配置」，生成仍走 `buildSite` 纯函数（单一真源），落盘仍走 `writeSite`/`cleanStale`（路径边界 + 只清带 MARK 旧文件）——天然避免「乱导入乱改」。
4. **毛玻璃选项**：沿用现有主题 token 注入机制（`themeTokens` / `themes.css` 变量），导出站点时增加毛玻璃 token 块即可，无外部依赖。

## 四、对 Beta.516 待办的影响

上一轮（工具浮窗改浮层、沿用编辑器未保存检查、工具功能补完、网站导出毛玻璃 + 可视化目录编辑器）**全部走自研路线**；不开源引入整站编辑器或 MCP SDK。唯一可选的小依赖是拖拽排序（`vue-draggable-plus`，MIT），默认不引，先以现有组件 + 原生事件实现。

## 改动追溯

Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 开源模块选型评估：联网核对 MCP SDK v2/Inspector 与 GrapesJS/Decap/Tina/Publii/树组件现状，对照本仓库 Electron 30 + CJS + sql.js 约束给出"不引整站编辑器与 MCP SDK、自研 manifest 校验器"的结论。
