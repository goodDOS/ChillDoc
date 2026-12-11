import { reactive } from 'vue';

/**
 * 全局响应式状态根。所有模块共享同一 reactive 实例（单例）。
 * 其余 store 模块通过 `import { store } from './state'` 复用本对象。
 */
export const store = reactive({
  booted: false,
  /* 界面模式（Beta.335，账户完全隔离改造）：
   *   'boot'         启动中
   *   'account-gate' 登录门（索引库已开、未登录；accounts 列表在此可得）
   *   'app'          已登录、账户库已打开
   *   'error'        索引库打不开 / 账户库打不开
   * ★ 这一层取代了原先的 `locked`（数据库加密未解锁）。新版里「解锁」不再是
   *   独立步骤 —— 登录时用密码解 DEK 并直接打开该账户的库，一步完成。
   *   locked / dbError 保留为**派生字段**，仅用于兼容既有 20+ 处引用。 */
  mode: 'boot',
  locked: false, // 派生：mode !== 'app'（旧字段，勿新增引用）
  writable: true, // 数据目录是否可写（不可写时全局只读）
  dbError: false, // 派生：mode === 'error'（旧字段，勿新增引用）
  dbErrorMessage: '', // 失败的可读原因
  user: null, // 当前登录账户 { id, name, mac }
  users: [], // 登录门展示的账户列表（来自索引库 accounts 表）
  lastUser: null, // 上次登录账户（登录门高亮，不自动登录）
  accounts: [], // 同 users，新命名；users 保留供旧组件读取
  gateError: '', // 登录门级别的错误（索引库故障等）
  mac: '',
  versions: {},
  settings: {},
  theme: 'light',
  /* 毛玻璃模式（Beta.340）：与主题正交的材质开关，持久化 key 为 glassMode='on'|'off'。
   * 开启后所有容器（卡片/浮层/标题栏/侧栏）加背景模糊、透明度与边缘高光，
   * 只改材质不改配色与布局。默认关，保持各主题原始观感。 */
  glassMode: false,
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 色盲模式（Okabe-Ito）开关：与主题正交的辅助调色板开关，持久化 key 为 colorBlind='on'|'off'（设备级 meta）。形状双编码（419）才是主保障，本开关仅辅助；wire 主题无效。默认关。 */
  colorBlind: false,
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · 沉浸式专注编辑开关：会话级状态，不持久化（重启/重新登录自动回到普通编辑态）。唯一写入口是 store/modules/immersive.js，所有显隐由它派生，不做各组件各存一份。 */
  immersive: false,
  themeCustom: '', // 记住上次选择的非标准（非 商务明亮/暗黑/线框）主题，供导航栏主题按钮「自定义」态使用
  language: 'zh-CN', // 界面语言（zh-CN / zh-TW / en），设置项 display.lang，见 src/i18n
  page: 'home',
  params: {},
  /* 浏览器式多标签（Beta.384）：
   *   tabs 为唯一真相源，page/params 是「激活 Tab 的单向投影」——
   *   9 个页面组件继续读 page/params，一行不用改（U-02）。
   *   不要在这里初始化任何 Tab：登录成功后才 initTabs()，
   *   否则登录门阶段就会出现一个属于「未登录用户」的首页 Tab。 */
  tabs: [],
  activeTabId: '',
  nav: { canBack: false, canForward: false, backKey: '', forwardKey: '' },
  regions: [],
  toast: null,
  auditChain: null, // 审计链校验结果 {ok,total,chained,brokenAt,detail}
  /* 完整性（防篡改）状态快照，来自主进程 app:boot 的 integrity 字段：
   *   { db: { compromised, reason },
   *     app: { ok, missingManifest, scope, asarGuarded, reason, checked, modified[], missing[], added[] } | null }
   *   db.compromised=true 时主进程已把 writable 置 false —— 前端据此显示只读横幅与处置入口。
   *   app.scope='asar-unpacked' + asarGuarded=true 表示：程序主体在 app.asar 内，
   *   由可执行文件内部嵌的 Electron 校验守护；此处自检只覆盖 asar 之外的 unpacked 文件。
   *   文案必须据此分层，否则用户会把「附带运行时文件被改」误读成「主程序被换」。 */
  integrity: null,
  /* 只读原因的展示文案（本地化后的字符串）。
   * 只读有两类互不相干的原因，混用同一句会误导用户：
   *   1) 物理不可写（U 盘只读、权限不足）—— 用户去改目录权限即可；
   *   2) 完整性不通过（文件被改过）—— 用户要处理的是「数据是否可信」，改权限无用。
   * 故由 boot.js 按主进程返回的实际原因写入这里，而不是在模板里写死。
   * 初值刻意留空字符串而不是 t('common.readonlyNotWritable')：本模块被 i18n 导入
   * （i18n → state），反向 import 会成环，模块加载期求值还会定格在默认语言；
   * 而 writable 初值为 true、只读横幅根本不渲染，bootApp 又必然在首帧前覆写它。 */
  writableReason: '',
  dirty: false, // 是否有未保存的录入内容（全局刷新时用于询问）
  searchCache: null, // 全局搜索上次状态缓存 { filters, rows, total, page, searched, q }，离开/返回时保持
  searchHistory: [], // 全局搜索历史词（最新在前，限制数量），跨页面返回保持，可清除
  /* 浏览记录 / 收藏夹（Beta.386）：都只装文档（{ id, title, at }，最近在前），
   * 落当前账户 settings，换账户物理隔离。增删与持久化只在 store/modules/postList.js，
   * 页面不得直接改这两个数组（同 tabs 的边界纪律）。 */
  browseHistory: [],
  favorites: [],
  /* 局域网共享（供导航栏/分区页面读取已共享分区 ID 列表，避免各组件各自拉 IPC） */
  lanEnabled: false, // 共享是否开启
  lanShared: [] // 已共享分区 ID 数组（来自 A.lanStatus().sharedRegions）
});
