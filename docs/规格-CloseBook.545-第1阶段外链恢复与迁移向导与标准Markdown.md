# 规格 · CloseBook.545 · 发展方案第 1 阶段：外链恢复 + 换机迁移向导 + 标准 Markdown 无损导出

> 清单号 `CloseBook.545` = 轮次号 `Beta.545` · 程序版本 `0.9.0-Beta.390`（本轮未打包）
> 型号：Tencent Hunyuan Hy（`deepseek-v4.1-flash`）· 依据 `docs/发展方案-CloseBook.544.md`「四、阶段与任务 · 第 1 阶段（L1 通用补齐，约 40% 投入）」
> 用户原话：「执行发展方案closebook.544.md的#四、阶段与任务#的第1阶段」

## 一、概念对齐（先联网，后落地）

| 概念 | 权威语义 | 本轮落点 |
| --- | --- | --- |
| 富文本外链安全（URL scheme allowlist） | 只允许 `http`/`https`/`mailto` 等显式 scheme，拒绝 `javascript:`/`data:`/`vbscript:`/`file:` 与协议相对地址；外链新窗口必须带 `rel="noopener noreferrer"`（防 tabnabbing） | 主进程 `HTML_CFG` 白名单 + `transformTags` 注入 `rel/target`；渲染侧 `safeHtml` 的 `href` 守卫同口径；Tiptap `Link` 配置只认 `http/https/mailto`；主窗口 `setWindowOpenHandler` 恒 `deny` 并仅把白名单 URL 交系统浏览器 |
| 迁移包（migration package） | 可搬移的完整数据快照 + 显式清单（format / formatVersion / appVersion）；版本不认识就显式拒绝，不猜测、不硬读 | `migration.json` 清单 + 复用全量备份 zip（`checksums.json`）；`inspectMigrationZip` 显式区分未知格式 / 更新版本 / 非包 / 旧全量备份 |
| 完整性校验（L1 哈希 + CRC32） | 包内每个文件与摘要比对，缺项 / 多项 / 篡改一律失败 | `zip-backup.backupAll(dataDir, pass, extraFiles)` 第三参把清单并入 `checksums.files`，`verifyBackupZip` 逐条校验 |
| YAML front matter | Markdown 文件头部 `---` 包裹的 YAML 元数据，Obsidian / Hugo / 静态站生成器直接读取 | `frontMatterMd` 输出 `title/date/updated/region/category/tags/author/fields`，字符串值统一 `JSON.stringify` 作 YAML 双引号标量 |

## 二、任务 1.1 恢复正文外链

### 目标
撤 Beta.325 的「链接全禁」，在 XSS 基线上恢复外链能力，并贯穿编辑态、查看态、导出、局域共享阅读页、搜索高亮。

### 设计
1. **主进程清洗** `electron/db/core.js` `HTML_CFG`：
   - `allowedSchemes: ['http','https','mailto','data']`
   - `allowedSchemesByTag: { a: ['http','https','mailto'], img: ['http','https','data'] }`
   - `allowProtocolRelative: false`
   - `allowedAttributes.a: ['href','title','rel','target']`
   - `transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' }) }`
