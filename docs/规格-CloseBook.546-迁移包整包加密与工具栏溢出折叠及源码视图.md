# 规格 · CloseBook.546 · 迁移包整包加密 + 工具栏溢出折叠 + 富文本/源码视图

> 清单号 `CloseBook.546` = 轮次号 `Beta.546` · 型号：Tencent Hunyuan Hy（`deepseek-v4.1-flash`）
> 用户原话：「迁移包未加密做加密并同步到同类功能，写作工具栏工具溢出一行后多出的工具改为折叠小浮层菜单，折叠图标为3个圆点，参考 [Image] 折叠按钮右侧添加“富文本/源码预览模式”，另gridea-pro为何体积那么小，我们如何做到」

## 一、概念对齐（先联网，后落地）

| 概念 | 权威语义 | 本轮落点 |
| --- | --- | --- |
| 整包加密（envelope encryption / archive encryption） | 不是只保护摘要，而是把**内容与文件名整体**加密；口令经 KDF 派生密钥，认证加密（AEAD）防篡改；错误口令须明确失败 | `pack-protect.js` 新增 `ZIP_MAGIC = PACKZIP1` 与共享 `seal/open`：`scrypt` 派生 + AES-256-GCM，布局 `MAGIC(8)+salt(16)+iv(12)+tag(16)+ct`；迁移包/全量备份内层 zip 整包封进该容器，外层只留 `payload.enc` |
| 最小知识信封（manifest envelope） | 外层只放判断兼容性/是否需口令所需的最少明文元数据，敏感明细进密文 | 迁移包外层再留 `migration.json` 信封（不含 `accounts` 账户名明细，只留 `format/formatVersion/app/version/exportedAt/encrypted/accountCount/hasEncryptedDb`）；完整清单在加密内层 |
| Overflow Menu / Priority+ | 工具栏放不下的次要操作收进末尾「更多」按钮 + 浮层菜单，主操作常驻、不换行不横滚；菜单项图标 + 名称，可关闭可键盘操作 | `PostView.vue` 工具栏改 `tbItems` 数据驱动；`measureToolbar()` 按缓存宽累加，超宽前的项保留、其余进 `.tb-more-pop`；三点 `ellipsis` 图标按钮带 `aria-haspopup/aria-expanded`；Esc / 点外部关闭；沉浸胶囊保持全显 + `flex-wrap:wrap` 兜底 |
| Source Editing（源码视图） | 同一文档在所见即所得与 HTML 源码之间切换；切回富文本时应重新走净化/schema 校验 | 折叠按钮右侧 `editor-mode-switch`（eye / code，`aria-pressed` 反映当前态）；富文本 `EditorContent` 与源码 `<textarea class="editor-area editor-source">` 用 `v-show` 互切保留编辑实例；切源码 `editor.getHTML()`，切回 `safeHtml()` + `commands.setContent(clean,{emitUpdate:true})` 并同步 `contentHtml/writingStats/outline` |
| Feature Interaction（联动点） | 改一份产出一律检查所有消费端，避免断链 | 加密：`migrate:export` / `migrate:import` / `storage:backup` / `storage:restore` / `restore-root` / `preload` / 弹窗 / i18n 全线贯通；折叠：`tbItems` 单一来源同时驱动可见按钮与浮层，EmojiPicker 支持外锚，`watch(editing)` 退出复位，历史契约（editor-toolbar/beta405/477/424/432/503/545）同步 |

## 二、改动点

### A. 迁移包整包加密（AES-256-GCM，口令必填）

1. `electron/services/pack-protect.js`：新增 `ZIP_MAGIC='PACKZIP1'`；`seal/open` 抽出共享加密/解密；新增 `encryptZip(zipBuf, pass)` / `decryptZip(container, pass)` / `isZipEncrypted(buf)`；`encryptChecksums/decryptChecksums` 改为 `seal/open` 包装（旧 `PACKENC1` 兼容不变）。
2. `electron/services/migrate-pack.js`：`buildMigrationZip(dataDir, meta, pass)` 先 `backupAll(dataDir, undefined, [migration.json])` 得内层 zip；有口令时返回外层 zip：`payload.enc`（`encryptZip(inner, pass)`）+ `migration.json` 信封（无账户名明细、带 `encrypted:true` / `accountCount`）；无口令仍返回明文内层（兼容旧流程/测试）。`inspectMigrationZip` 返回 `{manifest, hasChecksums, needPass, encrypted}`（识别 `payload.enc`）。
3. `electron/ipc/migrate.js`：`migrate:export` 强制口令（空 → `common.errMigratePassRequired`，<8 → `settings.errPassMin8`），传 `buildMigrationZip(..., pass)`，审计记 `encrypted:true`；`migrate:pick` 账户数兼容信封 `accountCount`；`migrate:import` 用 `restoreRootFromZip(v.inner || buf, ...)`。
4. `electron/preload.js`：`migrateExport: p => call('migrate:export', p)`（透传口令）。
5. `src/components/settings/MigrateModal.vue`：导出区两次口令输入（`mg-export-pass` / `mg-export-pass2`，`type=password`、`autocomplete=off`），本地校验必填 / ≥8 位 / 一致后调 `A.migrateExport({ pass: p1 })`，成功清空字段；新增 5 个 i18n key（导出说明、备份口令标题/说明等）。

### B. 同步到同类功能（全量备份整包加密）

