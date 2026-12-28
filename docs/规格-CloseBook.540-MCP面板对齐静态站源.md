# 规格 · CloseBook.540 · MCP 面板对齐静态站源（细线分区 / 折叠仅留工具目录）

> 清单号 `CloseBook.540` = 轮次号 `Beta.540` · 程序版本 `0.9.0-Beta.390`（本轮未打包）
> 型号：Tencent Hunyuan Hy（`deepseek-v4.1-flash`）· 分支 `product`
> 用户原话：「静态站源的红框内的内容还有实际作用吗？mcp工具面板设计向静态站源看齐，除目录工具外，其它折叠取消」

## 一、先回答：静态站源红框内的字段还有实际作用吗？

红框内 5 个字段（`navMode` 导航模式、`perPage` 每页篇数、`withHome` 生成首页、`withCats` 按分类分组导航、`showMeta` 显示元信息）**仍有实际作用，不是死配置**——但它们不是给 ChillDoc 自己渲染页面用（ChillDoc 已不再生成整站 HTML），而是作为「站点级锁定设置」交给下游消费：

| 字段 | 写入位置（产出） | 消费方（谁读） | 结论 |
| --- | --- | --- | --- |
| `navMode` | `content/site.json` 的 `site.navMode`；`site-manifest.json` 的 `site.navMode`；AI 交接提示词「2. Locked settings」 | 下游静态站生成器 / 编辑器按锁定设置渲染导航 | 有效 |
| `perPage` | 同上 `site.perPage` + 提示词 | 下游分页渲染 | 有效 |
| `withHome` | 同上 `site.withHome` + 提示词 | 下游是否生成首页 | 有效 |
| `withCats` | 同上 `site.withCats` + 提示词 | 下游是否按分类分组导航 | 有效 |
| `showMeta` | 同上 `site.showMeta` + 提示词 | 下游是否显示元信息 | 有效 |

单一来源：`electron/services/site-export.js`（`ctx` 与 `site-manifest.json` 的 `site` 快照）、`electron/services/site-export-source.js`（`buildSiteJson`）、`electron/services/site-export-prompt.js`（锁定设置清单）。

> 补充：`target === 'gridea'` 分支不把 `content/site.json` 交给 Gridea Pro（Gridea Pro 用自身 `config/*.json`），但 `site-manifest.json` 与提示词的锁定设置仍保留，`sveltia`/通用 SSG 目标则写入 `content/site.json`。本轮未删除这些字段，保留现状。

## 二、概念对齐（concept-web-align · Progressive Disclosure）

用户点名「向静态站源面板看齐」「除目录工具外，其它折叠取消」两个设计指令，先对齐语义再落地：

| 概念 | 权威依据 | 本轮决策依据 |
| --- | --- | --- |
| 静态站源面板样式（SiteSourcePanel.vue） | `.ss-sec` / `.ss-sec + .ss-sec { padding-top:16px; border-top:1px solid var(--border) }`；`.ss-sec-title { font-size:12px; font-weight:var(--fw-semibold); color:var(--text-2) }`；无卡片外框 | MCP 面板（ApiSection + AiCodeSection）改用同一版面语言：细线分区、无框、分区标题走共享 `.tool-sec-title` |
| 渐进披露（NN/g Progressive Disclosure） | 「Initially, show users only a few of the most important options. Offer a larger set of specialized options upon request.」 | 用户明确「除目录工具外，其它折叠取消」：仅保留长清单「工具目录」（`<details class="api-catalog">`）的折叠；配置内容与令牌、连接自检、最近调用等全部直出可见 |

## 三、改动清单

