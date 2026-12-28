# 规格 · CloseBook.521 · 网站导出预览窗：编辑态实时更新

> 轮次 Beta.521，型号 deepseek-v4.1-flash。
> 用户原话（2026-12-17）：「网站编辑器预览窗是编辑态实时更新预览（选项变动触发刷新）」

## 一、概念对齐（concept-web-align）

| 概念 | 权威语义（参考） | 本实现决策 |
|---|---|---|
| **Live preview（实时预览）** | Sanity「Live preview definition」：*Live preview is about seeing changes* —— 编辑动作**立即反映**在预览中，**消除手动刷新/重建**；Contentstack：任何修改「immediately reflected in the preview」「eliminates the need to manually refresh」。Gatsby CMS Previews：CMS 内容变化（输入自动保存/发布）即触发预览构建 | 网站导出面板任何**影响预览的选项变动**（皮肤/主题/毛玻璃/站点信息/导航模式/结构开关/SEO 字段/导出形态/选中文档集）→ 自动重建并推送到已打开的预览窗；不再依赖手动点「重新生成预览」 |
| **防抖（debounce）交互** | 连续输入（如站点标题、域名、自定义 head）若每次击键都重建会产生无谓构建与画面闪烁；实时预览实现通常合并高频输入，只保留最后一次 | 300ms 交互防抖（具名常量 `PREVIEW_DEBOUNCE_MS`），选择类改动同样走这一防抖；属 realtime-linkage「交互防抖」范畴，不是数据轮询 |
| 实时联动分级（realtime-linkage） | 新增联动从 **A 级（响应式派生 + 事件广播）** 起步；B/C 级轮询需理由 | 面板 `computed previewKey` 响应式派生 → `watch` 触发（A 级）；主进程 `sitePreview:data` 推送刷新预览窗；窗口关闭用主进程 `sitePreview:closed` 事件回推（A 级事件），非轮询 |

## 二、行为规格

1. **触发源**：`previewKey = JSON.stringify({ useSkin, themeKey, pickedIds, cfg })`（`cfg` 含导出形态、站点信息、导航模式、站点结构、各开关、SEO/统计、外观覆盖）；任一变化即调度实时预览。
2. **前提**：仅当预览窗**当前打开**（`previewOpen === true`）且导出形态可产出 HTML（`cfg.exportForm !== 'source'`）时才重建；否则跳过，不产生无谓 IPC。
3. **防抖**：每次调度先清旧定时器，再等 `PREVIEW_DEBOUNCE_MS = 300` 后执行；窗口关闭 / 卸载组件 / 重新点「独立窗口预览」时清定时器。
4. **执行**：构造当前配置的 payload（与「独立窗口预览」同一构造函数 `previewPayload()`：`scope/ids/opts(+labels,navMode)/themeKey`）→ `siteExportPreviewGenerate`（主进程纯内存构建 → `setSitePreviewHtml` → push `sitePreview:data` 刷新预览窗）；返回 `open` 字段回写 `previewOpen`（若窗口已被关闭则停表）。
5. **失败静默**：无文档可预览（`No documents to preview`）等失败保留上一次预览，不弹 toast、不打断输入。
6. **窗口关闭通知**：主进程预览窗 `closed` 事件 → 向主窗口发 `sitePreview:closed`；面板订阅后 `previewOpen=false` 并清 pending 定时器（preload 提供可退订的 `onSitePreviewClosed`）。
7. **手动刷新仍可用**：预览窗「重新生成预览」按钮仍走 `sitePreview:regenerate-request` → 面板 `regeneratePreview()`；此时用当前面板配置构造最新 payload（不再依赖可能过期的 `lastPreviewPayload`）。
8. **「独立窗口预览」初开行为不变**：生成当前配置预览 → 打开/聚焦预览窗 → `previewOpen` 按返回 `open` 置真 → toast 提示。
9. **`source`（仅内容源）形态**：无 HTML 预览，实时刷新跳过（保持上一份预览内容）；按钮仍禁用。

## 三、涉及文件

- `src/components/tools/SiteExportPanel.vue`：`previewPayload()` 抽出、`openPreviewWindow`/`regeneratePreview` 改用当前配置、`previewKey` + `watch` + `scheduleLivePreview()` 防抖、`previewOpen`、订阅 `onSitePreviewClosed`、卸载清理。
- `electron/ipc/site-export.js`：`siteExport:previewGenerate` 返回值加 `open: !!win.getSitePreviewWindow()`。
- `electron/window.js`：预览窗 `closed` 时向主窗口 send `sitePreview:closed`。
- `electron/preload.js`：`onSitePreviewClosed`（返回退订函数）。
- `electron/verify/beta521-live-preview.test.mjs`（新建并注册）、`attribution-ledger.mjs`（ROUND_MODEL[521] + R520 之后新增 R521 段）、规格与本清单。

## 四、验收标准

1. 面板存在 `previewKey`（含 useSkin/themeKey/pickedIds/cfg）、`watch(previewKey, …)`、`PREVIEW_DEBOUNCE_MS = 300`、`scheduleLivePreview`（清旧定时器 → 判 `previewOpen` 与 `exportForm !== 'source'` → 调 `siteExportPreviewGenerate` 并回写 `open` → 失败静默）。
2. `openPreviewWindow` 成功后 `previewOpen = !!(r && r.open)`；关闭事件到达后 `previewOpen=false` 且清定时器；`onBeforeUnmount` 清定时器 + 退订。
3. `siteExport:previewGenerate` 返回 `open`（布尔，窗口存在性）；`window.js` 的 `closed` 向 `state.win` 发 `sitePreview:closed`；preload `onSitePreviewClosed` 返回 `removeListener` 退订函数。
4. `regeneratePreview` 与 `openPreviewWindow` 用同一 `previewPayload()` 构造当前配置（单一来源，不重复拼 payload）。
5. 旧契约不回归：`beta518-site-preview-window`、`beta520-tab-state-export-form` 及全量 `npm test` 220 / 0；归因 / standardize / i18n / a11y / lint / build 全过。

## 五、非目标

- 不做「预览窗内直接编辑内容」的可视化编辑（visual editing）；不做预览窗与主窗的选区联动滚动。
- 不引入轮询保底；预览窗未打开时不后台预构建。
- `source` 形态（仅内容源）无 HTML 站点，不做内容源实时预览。

## 改动追溯

Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· CloseBook.521（Beta.521）· 规格：预览窗编辑态实时更新（Live preview 语义对齐 + A 级响应式 watch + 300ms 交互防抖 + 窗口关闭事件回推）。
