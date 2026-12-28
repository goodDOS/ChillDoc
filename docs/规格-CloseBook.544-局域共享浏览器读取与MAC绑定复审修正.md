# 规格 · CloseBook.544 · 局域共享浏览器读取 + 分享链接 + MAC 绑定复审修正

> 清单号 `CloseBook.544` = 轮次号 `Beta.544` · 程序版本 `0.9.0-Beta.390`（本轮未打包）
> 型号：Tencent Hunyuan Hy（`deepseek-v4.1-flash`）· 分支 `product`
> 用户原话：「1.出一个可执行发展方案 2.并检查上次“MAC 绑定导致换机即无法登录，改为账户级可选设置”代码有无纰漏 3.局域共享添加允许他人通过浏览器读取按钮，并生成分享链接，局域共享的ui要映射上去」

## 一、概念对齐（先联网，后落地）

| 概念 | 对齐到的权威语义 | 本轮落点 |
| --- | --- | --- |
| 设备绑定可配（device binding） | 把账号与硬件标识绑定是**可配策略**；「换机登录」要有一个明确出口 | Beta.543 已有 `accounts.mac_bound`；本轮复审修其纰漏（见 §二） |
| 只读分享 / capability URL（令牌链接） | 把「凭链接即可读」做成能力：链接自带令牌，服务端只认令牌。安全性取决于令牌不可猜 + 可撤销（轮换） | `browserLinks()` 生成 `http://<ip>:<port>/?token=<tk>`；令牌轮换即全部链接失效；页面内不存令牌（只从 URL 查询串读） |
| 能力开关（feature flag） | 新能力默认关闭，显式开启后才暴露路由，避免默认扩大攻击面 | `lan.browserRead` 默认 `0`；关时 `/` 仍发说明页、`/lan-web.js|css` 404，`/api/version` 能力位 `browserRead=false` |
| **Reactivity（实时联动）** | 开关/令牌变化要即时反映到 UI 与 API（`realtime-linkage`） | 五个回执（`getStatus/setEnabled/setAuth/regenToken/setBrowserRead`）统一带 `browserRead` + `browserLinks`；SharePanel 就地更新 |

## 二、A 项：Beta.543 MAC 绑定代码复审（发现 3 处纰漏，已修）

| # | 纰漏 | 证据 / 成因 | 修复 |
| --- | --- | --- | --- |
| 1 | **换机后重新开启绑定仍绑旧 MAC**：旧机注册的账户在另一台机器关闭绑定登录后，于新机点「开启绑定」→ 只写 `mac_bound=1`，`mac` 仍是旧机 MAC → 立即被 `MAC_BOUND` 锁在新机外 | `users:setMacBound` 只调 `ACC().setMacBound(uid, want)` | 开启前若 `cur.mac !== 当前设备 MAC`，先走 `ACC().rebindMac(uid, keystore.getMac(), {type:'password', password: pass})`（密码已验），回执带 `mac` + `rebound`；前端 `store.user.macBound`/`store.user.mac` 就地更新 |
| 2 | **开关意图被提交时状态反推**：旧实现 `submitMacBind` 用 `!store.user.macBound` 推导「想开还是想关」，弹窗期间若状态被别处改动会反向执行 | 意图未在点击时锁定 | 新增 `pendingMacBind` 在点击瞬间记意图；提交时优先取它；确认弹窗关闭即清空 |
| 3 | **语义误用**：UserGate「已关闭」徽标借用 `.badge-ai` 类（AI 徽标色），视觉语义说错话 | 复用错类 | 新增 `.badge-off` 中性徽标（`--text-2`/`--surface-2`/`--border`），组件改用；`components.css` 新增规则 |
| 4 | 判据分叉：`setMacBound` 手写 `on ? 1 : 0`，与 `isMacBound` 的「缺省/空按 1，仅显式 0 关」口径不同 | 两处归一 | 早退 `if (isMacBound(a) === !!on) return a;` 收敛到单一判据 |

**复审契约**：`electron/verify/beta544-mac-bind-review-fixes.test.mjs`（25 条）覆盖：换机关闭→异机登录→`rebindMac` 改绑→再开绑定→本机可登/旧机 `MAC_BOUND`、`mac_history` 留底；`setMacBound` 早退；IPC 块锚点（`rebindMac`、`cur.mac !== keystore.getMac()`、`let rebound = false;`、返回值形状）；前端 `pendingMacBind`；`badge-off` 与 `components.css`。

**影响面**：`users:setMacBound` 回执形状**加字段**（`mac`、`rebound`），原 543 契约只断言 `isMacBound` 不锁全串；全量 230 条复跑通过。
**回退**：删 `rebindMac` 调用与 `pendingMacBind` 即回旧行为（复现纰漏 1、2）；`.badge-off` 可留。

## 三、B 项：局域共享「允许他人通过浏览器读取」+ 分享链接 + UI 映射

