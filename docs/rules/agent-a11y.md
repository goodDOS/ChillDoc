> 公开仓库内规矩副本（源自内部开发仓库 `.codebuddy/rules/agent-a11y/RULE.mdc`，不含私有内容，供测试按 public-repo-rules §4 读取）

<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 规矩新增：AI 结构化无障碍定为长期要求 -->
# AI 结构化无障碍规矩（用户明确要求，CloseBook.456 起长期有效）

## 用户原话

> 「评估所有页面都要为 ai 做结构化无障碍处理必要性（减少猜测消耗 token），有必要就全做并定为规矩」

## 结论：有必要，全做

**评估依据（联网对齐 2026-12-03）**

- W3C WAI-ARIA 1.2：accessible name 是元素名字，role 是类型，state 是动态属性；`button`/`textbox`/`combobox` 等交互角色明确 `name required`。原生语义不足时必须补 ARIA，而不是让辅助技术猜。
- web.dev《Build agent-friendly websites》(2026-04-01)：agent 通过截图 / DOM / **可访问性树**三条通道读页面，树是「忽略 CSS 视觉噪声、只看功能的高保真地图」；建议用语义 HTML、`label for`、`role`+`tabindex`、避免透明覆盖层（ghost element）、控件可见且 ≥ 8px²、布局稳定。
- Playwright Snapshot testing：aria snapshot 以 `role "name" [attribute=value]` 表达元素，是 agent 精确点击的依据；**没有 name 的控件在快照里只剩裸 role**，模型只能猜第几个。
- OpenAI 开发者 FAQ：ChatGPT agent 使用「与支持读屏相同的 ARIA 标签与角色」理解页面结构。

**对本项目的现实收益**：Agent 通过 MCP 工具操作界面时，若控件在树里是 `generic`，它只能截图猜坐标（token 高、易错、布局一变就失灵）；补齐后一次 snapshot 就能拿到「按钮 / 名称 / 状态」，直接点名操作。这与读屏用户的需求完全重合——**一份改动，两类受益**。

## 铁律（不变量）

> **任何用户或 AI 可交互的东西，在可访问性树里必须同时具备 role、accessible name、state。**

1. **原生优先**：能 `<button>` / `<a href>` / `<input>` 就别用 `div`。原生控件自带 role、name、键盘行为，AI 与读屏直接可用。
2. **不得有「隐形可点物」**：`div/span/li/tr/td/section/p` 上的 `@click` 必须补 `role="button"`（或 `link`）+ `tabindex="0"` + 可访问名称 + 键盘触发（Enter / Space）。`a` 无 `href` 的假链接同理。
3. **名称不靠猜**：每个 `<input>` / `<textarea>` / `<select>` 必须有可见 `<label for>`、包裹式 `<label>` 或显式 `aria-label`。`placeholder` 只是提示，不算名称。
4. **状态要暴露**：折叠/下拉 `aria-expanded`，选中 `aria-selected`，勾选 `aria-checked`，开关 `role="switch"`+`aria-checked`，禁用用原生 `disabled`。
5. **动态内容要可感知**：日志 `role="log"`、状态/错误/加载/空态 `role="status"` 或 `aria-live="polite"`。只靠颜色变化的状态必须同时有文字。
6. **不隐藏可交互内容**：`aria-hidden="true"` 不得包住可点元素；透明覆盖层不得盖住控件。
7. **纯图标按钮**：`aria-label`（走 `t()`）+ `title` 都要有；`.btn-icon` 保持 32×32（既有规矩，继续生效）。
8. **i18n 同步**：新增 aria 文案必须 12 语齐全，繁体走 `toTw` 机械转字形，不意译。

## 单一来源与门禁

- 判据模块：`electron/verify/agent-a11y-rules.mjs`（唯一实现，所有扫描与测试 import，禁止自写第二份）。
- 自动门禁：`electron/verify/agent-a11y.test.mjs`，已注册 `scripts/run-tests.mjs`，随 `npm test` 跑。
- 扫描范围：`src/pages/**/*.vue`、`src/components/**/*.vue`（从磁盘派生，不手抄清单）。
- **新增代码必须一次通过**；存量违规按本轮清单清零，不允许「先这样，以后再说」。
- 活性变异：门禁自身必须能被故意破坏的实现抓红，否则视为走过场。

## 装点式修复禁止

以下做法视为补丁式，禁止：

- 在运行时给所有 input 批量补 aria-label（应为源码里就写对）。
- 用 `filter` 把自己造成的例外排除掉。
- 声明 `EXPECTED_COUNT=0` 再校验等于 0（自证式）。
- 只给 AI 用的隐藏文本节点（既是 ghost content，也不帮读屏）。

## 交付自检

- [ ] `npm test` 全绿（含 agent-a11y 门禁）
- [ ] 新增/修改的 Vue 里没有新的 `generic` 可点物
- [ ] 新增 i18n 键 12 语齐全且繁体走 `toTw`
- [ ] 改动处逐段留模型名+型号+轮次注释（就近，不只在文件头）
- [ ] 窄窗/RTL 截图判断过（UI 改动时）

<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· CloseBook.456 · 规矩新增：AI 结构化无障碍定为长期规矩 -->