2. **渲染层二次净化** `src/utils/sanitize.js`：`URI_RE` 增加 `mailto`；DOMPurify `uponSanitizeAttribute` hook（`attrHook`）对 `href` 只放行 `/^(https?:|mailto:|#)/i`，否则 `keepAttr=false`。
3. **外链打开** `electron/window.js`：顶部解构引入 `shell`；主窗 `wc.setWindowOpenHandler(({url}) => …)`：白名单 `http/https/mailto` → `shell.openExternal(target)`，其余 `warn` 拦截；恒返回 `{ action: 'deny' }`（不开 Electron 新窗）。
4. **编辑器** `src/pages/PostView.vue`：`StarterKit.configure({ link: { openOnClick:false, autolink:true, linkOnPaste:true, protocols:['http','https','mailto'], HTMLAttributes:{rel:'noopener noreferrer', target:'_blank'}, isAllowedUri }, underline:false })`；工具栏「插入链接」按钮（`<Icon name="link">`）+ 链接弹窗（`linkDlg`、`normalizeLinkUrl`、`openLinkDlg/closeLinkDlg/applyLink/removeLink`）。`normalizeLinkUrl` 规则：`http/https/mailto` 原样；`javascript/data/vbscript/file` 拒绝；裸邮箱补 `mailto:`；`//` 补 `https:`；裸域名补 `https://`；其它 scheme 拒绝。
5. **图标** `scripts/gen-icons.mjs` 登记 `link: ['lucide','link']`（产物 `src/components/icon-antd.js` 含 `link`）。
6. **联动消费端**：查看态 `safeHtml`（同一 `attrHook`）；导出 HTML/MD/TXT/PDF（`export-text`）；局域共享阅读页 `electron/services/lan-web.js` 的 `cleanNode` 对 `A` 的 `href` 白名单为 `/^(https?:|mailto:|#)/i` 且强制 `target=_blank` + `rel=noopener noreferrer`（已符合，不改）；搜索高亮沿同一渲染通道。

### 验收
- 插入 → 保存 → 刷新 → 导出 → 分享阅读页全程可点；`javascript:` 等被剥；`standardize` 安全断言仍过。
- 契约：`electron/verify/beta545-link-restore.test.mjs`（实测 `sanitize-html` 配置 + 源码不变量）、`editor-toolbar.test.mjs` 第 3/8 节翻转。

### 不做
- 不放开协议相对地址、不放开 `data:`-href；不新增「打开链接」的 Electron 内嵌窗口；不改 `lan-web.js`。

## 三、任务 1.2 换机迁移向导

### 目标
「导出迁移包 / 导入迁移包」一包带走 `archive.db`、`archive.db.sig`、主题、语言、设置与加密库；口令不落盘；导入走 `keystore.reloadDataDir` 唯一入口；入口在设置页「数据与储存」与启动门 `UserGate`。

### 设计
1. **共享恢复核心** `electron/services/restore-root.js`（新建）：
   - `restoreRootFromZip(buf, { action='从备份恢复', source='storage', fileName='', stripNames=['checksums.json','migration.json'], onPreBackup })`
   - 顺序：`readDataDir` → `db.currentAccount()` capture → `db.accounts.event(acc.id, acc.name, acc.mac, action, {file, source})` → `persistIdx(ensureDeviceKey())`（reloadDataDir 前写旧索引库）→ 留底 `<父目录>/chilldoc-pre-restore/pre-restore_<stamp>.zip` → `datadir.INDEX_FILE` 必须存在 → 逐条写入（跳过 `stripNames`）→ `keystore.reloadDataDir(dir)` → 返回 `{ok, locked, dataDir}`。
   - `storage:restore` 改为委托本核心（`action:'从备份恢复'`、`source:'storage'`、`onPreBackup` 保留 `恢复前留底` 审计）——单一来源，不两套实现。
2. **迁移包格式** `electron/services/migrate-pack.js`（新建）：
   - `buildMigrationZip(dataDir, meta, pass)` = `zipBackup.backupAll(dataDir, pass, [{relPath:'migration.json', content}])`
   - 清单 `{ format:'chilldoc-migration', formatVersion:1, app, appVersion, exportedAt, accounts:[{id,name}], hasEncryptedDb }`
   - `readManifest(buf)`：缺失 `null`、坏 JSON `{__broken:true}`
   - `inspectMigrationZip(buf)` → `{ manifest, hasChecksums, needPass }`