1. **开关与存储**：`lan.browserRead`（`'1'` 才开，与 `allowCopy` 同口径）；运行态 `browserReadRuntime`（`lan-share.js` 内 `setBrowserRead/isBrowserRead`，`startShare` 传参 `browserRead` 初始化）。
2. **路由与页面**：
   - 根路径 `/`：`sendRootPage(res)` 首行 `if (browserReadRuntime) return sendBrowserPage(res);`——**保持 `if (p === '/') return sendRootPage(res);` 字面量不变**（`standardize` 契约），且仍在 `/api/` 守卫之前。
   - `sendHtml(res, html)` 成为全文件**唯一** `text/html` 出口（说明页、阅读页共用）；全文件 `'text/html'` 字面量只此一处。
   - 新增独立静态路由（仅开启时暴露，否则 404）：`/lan-web.js`（`application/javascript`）、`/lan-web.css`（`text/css`）。
   - 页面资源拆到 `electron/services/lan-web.js`：`PAGE_CSS`（含 `prefers-color-scheme: dark` 与 760px 响应式、字重走页面级 `--lw-fw-semibold` 自定义属性）、`pageHtml()`（外链资源，不内联 style/script）、`clientJs()`（只读 API、token 从 `URLSearchParams(location.search)` 取、白名单净化 `ALLOW_TAGS`/`cleanNode`、分区/列表/详情/分页/搜索/错误重试）。
   - 页面**不含令牌**：HTML/CSS/JS 三份资源均无 token，令牌由分享链接查询串带入。
   - `/api/version`：顶层与 `data` 均带 `browserRead` 能力位。
3. **分享链接单一来源** `browserLinks()`（`electron/ipc/lanshare.js`）：按 `getLanIps()` 逐个生成 `http://<ip>:<port>/?token=<tk>`（无网卡时 `127.0.0.1` 兜底）；`getStatus`（未就绪默认 `browserRead:false, browserLinks:[]`）、`setEnabled`、`setAuth`、`regenToken`、`setBrowserRead` 回执统一带 `browserRead`/`browserLinks`。
4. **IPC / preload**：新增 `lan:setBrowserRead`（锁库时抛 `common.errLanDbLocked`；写 `lan.browserRead`；`lanShare.setBrowserRead(on)`；已启用则 `restartShare()` 重建；写审计；返回 `{ browserRead, browserLinks }`）；`preload.js` 暴露 `lanSetBrowserRead`。
5. **UI 映射（SharePanel.vue）**：
   - 开关行 `.sp-row.sp-switch.sp-web`（在 `.sp-group` 内、认证/拷贝之后），确认弹窗（开启时 `danger:true`），回滚 `webSwitchEl` 勾选，toast。
   - 分享链接块 `.sp-token-block.sp-weblink`（仅 `status.browserRead` 显示）：标题 + `TokenField` 逐链接渲染（复制按钮 + `linkCopied`/`copyLinkFailed` toast）+ 提示 `webLinkHint`。
   - 状态同步：`toggleShare` / `toggleAuth` / `regen` 都更新 `status.browserLinks`；`toggleBrowserRead` 更新 `browserRead` 与 `browserLinks`。
6. **i18n（12 语）**：
   - `lanshare` 域新增 10 键：`webReadSwitch / webReadDesc / confirmWebReadOn / webReadOn / webReadOff / webLinkTitle / webLinkHint / copyLink / linkCopied / copyLinkFailed`。
   - `sys` 域新增 17 键：浏览器阅读页文案（`lanWebTitle` … `lanWebNext`）+ `lanPageBrowserHint`（说明页补充提示）。
   - `guide` 域 `f8Limit` 12 语更新口径（默认说明页；开启后分享链接可看）。
   - 繁体全部由 `node scripts/gen-zhtw.mjs --write` 重算（修 `sys.zh-TW.js` 二次转义复发）。
7. **新契约**：`electron/verify/beta544-lan-browser-read.test.mjs`（87 条）：真起服务（PORT 47461, TOKEN `TK-BROWSER-READ-544`）验证默认关 / 开启后阅读页与静态资源 / 资源不含令牌 / `new Function(js)` 可解析 / 401·200·404 / `text/html` 单一出口 / IPC·preload·SharePanel 静态映射 / 12 语键齐 / 指南新口径。
8. **门禁连带修正**：`font-weight-token.test.mjs` 加独立页面豁免（`lan-web.js` 用页面级自定义属性，不并入 `--fw-*`）；`beta401-share-drawer-tokens.test.mjs` 的子项组断言由「恰好 2」改为「恰好 3（认证/拷贝/浏览器读取）」。

## 四、验证点

1. 默认关：`/` 说明页、`/lan-web.js|css` 404、`/api/version` `browserRead:false`、`allowCopy` 不受影响。
2. 开启：`/` 阅读页 HTML；CSS/JS 可加载；无令牌 401、带 `?token=` 200；`/api/posts` 带信封；未知路径 404。
3. 关回：根路径回说明页、静态路由 404。
4. 令牌轮换 → 旧链接 401、`browserLinks` 新链接可用。
5. UI：开关行与链接块只在对应状态下显示；开启确认弹窗取消时勾选回滚；复制/失败 toast。
6. 543 复审：换机关闭登录→新机开启绑定→本机直接登录（不弹改绑）；旧机 `MAC_BOUND`；`mac_history` 留底。

## 五、影响面与回退

- **影响**：`lan-share.js` 根路径分支（内部委托，字面量保留）、新增两条静态路由、`startShare` 入参、`/api/version` 加字段、IPC 增通道、SharePanel 组内多一行（旧契约断言已同步）。
- **回退**：删 `lan-web.js`、路由两段、`setBrowserRead` 分支与 UI 行、`browserLinks` 字段即恢复 543 态；`lan.browserRead` 设置留库无影响。
- **未做**：分享链接过期时间、单链接撤销、阅读页图片 `/api/img` 白名单（记入发展方案 3.2 共享安全小修）。
- **已知限制**：开启后 `lanWeb*` 语言随服务端界面语言（不按浏览器 `Accept-Language`）；阅读页内联 base64 图片随正文随回，体积大但安全链一致。

<!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 新建规格：543 MAC 绑定复审修正 + 局域共享浏览器读取/分享链接/UI 映射 -->
