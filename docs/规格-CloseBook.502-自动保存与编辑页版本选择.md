# 规格 · CloseBook.502 · 自动保存 / 书写设置 / 编辑页版本选择 / 图标居中

> 轮次 Beta.502。用户一次性提出四项：
> 1. 「图标没有处于外框的水平线中间」（工具栏截图）
> 2. 「给文档编辑加入自动保存功能……默认5分钟（识别到有变化就保存）」
> 3. 「在设置页添加书写项，在里面添加自动保存间隔时间设置，默认5分钟」
> 4. 「编辑页也可选文档版本」
> 外加收尾上一轮中断的 Beta.501 渐隐（已单独出 CloseBook.501 清单）。

## 一、概念联网对齐（concept-web-align 规矩）

| 概念 | 权威定义（检索结论） | 本轮决策 |
|---|---|---|
| AutoSave（自动保存） | dirty 标记解耦「变了」与「存了」：仅 `isDirty` 为真才写盘，保存后立即清标记；debounce + interval 双层，单纯 debounce 会漏掉长时间连续输入；定时器里不弹 UI/不弹对话框；切换/关闭强制落盘用静默纯写盘路径。三态机 unsaved→saving→saved。来源：CSDN《桌面应用自动保存不丢数据》、zread《自动保存与状态恢复》、RapidDev《How to Add Auto-Save》。 | 用现有 `snapshot` watch 做脏检查（已是「有修改才算脏」），间隔定时器只在该 Tab 脏时触发；静默保存路径不弹任何 dialog/toast 阻断、不退出编辑态；保存后重置基线并清脏标记。默认 5 分钟。 |
| Version History（版本历史） | 侧栏列出版本→点选只读预览→恢复；恢复生成一个新版本记录而非擦除历史，故可反复回退；当前最新版本禁用「恢复」；手误用 Undo 更快。来源：Jenni.ai / ONLYOFFICE / Insider One / Oviond 帮助中心。 | 编辑态复用现有 `VersionHistory` + `previewVersion`（只读弹层）+ `restore`（已实现「恢复生成新版本」，见 electron/db/posts.js）。编辑态恢复后需把编辑器内容/表单同步到恢复版本并重置基线，避免脏数据残留。 |

## 二、实现模型（先建模型再写码）

### 2.1 数据流与单一来源

```
设置页「书写」分区  ──settings:set──▶  db.settings(writing.autoSave / writing.autoSaveInterval)
        │                                        │
        │(广播 writing 变更)                     │ settings:getAll
        ▼                                        ▼
PostView 订阅 setting  ──▶  autoSave 定时器（脏时触发）
                                  │
                                  ├─ buildDraft()（唯一草稿构造）
                                  └─ A.postSave()（唯一写入通道）→ 成功后 editSnapshot=snapshot, clearDirty
```

### 2.2 自动保存静默路径（关键：不复用 doSave）

`doSave()` = `postSave` + `editing=false` + `load(id)` + `bus.emit(refresh)`，会把用户踢出编辑态并重置光标——自动保存**不能**走它。
新增 `autoSave()`：

1. 前置门禁：`editing && !busy && form.title && draftRegionId && store.writable && canEdit && isTabDirty(tabId)`，任一不满足直接跳过。
2. `draft = buildDraft()`（复用，不重写）。
3. `await A.postSave(draft)`（复用写入通道）；**不**查重（查重弹窗只在手动 save）、**不** load、**不**清 form、**不**改 editing。
4. 成功后：`editSnapshot.value = snapshot.value; clearDirty(tabId)`（把"已存"这一刻定为新基线，脏标记归零）；轻量状态提示（saved 态），不打断输入。
5. `bus.emit('refresh')` 让侧栏计数/版本列表同步（与手动保存同源）。
6. 失败：只记日志 + 保留脏标记（下次 tick 重试），不弹阻断弹窗。

### 2.3 定时器生命周期

- `watch([() => editing.value, autoSaveOn, autoSaveInterval], restartAutoSaveTimer)`：进入编辑态且开关打开时 `setInterval`，否则 `clearInterval`。
- 间隔 = `clamp(autoSaveInterval, 1, 120)` 分钟 × 60000（设置页限制范围，此处防御性 clamp）。
- `onBeforeUnmount` 清理定时器（standardize 检查卸载清理）。
- 多 Tab：每个 PostView 实例独立定时器，靠 `isTabDirty(props.tabId)` 只存自己那篇。

### 2.4 设置广播

自动保存开关/间隔是"编辑行为"配置，用户可能在设置页改完立刻回编辑页。方案：PostView 在编辑态每次 tick 前读 `store.settings`（全局共享，settings:getAll 已在启动/刷新时载入），设置页写完 `settings:set` 后更新 `store.settings`（DisplaySection 已有此模式），无需新增 IPC 广播通道。若 store.settings 尚未含键则用默认值（on=true, interval=5）。

### 2.5 图标居中

`.tb-btn` 现状：`min-width/height/padding/border` 齐全，但**无** `display:inline-flex; align-items:center; justify-content:center`，图标按 baseline 落在按钮框里偏上。加这三声明，一处修好全部 15+ 个 `.tb-btn`（举一反三）。截图证据：放大后撤销图标相对浅灰 hover 外框偏上约 2–3px。

### 2.6 编辑页版本选择

编辑态页头已有动作组（查找/草稿/模板/预览/另存/保存），在「预览」前加一枚 `clock` 图标按钮，复用 `post.versionHistory` 文案，点击 `showVersions = !showVersions`。编辑态的 `VersionHistory` 需要：
- `versions` 从 `post.value.versions`（已落库版本）来——编辑中未保存的改动不在版本列表里，符合"版本=已保存快照"语义。
- `previewVersion` / `openDiff` 只读，无需改。
- `restore` 是写操作且会 `post.value = p`；编辑态恢复后必须 `form` 各字段重新从恢复后的 `post.value` 灌入、编辑器 setContent、重置 `editSnapshot`、清脏，否则脏数据残留导致下次自动保存把旧内容写回。为避免与自动保存竞争，恢复期间暂停该 Tab 的自动保存（busy 已被 submit 占用，autoSave 前置门禁含 !busy 即可）。

## 三、联动点清单（feature-linkage 规矩）

| 产出源 | 消费端 | 断链风险 | 本次处理 |
|---|---|---|---|
| `writing.autoSave*` 设置 | 设置页 UI / store.settings / PostView 定时器 | 只写库不广播→编辑页用旧间隔 | 设置页写完更新 store.settings；PostView 从 store.settings 读 |
| `autoSave` 保存结果 | dirty 标记 / editSnapshot / 版本列表 / 侧栏计数 | 存了不清脏→反复存；存了不刷→版本列表旧 | 成功后重置基线+清脏+bus.emit(refresh) |
| `restore` 恢复结果 | form / editor / editSnapshot / 自动保存 | 恢复后脏数据残留→自动保存写回旧内容 | 恢复后同步表单+编辑器+基线+清脏 |
| 图标居中 CSS | 全部 `.tb-btn` 按钮 | 只改一处漏其它 | 改基类一处全覆盖，契约断言基类含 flex |

## 四、验收口径

- 契约：新增 beta502 系列（图标 / 自动保存 / 设置项 / 编辑页版本），各 RED→GREEN。
- 门禁：`npm test` 全绿、`npm run lint` 0 warning、`npm run build` 成功、归因门禁 0 失败。
- 不 commit/push（用户明确要求）；不打包（用户未说打包）。
