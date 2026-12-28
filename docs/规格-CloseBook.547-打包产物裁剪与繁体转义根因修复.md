# 规格 · CloseBook.547 · 打包产物裁剪无必要文件 + 繁体转义根因修复

> 清单号 `CloseBook.547` = 轮次号 `Beta.547` · 型号：Tencent Hunyuan Hy（`hy4.1-flash`）
> 用户原话：「打包，裁剪无必要文件（规矩）」

## 一、概念对齐（先联网，后落地）

| 概念 | 权威语义 | 本轮落点 |
| --- | --- | --- |
| 打包文件裁剪（Package File Inclusion / Exclusion） | electron-builder 官方《Application Contents》：`build.files` 为相对 app 目录的 glob 包含/排除列表，含非 `!` 模式时默认 `**/*` 不再前置；`package.json` 与生产 `node_modules` 默认参与，但 `files` 中所有 `!` 排除模式同样经 `getNodeModuleFileMatcher` 作用于生产依赖；`minimatchAll` 按顺序判定 | 白名单只纳入 `electron/**/*`、`dist/**/*`、`shared/**/*`、`src/styles/themes.css`、`package.json`；用 `!node_modules/sql.js/dist/!(sql-wasm.js|sql-wasm.wasm)` 一条 extglob 裁掉 sql.js 的 debug / asm / worker / zip 变体，不手抄清单（符合 `global-thinking-code` 用规则表达） |
| 精确解包（asarUnpack） | 只需归档外读取的二进制/原生模块才应解包进 `app.asar.unpacked`；解包范围越小，asar 头哈希与 unpacked 签名清单的覆盖越完整 | `asarUnpack` 从 `**/node_modules/sql.js/**`（整包 28 个文件、24 MB）收窄为 `node_modules/sql.js/dist/sql-wasm.wasm`（1 个文件、643 KB）；`core.js` 的 `resolveWasm()` + `wasmBinary` 只读它，其余 dist 变体运行时从不读取 |
| Chromium 原生语言包裁剪（electronLanguages） | electron-builder 的 `electronLanguages` 按 `.pak` 文件名精确删除 `win-unpacked/locales/` 中未列的 Chromium 语言包；与应用内 i18n 是两套机制 | 由默认 55 个 pak 裁到 `["zh-CN","zh-TW","en-US"]` 3 个；应用 12 语由 asar 内 `src/i18n/parts` 与 `electron/i18n/parts` 提供，不受影响 |
| 裁剪边界（不可裁） | 许可合规文件与运行时/安全组件必须保留 | `LICENSE`、`LICENSES.chromium.html`、Chromium 运行时 DLL 与资源、三层防篡改（`afterPack.js` 的 fuses + asar 头哈希 + unpacked 签名清单）、`pack-dist-space` 的产物空间复制与下载卡片生成 |

> 依据：<https://www.electron.build/docs/contents/>（2026-12-26 核对 electron-builder 24.13.3 实现）。

## 二、改动点

### A. 打包裁剪规矩（固化到 package.json + 文档 + 契约）

1. `package.json` `build.files`：在原有白名单后追加排除规则：
   - `!**/*.map`、`!node_modules/**/*.md`
   - `!node_modules/sql.js/dist/!(sql-wasm.js|sql-wasm.wasm)`
   - `!node_modules/sql.js/.*`、`!node_modules/sql.js/.devcontainer/**`、`!node_modules/sql.js/*.svg`、`!node_modules/sql.js/AUTHORS`、`!node_modules/sql.js/eslint.config.cjs`
   - 运行时需要的 `sql.js/package.json`、`LICENSE`、`dist/sql-wasm.js`、`dist/sql-wasm.wasm` 全部保留。
2. `package.json` `build.asarUnpack`：收窄为 `["node_modules/sql.js/dist/sql-wasm.wasm"]`。
3. `package.json` `build.electronLanguages`：`["zh-CN", "zh-TW", "en-US"]`。
4. `package.json` `scripts`：补齐 `i18n:sync:dry` / `i18n:sync`（Beta.461 规矩要求但 package.json 缺失，导致 `docs/打包流程.md` 第 1 节 SOP 失效）。
5. `README.md` 「打包与产物」新增「产物裁剪规矩」小节；`docs/打包流程.md` 新增「2.1 产物裁剪规矩」与打包后只读核验命令、自检清单项。
6. `electron/verify/beta547-pack-trim.test.mjs`（66 条断言）：用真实的 `minimatch` 顺序语义按 electron-builder `minimatchAll` 逻辑验证「必需文件一个不少、无必要文件一个不进、asarUnpack 精确、electronLanguages 精确、三层防篡改与产物空间规矩未破坏、打包前门禁脚本齐备」；注册进 `scripts/run-tests.mjs`（235 项）。
7. `electron/verify/standardize.test.mjs`：同步 `asarUnpack` 断言文案（仅解包 wasm，不再称「dist/ 全部文件」）。

### B. 繁体同步转义根因修复（打包前门禁暴露）

8. `scripts/gen-zhtw.mjs` `literal()`：原顺序 `.replace(/'/g, "\\'").replace(/\\/g, '\\\\')` 会把刚插入的转义反斜杠再翻倍，在含单引号的简体文案上生成双反斜杠 `\\'`；改为先转义反斜杠、再转义单引号、最后压真实换行。本次修复后 `npm run i18n:sync:dry` 输出「共 0 条」，不再需要每轮手工修 `sys.zh-TW.js`。

### C. 追溯与台账

9. `electron/verify/attribution-ledger.mjs`：`ROUND_MODEL[547] = 'hy4.1-flash'`、`R547` 段并挂入 `LEDGER`；`standardize.test.mjs` 文案改动因落在既有的 `stripCmt` 块注释盲区，按历史惯例不登记锚点（注释仍就近留痕）。

## 三、联动点检查（Feature Interaction）

| 产出 | 消费端 | 核验结论 |
| --- | --- | --- |
| `build.files` 排除 sql.js 变体 | `electron/db/core.js` 的 `require('sql.js')` 与 `resolveWasm()` | 主入口 `dist/sql-wasm.js` 与 `dist/sql-wasm.wasm` 均在保留集合内；`wasmBinary` 由 unpacked 读入，链路不断 |
| `asarUnpack` 收窄为单个 wasm | `scripts/afterPack.js` 的 unpacked 签名清单、`electron/services/integrity.js` | 清单自动覆盖 1 个真实文件，`asarStateFor` 与 `verifyAppFiles` 仍自洽；不误伤三层防篡改 |
| `electronLanguages` 裁 locales | Electron 原生对话框 / 12 语界面 | 应用 i18n 不依赖 `locales/*.pak`；中文/英文系统原生对话框有对应 pak 兜底 |
| `scripts/gen-zhtw.mjs` `literal()` 顺序 | 12 语繁体同步、`check-dist-i18n.mjs`、标准门禁 | 预演 0 条、`i18n-completeness` / `standardize` 全绿 |

## 四、已知限制与边界

- 仅裁剪应用自身与生产依赖内的无必要文件；Electron 自带的 Chromium 运行时（DLL、`resources.pak`、`LICENSES.chromium.html` 等）不可裁，因此安装包仍以 Electron 基线为主（约百 MB 量级），无法达到 Wails/Tauri 的 30 MB 量级。
- 未裁 `electron/shots.js`（开发截图工具，被 `electron/main.js` 顶层 `require`），体积仅约 21 KB；裁它需改主进程加载时机，收益与风险不成立。
- 未做实机验证（按交付流程规矩），以静态契约、打包完整性校验与字节比对为准。
