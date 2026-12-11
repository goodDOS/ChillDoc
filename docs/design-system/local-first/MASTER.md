<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 设计系统全局真理源 -->
# ChillDoc · 设计系统（MASTER）

> 本文件是本程序界面设计的**全局真理源**。页面级覆盖写在 `pages/*.md`，页面文件优先，未定义处回落本文件。
> 轮次：CloseBook.456 · 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）

## 定位

本地优先的桌面文档工作台。用户在这里长时间写作、归档、检索；界面是**工具**，不是营销页。
品类归属：Tech/SaaS · Productivity · Local-first knowledge management。

## 五域检索结论（按 skill 流水线）

| 域 | 结论 | 依据 |
|---|---|---|
| 产品类型 | 桌面文档管理 / 本地知识库 | 长时间停留、高频键盘操作、信息密集 |
| 风格 | **克制的企业工具**：细边框、浅层级、毛玻璃浮窗、无装饰性插画 | 与既有 12 语 / 多主题系统一致；换风格会与现有主题分叉 |
| 配色 | **只用主题 token**，不新增颜色 | 用户规矩「主题只改色，不改结构」；新增硬编码色 = 主题残色 |
| 排版 | `--font-ui` 正文 + `--font-mono` 状态值/日志/代码 | 最多两族；中文注意 fallback |
| 模式 | 工作台三段式：**身份 → 实时流 → 控制**；设置页：**状态 → 配置 → 边界** | 工具型界面，用户先确认「谁在动我的库」，再看「做了什么」，最后才是「怎么停」 |

## 全局规则

1. **token 唯一**：颜色、字号、字重、圆角、间距一律取 `src/styles/themes.css` / `base.css` 的 CSS 变量。禁止硬编码十六进制。
2. **共享外壳唯一**：浮窗一律 `<FloatShell>`，不在子浮窗重写 `.float-log`。
3. **状态必须可见且可读**：绿点=活跃、灰点=上次/断开；状态变化同时进 `aria-live`，不只靠颜色（色盲可用）。
4. **动效**：淡入淡出 ≤ 0.2s；`prefers-reduced-motion` 下禁用；按钮不做按下缩放（用户明确否掉）。
5. **AI 结构化无障碍**：见 `.codebuddy/rules/agent-a11y/RULE.mdc`。可访问性树里每个可交互元素必须有 **role + name + state**。
6. **弹性文本**：窄窗/放大/RTL 下关键文字不截断，长标题换行不用 `<br>`。

## AVOID（反模式，逐条对照）

- AI 紫粉渐变、霓虹色、重拟物、大阴影堆叠 —— 与工具品类不符。
- 给某个模块单独加一套配色/字体 —— 与多主题系统分叉。
- 纯图标按钮无 `aria-label` —— 读屏与 AI 都读不到。
- 可点击的 `div/span/tr` 无 `role`/`tabindex` —— 在可访问性树里是 generic，AI 认为「没有可点的东西」。
- hover-only 操作、透明覆盖层遮住控件（web.dev 称 ghost element）。
- 只靠颜色传达状态（必须配文字/形状）。
- 动态区域无 `aria-live` —— 状态变化对 AI 不可感知。
- 硬编码 UI 文案；所有文案走 12 语 i18n，繁体由 `toTw` 机械转字形。

## 交付前检查表

- [ ] 无 emoji 当图标（用项目图标库）
- [ ] 对比度 ≥ 4.5:1（正文）/ ≥ 3:1（大字）
- [ ] 焦点态可见
- [ ] 窄窗（最小尺寸）与 RTL 实测不溢出
- [ ] 弹性文本：缩放/换行不截断
- [ ] 动效可取消
- [ ] 语义标签 + role + accessible name + state 齐全
- [ ] 本文件 AVOID 逐条对照通过

## 参考（联网对齐，2026-12-03）

- W3C WAI-ARIA 1.2：accessible name / role / state 的规范定义；`button`、`textbox` 等交互角色 `name required`。
- web.dev《Build agent-friendly websites》(2026-04)：可访问性树是「忽略 CSS 视觉噪声的高保真地图」；建议语义 HTML、`label for`、`role`+`tabindex`、避免 ghost element、控件 ≥ 8px²、布局稳定。
- Playwright Snapshot testing：aria snapshot 以 YAML 表达 `role "name" [attribute=value]`，是 agent 定位元素的依据。
- OpenAI Publishers & Developers FAQ：ChatGPT agent 使用「与读屏相同的 ARIA 标签与角色」理解页面。
