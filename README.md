# ChillDoc

> 单机文档管理软件（Windows 桌面端）· `0.9.0-Beta.391`
>
> Electron 30 + Vue 3 · 分区/分类两级归档 · 全局标签 · 自定义字段 · 富文本编辑 · 文档包导入导出 · 全文搜索 · 版本历史 · 回收站 · 操作审计链 · AES-256-GCM 透明加密 · 局域只读共享 · 本地 MCP 接口 · 9 套主题 · 12 种语言

**数据全部存在本机，不联网、不上传、不依赖任何服务端。**

公开源码仓库：<https://github.com/goodDOS/ChillDoc>（只含源文件，开发中改动先落私有仓库 goodDOS/ArchiveStudio）

---

## 目录

- [这是什么](#这是什么)
- [功能](#功能)
- [快速开始](#快速开始)
- [技术选型](#技术选型)
- [项目结构](#项目结构)
- [数据与安全](#数据与安全)
- [开发](#开发)
- [打包与产物](#打包与产物)
- [交付流程](#交付流程)
- [文档](#文档)
- [常见问题](#常见问题)
- [许可](#许可)

---

## 这是什么

一个给个人或小团队用的**本地文档库**。

文档按「**分区 → 分类**」两级组织：分区是最大的归属（比如「产品资料」），分类是分区下的细分（比如「需求文档」）。标签是**全局平级**的，横跨所有分区（比如「待评审」），不承担归属含义。每个分区可挂自己的**自定义字段**，字段既能用来填表，也能用来筛选和查重。

编辑体验参照 WordPress：标题下就是正文，工具栏在顶部，写完直接保存，不需要「打开文件 → 另存为」。

**适合**：个人资料归档、小团队内部文档、需要离线保存的敏感资料。
**不适合**：多人实时协作（无服务端，局域共享是**只读**的）、海量文件管理。

---

## 功能

### 组织与检索

| 功能        | 说明                                                                                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 分区 / 分类 | 两级归属。分区可自定义**名称、编码与配色**（不支持自定义图标）                                                                                                |
| 全局标签    | 跨分区通用，提供标签云，可按标签筛选                                                                                                                          |
| 自定义字段  | 每个分区可挂自己的字段定义，**6 种类型**：`text` 单行、`textarea` 多行、`number` 数字、`date` 日期、`select` 下拉、`url` 链接；支持「必填」与「唯一（查重）」 |
| 全文搜索    | 覆盖标题、正文纯文本层、自定义字段值、作者名，子串匹配（`LIKE`），可按日期区间 / 分区 / 分类 / 标签 / 字段 / 作者 / 来源组合筛选；选完筛选项即自动加载        |
| 版本历史    | 每次保存留快照，可查看任一版本并回滚                                                                                                                          |
| 回收站      | 删除为软删除（`deleted_at` 标记），可还原                                                                                                                     |

### 编辑

- 富文本编辑器（Tiptap 3 / ProseMirror），工具栏按主流文字工具分组排列：撤销 / 重做、标题层级、加粗、斜体、删除线、无序 / 有序列表、引用、行内代码、代码块、水平线、任务列表、插入/编辑链接、表情符号、表格、图片、清除格式；**放不下的工具自动折叠进末尾「更多」三点浮层**（单行不换行不横滚，点选执行、Esc/点外关闭；沉浸态全显）；折叠按钮右侧可切换**富文本 / 源码视图**（源码态可直接编辑 HTML，切回经白名单净化复校）
- **图片以 base64 直接内联进正文**，不产生散落附件，导出与备份时图片随内容一起走
- 同页编辑：查看与编辑在同一页面切换，不弹新窗口
- 草稿箱与模板：未写完的可存草稿，常用结构可存模板；两者都收在「另存为」下拉里，主按钮仍是「保存」
- 编辑态页头：**页内搜索**按钮（在正在编辑的标题 / 字段 / 正文里查找高亮，与 `Ctrl+F` 同一能力）与**预览**按钮（保存前查看当前编辑内容的渲染效果，所见即所存；Beta.329 起）
- 编辑页内可快捷新建分区 / 分类 / 字段，不需要离开当前文档
- **沉浸模式**：隐藏侧栏与标签栏，只保留写作区，工具栏胶囊水平居中；正文可在写作区内滚动，用户主动开启的运行日志 / MCP 浮窗仍可用
- 多语言下 RTL（阿拉伯语）只让文字方向从右到左，**布局骨架不镜像**

### 数据进出

- **文档包**（`.chilldocpack`）：自描述导入导出格式（v3），含图片与字段，用于整批迁移
- 导入字段查重合并向导：三步走完「选文件 → 字段策略 → 进度与结果」
- 导出为 Markdown / PDF / **标准 Markdown**（每篇一个 `.md`：front matter 带标题/日期/分区/分类/标签/作者/自定义字段，图片落 `assets/` 相对路径，Obsidian / Hugo 可直接读），或导出文档包
- 数据库整库备份与恢复（zip）：设置口令后**整包 AES-256-GCM 加密**（数据与文件名均不可读，恢复时须输入同一口令）；留空则仅做完整性校验（防损坏、不防读取）
- **换机迁移向导**（设置 → 数据与储存，或登录门「导入已有数据（换机迁移）」）：导出迁移包必须设置口令（≥8 位），整包 AES-256-GCM 加密（数据根 + checksums + 清单全部封进 `payload.enc`，外层只留不含账户名的 `migration.json` 信封）/ 导入迁移包须输入同一口令（口令不落盘；不认识的包版本显式拒绝）
- **正文外链**：编辑态/查看态/导出/局域共享阅读页均可点，仅允许 `http` / `https` / `mailto`（`javascript:` / `data:` 被剥），外链带 `rel="noopener noreferrer"` 并由系统浏览器打开
- 数据库存储路径可自定义并一键迁移，原目录保留作备份

### 安全

- **AES-256-GCM 数据库透明加密**：启用后整个库文件为密文，口令经 scrypt 派生密钥，**口令不落盘**
- L1 + L2 双层完整性校验：`archive.db.sig` 记录 SHA-256 与 Ed25519 签名，附 CRC32
- 用户注册随机分配 ID；**登录绑定本机（MAC）为账户级可选开关**（默认开启，与旧版一致）：在「设置 → 账户与设备绑定」里验证当前密码后可关闭，关闭后换机凭登录密码即可进入；删除/清空等破坏性操作的操作码验证不受影响
- 每次启动必须登录；多用户时进入用户选择页，不自动预选
- **三类凭据严格分离**，合并任意两个都会出安全问题：

  | 凭据 | 用途 | 形式 |
  | --- | --- | --- |
  | 登录密码 | 证明「你是谁」 | ≥6 位，scrypt 哈希 |
  | **操作码** | 确认「这一步真的要执行」——删除文档/分类/标签/回收站清空等 | 8 位字母数字（不含 I O 0 1），scrypt 哈希；界面只显示首尾各 2 位 |
  | 数据库加密口令 | 派生 AES-256-GCM 密钥 | 长口令，不落盘 |

  - 操作码可在「设置 → 账号 → 操作码」设置/更换；忘记时用登录密码或安全问答重置
  - 8 位码**绝不能**用作数据库加密口令：密钥空间会从长口令塌到 2^40，加密形同虚设
  - 后端强制：11 个写操作通道标 `guarded`，无 2 分钟票据直接拒绝（`OP_NEED_CODE`），前端弹窗只是提示
- **操作审计**：所有操作留痕，记录以 SHA-256 哈希链串联（`prev_hash` + `self_hash`）
- 防程序篡改三层：asar 头哈希 + unpacked 文件签名清单 + Electron Fuses 熔断

### 本地接口（MCP，供 AI 客户端读写）

- 只监听 `127.0.0.1`，必须携带 Bearer 令牌；程序退出即关闭；token 与配置按**账户目录隔离**，切换账户后各自恢复
- 默认**只读**：14 个工具（搜索、读文档、列文档、列分区、列标签、列字段、列回收站、列版本、列便签、列提醒、主题 token、统计、UI 控件清单、整库体检 `check_archive`、整库标准 Markdown 清单 `export_library` 等只读长任务）
- **双时代信封**：同端点兼容旧代 `initialize` 握手（2025-03-26）与现代无状态请求（2026-07-28+），现代请求经 `MCP-Protocol-Version` / `Mcp-Method` / `Mcp-Name` 与 `_meta.clientCapabilities` 校验，结果统一补 `resultType:'complete'`；长任务经 SSE 推送 `notifications/progress`
- **AI 权限矩阵与工具总览**：设置页可按读/写/删与分区/字段配置生效权限，MCP 工具面板右栏实时列出全部 36 个 AI 工具及当前允许/拒绝/需确认票状态
- 可选开放**写能力**：在「设置 → 数据加密 → AI 专用操作码」生成一枚**独立的** AI 码（与人工操作码分列存储），并打开授权开关。凭码可用的写工具包括 `save_post`（新建）、`update_post`（修改，会覆盖正文）以及 `delete_post` / `purge_post` / `restore_post` / `restore_version` / `merge_post` 等
- **两类写操作门槛不同**：新建 / 修改 / 导出只需 AI 码；**删除 / 清空 / 改分类标签字段等 8 类破坏性操作**除 AI 码外还须用户在浮窗点确认、拿到一次性 `confirm_token`（重放必失败）。白名单在 `electron/services/ai-write.js` 的 `ALLOWED`，删除类另由 `NEEDS_CODE` 约束，均为白名单制，新增能力默认不放行
- **AI 不能做的事**：不能关闭 / 切换数据库，不能绕过删除确认票；全权调试模式仅本地生效，不对外开放
- 每次凭码写入单独记审计（含删除被拦下 / 已确认），可与人工操作逐条区分
- 关闭开关或撤销 AI 码后，AI 立即退回只读；重置 AI 码会让旧码立刻失效
- 一键生成 13 种客户端配置：WorkBuddy、**Codex CLI**、通义千问（电脑客户端）、豆包（电脑客户端）、Trae、Cursor、Cherry Studio、Windsurf、Cline、Claude Desktop（新旧两版）、VS Code Copilot、**DeepSeek Harness**
  - 给客户端粘贴的**配置 server 名带当前用户名后缀**（如 `chilldoc_alice`），多账户各自区分；但协议层 `serverInfo.name` 与工具名前缀仍是 `chilldoc`，不受影响（见 `electron/services/mcp-config.js` 的 `serverKey()`）
  - 各客户端字段名不同（Cherry 用 `baseUrl`、Windsurf 用 `serverUrl`、Cursor 不许写 `type`、Codex 是 TOML 且用 `http_headers`、VS Code 顶层是 `servers`、DeepSeek Harness 是 YAML `cordis.patch.yml` 的 `- insert:` 块且传输类型写 `streamable-http`），由 `electron/services/mcp-config.js` 分别生成，`mcp-config.test.mjs` 锁死
  - 千问 / 豆包的**手机 App** 与云端平台（百炼、火山方舟）从厂商服务器发起连接，**永远访问不到你电脑上的 127.0.0.1**，必须用电脑客户端
  - Claude Desktop 旧版只认 stdio，需 `mcp-remote` 桥接（Windows 上 `Authorization:${AUTH_HEADER}` 冒号后不能有空格，否则会被拆成两个参数）
  - DeepSeek Harness 只桥接 MCP tools（resources / prompts 无消费者），与本服务的工具型接口相合；配置是追加到 `~/.dsh/cordis.patch.yml` 的补丁片段，`- insert:` 行不能删，且文件内含明文令牌，请勿提交进仓库

### 局域网共享

- 同网段内可开启**只读**共享：局域网客户端访问共享副本库（默认浏览器访问只显示说明页）；在「我的共享」打开「**允许他人通过浏览器读取**」后生成带令牌的分享链接（`http://<ip>:<port>/?token=<tk>`），对方电脑或手机浏览器打开即可只读浏览（分区/搜索/分页/详情）
- 分享链接含访问令牌，转发即分享；令牌轮换后旧链接全部失效；关闭该开关立即回到说明页
- 共享服务只连 `share.db` **副本库**，绝不连主库 `archive.db`，也不暴露用户表与密码
- 唯一写入口是 `POST /api/copy-report`（上报访问情况）
- 关闭共享后立即清空共享状态与已拉取的共享数据

### 外观

- **9 套主题**：`light` 商务明亮、`dark` 商务暗黑、`wire` 黑白线框、`cs16` CS1.6、`halflife` 半条命、`dusk` 蓝调黄昏·莫兰迪、`forest` 森林、`latte` 拿铁、`aqua` 碧水
- **12 种语言**：简体中文、繁體中文、English、日本語、한국어、Русский、Français、Deutsch、Íslenska、العربية（RTL）、Italiano、Español
  - 12 门语言均为全量翻译（17 域，逐域键集与中文完全一致），由 `npm run test:standardize` 与 `npm test` 中的 `i18n-completeness` 用例强制
  - 繁体中文是简体的逐字字形转写，不做台湾化意译，由 `test:standardize` 校验禁用词
- 无边框自绘窗口，托盘常驻，关闭窗口不退出程序（单实例锁，禁止重复启动）

---

## 快速开始

### 环境要求

- Node.js ≥ 18（推荐 LTS）
- npm ≥ 9
- Windows 10/11（64 位）—— 唯一正式目标平台
- macOS / Linux 仅供开发调试

### 安装与启动

```bash
npm install
npm run dev        # 开发模式（Vite 热更新 + Electron）
```

国内网络若 Electron 二进制下载失败：

```bash
set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
```

首次启动没有账号，进入注册流程创建本地用户；想先看效果可用 `npm run seed` 灌演示数据。

### 全部脚本

| 命令                       | 实际作用                                                        |
| -------------------------- | --------------------------------------------------------------- |
| `npm run dev`              | 开发模式：并行起 Vite 与 Electron，热更新                       |
| `npm run start`            | 直接 `electron .` 启动（**不构建**，需 `dist/` 已存在）         |
| `npm run build`            | 只构建渲染层到 `dist/`（含 `index.html` 源模板校验）            |
| `npm run seed`             | 灌入演示数据（`electron . --seed`）                             |
| `npm run shot`             | 截图模式（`electron . --shot`）                                 |
| `npm run lint`             | ESLint，要求 0 warning                                          |
| `npm test`                 | 编排执行 239 项契约（公开版按 §4 跳过依赖内部验收清单的历史契约；`standardize` 1583 条断言） |
| `npm run test:standardize` | 只跑规范与契约测试（i18n 同步、繁体字形、图标、无障碍、主题）   |
| `npm run format`           | Prettier 格式化全仓                                             |
| `npm run format:check`     | 只检查格式，不改文件                                            |
| `npm run check:gap` / `check:img-fit` / `check:save-group` | 卡片间距、图片自适应、保存按钮分组检查 |
| `npm run i18n:sync:dry` / `i18n:sync` | 繁体从简体机械转字形预演 / 落盘（`gen-zhtw.mjs`） |
| `npm run pack`             | 打包为 Windows 免安装 zip，**版本号自动递增**，并复制进产物空间 |
| `npm run dist`             | 构建 + `electron-builder --win` 打 NSIS 安装包                  |

---

## 技术选型

| 维度     | 选择                                                   | 理由                                                 |
| -------- | ------------------------------------------------------ | ---------------------------------------------------- |
| 桌面壳   | **Electron 30**                                        | 无边框窗口、托盘、单实例锁、Fuses 熔断体系成熟       |
| 渲染框架 | **Vue 3 + Vite 5**                                     | Composition API 便于复杂页；Vite 启动快、HMR 即时    |
| 数据层   | **sql.js（SQLite WASM）**                              | **零原生编译依赖**；单文件数据库天然满足「独立存储」 |
| 富文本   | **Tiptap 3（ProseMirror）+ sanitize-html + DOMPurify** | headless 内核 + 自建工具栏；保存与渲染双重 XSS 净化  |
| 样式     | **原生 CSS + 主题变量**                                | 9 套主题通过 `[data-theme]` 切换；不引入 UI 框架     |
| 图标     | **Ant Design Icons + Lucide（静态提取）**              | 按语义匹配选型；运行时零依赖、离线可用               |

### 为什么是 sql.js 而不是 better-sqlite3

`better-sqlite3` 需要 node-gyp 与 Visual Studio Build Tools 在用户机器上原生编译——对交付给非开发者的桌面软件是不可接受的环境门槛。

`sql.js` 是 SQLite 的 WASM 编译版，纯 JS 加载。通过 `db.export() → fs.writeFile` 实现单文件数据库。

代价是加密需在 WASM 之外自行实现（用 Node 的 `crypto` 做 AES-256-GCM 包裹整个库文件），而不依赖 SQLCipher。

---

## 项目结构

```
ChillDoc/
├── electron/                    主进程
│   ├── main.js                  应用生命周期入口
│   ├── window.js                窗口创建、无边框、托盘窗口、CSP
│   ├── preload.js               contextBridge 白名单（渲染层唯一出入口）
│   ├── ipc.js / ipc/<域>.js     IPC 通道注册，按业务域拆分（29 个域文件）
│   ├── db.js / db/              数据表与业务方法
│   ├── keystore.js              数据目录指针与切换（reloadDataDir 唯一入口）
│   ├── services/                主进程能力：加密、文档包、局域共享、日志、时间格式、MCP 客户端配置、AI 写入闸…（57 个模块）
│   └── verify/                  静态契约测试（不启 Electron，读源码断言）
│
├── src/                         渲染进程
│   ├── api.js                   IPC 封装
│   ├── feedback.js              Toast / 错误文案 / 异步任务包装（run）
│   ├── pages/                   页面级组件（16 个，含托盘菜单）
│   ├── components/              可复用 UI（含 settings / post / taxonomy / home 子目录）
│   ├── composables/             可复用逻辑（useRefresh / useConfirm / useExports…）
│   ├── store.js + store/        状态与状态模块
│   ├── i18n/parts/              12 种语言 × 17 个域 ≈ 204 个词典文件
│   └── styles/                  base.css（布局与组件）/ themes.css（9 套配色）
│
├── scripts/                     构建、生成、校验脚本
├── docs/                        设计文档
├── 验收清单-CloseBook.<N>.md     每版交付验收清单（内部，不入公开仓库）
├── AGENTS.md                    给 AI 编码助手的项目上下文
└── README.md                    本文件
```

---

## 数据与安全

### 数据存在哪

| 项         | 位置                                                    |
| ---------- | ------------------------------------------------------- |
| 数据目录   | `%APPDATA%\ChillDoc\data\`（可在设置中自定义并一键迁移） |
| 数据库     | `archive.db`（SQLite 单文件；启用加密后为密文）         |
| 完整性签名 | `archive.db.sig`（L1 SHA-256 + L2 Ed25519 + CRC32）     |
| 目录指针   | `%APPDATA%\ChillDoc\storage.json`                        |
| 密钥文件   | `enc.key`（「记住口令」时由 safeStorage 包裹）          |
| 日志       | 与数据目录**同级**的 `logs/`，不是数据目录内部          |

### 加密

- 算法：**AES-256-GCM**，文件格式 `ARCHENC1` + salt + iv + tag + 密文
- 密钥派生：**scrypt**（N=16384, r=8, p=1），口令不落盘
- 「记住口令」由 Windows DPAPI（Electron `safeStorage`）包裹，绑定当前 Windows 账户，拷走 keyfile 无法解密
- **口令遗失不可恢复**——这是加密的设计前提

### 进程与代码安全

| 维度       | 实现                                                                                            |
| ---------- | ----------------------------------------------------------------------------------------------- |
| 进程隔离   | `contextIsolation: true` + `sandbox: true` + `nodeIntegration: false`                           |
| 导航拦截   | `setWindowOpenHandler` 一律 deny；`will-navigate` 仅允许 dev 服务器与本应用 origin              |
| CSP        | 主窗口 `default-src 'self' file: data: blob:`；仅允许图片来源 data/blob（正文图片 base64 内联） |
| XSS        | 保存时主进程 `sanitize-html` 白名单；渲染层 `v-html` 前 DOMPurify 二次净化                      |
| SQL 注入   | 全部参数化查询，无字符串拼接                                                                    |
| 路径穿越   | 附件与图片只走自增 ID / data URL；读取前 `path.basename` + `startsWith` 双重校验                |
| 审计防篡改 | 每条记录含 `prev_hash` + `self_hash` 构成 SHA-256 哈希链，启动自动校验                          |
| 防程序篡改 | asar 头哈希 + unpacked 文件签名清单 + Fuses 熔断（`scripts/afterPack.js`）                      |

详见 [docs/SECURITY.md](./docs/SECURITY.md)。

---

## 开发

### 校验

```bash
npm run lint      # ESLint，要求 0 warning
npm test          # 编排执行契约测试
npm run build     # 构建
```

`npm test` 由 `scripts/run-tests.mjs` 编排，**不启动 Electron**，直接读源码做断言，秒级完成。守的是那些「界面上看不出来、但坏了会出事」的东西：

- i18n 各语言词条集合与中文一致、繁体逐字转字形、不允许空值
- 图标不得手写 SVG、不得两个图标撞同一份路径数据
- 纯图标按钮必须有 `aria-label` 与 `title`
- 编辑器命令必须走 `chainRun`（不能交给 `feedback.run`）
- 编辑态与查看态的块级元素样式必须同值
- 打包产物必须复制一份进产物空间、版本号必须递增

### 修改图标

图标不是手写的，也不是运行时引用的库，而是由脚本从两个开源图标库**静态提取**成数据文件。

```bash
# 1. 改 scripts/gen-icons.mjs 顶部的 ICONS 表（图标名 → [库, 图标名]）
# 2. 重新生成
node scripts/gen-icons.mjs
```

- **不要**直接编辑 `src/components/icon-antd.js`（自动生成）
- **不要**在 `.vue` 里内联 `<svg>` 图标
- 两库都没有精确匹配时才进 `CUSTOM` 表，且必须写 `why`——脚本强制校验

### 增加语言

1. 在 `src/i18n/parts/` 下为 17 个域各补一个该语言的 `.js`
2. 在 `src/i18n/index.js` 的 `LANGS` 注册语言代码
3. 纯 RTL 语言**不要**设 `<html dir="rtl">`，改用 `data-text-dir`，见 [AGENTS.md](./AGENTS.md)

---

## 打包与产物

`npm run pack`（`scripts/build-win-unpacked.mjs`）会：

1. 自动把版本号从 `0.9.0-Beta.N` 递增为 `Beta.N+1`（`package.json`、asar 内 `package.json`、界面版本号三者同源）
2. 构建并打包为免安装 zip：`ChillDoc-win-unpacked-<版本>.zip`
3. 校验 zip 内 `app.asar` 与 `win-unpacked` 一致
4. **把当次 zip 复制一份进产物空间**（项目根的上一级目录，即仓库目录的父目录）

产物空间例（假设仓库 clone 在 `~/dev/ChillDoc`）：

```
~/dev/ChillDoc-win-unpacked-0.9.0-Beta.390.zip
~/dev/下载卡片-Beta.390.html
```

> 下载卡片用相对链接引用同目录 zip，**必须与 zip 同处产物空间**，否则会出现「卡片在、点下载 404」。
> 这条约定由 `electron/verify/pack-dist-space.test.mjs` 自动校验，接入 `npm test`。

### 产物裁剪规矩（Beta.547 起）

打包只装**运行时必需文件**，按 electron-builder 官方 [Application Contents](https://www.electron.build/docs/contents/) 的 `files` 白名单 / `asarUnpack` / `electronLanguages` 三项配置执行，不靠打包后手工删文件：

| 裁剪项 | 规矩 |
| --- | --- |
| `build.files` | 只纳入 `electron/**/*`、`dist/**/*`、`shared/**/*`、`src/styles/themes.css`、`package.json`；排除 `electron/verify/**`、sourcemap、依赖文档与 `sql.js` 的 debug / asm / worker / zip 变体（仅保留 `sql-wasm.js`、`sql-wasm.wasm`、`package.json`、`LICENSE`） |
| `asarUnpack` | 仅解包 `node_modules/sql.js/dist/sql-wasm.wasm`（`resolveWasm()` + `wasmBinary` 从归档外读）；不再整包解出 `sql.js` |
| `electronLanguages` | 仅保留 `zh-CN`、`zh-TW`、`en-US` 三个 Chromium 原生语言包；应用 12 语由 asar 内的 i18n 提供，不依赖 `locales/*.pak` |
| 不裁 | `LICENSE` / `LICENSES.chromium.html`（许可合规）、Chromium 运行时 DLL 与资源、三层防篡改（asar 头哈希 + unpacked 签名清单 + fuses） |

该规矩由 `electron/verify/beta547-pack-trim.test.mjs` 用真实的 minimatch 顺序语义校验「必需文件一个不少、无必要文件一个不进」，接入 `npm test`；裁错必需文件（如 wasm 或主入口）会直接报红。

> 完整操作步骤、打包后核验命令与「不要把 asar 文件提取到仓库目录」的踩坑说明见 [docs/打包流程.md](docs/打包流程.md)。

---

## 交付流程

本仓库的交付约定（长期有效）：

| #   | 约定                                                                        |
| --- | --------------------------------------------------------------------------- |
| 1   | **只在用户说「打包」时才打包**，改完代码最多报告 lint / test / build 结果   |
| 2   | 每次打包**必须递增版本号**，由脚本自动完成，不手改                          |
| 3   | 每次功能交付生成 `验收清单-CloseBook.<N>.md`，含改动点、逐条「怎么验」、已知限制 |
| 4   | 不做主动实机验证，以静态校验为准，实机验证交给用户                          |
| 5   | 不改测试断言样板，测试红先判断是业务 bug 还是脚本问题                       |
| 6   | 不为旧数据背包袱，结构调整不写迁移兼容层                                    |
| 7   | 打包产物自动复制一份进产物空间                                              |

---

## 文档

软件内置**帮助文档**（原「软件说明」，Beta.498 改名）：从「关于」页入口或帮助窗口打开，按产品功能远近组织为上手 → 日常能力 → 扩展能力 → 技术参考 → 排障边界五层，覆盖 12 种语言。

仓库内文档：

| 文件                                                           | 内容                                         |
| -------------------------------------------------------------- | -------------------------------------------- |
| [AGENTS.md](./AGENTS.md)                                       | 给 AI 的项目上下文：分层、硬规矩、踩过的坑   |
| [CONTRIBUTING.md](./CONTRIBUTING.md)                           | 如何贡献、AI 协作方式、PR 要求               |
| [docs/SECURITY.md](./docs/SECURITY.md)                         | 安全设计细节：加密、审计链、进程隔离、防篡改 |
| [docs/REQUIREMENTS-MAPPING.md](./docs/REQUIREMENTS-MAPPING.md) | 需求逐条实现对照                             |
| [docs/CLOUD-API.md](./docs/CLOUD-API.md)                       | 云端接口预留规格                             |
| [docs/CODE-SIGNING.md](./docs/CODE-SIGNING.md)                 | Windows 代码签名三条路线                     |

---

## 常见问题

**Q：首次启动打不开？**
A：检查 `node_modules` 是否完整。走 `npm run start` 前需先 `npm run build` 生成 `dist/`。

**Q：SmartScreen 警告 / 杀软误报？**
A：分发包未携带代码签名证书，首次运行弹「未知发布者」属正常。详见 [docs/CODE-SIGNING.md](./docs/CODE-SIGNING.md)。

**Q：数据库真的加密了吗？**
A：需在设置中主动启用。启用后整个库文件为 AES-256-GCM 密文，口令遗失无法恢复。

**Q：能多人同时编辑吗？**
A：不能。局域共享是**只读**的，读的也是副本库 `share.db`。

**Q：搜索是全文索引吗？**
A：不是 FTS5 倒排索引，是对「标题 + 正文纯文本层 + 字段值 + 作者名」做 `LIKE` 子串匹配。几万条量级流畅。

**Q：数据能导出迁移吗？**
A：能。导出为 `.chilldocpack`（含图片与字段）、Markdown、标准 Markdown（Obsidian/Hugo 可读）、PDF，或在设置里整库备份，或走「换机迁移向导」把整库连同设置/主题/语言一起搬到新机。

---

## 许可

本项目源码遵循 [CC BY-NC-SA 4.0](./LICENSE)：署名、非商业、相同方式共享。

内置图标来自 [Ant Design Icons](https://github.com/ant-design/ant-design-icons)（MIT）与 [Lucide](https://github.com/lucide-icons/lucide)（ISC）。

Copyright (c) 2026 ChillDoc项目组
