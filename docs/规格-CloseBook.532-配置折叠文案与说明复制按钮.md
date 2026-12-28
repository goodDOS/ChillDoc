# 规格 · CloseBook.532 · 配置折叠去掉「配置文件位置」 + AI 说明复制按钮移入方框

> 轮次：Beta.532 · 型号：Tencent Hunyuan Hy（deepseek-v4.1-flash）· 2026-12-19
> 程序版本：`0.9.0-Beta.389`（本轮未再打包）· 分支 `product`
> 用户原话：「配置文件位置是多余的，表述错误的。 说明文复制按钮移到方框里」（附 2 张截图）

## 1. 问题与判断

### 1.1 MCP 配置折叠：「配置文件位置」多余且表述错误
- 旧模板：`<details>` 的 `<summary>` 写「配置文件位置」并把 `cfg.file` 挂右侧；展开后又有一行 `kv-row`「配置文件位置 / `mcp.json`」——同一信息出现两次。
- 表述错误：`mcp-config.js` 里 `file` 对 WorkBuddy / Trae / Cherry 等只存文件名 `mcp.json`，不是真正路径；GUI 型客户端（通义千问 / 豆包）`file:''` 根本没有配置文件；折叠内实际装的是**配置片段 + 字段表 + 令牌重置**，用「配置文件位置」当折叠标题名不副实。
- 结论：删掉 inner kv 行与 `.api-cfg-file` 样式；折叠标题改名为「配置内容与令牌」（新键 `settings.apiConfigDetail`），不再显示文件名当位置。

### 1.2 AI 操作码「可粘贴给 AI 的说明」：复制按钮在方框外
- 旧结构：`.ai-prompt-head` 一行放标题 + 右上角复制按钮，下面才是 `.ai-prompt-body` 方框；按钮悬在方框外，视觉与点击对象分离。
- 结论：标题独立成行；复制按钮移进方框内右上角（`.ai-prompt-box` 相对定位 + `.ai-prompt-copy` 绝对定位 4px/4px），说明文本右侧留 42px 避让，按钮仍是全局 `.btn.btn-icon`（32×32）并保留 `aria-label + title`。

## 2. 改动清单

| 文件 | 改动 |
|---|---|
| `src/components/settings/ApiSection.vue` | summary 改 `t('settings.apiConfigDetail')`；删除 `api-cfg-file` code 与折叠内「配置文件位置」kv 行；删 `.api-cfg-file` CSS |
| `src/components/settings/AiCodeSection.vue` | 删 `.ai-prompt-head`；新增 `.ai-prompt-title`、`.ai-prompt-box`、`.ai-prompt-copy`；`.ai-prompt-body` 加右内边距 42px / min-height 34px |
| `src/i18n/parts/settings.*.js`（12 语） | 键 `apiConfigPath` 替换为 `apiConfigDetail`（zh-CN `配置内容与令牌`）；文件头加 Beta.532 索引追溯行；zh-TW 由 `gen-zhtw.mjs --write` 重算为 `配置內容與令牌` |
| `electron/verify/beta532-config-disclosure-and-ai-prompt.test.mjs` | 新契约（4 节 59 项），注册 `scripts/run-tests.mjs` |
| `electron/verify/attribution-ledger.mjs` | `ROUND_MODEL[532]`、`R532`（4 锚点）、`R532I18n`（settings 12 语 `apiConfigDetail:` 索引段）并入 `LEDGER` |

不新增其他键；`apiConfigDetail` 12 语值：zh-CN 配置内容与令牌 / zh-TW 配置內容與令牌 / en Configuration & token / ja 設定内容とトークン / de Konfiguration & Token / fr Configuration et jeton / es Configuración y token / it Configurazione e token / ko 구성 및 토큰 / ru Конфигурация и токен / ar الإعدادات والرمز المميز / is Stillingar og tóken。

## 3. 边界

- `mcp-config.js` 的 `file` 字段保留（`apiNote*` 提示与 `apiConfigTip` 仍谈到配置文件；不改变其它消费端）。
- 未改配置生成/复制/令牌逻辑；`cfg.file` 仍在脚本生成结果里，只是不再作为「位置」展示。
- 文案改为「配置内容与令牌」覆盖折叠内三块内容（字段/配置片段、令牌重置、提示）；若以后折叠内容变化需同步键值。
