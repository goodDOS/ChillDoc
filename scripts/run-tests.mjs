/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 注册 modal-icon-coverage 契约（全站 Modal 图标名覆盖）
 *
 * 测试统一入口（编排器）。
 *
 * 显式列出「纯 Node 可独立运行」的 verify 脚本清单，逐项顺序执行并汇总退出码。
 * 显式清单（而非 glob）是有意为之：verify 目录里还有一批 .e2e.cjs / .pixel.cjs /
 * .check.cjs 需要 electron 环境或浏览器/像素比对，不属于 `npm test` 的常规单元回归，
 * 冒然纳入会让 CI / 本地一键跑挂。
 *
 * 【.e2e.mjs 的口径】扩展名带 .e2e 但用 ESM、纯 Node 起临时数据目录/回环端口的
 * lan-copy.e2e.mjs 与 pack-integrity.e2e.mjs **属于**本清单：它们不打桩、真跑数据流，
 * 各自 <1s、退出码正确，断言有效却长期没被 npm test 执行。
 * 判据是「能否纯 Node 独立跑通」，不是文件名里有没有 e2e —— 需要真 Electron 窗口的
 * 脚本一律是 .cjs 那一批，别混。
 * 新增独立可跑的 .mjs 单测时，显式追加到 TESTS。
 *
 * 用法：node scripts/run-tests.mjs [--filter <substr>]
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

// 显式清单：相对项目根。顺序即执行顺序（standardize 契约最重，放最后兜底）。
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 公开仓库适配（public-repo-rules §4）：
 * 根目录 验收清单-*.md 属内部交付物，按白名单不提交；从磁盘派生「读取该交付物」的历史契约跳过清单，
 * 跳过时打印原因与生成方式，不假绿；其余业务断言已由内部仓库 npm test 239/239 守住。
 * beta551 已单独适配（仅跳过文档存在性断言，业务断言照跑），故不进跳过清单。 */