| 文件 | 改了什么 |
| --- | --- |
| `src/styles/components.css` | 新增共享 `.tool-sec-title`（12px / `--fw-semibold` / `--text-2`，与 `.ss-sec-title` 同口径）；`components.css` 唯一来源 |
| `src/components/settings/ApiSection.vue` | 重写模板：0 状态区 / 1 连接概况 / 2 主操作 / 3 运行诊断 四个 `.api-group` 细线分区（相邻 16px + 1px `--border`）；取消 `<details class="api-disclosure">`（配置内容与令牌）与 `<details class="api-disclosure api-diag">`（运行诊断）两处折叠改为直出；仅保留 `<details class="api-catalog">`；`.api-stats`/`.api-gui` 去框；新增 `.api-subtitle`（配置内容与令牌小标题）；修正 `span.field-label` 字号（12px semibold text-2） |
| `src/components/settings/AiCodeSection.vue` | 区标题由 `<h3 class="tool-head"><Icon key/></h3>` 改为 `<h3 class="tool-sec-title ai-title">` 纯文字小标题；启用开关行由 `.tool-row` 卡片框改为 `.ai-switch-row` 扁平行；新增 `.ai-title`/`.ai-switch-row`/`.ai-switch-main`/`.ai-switch-title` 样式 |
| `src/i18n/parts/settings.*.js`（12 语） | 新增 2 键：`apiOverview`（连接概况）、`apiDiagTitle`（运行诊断），文件头加 Beta.540 索引追溯；`zh-TW` 由 `scripts/gen-zhtw.mjs --write` 重新转写 |
| `electron/verify/tw-han-map.mjs` | 字形表补收 `况→況`（全仓 zh-CN 4 条含「况」，补表后全部正确转写：新增 `連接概況` + 修复既有 `情况下`→`情況下` 2 条，零误伤） |
| `electron/verify/beta527-token-in-client.test.mjs` | 折叠断言改为直出断言（Bearer / 配置片段 / 重置令牌 / apiTokenTip 仍在同一 `.api-config` 区块内） |
| `electron/verify/beta531-mcp-identity-and-overview-layout.test.mjs` | `.api-stats` 由「只留底色」口径更新为「去框（border:none/radius:0/background:transparent）」 |
| `electron/verify/beta532-config-disclosure-and-ai-prompt.test.mjs` | `<summary>{{ t('settings.apiConfigDetail') }}</summary>` 断言改为 `<span class="api-subtitle">` 直出小标题 |
| `electron/verify/beta540-mcp-panel-align-site-source.test.mjs` | 新建契约（7 节：折叠仅剩工具目录 / 细线分区 / 共享 `.tool-sec-title` / AiCodeSection 去框 / 12 语新键 / 台账文档） |
| `electron/verify/attribution-ledger.mjs` | `ROUND_MODEL[540]='deepseek-v4.1-flash'`；`R540` + `R540SettingsI18n` 段并入 `LEDGER`；R532 旧 `<summary>` 锚点失效登记改为 `.api-subtitle` span 锚点 |
| `scripts/run-tests.mjs` | 注册 `beta540-mcp-panel-align-site-source.test.mjs` |
| `docs/规格-CloseBook.540-MCP面板对齐静态站源.md`、`验收清单-CloseBook.540-MCP面板对齐静态站源.md` | 规格与验收清单 |

## 四、不应该做的事（防回归）

- 不引入新的卡片框 / 底色 / 圆角（与静态站源细线口径相反）。
- 不删除 `Bearer {{ token }}` GUI 字段、`Bearer ${token}` 配置片段、`common.refreshToken` 重置入口与 `apiTokenTip` 提示。
- 不新增第 2 个 `btn btn-primary`（主 CTA 仍是「复制客户端配置」）。
- 不手改 `*.zh-TW.js`：繁体只经 `scripts/gen-zhtw.mjs --write` 由简体转写。

## 五、已知限制

- 本轮未实机启动 Electron 冒烟（规矩：静态校验为准）；视觉结论基于高保真静态预览截图（`/tmp/b540/ui.png`）。
- 静态站源红框 5 字段的消费链路只读核对，本轮未改动其导出行为。