3. **zip-backup** `backupAll(dataDir, pass, extraFiles)` 第三参：额外文件并入 `fileSums`（摘要）并作为缓冲条目写入 zip（`verifyBackupZip` 逐条校验不报多余）。
4. **IPC** `electron/ipc/migrate.js`（新建，`registerMigrate()`，`electron/ipc.js` 注册）：
   - `migrate:export`（需登录）：`persistNow` + `persistIndex` → `buildMigrationZip` → `saveFile`（默认名 `chilldoc-migration_v<ver>_<stamp>.zip`）→ 写盘 → `safeAudit('导出迁移包')` → 返回 `{path, accounts}`。
   - `migrate:pick`（`noLockGuard:true`）：`pickFile` → 读文件 → `inspectMigrationZip` → 显式拒绝：`__broken` 或 `format !== MIGRATION_FORMAT` → `errMigrateUnknownFormat`；`formatVersion > 1` → `errMigrateNewerVersion`；无清单且无 `checksums.json` → `errMigrateNotPackage`；旧全量备份 → `kind='backup'`。记 `pendingMigrate={file, kind, needPass}` 于主进程闭包（路径不进渲染层）→ 返回摘要（file/kind/needPass/appVersion/exportedAt/accounts/hasEncryptedDb）。
   - `migrate:import`（`noLockGuard:true`）：只取 `p.pass`（无路径参数）→ 无待导入 → `errMigratePickFirst` → `verifyBackupZip(buf, pass)` → 失败抛 `v.reason`（保留 pending 可改口令重试）→ `restoreRootFromZip(buf, {action:'换机迁移导入', source:'migrate', fileName})` → **成功后才** `pendingMigrate=null` → 返回 `{ok, locked, dataDir, kind}`。
   - 口令不落盘：通道不写文件、审计不记口令。
5. **preload** `electron/preload.js`：`migrateExport()`、`migratePick()`、`migrateImport(p)`。
6. **UI**：
   - `src/components/settings/MigrateModal.vue`（新建）：导出步（`doExport`）+ 导入步（`doPickOrImport`：首次选包→`picked`；`needPass` 显示口令框 `type=password autocomplete=off`；无需口令自动 `doImport`；成功后 `emit('done', r)`；失败 `toastErr`）。
   - `DataSection.vue`：`@click="$emit('migrate')"` 按钮「换机迁移向导」+ emits `'migrate'`。
   - `SettingsPage.vue`：`<DataSection @migrate="migrateOpen = true">` + `<MigrateModal … @done="onMigrateDone">`；`onMigrateDone` 清 `store.user` → `bootApp()` → `loadInfo()`。
   - `UserGate.vue`：注册态「导入已有数据（换机迁移）」按钮 `openMigrate` + `<MigrateModal … @done="onMigrateDone">`；`onMigrateDone` 清 `selected/error` → `reloadUsers()`。
7. **i18n 12 语**：`settings` 20 键（迁移向导）、`menu` 2 键（对话框标题）、`common` 4 键（错误）。繁体由 `gen-zhtw.mjs --write` 重算。

### 验收
- 迁移包 zip 可被 `verifyBackupZip` 校验通过；`inspectMigrationZip` 清单字段完整；坏清单 → `{__broken:true}`；旧全量备份 → `manifest:null`、`hasChecksums:true`。
- 导入通过共享核心且清单文件不落数据目录；`reloadDataDir` 为唯一入口。
- 契约：`electron/verify/beta545-migrate-wizard.test.mjs`。

### 不做
- 不做跨版本迁移数据兼容层（无历史迁移数据要迁）；不做多包合并；不做自动发现局域网设备。

## 四、任务 1.3 标准 Markdown 无损导出

### 目标
新增「标准 Markdown」导出：图片落 `assets/` 相对路径，自定义字段用 YAML front matter，Obsidian / Hugo 可直接读。

