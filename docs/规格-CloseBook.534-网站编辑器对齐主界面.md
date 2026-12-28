# 规格 · CloseBook.534 · 网站导出编辑器对齐主程序界面

> 清单号 `CloseBook.534` = 轮次号 `Beta.534` · 型号 Tencent Hunyuan Hy（`deepseek-v4.1-flash`）· 分支 `product`
> 用户反馈（截图）：「网站编辑器底部有不明遮挡；编辑器设计风格改为对齐程序主界面布局与样式（简介线条，不要搞那么多框框）；窗口尺寸与主程序一致（太小影响预览）；文章选择是浮层面板不是选择器面板；取消套用程序皮肤开关，重复项。」

## 一、目标与非目标

- **目标**：网站导出编辑器的视觉语言与主程序设置页统一（少框、细线、同信息密度）；工具独立窗口默认尺寸=主程序；删除与主题下拉重复的「套用程序皮肤」开关。
- **非目标**：不改导出产物结构、不改方案数据格式（`useSkin` 序列化仍恒 true，导出仍套当前主题）、不改文章选择浮层（Beta.529 已实现，本轮保持）。

## 二、视觉系统契约

| 项 | 规则 | token / CSS |
|---|---|---|
| 分区标题 | 细线左侧强调条，无 card 外框 | `.se-block > h3::before` 3×12px accent |
| 分隔线 | 1px 主题边框，不发光不阴影 | `--se-hair: 1px solid var(--border)` |
| 顶栏 | 底部 1px 细线（主界面页头同款），去掉 card 框 | `.se-topbar { border-bottom: var(--se-hair) }` |
| 预览 | 单细线边框、填满剩余高度、下沿与视口齐平 | `.se-preview { border: var(--se-hair) }` |
| 底部安全距 | 编辑器根 `padding-bottom:8px`，结果条独立流动行 | `.se-editor { padding-bottom: 8px }` |
| 控件列 | 沿用设置分区 `.ctrl` 规格（flex/gap 10/可换行） | `.ctrl` |
| 窗口尺寸 | 默认 1280×840，最小 960×620（与主程序一致） | `TOOL_W/H`、`TOOL_MIN_W/H` |

## 三、结构变化

- 根：`class="tool-sec site-export se-root"` —— `se-root` 承载 flex 列 + 底部防遮挡。
- 左栏：每区 `.sec .se-block` 细线分区 + `.kv` 细线行，不再每区套 card。
- 设置面板：`.tw-body` 内边距 `20px 24px 40px` 对齐主界面 `.main`，flex 列铺满；`.tw-panel` `flex:1 1 auto; min-height:0`，让编辑器 grid 按视口分配两栏高度。

## 四、状态与内容契约

- `useSkin` 不再作为可选项（主题下拉已表意），`snapshot()` 序列化恒 `useSkin:true`。
- 主题下拉 `themeKey` 仍常显；删开关不删功能。
- i18n：tools 域 12 语删除 `applySkin` 键；繁体由 `gen-zhtw.mjs` 机械转写。

## 五、验收与证据

见 `验收清单-CloseBook.534-网站编辑器去框化与工具窗尺寸.md`。门禁：`beta534-site-editor-mainstyle.test.mjs` + 归因门禁 + `npm test` / `npm run lint` / `npm run build`。

## 六、改动追溯

- 逐段就近追溯：`SiteExportPanel.vue` / `ToolWindow.vue` / `window.js` / tools 12 语文件头索引行均标注 Beta.534。
- 台账：`attribution-ledger.mjs` `ROUND_MODEL[534]` + `R534` + `R534I18n` 并入 `LEDGER`。
- 历史锚点同步（Beta.535 补做）：Beta.534 改 DOM/CSS 结构使 R515/R528/R529 各一条样式/根 class 锚点失效，按 R423/R430 先例移除并注明承接段。
