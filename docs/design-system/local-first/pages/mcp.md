<!-- 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · MCP 页面覆盖（优先于 MASTER） -->
# 页面覆盖：MCP（工作台浮窗 / 设置页 / 删除确认框）

> 轮次：CloseBook.456 · 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）
> 本文件只写 MCP 页面相对 MASTER 的覆盖；未写处回落 MASTER。

## 信息层级（为什么这样排）

MCP 是「外部 AI 能操作这台机器的文档库」的通道，用户第一关切不是参数，而是**谁在动、动了什么、我怎么停**。

### 1. 工作浮窗：身份 → 记录 → 控制

| 区 | 内容 | 决策理由 |
|---|---|---|
| 身份卡 | 状态点 + 接入程序 + 模型 + 当前/上次 | 程序与模型不随日志滚走；灰点=上次接入，不说「当前」以免误以为还连着 |
| 记录区 | 工作日志，按级别着色、时间戳弱化 | 原实现是一整串等宽文本，级别与正文混在一起；分层后一眼定位 ERROR |
| 控制区 | 暂停/继续、终止、epoch | 两个按钮成组，状态文字单独在右；`data-mcp-id` 保留供 AI 远程点击 |

### 2. 设置页：状态 → 配置 → 边界

- 顶部状态条把「运行/停止」与「接入方/模型」放在同一视觉行，开关独立成块。
- 全权调试模式用 `--danger` 边框强调（它是唯一能绕过码校验的开关）。
- 端点/令牌/客户端配置保持原顺序，但每块加 `role="group"` + `aria-labelledby`。
- 末尾安全边界提示常驻，不随开关隐藏。

### 3. 删除确认框：谁要删 → 删什么 → 后果

- 标题来自主进程读库，不接受 AI 自述。
- 对象块整块高亮；模型名单独一行，标签不带 `{model}` 占位（Beta.455 截图实证）。
- `role="alertdialog"` + `aria-modal="true"`，焦点落在「拒绝」上（破坏性操作默认安全项）。

## 本页专属 token

不新增颜色/字体。仅复用：

```
--surface / --surface-2 / --surface-3 / --border
--text / --text-2 / --text-3
--ok / --ok-weak / --warn / --warn-weak / --danger / --danger-weak
--radius / --radius-sm  --font-ui / --font-mono
--fs-base / --fs-sm  --fw-normal / --fw-semibold
```

## AI 结构化无障碍覆盖

| 元素 | role | name | state |
|---|---|---|---|
| 浮窗日志区 | `log` | `aria-label`=MCP 工作日志 | `aria-live="polite"` |
| 身份卡 | `group` | 程序/模型拼接 | 状态点 `aria-hidden`（文字已表达） |
| 暂停/终止 | 原生 `button` | `aria-label` + `data-mcp-id` | `disabled` 由原生暴露 |
| 状态开关 | `switch` | 可见文字即 label | `aria-checked` |
| 确认框 | `alertdialog` | 标题 | `aria-modal="true"` + `aria-describedby` |

## AVOID（本页）

- 不把日志继续塞进一个无结构字符串块（AI 读不出级别）。
- 不给 MCP 单独做深色/彩色皮肤。
- 不在确认框里出现 AI 自述的对象名。
- 不用 `title` 代替 `aria-label`（title 在快照里优先级最低，且触屏无悬停）。