### 设计
1. **导出核心** `electron/services/export-text.js`：
   - `inlineToMd(html, decode=true, opts)`、`listToMd(listHtml, opts)`、`tableToMd(tb, opts)`、`htmlToMarkdown(html, opts)`：新增 `opts.onImage(src)` 回调，缺省行为完全不变（旧导出零变化）。
   - `yamlScalar(v)`：`JSON.stringify(String(v))` 作 YAML 双引号标量。
   - `stdMdName(title, used)`：非法字符 `[\\/:*?"<>|]` → `_`、截断 60、重名 `-2`。
   - `frontMatterMd(post, defs)`：`title/date/updated/region/category/tags/author`，`fields:` 下按 `defs` 代码写非空字段。
   - `buildStandardMd(posts, defs)` → `{ files:[{name, content}], assets:[{name, buffer}] }`；图片 `data:image/<ext>;base64,<b64>` → `assets/<sha256 前 12 位>.<ext>`（`jpeg→jpg`、`svg+xml→svg`，同图去重）；每篇正文 = `---\n<fm>\n---\n\n<body>\n`。
2. **通道** `electron/ipc/exports.js`：
   - `stdMdZip(posts, defs)`（`zipBackup` 打 zip：md + assets/）
   - `md:exportStandard`（批量）、`post:exportStandardMd`（单篇）
   - `share:exportDoc`：`kind` 白名单加 `'stdmd'`、`builders.stdmd`、`extOf.stdmd='zip'`、写盘走 zip 分支、标题/过滤器 `menu.exportStdTitle`
3. **preload/useExports/ShareMenu/页面**：
   - `preload.mdExportStandard` / `postMdExportStandard`
   - `useExports.exportStdMd` / `usePostExports.exportOneStdMd`
   - `ShareMenu` emits `export-stdmd`；`ACTIONS` 在 `md` 后插 `{ key:'stdmd', label:t('post.exportStdMd'), icon:DOC_FORMAT_ICON.stdmd }`
   - `DOC_FORMAT_ICON.stdmd = 'file-markdown'`（单一来源）
   - 宿主：`PostView`/`SearchPage`/`SettingsPage`/`LanShare` 均接 `export-stdmd`；`DataSection` 增 `export-stdmd` 按钮（`packExportStdMd`）
4. **i18n 12 语**：`post.exportStdMd`、`settings.packExportStdMd`、`menu.exportStdTitle`。

### 验收
- 含图 / 字段 / 任务列表 / 引用的文档在 Obsidian 打开无损（front matter 可读、图片显示）。
- 契约：`electron/verify/beta545-standard-md.test.mjs`（`buildStandardMd` 实测 + 接线 + i18n）。

### 不做
- 不改旧 `buildMd`（合集）行为；不做反向「标准 Markdown 导入」。

## 五、测试与台账

- 新建三份契约：`beta545-link-restore.test.mjs`（52 条）、`beta545-migrate-wizard.test.mjs`（103 条）、`beta545-standard-md.test.mjs`（85 条）；`scripts/run-tests.mjs` 注册（230 → 233）。
- 台账 `electron/verify/attribution-ledger.mjs`：`ROUND_MODEL[545]='deepseek-v4.1-flash'`、`R545` 段、4 个 i18n 派生段（post/settings/menu/common）。
- 历史契约随本轮同步：
  - `editor-toolbar.test.mjs`：第 3 节由「禁链接」翻转为「白名单恢复」；第 8 节 `dead` 去掉 `tbLink`、`fresh` 为链接 8 键。
  - `beta497-switch-audit-fix.test.mjs`：`storage:restore` 委托共享核心 + 共享核心内部不变量（双锚点）。
  - `standardize.test.mjs`：`TRANSLATION_EXEMPT` 加 `linkUrlPlaceholder`；`strip6` 剥离 `action: '…中文…'`。
  - `beta359-share-to-export.test.mjs` / `beta370-export-menu-unified.test.mjs`：`ALLOWED` 增 `post.exportStdMd`（同 Beta.450 登记 `exportTxt` 的惯例）。
- 门禁：`node scripts/run-tests.mjs` 233/233；`npm run lint` 0 error；`npm run build` 通过。
