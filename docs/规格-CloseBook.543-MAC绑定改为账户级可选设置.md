# 规格 · CloseBook.543 · MAC 绑定改为账户级可选设置

> 清单号 `CloseBook.543` = 轮次号 `Beta.543` · 程序版本 `0.9.0-Beta.390`（本轮未打包）
> 型号：Tencent Hunyuan Hy（`deepseek-v4.1-flash`）· 分支 `product`
> 用户原话：「MAC 绑定导致换机即无法登录，改为账户级可选设置」

## 一、概念对齐（先联网，后落地）

| 概念 | 对齐到的权威语义 | 本轮落点 |
| --- | --- | --- |
| **设备绑定（device / machine binding）** | 把账户凭据与一台设备的硬件标识（MAC）绑定的认证策略；业界（零信任访问、企业管理）通常做成**可配策略**而非写死硬约束 | `accounts.mac_bound` 列（1 绑定 / 0 不绑定），默认 1（存量账户零迁移、默认安全）：关闭后该账户换机只验登录密码，不再触发 `MAC_BOUND` |
| **账户级设置（per-account setting）** | 与 Beta.348 的 `ui_theme` / `ui_lang` 同模式：登录时业务库尚未打开，身份相关设置必须放索引库 `accounts` 表 | 开关存 `accounts.mac_bound`，不落业务库 `settings`；由 `state.account` / `finishLogin` / `boot gate` / `accounts:list` 四处同源带入 `macBound` |
| **最小权限变更** | 关闭绑定只放宽「哪台设备能登录」，不动密码、安全问答、操作码、数据库加密口令 | `verifyLogin` 仅把 `a.mac !== mac` 改为 `isMacBound(a) && a.mac !== mac`；其余校验零改动 |

## 二、改动点

1. **数据层 `electron/db/accounts.js`**：
   - `CREATE TABLE accounts` 增 `mac_bound INTEGER DEFAULT 1`；`migrateIdx()` 增 `add('mac_bound', 'INTEGER DEFAULT 1')`（存量库补列后取默认值 1，行为与改前一致）。
   - `createAccount({ ..., macBound })` 显式写 `mac_bound`（缺省 `true` → 1）。
   - 新增单一判据 `isMacBound(a)`（字段缺失/空值按 1 偏安全；仅显式 `0` / `'0'` 视为关闭）与 `setMacBound(id, on)`（写列 + `event` 事件链落固定中文 action 标识）。
   - `verifyLogin` 改为 `if (isMacBound(a) && a.mac !== mac)` 抛 `MAC_BOUND`；关闭后换机凭密码登录。
   - `listAccounts()` SELECT 增 `mac_bound`。
2. **IPC / preload**：
   - 新增 `users:getMacBound`（`noLockGuard`，登录门也能读）与 `users:setMacBound`（仅当前登录账户可写，先 `verifyPassword` 验当前密码，失败抛 `errOldPwdWrong`；成功后 `persistIdx` + 业务库 `safeAudit`）。
   - `accounts:list`、`finishLogin` 登录载荷、`boot` gate 账户列表、`keystore.openAccount` 的 `state.account` 均带 `macBound`（统一由 `isMacBound` 派生，单一来源）。
   - `preload` 暴露 `getMacBound` / `setMacBound`。
3. **界面**：
   - `src/components/settings/AccountSection.vue`：在「账户与设备绑定」卡内新增一行开关（状态徽标 + 开启/关闭按钮 + 说明），切换前弹 `VerifyPassModal`，验当前密码后调 `A.setMacBound`，就地更新 `store.user.macBound`。
   - 新建 `src/components/settings/VerifyPassModal.vue`：复用共享 `Modal` + `SecretInput`，确认时把密码交回调用方（主进程校验，弹窗不自行验密）。
   - `src/components/UserGate.vue`：对已关闭绑定的真人账户打「已关闭」徽标（来自 boot 载荷 `macBound`）；默认开启的 `MAC_BOUND → RebindMacModal` 改绑路径保留不变。
4. **i18n**：`settings` 域 12 语新增 10 键（`macBindTitle` / `macBindOn` / `macBindOff` / `macBindEnable` / `macBindDisable` / `macBindDesc` / `macBindVerifyTitle` / `macBindVerifyDesc` / `macBindEnabledToast` / `macBindDisabledToast`）；繁体由 `gen-zhtw` 机械转写。
5. **文档同步**：`README.md`、`docs/SECURITY.md`、`docs/REQUIREMENTS-MAPPING.md` 中「换机无法登录」的旧口径改为「账户级可选，默认开启」。

## 三、验证点（新契约 `beta543-mac-bind-optional.test.mjs`，55 条）

1. 默认开启：新账户 `isMacBound=true`，本机 MAC 登录通过，别机 MAC 抛 `MAC_BOUND`。
2. 关闭后：别机 MAC + 正确密码可登录；错密码仍被拒（错误码不是 `MAC_BOUND`）；重新开启后再次拦截。
3. 存量库：老行补列后 `mac_bound=1`；字段缺失/空值按开启处理；显式 `0` 才视为关闭。
4. IPC 与联动：`getMacBound`/`setMacBound` 注册与验密；`accounts:list` / boot gate / finishLogin / `state.account` 四处带 `macBound`。
5. UI：AccountSection 开关行、VerifyPassModal（复用 SecretInput 与 Modal）、UserGate 徽标；12 语 10 键与繁体转写。
6. 台账与 run-tests 注册。

## 四、影响面与回退

- **回退**：把 `verifyLogin` 改回 `if (a.mac !== mac)` 即恢复写死绑定；`mac_bound` 列保留不影响旧逻辑。
- **未做**：不提供「免密跨机」——任何情况下登录密码仍是必选；关闭绑定不放松删除/清空的操作码验证与加密口令。
- **已知坑（已处理）**：`gen-zhtw --write` 会把 `sys.zh-TW.js` 的 `mcpConfirmSuffix` 中已转义的单引号再次转成 `\\'`，导致 `require` 语法错误；本轮重跑同步后已修复回单层转义并验证 `node --check` 通过。

<!-- 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 新建规格：账户级可选「登录绑定本机」 -->