6. `electron/services/zip-backup.js`：`PAYLOAD_NAME='payload.enc'`；`backupAll(dataDir, pass, extraFiles)` 有口令时把 **全部文件 + 明文 checksums** 打成内层 zip 再整包封进 `PACKZIP1`，外层只有 `payload.enc`；无口令仍返回明文 zip（自动备份 `auto-backup.js` 与旧包兼容）。`verifyBackupZip(buf, pass)` 检测 `payload.enc` → 无口令返回 `errPackPassRequired`、错口令返回 `errPackPassWrong`、正确口令解出 `inner` 后按原 L1+CRC 校验，返回 `{ok, encrypted, inner}`；旧 L2 checksums 加密包仍兼容。`backupEncrypted(buf)` 识别整包加密。
7. `electron/ipc/storage.js`：`storage:restore` 改传 `v.inner || buf` 给 `restoreRootFromZip`（与迁移导入共用恢复核心）；`storage:backup` 原有口令参数直接走整包加密实现。
8. `electron/services/restore-root.js`：顶层出现 `payload.enc` 时直接抛 `common.errPackPassRequired`（防止误把未解锁密文当普通 zip 解压）。
9. `src/pages/SettingsPage.vue`：备份口令弹窗改用 `settings.backupPassTitle` / `backupPassDesc`（说明「设口令 = 整包 AES-256-GCM 加密；留空 = 仅校验」）。

### C. 工具栏溢出折叠（三点「更多」小浮层）

10. `src/pages/PostView.vue`：工具栏改数据驱动 `tbItems`（顺序/图标/文案 key/命令/激活态/禁用唯一来源；4 条分隔项 `sep:true`）；模板 `v-for` + `v-show="i < tbVisibleCount"`；末端 `.tb-btn.tb-more-btn`（`ellipsis` 图标、`aria-haspopup="menu"`、`:aria-expanded="tbMoreOpen"`）+ `.tb-more-pop`（`role="menu"`、`role="menuitem"`、图标 + 名称、`@mousedown.prevent`、点选执行 `runTbMore`）；`measureToolbar()` 缓存宽度测量（`ResizeObserver` + 窗口 resize），`store.immersive` 或未布局时全显，窄宽预留按钮宽并把末尾项收进浮层；Esc / 点外部关闭；`watch(editing)` 退出复位。
11. `src/components/post/EmojiPicker.vue`：`toggle(anchor)` 支持外部锚点（折叠后自身触发器不可见时回退到「更多」按钮位置）；`defineExpose` 暴露 `toggle`。
12. `scripts/gen-icons.mjs` + `src/components/icon-antd.js`：登记并生成 `ellipsis`（lucide ellipsis）与 `code`（lucide code）；新增 3 个 post i18n key：`tbMore` / `tbRichMode` / `tbSourceMode`。
13. `src/styles/base.css`：`.editor-bar` 定位上下文；`.editor-toolbar` 改 `flex-wrap:nowrap; overflow:hidden`（不换行不横滚）；沉浸态胶囊 `.editor-bar .editor-toolbar` 覆写 `flex-wrap:wrap` 全显兜底；新增 `.tb-more-btn` / `.tb-more-pop` / `.tb-more-item` / `.editor-mode-switch` / `.editor-source`（全走主题变量）。

### D. 富文本 / 源码视图切换

14. `src/pages/PostView.vue`：折叠按钮右侧 `editor-mode-switch`（eye = 富文本 / code = 源码，`aria-pressed`、`aria-label` 走 i18n）；`viewMode` / `sourceText` 状态；`setViewMode(m)`：rich→source 取 `editor.getHTML()`，source→rich 经 `safeHtml()` 复校 + `commands.setContent(clean,{emitUpdate:true})` + 同步 `contentHtml/writingStats/outline` + `bumpSelection()`；`onSourceInput` 同步源码到 `contentHtml` 并 `markDirty()`；只读账户或源码态下工具栏禁用；`<EditorContent v-show="viewMode === 'rich'">` 与 `<textarea class="editor-area editor-source" v-show="viewMode === 'source'" :readonly="!store.writable">`；退出编辑态复位为富文本并关浮层。

### E. 测试、台账与文档

15. 新建契约 `electron/verify/beta546-pack-encrypt-toolbar-overflow.test.mjs`（239 断言：整包容器实测/错口令/信封不泄漏账户名/恢复链路静态检查/UI 接线/Icons/工具栏与视图/Toolbar i18n 9 键 × 12 语），注册进 `scripts/run-tests.mjs`（233 → 234）。
16. `electron/verify/attribution-ledger.mjs`：`ROUND_MODEL[546]`、`R546` 段、3 个 i18n 派生段（`R546PostI18n` / `R546SettingsI18n` / `R546CommonI18n`）；同步更新 R477 / R545 失效锚点。
17. 历史契约适配：`editor-toolbar.test.mjs`（8 节改 tbItems/tbBlock 口径）、`emoji-picker.test.mjs`（v-for 窗口 + 源码态禁用）、`beta405-editor-toolbar-layout.test.mjs`、`beta477-editor-toolbar-wrap.test.mjs`（换行→单行+折叠口径）、`beta424-editor-immersive.test.mjs`、`beta432-immersive-fullscreen-writing.test.mjs`、`beta503-writing-enhance.test.mjs`、`beta545-migrate-wizard.test.mjs`。
18. 文档同步：README、`docs/REQUIREMENTS-MAPPING.md`、`docs/SECURITY.md`（新增 §9.2 整包加密）。

## 三、已知限制

- 迁移包强制加密；全量备份留空口令仍输出明文 zip（防损坏、不防读取），由设置页说明与自动备份兼容决定；用户如需机密性应在备份时设置口令。
- 文档包 `.chilldocpack` 维持原有口令加密 checksums（升级为整包加密不在本轮范围）。
- `auto-backup.js` 自动备份为无口令明文包（沿用现有行为）。
- 未做实机渲染冒烟（按规矩只跑静态契约 / lint / build），折叠测量与浮层样式待实机复核。
