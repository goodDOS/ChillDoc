# 规格 · CloseBook.504 · 写作状态栏常驻提示 + 自动保存后刷新历史版本

> 轮次 Beta.504，型号 hy4flash-free。用户诉求原话：
> 「1. 打字机模式、段落统计、自动保存应在写作框右下角有常驻文案提示
>  2. 自动保存后立即刷新历史版本」
> 按 Superpowers 方法论：本规格 = 头脑风暴产物，先规格 → RED 契约 → GREEN 实现 → 门禁 → 验收。

## 0. 一句话

把编辑区右下角状态条从「只有字数/段落」补成「打字机模式 + 字数/段落 + 自动保存」四段常驻文案；并把自动保存成功后对版本列表的刷新从「发射后不管」改成「等待完成」，让用户立即在版本历史里看到新版本。

## 1. 概念联网对齐（concept-web-align 规矩）

| 概念 | 权威定义（联网检索结论） | 本轮据此的决策 |
|---|---|---|
| Status Bar（状态栏） | [LibreOffice Writer 官方指南](https://wiki.documentfoundation.org/images/archive/d/d2/20170302060750%21GS5204-GettingStartedWithWriter.pdf)：状态栏是底部常驻区域，持续显示文档信息（字数/字符数、插入模式、文档修改状态），随编辑实时更新；[Inkbreaker 编辑器文档](https://inkbreaker.com/support/docs/moving-around-the-editor)：status line 常驻显示 saving / saved / unsaved 状态与 word count。 | 状态条四段全部**常驻**（不是 hover 才出现、不是临时 toast），随 store.settings 实时更新；保存状态明确区分「开（含间隔）/关」。 |
| Feature Interaction（功能联动） | IETF draft-cl-sipping-fi-problem-00：两个功能共享状态时，改一处必须在所有消费处对齐，否则「各自都对、合起来错」。 | 自动保存的产出（新版本）→ 消费端（版本面板 `versions`）必须立即、传对；用 await 坐实这条联动，不让异步刷新悬空。 |

## 2. 现状事实（代码探查结论）

- 状态条 `PostView.vue:714` `.editor-status` 只有两段：`writingStats.chars`（字）、`writingStats.paragraphs`（段），`v-if="editing"`。
- 样式 `base.css:2321` `.editor-status`：`display:flex; justify-content:flex-end; gap:6px; font-size:12px; opacity:.65` —— 已是右下角常驻容器，本轮只加 content，不改布局。
- 打字机状态源：`store.settings['writing.typewriter'] === true`（writing 分区开关，Beta.503 建）；默认关。
- 自动保存状态源：`autoSaveEnabled()` = `store.settings['writing.autoSave'] !== false`（默认开）；间隔 `autoSaveIntervalMs()/60000`（默认 5、clamp 1–120）。
- 复用 i18n（12 语齐全，无需新增 key）：`settings.writingTypewriter`、`settings.writingTitle`（'自动保存'）、`settings.autoSaveIntervalUnit`（'分钟'）、`common.on`、`common.off`、`settings.writingWordCount`、`settings.writingParagraphs`。
- 版本刷新链：`autoSave()` 成功后 `bus.emit('refresh')`（2605）→ `bus.on('refresh', reloadCurrent)`（2981）→ `reloadCurrent()` 里 `versions.value = p.versions || []`（2974）。
- 事件总线 `bus.js:17` `emit()` 返回**各监听器返回值的数组**（可为 Promise），但当前 autoSave 未 await → 刷新是 fire-and-forget。

## 3. 根因分析

### 3.1 需求 1 不是 bug，是缺功能
状态条已具备常驻容器与字数/段落两段，缺的是「打字机模式」「自动保存」两项状态文案。属增量补全，不动既有两段。

### 3.2 需求 2 是功能联动断链
`autoSave()` 里 `bus.emit('refresh')` 没有 await。虽然 `reloadCurrent` 会更新 `versions`，但：
- 刷新是否被触发、何时完成，autoSave 不感知；
- 用户感知上「保存了但版本没立即刷出来」，尤其是快速连续自动保存时。
按功能联动规矩，产出端（autoSave 写盘）必须等消费端（版本列表）拿到新值才算闭环。**修法**：`await Promise.allSettled(bus.emit('refresh'))` —— 等待所有刷新监听器完成，且用 allSettled 保证某个监听器失败不阻断版本刷新。

## 4. 逐项设计

### 4.1 状态栏四段常驻文案
- 模板 `.editor-status`（`v-if="editing"`，保持常驻）四段：
  1. 打字机模式：`{writingTypewriter}:{on|off}`，状态取 `store.settings['writing.typewriter'] === true`。
  2. 字数：`{chars} {writingWordCount}`（既有）。
  3. 段落：`{paragraphs} {writingParagraphs}`（既有）。
  4. 自动保存：`{writingTitle}:{on|off}`，开时附间隔 `{n} {autoSaveIntervalUnit}`（n = `autoSaveIntervalMs()/60000`）。
- 文案走 `t()` **使用时求值**（i18n 规矩），不模块加载时固化；切换语言即时生效。
- 只读/不可写时正常显示（状态是设置项，与 writable 无关）。
- 不新增 i18n key：全部复用现有 12 语 key（已核对齐全）。

### 4.2 自动保存后立即刷新历史版本
- `autoSave()` 成功写盘、清脏后，把 `bus.emit('refresh')` 改为 `await Promise.allSettled(bus.emit('refresh'))`。
- `reloadCurrent` 更新 `versions.value`，版本面板（编辑态 Modal 里的 `VersionHistory`）/查看态侧栏立即拿到新版本。
- 不动 `editing`/`form`/editor 内容（保持 Beta.502「不踢出编辑态」语义）。

## 5. 功能联动点（feature-linkage 规矩）

```
autoSave() 写盘成功
   └─ await Promise.allSettled(bus.emit('refresh'))
         ├─→ reloadCurrent() → A.post({id}) → versions.value = p.versions  ★版本立即刷新
         ├─→ loadReminders() → 提醒列表（同源刷新）
         └─→ 其它 refresh 监听器
```
消费端逐一验：自动保存写盘后 `versions` 确实被重新赋值、`autoSave` 等待刷新完成、任一监听器异常不影响其余（allSettled）。

## 6. 复用与单一来源（no-duplicate-code / global-thinking-code）

- 状态源全部读 store.settings，不新增状态副本、不在组件内另存开关值。
- 刷新走唯一事件 `bus.emit('refresh')`，不另写一套版本重载函数——只把既有调用 await 化，不重复实现。
- i18n 复用现有 key，不新增、不手写繁体。

## 7. 质量门禁（每项是契约断言）

- 状态条四段文案锚点存在（打字机/字数/段落/自动保存），且保持 `v-if="editing"` 常驻。
- 文案走 `t()` 且用现有 key；未新增 i18n key（12 语零改动）。
- autoSave 内 `await` + `Promise.allSettled` + `bus.emit('refresh')` 三者同在、顺序正确。
- 不破坏 Beta.502 语义（不 `editing.value=false`、不 `load()`）、Beta.503 六项功能。
- 归因台账 R504 + 就近追溯注释；契约注册 run-tests.mjs。
- `npm test` / `npm run lint` / `npm run build` 全绿；归因门禁绿；standardize 绿。

## 8. 已知边界

- 按 delivery-process §4 不做真机验证，静态门禁 + 源码契约为准。
- 不打包（用户未说「打包」）、不 commit/push（用户明确「不要每次自动提交 github」）、不自动同步公开仓库。
- 版本仍为 0.9.0-Beta.384（打包时脚本递增）。
- `bus.emit` 的其它监听器异常由 allSettled 吞掉（不阻断版本刷新），但会在 bus 内 console.error，符合「静默失败不打断」的自动保存纪律。

## 改动追溯

Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.504 · 状态栏常驻提示 + 自动保存刷新规格（concept-web-align：Status Bar / Feature Interaction）。