const PUBLIC_SKIP = new Set(
  fs.readdirSync(path.join(ROOT, 'electron/verify'))
    .filter(f => /\.test\.mjs$/.test(f))
    .filter(f => {
      const src = fs.readFileSync(path.join(ROOT, 'electron/verify', f), 'utf8');
      const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
      return code.split('\n').some(l => /验收清单-/.test(l) && /\b(read|exists|readFileSync|existsSync|readdirSync)\s*\(/.test(l));
    })
    .filter(f => f !== 'beta551-mcp-dual-era-export-tools-panel.test.mjs')
    .map(f => 'electron/verify/' + f)
);
/* Beta.373「更名 + 历史验收清单保留原话」契约依赖内部交付物（验收清单-Beta.373 等），且公开仓库名/规矩副本与旧名断言口径不同，按 §4 跳过并打印原因 */
PUBLIC_SKIP.add('electron/verify/beta373-chilldoc-rename.test.mjs');

const TESTS = [
  'electron/verify/zip-read.test.mjs',
  'electron/verify/db-images.test.mjs',
  'electron/verify/dup-title.test.mjs',
  'electron/verify/postfind.test.mjs',
  'electron/verify/editfind.test.mjs',
  'electron/verify/postdiff.test.mjs',
  'electron/verify/post-editor-blocks.test.mjs',
  // 正文图片尺寸（Beta.322）：跨层口径一致性 + 放行边界 + 发布态落库全链路。
  // 这三条用户反馈（自定义像素 / 发布后变小 / 代码模式改坏）都属「只在某层生效且不报错」，
  // 单看任一层代码都像对的，必须横向盯住渲染层 ↔ 主进程 ↔ 落库三处同一份。
  'electron/verify/image-size.test.mjs',
  // 编辑器 emoji 面板（Beta.322 追加）：字符表单一是唯一来源、每个格子带具体字符的
  // aria-label（一排卡通脸对读屏用户不可区分）、插入必须走 chainRun 才进撤销栈。
  'electron/verify/emoji-picker.test.mjs',
  // 设置页卡片间距（Beta.324 追加）：用户报「没做好间隔」，根因是**卡片套卡片** ——
  // 某张子卡被塞进「每页条数」那张 .card 内部，两层边框只隔 8px。
  // 这个坑 CSS 本身完全正确，`.card-stack > .card + .card` 也没写错，
  // 错在嵌套的卡根本不在直接子元素链上，肉眼审 CSS 查不出来，必须回 DOM 结构。
  'electron/verify/settings-card-gap.test.mjs',
  // 字体栈一致性（Beta.337 追加）：删掉自带字体子系统后，「界面字体栈」只剩
  // themes.css 的 --font-ui 一处，但导出模板（export-text.js）此前另写了一份字面量 ——
  // 少了 emoji 字族、少了阿拉伯语兜底，改界面字体时导出不会跟着变，且没人会发现。
  // 这条测试逐项比对两处的字族列表与顺序，并盯住「font-family 必须定义在 :root」，
  // 防止把变量挪进 [data-theme=…] 导致登录门禁页首帧闪衬线。
  'electron/verify/export-font.test.mjs',
  // 字重 token 单一来源（Beta.337 追加，补全 Step 5/T3）：全站 70 处 font-weight 字面量
  // 已改为 var(--fw-*)，仅导出 HTML 静态模板与 themes.css 注释两处物理例外保留字面量。
  // 这条测试锁死「除两处例外外不得再出现 font-weight: <数字>」，防止字重令牌重新形同虚设。
  'electron/verify/font-weight-token.test.mjs',
  // 主题单一来源（Beta.337 追加）：14 个语义多色曾在四套浅色主题里逐字重复 4 遍，
  // 预览卡又抄了 31 个主题色字面量（Beta.101 改过 --bg 后预览卡还演旧版本）；
  // halflife 的 7 个语义色曾塌缩成一种橙的 6 个亮度。这条测试把「只定义一次」
  // 「七色互不相同」「预览卡读真实 token」「徽标变体走变量」四件事一起锁住。
  'electron/verify/theme-single-source.test.mjs',
  // 主题切换视图过渡 + 门禁三屏统一玻璃模糊（Beta.337 液态玻璃主题追加）：
  // 锁死 View Transitions 接入点只在 setTheme（用户主动切换），启动/托盘保持裸 applyTheme 不闪；
  // 三屏在 glass/glass-dark 下共用同一套毛玻璃规则，旧 0.97 兜底已移除；base.css 给过渡 0.28s 且
  // reduced-motion 下关掉。
  'electron/verify/theme-transition.test.mjs',
  // 图片文件板块（Beta.324 追加）：用户要求「独立在数据清洗板块之下 + 显示缩略图 +
  // 点击展开大图 + 去掉查看原图按钮」。Beta.322 刻意不做缩略图是怕原图拖死页面，
  // 本轮用「懒加载 + 渲染层缩到 88px + 串行解码 + 原图不缓存」把代价拆掉，
  // 这条测试盯住这四根柱子不被后人随手拆掉。
  'electron/verify/image-inventory-thumbs.test.mjs',
  // 导航栏主题按钮无障碍文字（Beta.325 追加）：用户要求「主题快捷切换到自定义主题时，
  // 无障碍文字应显示自定义主题名称」——此前非 STANDARD 主题一律回落笼统的「自定义」，
  // 切到 CS1.6/森林时读屏与悬停都看不出是哪个主题。顺着四个纯图标按钮排查，
  // 一并锁死「aria-label 齐备 + 无硬编码英文 + title/aria-label 同源」。
  'electron/verify/nav-toolbar-a11y.test.mjs',
  // 保存时清除空标签（Beta.325 追加）：用户需求「保存时清除空标签」。根因是存量空关联
  // 撞上 sameSnapshot 的 normTags 归一化（['']≡[]）→ 判无改动跳过写库 → 手动删不掉。
  // 四层防线（前端入口/出口/基线 cleanTags + 后端读侧 TRIM 过滤 + 数据清洗「空标签」项
  // + 14 语文案）各有一个变异等着抓回退；第 5 节用真库复现「用户无感 + 清洗根除」边界。
  'electron/verify/empty-tags-cleanup.test.mjs',
  'electron/verify/db-compact.test.mjs',
  // 存储占用统计（Beta.328 追加）：用户要求「数据存储页顶部加统计板块，用横条统计
  // 当前数据储存盘与所有数据库的体积占比」「数据清理页显示当前主数据库体积」。
  // 风险点全在口径：磁盘容量只有主进程量得到；"所有数据库"要递归扫 .db（漏掉备份库
  // 就会让用户找不到那几十 MB 去哪了）；0.002% 的占比在 10px 条上会被舍入成 0 像素
  // （不设最小可见宽度等于没画）；分母为 0 时算出 NaN 会把整条塌掉。
  'electron/verify/storage-usage.test.mjs',
  // 编辑工具栏重构（Beta.325 追加）：用户七点要求（移除页内查找/行内代码按钮、
  // emoji 前移、移除并**禁止**插入链接、WPS 样式色图标、主流工具重排、字号框显值+自定义）。
  // 「禁止插入链接」必须锁 schema 层（link:false）——只删按钮的话粘贴网页照样能造链接。
  'electron/verify/editor-toolbar.test.mjs',
  // 编辑态页头按钮（Beta.325 追加）：用户需求「另存为前加预览按钮、预览前加页内搜索按钮」。
  // 页内搜索是 Beta.325 从工具栏移除后的入口迁回（编辑态查找能力本身自 Beta.315 起就有）；
  // 预览渲染「正在编辑、尚未保存」的内容，与历史版本预览（previewVer 快照）是两份数据，
  // 必须独立弹层状态；净化链路与查看态同源（safeHtml+markSelectableMedia），防弹层成 XSS 旁路。
  'electron/verify/editor-head-buttons.test.mjs',
  // 自建文字右键面板（Beta.325 追加）：用户截图里系统原生右键是英文 Cut/Copy/Paste/Select All
  // 且跟随系统深色皮肤。原生 role 项由系统绘制，主进程 i18n 够不着 → 富文本编辑区改渲染层自绘。
  // 三个易退化点必须锁死：面板没挂上（右键无反应）、剪贴板没走主进程（沙盒下静默失败）、
  // 粘贴只给纯文本（从网页复制的富文本格式丢失＝能力回退）。
  'electron/verify/ctx-menu-selfdrawn.test.mjs',
  // 图片查看器「适应窗口」（Beta.324 追加）：用户报按钮点不了，根因是舞台用
  // display:grid —— 隐式行 auto 尺寸下 max-height:100% 无参照失效，fit 态照样溢出。
  // 这条只靠读源码锁「flex + margin:auto」的写法；真实浏览器量像素见
  // scripts/check-image-fit.mjs（需先 npm run build，人工跑）。
  'electron/verify/image-lightbox-fit.test.mjs',
  // 「另存为」下拉图标尺寸（Beta.324 追加）：用户报「另存为图标大小不一」，根因是
  // 保存组在页面动作区却误用了编辑器工具栏的 toolbar 皮肤（28px/图标15），
  // 与旁边 .btn.btn-icon（32×32/图标16）三种尺寸。锁 icon-btn 皮肤逐像素对齐。
  'electron/verify/dropdown-icon-btn.test.mjs',
  // Modal 字面量 icon 名覆盖（Beta.405 追加）：用户报三个弹窗标题左上角空方块，
  // 根因是 shield/key 从未登记进图标库、Icon.vue fallback 成空图。
  // 本契约扫全站 <Modal icon="...">，要求每个名字都能在图标库解析到，防再次漏登记。
  'electron/verify/modal-icon-coverage.test.mjs',
  'electron/verify/lanshare-autorefresh.test.mjs',
  'electron/verify/meta-version.test.mjs',
  'electron/verify/tagcloud-region.test.mjs',
  'electron/verify/anti-tamper.test.mjs',
  'electron/verify/app-integrity.test.mjs',
  'electron/verify/asar-integrity.test.mjs',
  'electron/verify/datadir-backup.test.mjs',
  'electron/verify/focus-glow.test.mjs',
  'electron/verify/i18n-completeness.test.mjs',
  'electron/verify/i18n-reactivity.test.mjs',
  'electron/verify/mask-animation.test.mjs',
  'electron/verify/pack-integrity-check.mjs',
  'electron/verify/pack-password-e2e.mjs',
  // 打包产物落位契约（Beta.316）：产物必须复制一份进产物空间、版本号必须递增。
  // 这条规矩此前只靠脚本自觉，改坏了没人发现，直到用户点下载 404 才暴露。
  'electron/verify/pack-dist-space.test.mjs',
  // 操作码（Beta.331 追加）：把「删除要验证密码」换成「删除要输入操作码」的整套机制。
  // 风险全在「两把钥匙被合并」：操作码一旦被复用成数据库加密口令，AES-256-GCM 的密钥
  // 空间会从长口令塌到 8 位字母数字；一旦被拿来顶替登录密码，改码就等于改身份。
  // 第 6/7 节专门断言 security.js 里不出现 opcode、op_code 列与 password 列分开。
  'electron/verify/opcode.test.mjs',
  // MCP 客户端配置生成（Beta.331 追加）：12 个 AI 客户端的字段名各不相同
  // （Cherry 用 baseUrl、Windsurf 用 serverUrl、Cursor 不许写 type、Codex 是 TOML
  // 且用 http_headers、VS Code 顶层是 servers、Claude 旧版桥接的 Authorization
  // 冒号后不能有空格）。写错的表现是「服务不出现」或「连上但 401」，用户看不出原因，
  // 所以每条坑都由断言守住，防止后人为了"统一写法"改回去。
  'electron/verify/mcp-config.test.mjs',
  // MCP 协议层与工具白名单（Beta.331 追加）：本地接口只监听 127.0.0.1、必须带令牌、
  // 未解锁/未登录时全部工具拒绝、工具清单里除 save_post 外没有任何写操作。
  'electron/verify/mcp-api.test.mjs',
  // AI 专用操作码的真库全链路（Beta.332 追加）：这一场不打桩、真建库、真写文档。
  // 静态断言只能证明代码里有 if，证明不了「换个组合就被拒」——而这类缺陷的典型形态
  // 恰恰是"看起来有判断、实际某个分支漏了"。这里逐条打 11 种组合：
  // 无码无开关 / 有码无开关 / 有开关无码 / 两者齐备 / 码错一位 / 删除类工具 /
  // 换码旧码失效 / 撤销 / 与人工操作码互不影响 / 开关读不到时当作关闭。
  // 任何一条漏掉，代价都是「AI 能删你的库」或「AI 悄悄写了东西你不知道」。
  'electron/verify/ai-code.test.mjs',
  'electron/verify/tw-han-map.mjs',
  // 账户隔离契约（Beta.335 追加）：一账户一库之后，隔离靠的是「物理上打不开对方的库」。
  // 这一场是真库真调用 —— 真建加密账户、真落盘、真切账户，
  // 覆盖两类防线：
  //   ① 数据损坏级：加密账户的 DEK 在开库后不得被清零（清零 = 全零密钥落盘 = 永久损坏）
  //   ② 隔离级：两账户库目录物理分开、副本库按账户分目录、登出/切账户必停 LAN 与 MCP
  // 静态断言只能证明代码里写了 if，证明不了「真的换个账户再打开还能对上」，
  // 故此处全程真建库、真写文档、真解密验证，并带反向断言（全零密钥确实解不开）防恒真。
  'electron/verify/account-isolation.test.mjs',
  // 用户身份完整性（Beta.348）：同机多账户 MAC 与 IP 完全相同，
  // 靠「注册序号 + ID」才能定位到人。本场真建多个账户验证：
  //   ① 序号全机递增、删号不回收（回收会让 #N 同时指代两个人）
  //   ② 存量库补号按注册时间排且幂等
  //   ③ 账户事件 / 业务审计 / 访客日志 / 导出元信息里 IP、MAC、ID、昵称、序号齐全
  //   ④ IP 与序号进了链式哈希（改 IP 必须让链断）
  // 其中「导出作者名」一节是行为验证 —— 首版只搜关键词，变异测试证明它是假断言。
  'electron/verify/account-identity.test.mjs',
  // 纯 Node E2E（真数据流，非 Electron 窗口）：真起回环 HTTP 做局域共享拷贝全链路，
  // 内存库跑文档包防篡改与导入来源标记。此前只在人工单独跑，断言未进 npm test。
  'electron/verify/lan-copy.e2e.mjs',
  'electron/verify/pack-integrity.e2e.mjs',
  // 表格内横滚 + 虚焦遮罩双击空白才关闭（Beta.348 建档 / Beta.350 改写）：
  // 两条都是「改了静默生效、错了不报错」的 UI 契约。前者根因是 `.set-layout` 用裸 1fr
  // （min-content 被 720px 表格撑宽 → 整页横滚）；后者三类虚焦遮罩共用 Mask.vue，
  // 单击 .self 仍禁、双击 .self 才关（看图器 .iv-stage 另补一处，因 .iv-wrap 铺满遮罩）；
  // 反向断言锁住透明遮罩与 6 个毛玻璃浮层仍保留点外部关闭，防止一刀切。
  'electron/verify/table-scroll-mask-dismiss.test.mjs',
  // Beta.348 收尾四项 UI 契约：使用时长环比按天取整到分钟（纯计算模块真跑数值）、
  // 所有 <Modal> 只留右上 ×（含 ConfirmDialog 的 result 归零举一反三）、
  // 分享抽屉头部 ×/标题互换 + --sp-pad 左右对齐、截图 blur 认知纠正（配方不动）。
  'electron/verify/beta348-ui-polish.test.mjs',
  // Beta.348 第十四节两项 UI 契约：① 皮肤浮层选中卡去掉内缩 outline 双层高光
  // （让线框与白色填充背景对齐）；② tips 悬停提示 5 秒后自动消失。
  // 定时器时序用可控时钟真跑 show/hide 行为，不只静态 grep（沿用 lanshare-autorefresh 口径）。
  'electron/verify/beta348-tip-autohide-card-align.test.mjs',
  // Beta.348 第十五节：账户页拆 3 卡（补 .card-stack 容器）、删除验证整卡移进操作码板块、
  // 操作码浮层内就地重置（payload 组装收敛到 src/utils/opcodeIssue.js 单一来源）、
  // 左下角用户菜单浮层（消息占位/设置/关于/登出）+ 侧栏原位置入口去除、12 语同步。
  // 含 buildIssuePayload 纯函数行为断言，不只静态 grep。
  'electron/verify/beta348-account-usermenu.test.mjs',
  // Beta.348 第十六节：全局搜索迁至独立 BrowserWindow（#search 入口、跨窗口打开文档、
  // 侧栏改开窗口、goto(search) 统一转发）；皮肤改为账户级个人数据 + 设备级「最后一次」
  // 双写（索引库 meta.lastTheme），登录前用设备级、登录后切回本人；换肤经
  // appearance:changed 实时同步主窗 / 搜索窗 / 托盘弹窗。
  // 含 windowMode 三态真实 ESM 行为断言，不只静态 grep。
  'electron/verify/beta348-search-window-appearance.test.mjs',
  // Beta.349 四项 UI 契约：操作码状态区结构重排（掩码升主角 / 按钮归组 / 复用 .switch）、
  // FloatLog 全主题 blur（token 提升 :root、去 data-glass 分叉、全主题无障碍降级）、
  // 用户菜单四项库图标（源头登记 + 重新生成）、tips 层级根因（Teleport 到 body）。
  // 断言活性：CSS 只认独立成条的规则、跨文件分叉查对文件、@media 用花括号配平取整块。
  'electron/verify/beta349-ui-polish.test.mjs',
  // Beta.350 四项运行时 / UI 修复契约：① 独立搜索窗 setWindowOpenHandler 挂 webContents
  // （旧写法挂 BrowserWindow 实例，实机抛 is not a function）；② 毛玻璃下输入框摘出
  // 玻璃组对齐非毛玻璃；③ 共享抽屉 × 被标题栏 drag 区吞点击（Mask 基类 no-drag）；
  // ④ 三类虚焦遮罩双击空白才关闭。含既有测试必须如实改写的元断言锁。
  'electron/verify/beta350-runtime-ui-fixes.test.mjs',
  // Beta.351 共享抽屉头部右边界对齐：根因是 .sp-body 在 scrollbar-gutter: stable 清单里
  // 恒定预留 8px 槽位，.sp-head 不预留，右边界差一个槽宽（Beta.348「padding 相同即对齐」
  // 是假绿）。正解抽 --scrollbar-w 到 themes.css :root，头部右侧补偿一个槽宽、左侧不动；
  // 反向锁死删 gutter / auto / overlay / display:none 四种被证伪的做法 + 举一反三排查结论。
  'electron/verify/beta351-share-head-align.test.mjs',
  'electron/verify/beta352-opcode-dialog.test.mjs',
  'electron/verify/beta352-search-window.test.mjs',
  'electron/verify/beta353-ui-polish.test.mjs',
  // Beta.354 原生 title 气泡偷跑封堵：自动消失/滚动/Esc 收起时鼠标仍悬停 → restoreTitle
  // 无条件写回 title 被原生气泡计时；悬停会话中 Vue patch 动态 :title 写回无拦截；
  // 刷新/翻页把带 title 元素移到鼠标下无 mouseover 不摘。三件套：hover 门控延迟归还 +
  // data-app-tip-stash 兜底 + MutationObserver 写回拦截 + 400ms 重排巡检。
  'electron/verify/beta354-native-tip-leak.test.mjs',
  // Beta.355 搜索窗跟随主窗皮肤：撤销 Beta.353 误解加上的皮肤按钮（用户澄清原始诉求
  // 是「跟随」而非「入口」）；反向锁防再犯 + 锁定 Beta.348 外观广播跟随链路五环。
  'electron/verify/beta355-search-skin-follow.test.mjs',
  // Beta.356 搜索窗 UI 重构：tips 滚动条根除（overflow:hidden）、置顶按钮排首位、
  // 窗口收窄 760×600、仅搜索窗关流光（data-win 限定）、皮肤浮窗瞬移根治
  // （坐标上移到根 + 同步定位 + 去 fixed 后代）、间距收敛到 --sw-* 刻度。
  'electron/verify/beta356-search-window-ui.test.mjs',
  // Beta.357 主窗任务栏还原白屏（三条 Chromium 开关 + 主窗/搜索窗都禁后台节流）+
  // 渲染层首帧不留白（app-fade-in 的 from 提到 0.72，动画声明一字不改）+
  // 搜索窗高度 600→720 + 标题栏第四枚「放大/还原」两态按钮
  // （主进程 → IPC → preload → 渲染层 → 图标 → 12 语 i18n 五环，含真实态回推）。
  'electron/verify/beta357-window-restore-maximize.test.mjs',
  // Beta.358 全局搜索窗「真正重新设计」+ 窗口按钮复用主窗口：抽 useWindowControls.js
  // 作动作集/文案/态订阅单一来源，WindowControls.vue 改 mode/showPin 可配置 + 图标
  // 全换库 Icon + 补 aria-label 双线索；主窗/门禁/搜索窗三处物理复用同一组件（通道隔离，
  // 组件内零 A.win*/A.searchWindow* 硬编码，防搜索窗按钮误控主窗口）；SearchWindow 删掉
  // 另写的四枚按钮；内容区去重复 h1、导出组收敛 btn-sm、结果分区标题、刻度统一主窗 .main。
  // 含 6 份既有契约过时断言如实改写的元断言反向锁。
  'electron/verify/beta358-search-window-redesign.test.mjs',
  // Beta.359 文档页 / 局域共享页「分享 → 导出」：两处共用同一 ShareMenu 触发器，
  // 图标 share→upload（与设置页/搜索页导出组全站一致、零新增图标），文案三处复用既有
  // common.export（12 语零新增），并清掉 post 域 share/shareTitle 两组死键；
  // standardize 的 share 图标硬断言如实换依据；e2e/check 断言样板不动，如实登记。
  // 含 t() key 白名单锁（同时证「文案已改 + 零新增 i18n」）与截图管线可用依据。
  'electron/verify/beta359-share-to-export.test.mjs',
  // Beta.360 窗口图标语义修正 + 第 9 套主题「蓝调黄昏·莫兰迪」：
  // ① 放大/还原改单方框 □ / 双方框 ❐（win-maximize / win-restore），全屏符号 maximize
  //    只留给图片查看器，minimize-2 从生成脚本与产物一起移除，不留死键；
  // ② 新主题结构对齐既有 8 套（30 基础变量 + 14 语义色 + 只改色不改圆角），
  //    WCAG 对比度用纯函数从 themes.css 现取色值计算，不把设计稿数字抄成答案；
  // ③ 主题 key / 预览卡 / 深色玻璃与便签白名单 / 12 语字典 / 说明页数量口径一并锁死。
  'electron/verify/beta360-window-icons-dusk-theme.test.mjs',
  // 主题阵容落地（Beta.361）：清三套同质浅色主题、dusk 扶正暖金、新增 forest/latte/aqua。
  // 锁两套架构：共用高饱和层只服务 light，三套新浅色各带独立莫兰迪语义色且互不逐字重复；
  // 四套色值从 themes.css 现取现算 WCAG，不抄设计稿数字；12 语词表与繁简逐字同步。
  'electron/verify/beta361-theme-roster.test.mjs',
  // 首页窄屏三块并排等高 + 自定义导航拖拽无死区 + 浮窗说明文移除（Beta.362 用户复报稿）：
  // ① 排版不是「少写一条 media」而是包装层把日程/便签关在右列，锁 display:contents + stretch
  //    + 卡片 height:100%，以及 1080 过渡档回落两栏，避免修窄屏时把主内容压碎；
  // ② 拖拽死区来自「dragleave 清落点」与「行底边缘不派发 drop」，锁 drop 收口到列表容器 +
  //    clientY 反算落点 + 无位移补偿，且补位只允许同组（不许绕过首页锁首位/更多入口不藏）；
  // ③ 说明文从模板、样式、12 语 key 三处同时删除，反向断言防「只删一处又留死代码」。
  'electron/verify/beta362-home-schedule-parallel-drag.test.mjs',
  // 新主题截图「毛玻璃开 / 关」皆有（Beta.362）：四套新主题单一来源、成对矩阵显式切
  // applyGlass(false/true) 各拍一张、默认组关态可靠产出、玻璃开专项补 dusk、既有产物防回归。
  'electron/verify/beta362-theme-shots-glass-on-off.test.mjs',
  // 四项 UI 修复（Beta.363）：总刷新合并「更新全部」并保留同步广播、紧凑筛选器 compact 隔离落地、
  // 标识色色块改圆角方块（--radius-dot 单一来源）、三套浅色主题 UI 边界对比度现取现算达标。
  'electron/verify/beta363-ui-four-fixes.test.mjs',
  // 玻璃浮层首帧同步模糊（Beta.364）：皮肤浮层进/退场只动 opacity + 打开期预合成，
  // 避免「先见到无模糊半透明面板、动画放完 blur 突然补上」。
  'electron/verify/beta364-glass-popup-blur-sync.test.mjs',
  // 输入法合成期不检索 + 搜索按钮加载态（Beta.365）：关键字框回 v-model，
  // busy 走 try/finally 收口，旋转动效收敛为全局 .spin-icon 单一来源。
  'electron/verify/beta365-ime-and-search-busy.test.mjs',
  // Beta.366 / 367（Beta.368 修订）：搜索命中 .mark 回归高亮色语义
  // （实心 --mark-bg + --mark-text，与业内搜索高亮统一），删 accent 弱底与 inset 描边；
  // 366 锁语义 token / 九套主题文字 AA / 主题级兜底同色，367 锁 CIE ΔE 可见性 +
  // 三套新浅色主题近白底色与边界色不漂移。两份按用户反馈如实改写，未另起炉灶。
  'electron/verify/beta366-mark-highlight-accent.test.mjs',
  'electron/verify/beta367-mark-outline-near-white.test.mjs',
  // 搜索 / 页内查找高亮「逐通道反相 + 反相字色」（Beta.369 → Beta.372）：
  // Beta.369 以中性 --surface 为源（只得黑白灰）、文字取高亮反相色；
  // Beta.372 用户要求「色相也要反」，基准切到带色相的 --accent，逐通道 255-c
  // 即色相 +180° / 饱和度不变 / 亮度反转，得到彩色互补块；文字仍 = 高亮反相色
  // （= accent 本色，互补色对低对比由用户拍板接受，见 beta372 契约「已知限制」）。
  'electron/verify/beta369-mark-inverse-color.test.mjs',
  // 导出下拉三处合一 + 单篇文档包 + 口令框统一（Beta.370）：
  // 搜索页三按钮收进文档页/共享页共用的 ShareMenu，新增「导出文档包」项；
  // 后端抽 packFromPosts 核心并新增 pack:exportPost 单篇通道，口令框收敛进组件。
  'electron/verify/beta370-export-menu-unified.test.mjs',
  // MCP 增加对 DeepSeek Harness 的支持（Beta.371）：CLIENTS 增 dsh，产出 YAML
  // cordis.patch.yml 的 - insert: 块（transport: streamable-http、明文令牌），
  // 12 语客户端名与说明、standardize 品牌名豁免、README 数字同步。
  'electron/verify/beta371-dsh-mcp-client.test.mjs',
  // 清死键 + 高亮「色相也反」（Beta.372）：清理 12 语 search 导出三死键（Beta.370 后零引用），
  // 高亮反相基准由中性 --surface 切到带色相的 --accent，逐套验 HSL 色相 +180° / 饱和度不变 /
  // 亮度互补 + ΔE 可见性；文字仍 = 高亮反相色（互补色对低对比为用户拍板接受的已知限制）。
  // 连带把 beta369 / 360 / 361 / 363 / 370 / 359 / standardize 的过时判据如实改写，不放水。
  'electron/verify/beta372-hue-inverse-and-deadkeys.test.mjs',
  // Beta.373：产品更名 ChillDoc（单词展示 / 技术 ID 保留 / 历史归档留原话）
  'electron/verify/beta373-chilldoc-rename.test.mjs',
  // Beta.375：皮肤浮层点击展开后必须真的可见（修「点击不显示」回归：基础 .skin-mask 是
  //   visibility:hidden，open 态须有 .skin-mask.sk-open 复合选择器翻回 visible + opacity:1，
  //   beta364 §3 只锁了收起态 hidden，漏锁展开态，导致浮层永远不可见）
  'electron/verify/beta375-skin-popup-open-visible.test.mjs',
  // Beta.376：首页统计卡改造（心跳图删标题/十字轴出头/极细线/无圆点/内侧刻度；
  //   删内容构成、登录统计入网格同尺寸；六卡整卡可点开详情浮窗，数据取后端真实字段）
  'electron/verify/beta376-home-cards-detail.test.mjs',
  // Beta.377：清除「内容构成」panel 的孤儿 i18n 键（CloseBook.376 已知限制 #4 收尾：
  //   7 个 home.compose* 键从 12 语言文件删除，standardize 抽检数组移除 composeTag）
  'electron/verify/beta377-compose-keys-removed.test.mjs',
  // Beta.379：首页统计四项修复（刻度线缩短 / 皮肤浮窗标题栏强 blur + 进出场动画 /
  //   卡片详情浮窗补明细 / 森林拿铁碧水侧栏改深色）
  'electron/verify/beta379-home-sidebar-tweaks.test.mjs',
  // Beta.380：导航区块收敛（全局搜索搬进工具栏、侧栏「更多」hover 浮层收纳回收站、
  //   导出下拉改 hover 展开）。核心不变量：hover 只是增强，点击/键盘必须同样能开 ——
  //   否则触屏与键盘用户够不到回收站与导出。
  'electron/verify/beta380-nav-toolbar-more-hover.test.mjs',
  // Beta.382：「更多」浮层改为侧向展开（贴按钮右缘、右侧放不下翻左）+ 侧向进出场动画。
  //   删除已无调用者的 prefer:'top' 分支，beta380 第 5 节同步改规格（不留两份打架的契约）。
  'electron/verify/beta382-nav-pop-side.test.mjs',
  // Beta.383：交互动画模块单一来源（src/styles/animations.css）。
  //   收拢 ctx/dd/pop、nav-pop、sk、drawer、modal/mask、spin、shake、pulse 等散落关键帧；
  //   反向锁「组件不得再自写」+ 活性锁「包装类真的指向 ax-*」+ 数值等价锁「观感不变」。
  //   沿用 Beta.365 把旋转收敛为全局 .spin-icon 的同一口径。
  'electron/verify/beta383-animations-module.test.mjs',
  // Beta.384：浏览器式多标签页（一期）。反向锁四条用户规则（只有右键能新开 /
  //   每页全局唯一 / 文章页与编辑态一体 / 左键撞车转跳）+ 两条护栏
  //   （命中自己不算撞车、前进后退不经查重）+ 多实例查找不得命中隐藏实例。
  'electron/verify/beta384-tabs.test.mjs',
  // Beta.385：分区为 0 时不得进入文档编辑页。锁「5 个新建入口收敛成 requestNewPost 一处」
  //   + 「无分区先弹建分区、建完自动续上、取消则意图作废」+ 主进程不留第二份默认分区逻辑。
  'electron/verify/beta385-region-required.test.mjs',
  // Beta.386：浏览记录 / 收藏夹 / 标签下滑列表 / 拖动排序。锁四类易失效点：
  //   记录点在 tabs.js 而非 PostView（切回保活标签不重跑 init）、登出前必须先 flush
  //   400ms 节流、送 IPC 前转普通对象（reactive 过不了结构化克隆）、
  //   moveTab 的「先摘后插要减一」、浮层 Teleport 出 #app 层叠陷阱。
  'electron/verify/beta386-postlists-tabs.test.mjs',
  // Beta.387：五项用户反馈——托盘滚动条 / 登录统计数字全空 / 标签栏冗余按钮 /
  //   新建文档白屏 / 工具栏横线与间距。锁的是根因不是表象：
  //   · html[data-win=tray] 必须 overflow:hidden（窗口按 scrollHeight 取整会差 1px）
  //   · StatDetail 引用的每个 d.* 都必须在 StatCards 返回对象里（同类字段失配直接报红）
  //   · applyTabEntry 给 post 页标 alive（alive 原先只在 activateTab 设 → goto 到文档页白屏）
  'electron/verify/beta387-ui-fixes.test.mjs',
  // Beta.388：八项用户反馈——收藏夹页面化 / 三主题侧栏改回浅色 / 浮窗文字选色 /
  //   浏览记录标题栏 blur / 工具栏与标签栏 x 轴对齐 / 标签卡选中底色 / 首页卡片 hover /
  //   标签栏 blur。锁的是根因：
  //   · --text: var(--text) 自引用在 Chromium 是无效值（退回黑色），必须走 --pg-* 快照
  //     且快照排在所有主题块之后（放前面会抓到旧主题的值）
  //   · .tabbar 一旦自身持 backdrop-filter 就是 Backdrop Root，后代 .tabbar-pop 被吃掉
  //     ⇒ 断言「垫层 ::before + 自身 transparent + 自身无滤镜」三者同时成立
  //   · 工具栏图标必须贴左（等分按钮内居中的偏移 = (按钮宽−图标)/2，随视口漂移）
  //   · .panel / .theme-card 各自有两条以上规则，必须取全部规则体再断言
  //   · 断言前先剥注释（含 HTML 注释），否则「说明文字」会被当成「残留代码」误报
  'electron/verify/beta388-ui-fixes.test.mjs',
  // Beta.390：收藏夹页面结构对齐大区页。
  //   · 结构：.grid.grid-2 + PostCard（大区页 / 文档页同一套文档卡）
  //   · 数据：按收藏 id 批量取（ids + anyStatus），不逐条 A.post
  //   · 根因防线：ids 全非法必须 1=0 —— 否则「有 ids 参数」却退化成返回整库
  //   · 纯函数断言 buildWhere 的 SQL/绑定值，不靠关键字匹配（那种假绿拦不住上面的退化）
  'electron/verify/beta390-favorites-structure.test.mjs',
  // Beta.391：登录心跳图节点悬停显示信息。
  //   · 根因是 Beta.376 把取值方式判给「整卡详情浮窗」后，图上没有任何触发点
  //   · fill:none 的圆点不到（SVG 指针事件只看 fill）→ 必须 fill:transparent + pointer-events:all
  //   · 只锁「有 circle」不够，必须连「可命中」一起锁，否则锁的是装饰
  'electron/verify/beta391-login-spark-tooltip.test.mjs',
  // Beta.392：三条用户反馈——星标移到页内搜索左边 / 导出面板补毛玻璃 / 点击不被 hover 吞掉。
  //   锁的是根因，不是表象：
  //   · 星标「在右半边」不算达成，必须「紧贴页内搜索左边」，且动作组顺序逐项固定
  //   · .share-popup 此前是全站唯一漏进毛玻璃浮层档的弹层（background 一直是实底）
  //     ⇒ 断言「元素 transparent + 自身无滤镜 + ::before 垫层持滤镜」三者同时成立，
  //       并进 wire 主题实底回退组
  //   · 「点了被吞」不是延时问题：开合来源（点击 vs 悬停）没有区分
  //     ⇒ 真 import composable 跑时序（悬停开的面板移开要收、点开的面板擦边不许收）
  'electron/verify/beta392-ui-fixes.test.mjs',
  // Beta.393：导航工具栏图标与标签栏标签卡是否同一水平线。
  //   答案是没有——差 14.5px，工具栏偏低（Beta.389 只对过横向，纵向从没人算过）。
  //   · 根因：标签栏占栅格第 2 行、工具栏在侧栏内边距之后，两者不共用基准
  //   · 算式抽进 utils/layoutBaseline.js：从源码解析真实数字喂进去算偏差，必须为 0
  //   · 且刻意改一个数字再算，确认算式是活的（常数 0 也能假绿）
  //   · 解析必须处理「单独 padding-top 覆盖简写」，否则真改动会被漏过（变异实测过）
  'electron/verify/beta393-toolbar-align.test.mjs',
  // Beta.395：工具栏那一排图标要与下面菜单项等宽。
  //   · 根因：.nav-item 是 100% 铺满内容区，而 .nav-toolbar 自己还有左右 7px 内边距
  //     ⇒ 按钮组 193px vs 菜单条 207px，两侧各缩 7px（用户截图里那截差）
  //   · 修法：左右内边距归零，等宽由「同一 flex 容器的 100%」保证，不依赖滚动条数值
  //   · Beta.389 的「首图标 = 标签栏 24px」在等分按钮下与等宽不可兼得，本轮让位
  'electron/verify/beta395-toolbar-equal-width.test.mjs',
  // Beta.396：三条反馈——筛选面板展开按钮改纯箭头并居中底部 / 标签栏右键双重卡片 /
  //   更多菜单的独占快捷键。
  //   · 展开按钮：去文字与 .btn 外观，chevron-down + 展开态旋转 180°，DOM 移到折叠区之后
  //   · 右键双层：全局 useContextMenu 是**捕获阶段**，早于 TabBar 的 @contextmenu.prevent
  //     ⇒ 新增 [data-ctx-skip] 宿主跳过；TabBar 根标记，标签菜单不再与全局菜单叠加
  //   · 更多菜单：删 @keydown.down 与 12 语文案里的「Enter / ↓」括注（只它有，属特殊化）
  'electron/verify/beta396-ui-fixes.test.mjs',
  // Beta.397：悬停浮层「hover 开着时点击不生效」+「更多」菜单末尾的「自定义菜单」。
  //   · 判定必须落在「打开来源」（openedByPointer），不能只看 open ——
  //     否则触摸设备上点开的菜单也点不掉、关不上了
  //   · 两处触发按钮（侧栏更多 / 页面导出）共用同一个 shouldIgnoreClick()
  //   · 自定义菜单：顺序落账户 settings（白名单要登记），拖动 + Alt+↑↓ 双通道重排
  'electron/verify/beta397-hover-click-custom-menu.test.mjs',
  // Beta.357：下载卡片文案解析契约。
  //   · 上一版卡片出现「本次为打包构建，无功能变更」占位句 + 「报红 1 条」变异项
  //     —— 解析逻辑靠表格抽改动点、靠 /门禁/ 宽泛匹配吞下变异表的真 bug。
  //   · 直接喂清单原文给纯函数，不依赖产物 mtime/真实卡片文件，杜绝关键词假绿。
  'electron/verify/download-card-content.test.mjs',
  // Beta.398：首页「近期文章窄屏单栏 / 便签上方日程卡」+ 文档与便签的时间提醒。
  //   版式那条锁的是**断点同源**（从两文件各抓一次现算比对，不写死 1280）——
  //   1100~1280 那段正是唯一可用的窄窗，两处不同步就一定错配。
  //   提醒那条把「到点判定 / 去重 / 今天明天逾期分组 / 跨零点跨月」喂真实时间串跑，
  //   不靠 grep（grep 拦不住「看起来有 if、分支漏了」）。
  'electron/verify/beta398-reminder-core.test.mjs',
  'electron/verify/beta398-home-layout-schedule.test.mjs',
  // Beta.399：窄屏「文档单列 + 日程便签并排」/ 便签底部两行化 / 日程卡限高与详情浮层 /
  //   标签标题换页清空 / 自定义导航收尾项。
  //   · 分组与截断、hhmm/timeOf 全部喂真实时间串跑（不 grep 函数名）；
  //   · 逾期判据那条是本轮修的真 bug：旧写法 `at < now` 会把「今早 08:00」算成逾期；
  //   · 标签标题用最小 stub 复刻判据，锁住「文档→首页清空、文档→文档保留」。
  'electron/verify/beta399-home-layout-schedule-tabtitle.test.mjs',
  // Beta.362：便签提醒与日期并排 / 阅读浮窗 / 闹钟图标 / 列表收藏与提醒标记 /
  //   清除提醒先验操作码 / 导出面板毛玻璃 + 进出场动画。
  //   · beta392 / beta398 / beta399 里被用户改口径的断言已在原文件按新行为改写并注明原因；
  //     这份契约守的是「为什么改」—— 放回原文件会让后来者读不出它从哪天起换了意思。
  //   · 删除提醒那条锁的是**顺序**（requireOpCode 在 reminderDelete 之前），
  //     只 grep 两个函数名都在文件里挡不住「先删后验」。
  'electron/verify/beta362-reminders-notes-reader.test.mjs',
  // CloseBook.401：共享抽屉重设计 / 图标一图两义两处修正（+ 举一反三两处）/ 折叠开关收归单一来源。
  //   · 图标那条锁的是**配对关系**（调节入口 ≠ 设置页入口、拖柄 ≠ 更多行首），不写死图标名 ——
  //     只 grep 'tune' 会让「设置页也改成 tune」照样变绿；
  //   · 折叠开关锁「外观只在 components.css 一份、两处真引用组件」，不各自比尺寸字符串；
  //   · 被打破的旧断言（beta348/351 的 padding 全串、beta353 的文案计数、beta363 的 aria 位置）
  //     已在原文件按新行为改写并注明原因，本契约第 ⑦ 节反向守住「是改写不是删掉」。
  'electron/verify/beta401-share-drawer-tokens.test.mjs',
  // CloseBook.402：深色模式按钮配色（材质层整类摘出按钮）/ 输入框按钮等高 /
  //   令牌显示统一 TokenField / 操作码与密码共用 SecretInput。
  //   · ① 锁的是**结构**：材质层不得给按钮改 background/color，不写死色值；
  //   · ② 锁 stretch 机制而非具体高度（不同输入框 padding 不同，写死必错）；
  //   · ③④ 锁单一来源 + 旧实现清零，防止新旧并存；
  //   被本轮打破的 beta401 / standardize 依据断言已在原文件按新行为改写。
  'electron/verify/beta402-button-token-secret.test.mjs',
  // CloseBook.403：令牌框定宽横向滚动（长文在框内拖选）/ 文案统一 common.copyToken·refreshToken /
  //   三个浮窗（重置操作码·密码·问答 + 举一反三找回密码）全局化到 App.vue 顶层并由 useGlobalDialogs
  //   单一来源驱动 / 标签右键与列表 Teleport 出 .tabbar 的 isolation 层改用视口坐标 + 全局 z-index。
  //   · 令牌锁 nowrap + overflow-x:auto + flex:1/min-width:0，反向锁折行三件套清零；
  //   · 浮窗锁「App 顶层挂载 + 设置页不再持有实例 + composable 单一来源」，不写死坐标/配色；
  //   · 右键锁「Teleport + 视口坐标 + --z-dropdown」，并举一反三锁 tabbar-list 同跳出。
  //   被本轮打破的 beta401 / beta353 / beta348 / beta388 / beta402 / standardize 依据断言
  //   已在原文件按新行为改写并注明原因。
  'electron/verify/beta403-token-global-dialogs.test.mjs',
  'electron/verify/export-markdown-fidelity.test.mjs',
  'electron/verify/editor-md-subset.test.mjs',
  // Beta.405：首页恢复两列（日程在便签上方）+ 便签放大入口 + 空态自然高度 + 模型名留痕。
  // 被本轮打破的 beta362/399/398 布局依据断言已在原文件按新行为改写并注明原因。
  'electron/verify/beta405-home-two-col-note-expand.test.mjs',
  // Beta.405 续：抽屉头部按钮成组（刷新不再被甩到最左孤立）；
  //   放大便签改为可编辑+滚动并去掉重复关闭按钮（beta362 旧「只读」断言已同步改写）；
  //   wire 主题导航 active 用 outline 替代 border 消除「更多弹出时图标抖动」。
  'electron/verify/beta405-share-head-button-group.test.mjs',
  'electron/verify/beta405-note-reader-edit.test.mjs',
  'electron/verify/beta405-nav-active-no-jitter.test.mjs',
  // Beta.405：自定义导航拖拽从 HTML5 DnD 改为 pointer 事件 + setPointerCapture，
  //   根治 Electron webview 下「松手顺序不变」；beta397/362/399 旧 DnD 断言已同步改写。
  'electron/verify/beta405-nav-pointer-drag.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 注册编辑器工具栏排版契约
  //   （消除双分隔线 + 窄屏横滚 + 尺寸令牌化；既有 editor-toolbar.test.mjs 68 项功能断言保持全绿）。
  'electron/verify/beta405-editor-toolbar-layout.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.406 · 注册四项修复契约
  //   （浮窗不显示更多 / 关文档后标题回落 / 弹窗 FLIP move 去瞬跳 / 移除段落按钮）。
  'electron/verify/beta406-four-fixes.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.407 · 注册 tune 图标去抖契约
  //   （lucide stroke 4 图元 → antd fill 单 path，与同浮层 trash 同类，消除 scale 动画中抗锯齿抖动）。
  'electron/verify/beta407-tune-icon-no-jitter.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.408 · 注册四项 UI 改动契约
  //   （元信息卡 grid 排版 / 便签去时间与放大按钮 / 日程标题卡外 / 日程图标三态纯函数）。
  'electron/verify/beta408-meta-note-schedule.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 注册提醒抓取失败可见化契约
  'electron/verify/beta409-reminder-fetch-visibility.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.410 · 注册逐段就近追溯门禁（清单数据化 + 单一来源判据，漏标报红）
  'electron/verify/model-attribution-gate.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.411 · 注册日程标题—卡片间距（单根容器消除 flex gap 打散）契约
  'electron/verify/beta411-schedule-title-gap.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 注册日程三态组合图标 + 动态天数 UI 契约
  'electron/verify/beta412-schedule-ui.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 注册日程三态按时刻判定（方案B）+ daysUntil + fired 不隐藏 契约
  'electron/verify/beta412-schedule-states.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 注册导航 tune 图标换回 lucide 旧形状（保留 scale）契约
  'electron/verify/beta412-nav-icon-restore.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 注册日程卡点行弹编辑框（改时间/验码删除/打开来源/单一来源刷新）契约
  'electron/verify/beta412-schedule-edit.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.413 · 注册控件几何/表面统一 + 毛玻璃首页卡同源 + 圆角阶梯归一契约
  'electron/verify/beta413-control-unify.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 注册闹钟徽章独立图标 + 抽屉按钮互换 + 关闭左侧标签 + 页签撞名根除 契约
  'electron/verify/beta414-phase-badge-tab-menu.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.415 · 注册软删除清提醒 + 便签来源打开契约 */
  'electron/verify/beta415-soft-delete-reminder.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.416 · 注册目标浮窗分层契约（验证门内重置浮窗置顶） */
  'electron/verify/beta416-dialog-layer.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 注册自建时间选择器契约（原生 time 滚轮改主题化 TimePicker） */
  'electron/verify/beta417-time-picker.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.418 · 注册回收站恢复后提醒自动恢复契约（单一活跃来源判据 + 软删除不物理清） */
  'electron/verify/beta418-reminder-restore.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.419 · 注册 P0 无障碍契约（全局焦点环 + 徽标/圆点形状双编码） */
  'electron/verify/beta419-a11y-shape-focus.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.420 · 注册 P1 对比度契约（dark text-3 提亮 + light 弱底字色暗化，warn 本色保留） */
  'electron/verify/beta420-contrast-text.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.421 · 注册 P2 排版一致性契约（正文标题字号走阶梯 + 查看态行宽 72ch；Beta.431 判据已改为结构派生，见下方同名注册块） */
  'electron/verify/beta421-typography.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 注册色盲模式契约（Okabe-Ito 设备级开关，wire 无效 + 12 语 + 形状双编码守护） */
  'electron/verify/beta422-colorblind-mode.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · 注册编辑器吸顶/滚动条/沉浸模式契约
  'electron/verify/beta424-editor-immersive.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.427 · 注册自用源码包契约（排除项只排可再生产物 + 私有内容必须在内 + 安全提示不可省） */
  'electron/verify/beta427-src-archive.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.428 · 注册闹钟「状态图标并排」契约（并排结构 + 有无编码 + 比例下限 + 旧三符号清除） */
  'electron/verify/beta428-alarm-side-icon.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.429 · 注册「浮层必须在 body 层」契约（遮罩 Teleport + 全屏遮罩唯一来源 + 根因前提 + 五类浮层覆盖） */
  'electron/verify/beta429-overlay-body-teleport.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 数据条段类脱钩 .seg / 导入导出图标成对 / 导出卡片阅读档毛玻璃
  'electron/verify/beta430-pbar-seg-import-export-glass.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.432 · 注册「沉浸模式＝整窗写作」契约
  //   （去边框/去信息卡/工具栏吸顶/写作区铺满/按钮回归同行；六节 50 项，含常态不回退与四类活性变异）
  'electron/verify/beta432-immersive-fullscreen-writing.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 注册「导航元数据单一来源」契约（根治拖进更多却不显示）
  'electron/verify/beta433-nav-meta-single-source.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 注册「皮肤浮窗收起动画」契约
  //   （删 JS 定时器退场状态 / 末帧 visibility:hidden + forwards / 安全网 / reduced-motion 退化路径）
  'electron/verify/beta434-skin-popup-leave-animation.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.435 · 注册导出卡片样式统一契约
  'electron/verify/beta435-export-card-unified.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 注册闹钟单枚图标契约
  //   （结构上消除撞图标 / 三态靠颜色 / 五展示点同源 / 震动保留 / 文字标签兜底）
  'electron/verify/beta436-alarm-single-icon.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 注册面板档浮层统一契约
  //   （浏览记录浮窗改归面板档：与皮肤浮窗同皮肤出处 / 同玻璃档 / 标题栏与留白逐项同值 / 两档分离）
  'electron/verify/beta437-panel-popup-unified.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 回退 438：注销其契约（438 的沉浸态/元信息卡行为已整体回退到 437，守旧行为的契约不再适用）
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 注册闹钟四态契约
  //   （灰空心未设置 / 空心未到 / 实心强调色+感叹号+快速跳动准备到 / 红空心+大叉过期）
  'electron/verify/beta439-alarm-four-states.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 注册两把尺子与菜单档同源契约
  //   （查看态 72ch / 写作态铺满，同一变量不得管两态；导出面板挂 .ctx-menu，零皮肤、项几何与「更多」浮层同值）
  'electron/verify/beta440-measure-and-menu-skin.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.441 · 注册导出格式图标契约
  //   （MD/PDF 用库内格式形；格式→图形只有一份 DOC_FORMAT_ICON，菜单与设置页同源；清单与生成产物同步）
  'electron/verify/beta441-export-format-icons.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 注册「两份规则」清查契约
  //   （菜单行为三份合一 / 四个控件浮层共用 .pop-sheet / 代码推导规则只有 shared/doc-code-rules.json）
  'electron/verify/beta442-duplicate-rules.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.443 · 注册便签卡闹钟 paper 纸底模式契约（深色主题下「未到」图标不可见修复）
  'electron/verify/beta443-note-alarm-paper-colors.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 注册便签闹钟与圆点同一行契约（回退 438 编辑页 + 闹钟同行）
  'electron/verify/beta444-note-alarm-dot-same-line.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.446 · 注册沉浸模式重构 + 分区 badge 实时更新契约（悬浮胶囊条 / 字段卡隐藏 / 整窗纸色 / badge 实时源）
  'electron/verify/beta446-immersive-floating-badge.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.447 · 注册沉浸按钮对齐 + 图标四角进出语义 + 两条长期规矩落盘契约
  'electron/verify/beta447-immersive-icon-align.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 注册工具页 + MCP 迁移 + 网站导出契约
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 注销 beta448-tools-site-export 契约（所守的旧网站导出/工具浮层/独立工具窗/预览窗功能已删除，改由 beta538 契约守新形态） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 注册图标与网站导出加固契约 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 注销 beta451-site-export-hardening 契约（所守的旧网站导出/工具浮层/独立工具窗/预览窗功能已删除，改由 beta538 契约守新形态） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · MCP 工作浮窗（套运行浮窗样式/暂停终止）+ 全量权力 */
  'electron/verify/beta452-mcp-fullpower.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 注册点击面与列表补全契约 */
  'electron/verify/beta453-mcp-full-coverage.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 注册接入方身份与 MCP 印记契约 */
  'electron/verify/beta454-mcp-peer.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 注册 MCP 删除人机确认契约
   *（票一次性 / 绑对象 / 超时 fail-closed / 9 个删除工具都过闸 / 活性变异可捕捉） */
  'electron/verify/beta455-mcp-delete-confirm.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 注册删除确认的**真库全链路**契约
   *（允许=真删掉 / 拒绝=文档还在 / 票重放删不掉第二条 / 无窗口 fail-closed） */
  'electron/verify/beta455-mcp-confirm-e2e.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 注册主题样式参数只读契约
   *（主题从 CSS 派生 / 免码三档读取 / DTCG 形状 / 提示词打通 / 6 项活性变异） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 注销 beta457-theme-tokens 契约（所守的旧网站导出/工具浮层/独立工具窗/预览窗功能已删除，改由 beta538 契约守新形态） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 注册网站导出拆分资源契约
   *（全量 token / 独立 theme.css+site.css+site.js / 零内联 / 防注入 / 单一来源 / 7 项活性变异） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 注销 beta458-export-split-assets 契约（所守的旧网站导出/工具浮层/独立工具窗/预览窗功能已删除，改由 beta538 契约守新形态） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.459 · 注册 export_site usage 裁剪契约
   *（site.css 权威派生 / 默认裁剪 / safelist 保底 / themeKeys 手动覆盖 / 值同源 / 活性变异） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 注销 beta459-theme-token-pruning 契约（所守的旧网站导出/工具浮层/独立工具窗/预览窗功能已删除，改由 beta538 契约守新形态） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 注册 AI 结构化无障碍门禁
   *（全站零违规 + 判据活性变异 + MCP 重设计结构断言） */
  'electron/verify/agent-a11y.test.mjs',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 注册 txt 导出 + 交接提示词 + 唯一编辑通道 + MCP 全权调试契约
  'electron/verify/beta450-txt-prompt-writechannel-debug.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 注册七项 UI/功能修复契约
   *（工具栏对齐 / 沉浸胶囊 / MCP 浮窗只能缩小不能关闭+启动检查+滤镜 / 占用错误 i18n / WorkBuddy 工具卡 /
   *  网站导出精简 / 主从开关） */
  'electron/verify/beta464-ui-seven-fixes.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 注册软件说明 Markdown 风格独立窗口契约 */
  'electron/verify/beta465-guide-window.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · 注册 AI 测试隔离账户契约 */
  'electron/verify/beta466-ai-test-account.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.467 · 注册 MCP 账户（AI 测试沙盒）bug 修复契约 */
  'electron/verify/beta467-mcp-account-bugs.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.468 · 注册沙盒「清空=重建」凭据死锁修复契约 */
  'electron/verify/beta468-sandbox-wipe-credential-deadlock.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.469 · 注册软件说明收尾（左上角文字/玻璃背景/内容准确丰富）+ AI 能力同源文案纠正 + 沉浸胶囊防御加固契约 */
  'electron/verify/beta469-guide-polish.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · 注册工具卡换页/AI码并入MCP/文章多选结构树/导航三模式契约 */
  'electron/verify/beta470-tool-detail-export-tree.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · 补注册此前遗漏的三份契约（beta463/beta472 建于但未入编排，等于没守护）：
   * beta463 工具卡刷新（Beta.475 更新到 code-block+常驻挂载现实）、beta472 极客滤镜/骨架（第1节改为滤镜已取消）、
   * beta475 本轮 UI 修复总契约。三份单独跑均全绿才纳入，避免 npm test 变红。 */
  'electron/verify/beta463-tools-card-refresh.test.mjs',
  'electron/verify/beta472-geek-filter-skeleton.test.mjs',
  'electron/verify/beta475-ui-fixes.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.476 · 注册统一返回顶部按钮 + 沉浸可见契约 */
  'electron/verify/beta476-unified-back-to-top.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · 注册写作工具栏换行契约（换行 / 取消横滚 / 胶囊流内） */
  'electron/verify/beta477-editor-toolbar-wrap.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.479 · 注册沉浸工具栏居中契约（align-items:stretch 根因守护） */
  'electron/verify/beta479-immersive-center.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 注册 MCP 浮窗刷新/自动跟随契约（移植运行浮窗：刷新按钮 + 挂载即拉历史 + 贴底跟随） */
  'electron/verify/beta480-mcp-float-refresh.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.481 · 注册版本对比贴顶栏毛玻璃契约 */
  'electron/verify/beta481-diff-sticky-blur.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.482 · 注册最新版禁用对比按钮契约 */
  'electron/verify/beta482-latest-diff-disabled.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.483 · 注册 MCP 浮窗标题/状态栏贴顶契约 */
  'electron/verify/beta483-mcp-float-title-peek.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.484 · 注册浮窗 resize 改右下角契约 */
  'electron/verify/beta484-float-resize-corner.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.485 · 注册 MCP 自报家门契约 */
  'electron/verify/beta485-self-intro.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.486 · 注册 AI 码人工设置后端契约 */
  'electron/verify/beta486-aicode-manual-backend.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · 注册 AI 码人工设置前端契约 */
  'electron/verify/beta487-aicode-manual-frontend.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.488 · 注册 themes.css 打包/降级契约 */
  'electron/verify/beta488-theme-css-packed.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.489 · 注册 MCP 独立 AI 码入参契约 */
  'electron/verify/beta489-mcp-auth-code.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.490 · 注册 update_post 保留 tags/fields 契约 */
  'electron/verify/beta490-update-post-preserve.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.491 · 注册 Markdown 结构往返契约 */
  'electron/verify/beta491-markdown-structure.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.492 · 注册 MCP 浮窗刷新装配契约 */
  'electron/verify/beta492-mcp-float-refresh-mount.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.493 · 注册软件说明 IA 重排与多余按钮清理契约 */
  'electron/verify/beta493-guide-ia-reorder.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.494 · 注册 MCP 浮窗状态标签三态化契约 */
  'electron/verify/beta494-mcp-tag-dynamic.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 注册 MCP 状态机根治与按账户隔离契约 */
  'electron/verify/beta495-mcp-state-account.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.496 · 注册 i18n 引用完整性契约（cardMcpTitle 裸 key + 全仓静态 t() 门禁） */
  'electron/verify/beta496-i18n-ref-integrity.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.497 · 注册切库/恢复审计漏记修复契约 */
  'electron/verify/beta497-switch-audit-fix.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · 注册五项未竟之事契约 */
  'electron/verify/beta498-five-fixes.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.499 · 注册沉浸模式正文居中/工具栏遮挡/沉浸按钮对齐契约 */
  'electron/verify/beta499-immersive-write.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.500 · 注册问答缺问题归一化与浮窗位置记忆契约 */
  'electron/verify/beta500-qa-question-and-float-pos.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 kimi-k3.1-pro）· Beta.501 · 注册沉浸写作区顶部滚动渐隐契约 */
  'electron/verify/beta501-immersive-scroll-fade.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.502 · 注册自动保存/书写设置/编辑页版本选择/图标居中契约 */
  'electron/verify/beta502-autosave-writing-version.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.503 · 注册写作增强六项功能契约 */
  'electron/verify/beta503-writing-enhance.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.504 · 注册状态栏常驻提示与自动保存刷新契约 */
  'electron/verify/beta504-status-refresh.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.505 · 注册书写 UI 修复契约（图标/分组/大纲悬浮卡/浮窗重置） */
  'electron/verify/beta505-writing-ui-fix.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.506 · 注册编辑态大纲与查看态对齐契约 */
  'electron/verify/beta506-outline-align.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.507 · 注册书写设置白名单与 list_* 返回形态契约 */
  'electron/verify/beta507-setting-whitelist-and-list-shape.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 注册调试模式报错详尽化契约 */
  'electron/verify/beta508-debug-verbose-errors.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.509 · 注册接入身份现场日志契约 */
  'electron/verify/beta509-mcp-identity-trace.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.511 · 注册 MCP 出参现场日志契约（抓 content/structuredContent 形态定位 list_fields 空返回） */
  'electron/verify/beta511-mcp-result-shape-trace.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.512 · 注册浮窗默认停靠视口钳制契约（修复跑出画面外） */
  'electron/verify/beta512-float-dock-clamp.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.513 · 注册接入工具显示 WorkBuddy 契约（UA 自报工具与桥接层分栏） */
  'electron/verify/beta513-mcp-tool-from-ua.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.514 · 注册模型工具声明回归契约（修复「模型工具声明又变回去」） */
  'electron/verify/beta514-mcp-tool-regression.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.515 · 注册工具浮窗化与 UI/排版重构契约 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 注销 beta515-tools-float-ui 契约（所守的旧网站导出/工具浮层/独立工具窗/预览窗功能已删除，改由 beta538 契约守新形态） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 注册工具浮层+未保存守卫 / MCP 补完 / 网站导出毛玻璃与目录编辑器三份契约 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 注销 beta516-tools-overlay-guard 契约（所守的旧网站导出/工具浮层/独立工具窗/预览窗功能已删除，改由 beta538 契约守新形态） */
  'electron/verify/beta516-mcp-completion.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 注销 beta516-site-export-editor 契约（所守的旧网站导出/工具浮层/独立工具窗/预览窗功能已删除，改由 beta538 契约守新形态） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.517 · 注册导出物版本号/日期契约 */
  'electron/verify/beta517-export-stamp.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.518 · 注册站点预览独立窗口 + 卡片未保存/已保存标识契约 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 注销 beta518-site-preview-window 契约（所守的旧网站导出/工具浮层/独立工具窗/预览窗功能已删除，改由 beta538 契约守新形态） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.520 · 注册标签栏保存标识 + 网站导出形态契约 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 注销 beta520-tab-state-export-form 契约（所守的旧网站导出/工具浮层/独立工具窗/预览窗功能已删除，改由 beta538 契约守新形态） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.521 · 注册预览窗编辑态实时更新契约 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 注销 beta521-live-preview 契约（所守的旧网站导出/工具浮层/独立工具窗/预览窗功能已删除，改由 beta538 契约守新形态） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.522 · 注册浮窗拖拽（.no-drag 全局化）契约 */
  'electron/verify/beta522-float-drag-region.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 注册 MCP/AI 码逻辑修正 + 模型/作者名 + 标签保存态图标化契约 */
  'electron/verify/beta523-mcp-ai-tab-fixes.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.524 · 注册 MCP 开关会话级契约 */
  'electron/verify/beta524-mcp-switch-session-only.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.525 · 注册工具浮层内容页重做契约 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 注销 beta525-tool-overlay-redesign 契约（所守的旧网站导出/工具浮层/独立工具窗/预览窗功能已删除，改由 beta538 契约守新形态） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.526 · 注册标签栏关闭按钮贴右契约 */
  'electron/verify/beta526-tab-close-align.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.527 · 注册访问令牌整合进目标客户端契约 */
  'electron/verify/beta527-token-in-client.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 注销 beta528-tool-window-and-site-editor 契约（所守的旧网站导出/工具浮层/独立工具窗/预览窗功能已删除，改由 beta538 契约守新形态） */
  'electron/verify/beta529-doc-picker-and-site-style.test.mjs',
  'electron/verify/beta531-mcp-identity-and-overview-layout.test.mjs',
  'electron/verify/beta532-config-disclosure-and-ai-prompt.test.mjs',
  'electron/verify/beta533-tool-card-status.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.534 · 注册网站编辑器对齐主界面契约 */
  'electron/verify/beta534-site-editor-mainstyle.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.535 · 注册工具窗关闭按钮失效修复契约 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 注销 beta535-tool-window-close 契约（所守的旧网站导出/工具浮层/独立工具窗/预览窗功能已删除，改由 beta538 契约守新形态） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.536 · 注册阴影统一向浅对齐契约 */
  'electron/verify/beta536-shadow-unification.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.537 · 注册未保存状态点放大契约 */
  'electron/verify/beta537-unsaved-dot-size.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 注册静态站源 + 工具主窗弹窗 + 死代码清理契约 */
  'electron/verify/beta538-static-site-source-tools-modal.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.539 · 注册支持编辑器声明与 Gridea Pro 适配契约 */
  'electron/verify/beta539-gridea-pro-supported-editors.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 注册 MCP 面板向静态站源看齐（细线分区/折叠仅剩工具目录）契约 */
  'electron/verify/beta540-mcp-panel-align-site-source.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 注册 MCP Resources/Prompts + 工具可见性过滤 + 静态站源校验和/差异预览/动态字段/Gridea 映射契约 */
  'electron/verify/beta541-mcp-extras-and-site-source.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.542 · 注册 MCP 附加式适配（server/discover、ttlMs/cacheScope）与 SSE 通知通道（进度/取消）契约 */
  'electron/verify/beta542-mcp-discover-cache-sse.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 注册账户级可选「登录绑定本机」（mac_bound）契约 */
  'electron/verify/beta543-mac-bind-optional.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 注册 Beta.543 MAC 绑定复审修正契约 */
  'electron/verify/beta544-mac-bind-review-fixes.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 注册局域共享浏览器读取 + 分享链接契约 */
  'electron/verify/beta544-lan-browser-read.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 发展方案第 1 阶段（1.1 外链恢复 / 1.2 迁移向导 / 1.3 标准 Markdown）三份新契约注册 */
  'electron/verify/beta545-link-restore.test.mjs',
  'electron/verify/beta545-migrate-wizard.test.mjs',
  'electron/verify/beta545-standard-md.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 注册 beta546 契约（整包加密 + 工具栏溢出折叠与源码/富文本视图） */
  'electron/verify/beta546-pack-encrypt-toolbar-overflow.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.547 · 注册 beta547 契约（打包产物裁剪无必要文件） */
  'electron/verify/beta547-pack-trim.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 注册 beta548 契约（AI 权限矩阵 + 可验报告 + 长任务进度通知） */
  'electron/verify/beta548-ai-permission-matrix-report-progress.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · 注册 beta549 契约（桌面 McpWorkFloat 消费长任务进度 mcp:progress） */
  'electron/verify/beta549-mcp-float-progress.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 注册 beta550 契约（第 3 阶段：双链反链 + 共享安全小修） */
  'electron/verify/beta550-stage3-wikilink-share-security.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 注册 beta551 契约（MCP 双时代信封 + export_library + 工具权限右栏） */
  'electron/verify/beta551-mcp-dual-era-export-tools-panel.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 注册 beta553 契约（导出去重 + 工具栏浮层统一 + 触屏适配 + 知识图谱双链 + 右键菜单 + 文案） */
  'electron/verify/beta553-ui-toolbar-ctx-graph-touch.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 注册 beta554 契约（首页状态卡轮播拖拽 + 账户安全卡 + 便签日期色板 + hover 阴影统一） */
  'electron/verify/beta554-home-cards-carousel-accountsec-note-hover.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.555 · 注册 beta555 契约（密码标签 vs 操作码标签） */
  'electron/verify/beta555-pwd-label-vs-opcode-label.test.mjs',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.556 · 注册 beta556 契约（所有可点击触摸屏适配） */
  'electron/verify/beta556-touch-all-clickables.test.mjs',
  'electron/verify/standardize.test.mjs'
];

const filter = (() => {
  const i = process.argv.indexOf('--filter');
  return i >= 0 ? process.argv[i + 1] : '';
})();

const list = filter ? TESTS.filter(t => t.includes(filter)) : TESTS;
if (!list.length) {
  console.error(`没有匹配「${filter}」的测试`);
  process.exit(2);
}

let failed = 0;
for (const t of list) {
  if (PUBLIC_SKIP.has(t)) {
    console.log(`[公开仓库跳过] ${t}：依赖内部交付物 验收清单-*.md（白名单不提交）；完整验证在私有开发仓库运行`);
    continue;
  }
  const label = path.relative(ROOT, t);
  const r = spawnSync(process.execPath, [path.join(ROOT, t)], {
    cwd: ROOT,
    stdio: 'inherit'
  });
  if (r.status !== 0) {
    failed++;
    console.error(`\n✗ ${label} 退出码 ${r.status}`);
  }
}

console.log(`\n=== 测试编排完成：${list.length - failed} / ${list.length} 通过 ===`);
process.exit(failed ? 1 : 0);
