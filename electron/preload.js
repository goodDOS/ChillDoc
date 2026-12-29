'use strict';
/**
 * 预加载脚本：以白名单方式向渲染层暴露最小 API 面
 * - 所有调用走 ipcRenderer.invoke，主进程统一参数校验
 * - 结果解包：失败时抛出 Error，渲染层直接 try/catch
 *
 * ★ 关于「An object could not be cloned」★
 *   该错误的根因是渲染层把 Vue 的 reactive（Proxy）对象直接塞进 IPC 载荷。
 *   但此问题**不能在 preload 层兜底解决**：contextIsolation 会把页面世界传入的
 *   一切（含原始值）再包一层膜 Proxy，preload 侧任何深克隆都无法可靠拆膜，反而
 *   可能自身崩。正确的修复在源码层——各 SFC 在组装 IPC 载荷时深拷贝
 *   （如 PostView.buildDraft 已对 fields/tags 做 JSON 深克隆）。故此处保持最小职责。
 */
const { contextBridge, ipcRenderer } = require('electron');

/**
 * 操作码票据（内存缓存，**不写 localStorage / 不写 settings**）。
 *
 * 【为什么放 preload 而不是渲染层】
 *   渲染层是唯一可能被 XSS 影响的地方（用户输入的正文、导入的 HTML 都要过它）。
 *   票据若存在渲染层的 store 或 localStorage，一段被注入的脚本就能读走它，
 *   然后直接删库。放 preload 的模块作用域，渲染层只能"用"不能"看"。
 *
 * 【为什么不持久化】
 *   票据 2 分钟过期，重启进程就该失效。持久化的票 = 一枚长期有效的万能钥匙，
 *   与"每次操作要有人在场"这条原则相悖。
 */
let opTicket = '';

async function call(channel, payload) {
  let p = payload;
  if (opTicket) {
    /* 仅当调用方传的是对象时附加。传 null/undefined 的只读通道不受影响；
     * 主进程 handle() 会在交给业务函数前把 __opTicket 剥掉，业务代码看不到它。 */
    if (p && typeof p === 'object' && !Array.isArray(p)) p = { ...p, __opTicket: opTicket };
    else if (p === undefined || p === null) p = { __opTicket: opTicket };
  }
  const r = await ipcRenderer.invoke(channel, p);
  if (r && r.ok === false) {
    // 主进程没给 error 时也要给一个可翻译的 key，否则渲染层只能显示裸中文
    const raw = String(r.error || 'common.opFailedRetry');
    // 还原主进程写入的错误码：[LAN_NEED_AUTH]xxx → err.code='LAN_NEED_AUTH', message='xxx'
    // （IPC 只能传可序列化字段，自定义属性会丢，故走前缀编码；见 ipc/shared.js）
    const m = raw.match(/^\[([A-Z_]+)\]([\s\S]*)$/);
    if (m) {
      const err = new Error(m[2]);
      err.code = m[1];
      throw err;
    }
    /* i18n 错误：主进程抛的是 `key` 或 `key|{json参数}`（见 electron/i18n 的 errKey）。
     * 这里拆成 message=key、err.params={...}，渲染层的 errText() 用自己的 t() 翻。
     * ★ 参数为什么要在这里拆、而不是让渲染层自己 parse ★
     *   拆解规则必须只有一处实现：渲染层十几个 catch 点各写一遍正则，
     *   哪天格式微调就会有一半点位静默失配（显示成 raw key）。
     * 判据与主进程 isErrKey 同一形态：小写字母点号 key，可带 |{...} 后缀。
     * 不匹配则原样抛 —— 内核错误（ECONNREFUSED / 文件系统原文）必须保留，不能洗。 */
    const em = raw.match(/^([a-z][a-zA-Z0-9]*\.[a-zA-Z0-9]+)(?:\|([{[][\s\S]*))?$/);
    if (em) {
      const err = new Error(em[1]);
      if (em[2]) {
        try {
          err.params = JSON.parse(em[2]);
        } catch (e2) {
          /* 解析失败就当无参 */
        }
      }
      throw err;
    }
    throw new Error(raw);
  }
  return r ? r.data : r;
}

const api = {
  /* 应用 */
  boot: () => call('app:boot'),
  versionsInfo: () => call('app:boot'),
  /* 操作码：设置页展示与重置 */
  opcodeStatus: () => call('opcode:status'),
  opcodeIssue: p => call('opcode:issue', p),
  /**
   * 校验操作码换票据。成功则把票据缓存到 preload 内存，此后一切写调用自动携带。
   * @returns {Promise<{ticket:string, ttl:number}>}
   */
  opcodeVerify: async p => {
    const r = await call('opcode:verify', p);
    if (r && r.ticket) opTicket = r.ticket;
    return r;
  },
  /** 是否持有未过期票据（前端据此决定"5 分钟内免重复输入"是否走快路径） */
  opcodeHasTicket: () => !!opTicket,
  /** 丢弃票据（登出 / 切换用户 / 用户主动锁定时调用） */
  opcodeForget: () => {
    opTicket = '';
    return true;
  },
  /* AI 专用操作码（Beta.332）：与人工操作码分列存储，仅供 AI 凭码写入使用。
   * 注意它**不**进 preload 的票据缓存 —— AI 码只在服务端被校验，
   * 渲染层拿到它只是为了显示一次让用户抄下来。 */
  aiCodeStatus: () => call('aicode:status'),
  aiCodeReset: p => call('aicode:reset', p),
  aiCodeRevoke: () => call('aicode:revoke'),
  aiCodeSetEnabled: p => call('aicode:setEnabled', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · AI 权限矩阵（2.1）与 AI 操作报告（2.2）通道 */
  permissionStatus: () => call('permission:status'),
  permissionSet: p => call('permission:set', p),
  permissionReset: () => call('permission:reset'),
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · preload 暴露 aiReportList / aiReportExport
  aiReportList: p => call('aiReport:list', p),
  aiReportExport: p => call('aiReport:export', p),
  /* 账户 */
  register: p => call('users:register', p),
  /* 登录门用的账户列表。
   * ★ 原先是 users:list（读业务库 users 表），一账户一库后该表已不存在 ★
   *   账户清单现在住在索引库 accounts.idx.db 里，由 accounts:list 提供。
   *   旧名 users() 保留为别名，避免多处调用点漏改 —— 但**只允许登录门与
   *   「本机账户列表」这类需要看全机账户的地方调用**，
   *   业务页面绝不能再拿它当「文档作者列表」用（库里只有本人）。 */
  accounts: () => call('accounts:list'),
  users: () => call('accounts:list'),
  login: p => call('users:login', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · AI 账户正常账户化桥（Beta.474 免密化保留） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 完全免密：恢复 aiTestEnter 免密进入桥；
   * 创建不收密码/问答、删除不验密。一键清空 aiTestReset 仍不复活（删除走 aiTestDelete 连数据一起删）。 */
  aiTestCreate: p => call('users:aiTestCreate', p),
  aiTestEnter: () => call('users:aiTestEnter'),
  aiTestDelete: p => call('users:aiTestDelete', p),
  /* 登出：主进程会停掉 LAN 共享 / API 服务并关掉业务库，
   * 然后回到登录门。前端必须 await 它 —— 不等就会有一小段
   * 「界面已回登录门、主进程还开着上一个人的库」的窗口。 */
  logout: () => call('users:logout'),
  changePassword: p => call('users:changePass', p),
  userVerify: p => call('user:verify', p),
  setSecurity: p => call('users:setSecurity', p),
  getSecurity: p => call('users:getSecurity', p),
  hasSecurity: p => call('users:hasSecurity', p),
  recover: p => call('users:recover', p),
  rebindMac: p => call('users:rebindMac', p),
  getMacHistory: p => call('users:getMacHistory', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 账户级「登录绑定本机」开关桥（读登录门/设置页、写设置页） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 读绑定开关桥 */
  getMacBound: p => call('users:getMacBound', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 写绑定开关桥（验当前密码后切换） */
  setMacBound: p => call('users:setMacBound', p),
  /* 设置 */
  settingsAll: () => call('settings:getAll'),
  setSetting: p => call('settings:set', p),
  /* 登录门切语言：设备级 meta.lastLang（业务库没开时 settings:set 会被锁守卫拒绝） */
  setGateLang: p => call('lang:gateSet', p),
  /* 毛玻璃模式：设备级偏好（索引库 meta），跨账户、登录前可读 */
  setGlassMode: p => call('settings:setGlassMode', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 暴露色盲模式设备级写入通道（与 setGlassMode 同形） */
  setColorBlind: p => call('settings:setColorBlind', p),
  /* 全局搜索历史（主进程 userData 本地文件持久化，重启不丢） */
  getSearchHistory: () => call('searchHistory:get'),
  setSearchHistory: p => call('searchHistory:set', p),
  /* 分区/分类/标签/字段 */
  regions: () => call('region:list'),
  regionSave: p => call('region:save', p),
  regionDelete: p => call('region:delete', p),
  cats: p => call('cat:list', p),
  catSave: p => call('cat:save', p),
  catDelete: p => call('cat:delete', p),
  tags: () => call('tag:list'),
  tagSave: p => call('tag:save', p),
  tagDelete: p => call('tag:delete', p),
  fields: () => call('field:list'),
  fieldSave: p => call('field:save', p),
  fieldDelete: p => call('field:delete', p),
  /* 文档 */
  posts: p => call('post:list', p),
  post: p => call('post:get', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 暴露 postBacklinks（PostView 反链区数据源） */
  postBacklinks: p => call('post:backlinks', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 暴露 postGraph（全局知识图谱数据源） */
  postGraph: () => call('post:graph'),
  postSave: p => call('post:save', p),
  postCheckDup: p => call('post:checkDup', p),
  postMerge: p => call('post:merge', p),
  postDelete: p => call('post:delete', p),
  postTrash: p => call('post:listTrash', p),
  postRestoreTrash: p => call('post:restoreTrash', p),
  postPurge: p => call('post:purge', p),
  postVersions: p => call('post:versions', p),
  postVersionSnapshot: p => call('post:versionSnapshot', p),
  postRestore: p => call('post:restore', p),
  /* 便签 */
  notes: () => call('notes:list'),
  noteSave: p => call('notes:save', p),
  noteDelete: p => call('notes:delete', p),
  /* 时间提醒（Beta.398）：文档与便签共用一张表 */
  reminders: () => call('reminders:list'),
  reminderSave: p => call('reminders:save', p),
  reminderDelete: p => call('reminders:delete', p),
  reminderAck: p => call('reminders:ack', p),
  /* 统计/日志 */
  homeStats: () => call('stats:home'),
  regionStats: p => call('stats:region', p),
  usageSummary: () => call('usage:summary'),
  auditList: p => call('audit:list', p),
  auditVerify: () => call('audit:verify'),
  /* 文档包（导入导出） */
  packExport: p => call('pack:export', p),
  /* Beta.370 单篇文档包导出：入参 { id } 或 { post, pass }，与批量通道分开走 */
  packExportPost: p => call('pack:exportPost', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 旧 mdExport 通道随旧 md 导出一并删除 */
  pdfExport: p => call('pdf:export', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · txt 纯文本导出通道（批量/单篇） */
  txtExport: p => call('txt:export', p),
  postTxtExport: p => call('post:exportTxt', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 旧 postMdExport 通道随旧 md 导出一并删除 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 标准 Markdown 导出通道（批量/单篇，输出 zip：md + assets/ 图片） */
  mdExportStandard: p => call('md:exportStandard', p),
  postMdExportStandard: p => call('post:exportStandardMd', p),
  postPdfExport: p => call('post:exportPdf', p),
  /* 局域共享文档导出：入参 { post, kind }。
     共享文档正文只存在于对方机器，本机库里没有，故由渲染进程把已取回的载荷传上来。 */
  shareExportDoc: p => call('share:exportDoc', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 网站导出通道 */
  siteExportListPosts: () => call('siteExport:listPosts'),
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 生成网站导出交接提示词（交给 MCP 执行） */
  siteExportBuildPrompt: p => call('siteExport:buildPrompt', p),
  siteExportSavePrompt: p => call('siteExport:savePrompt', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 网站导出主通道映射（生成站点到目录） */
  siteExportRun: p => call('siteExport:run', p),
  siteExportChooseDir: () => call('siteExport:chooseDir'),
  siteExportSavePlan: p => call('siteExport:savePlan', p),
  siteExportListPlans: () => call('siteExport:listPlans'),
  siteExportLoadPlan: p => call('siteExport:loadPlan', p),
  siteExportDeletePlan: p => call('siteExport:deletePlan', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 打开目录 / 取消导出 通道映射 */
  siteExportOpenDir: p => call('siteExport:openDir', p),
  siteExportCancel: p => ipcRenderer.send('siteExport:cancel', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 静态站源预览通道（内存构建文件清单，供面板右侧预览）；站点预览窗/目录巡检/旧导出通道随旧工具删除 */
  siteExportPreviewSource: p => call('siteExport:previewSource', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.541 · 暴露 siteExportPreviewDiff（导出差异预览，不写盘） */
  siteExportPreviewDiff: p => call('siteExport:previewDiff', p),
  packImportOpen: p => call('pack:importOpen', p),
  packImportApply: p => call('pack:importApply', p),
  packImportPreview: p => call('pack:importPreview', p),
  packIsEncrypted: p => call('pack:isEncrypted', p),
  /* 图片与存储 */
  imgUpload: () => call('img:upload'),
  storageChoose: () => call('storage:choose'),
  storageOpen: () => call('storage:open'),
  storageBackup: p => call('storage:backup', p),
  storageRestore: p => call('storage:restore', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移向导（导出/选包探测/导入） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 迁移导出透传口令参数（迁移包整包加密，导出口令必填） */
  migrateExport: p => call('migrate:export', p),
  migratePick: () => call('migrate:pick'),
  migrateImport: p => call('migrate:import', p),
  storageBackupEncrypted: p => call('storage:backupEncrypted', p),
  storageOpenDb: () => call('storage:openDb'),
  /* 存储占用统计（只读）：数据盘容量 + 所有数据库体积，供设置页顶部横条使用 */
  storageVolume: () => call('storage:volume'),
  repairDataDir: () => call('app:repairDataDir'),
  appQuit: () => call('app:quit'),
  backupChooseTarget: () => call('backup:chooseTarget'),
  backupRun: () => call('backup:run'),
  /* 数据清洗（Beta.316）：只回收无引用的数据，不碰正文 */
  cleanupStats: p => call('cleanup:stats', p),
  cleanupRun: p => call('cleanup:run', p),
  /* 图片清单（Beta.322）：只读元数据 + 引用关系；本体按 id 单张取，不批量 */
  cleanupImageList: p => call('cleanup:imageList', p),
  cleanupImageData: p => call('cleanup:imageData', p),
  /* 数据库加密 */
  securityStatus: () => call('security:status'),
  securityUnlock: p => call('security:unlock', p),
  securityEnable: p => call('security:enable', p),
  securityDisable: p => call('security:disable', p),
  /* 完整性（防篡改）：人工重建签名基准的唯一出口，调用本身会进审计链 */
  acceptIntegrityBaseline: userId => call('security:acceptIntegrityBaseline', userId),
  /* 窗口 */
  winMin: () => call('win:min'),
  winMax: () => call('win:max'),
  winClose: () => call('win:close'),
  winIsMax: () => call('win:isMax'),
  /* 右键菜单（Beta.169）：渲染层把点击处的上下文报给主进程，由主进程弹原生菜单。
   * 菜单里的"复制"走主进程 clipboard —— 沙盒 + file:// 下渲染层 navigator.clipboard
   * 可能被拒（SharePanel 的 copyToken 就吃过亏），主进程侧不受权限模型约束。 */
  menuContext: p => call('menu:context', p),
  /* 复制任意文本（绕开沙盒剪贴板权限），返回是否写入成功 */
  copyText: p => call('clipboard:writeText', p),
  /* Beta.325 自绘右键菜单：写图片到剪贴板（data: URI in，返回是否成功） */
  clipWriteImage: p => call('clipboard:writeImage', p),
  /* Beta.325 自绘右键菜单：读剪贴板三形态 { text, html, image }（image 为 data: URI 或空） */
  clipRead: () => call('clipboard:read'),
  /* 内联图片另存为（data: URI → 文件），返回落盘路径或 null（用户取消） */
  imageSaveAs: p => call('image:saveAs', p),
  /* 上报编辑脏状态（主进程「关闭窗口 / 退出」时据此弹应用内确认框） */
  setUnsaved: v => ipcRenderer.send('win:setUnsaved', !!v),
  /* 回执：前端确认框的结果。true = 继续关闭/退出，false = 取消 */
  confirmCloseResult: ok => ipcRenderer.send('win:confirmResult', !!ok),
  /* 局域网只读共享 */
  lanStatus: () => call('lan:getStatus'),
  lanSetEnabled: p => call('lan:setEnabled', p),
  lanSetAuth: p => call('lan:setAuth', p),
  /* 文档拷贝：开关 + 拷贝动作 + 被拷记录查询 */
  lanSetAllowCopy: p => call('lan:setAllowCopy', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 允许他人通过浏览器读取开关桥（返回 browserLinks 分享链接） */
  lanSetBrowserRead: p => call('lan:setBrowserRead', p),
  lanCopyPost: p => call('lan:copyPost', p),
  lanCopyLog: () => call('lan:copyLog'),
  lanCopyRank: () => call('lan:copyRank'),
  lanRegenToken: () => call('lan:regenerateToken'),
  lanSetName: p => call('lan:setName', p),
  lanListRegions: () => call('lan:listRegions'),
  lanGetTokenCache: () => call('lan:getTokenCache'),
  lanSetTokenCache: p => call('lan:setTokenCache', p),
  lanAddRegion: p => call('lan:addRegion', p),
  lanRemoveRegion: p => call('lan:removeRegion', p),
  lanSyncNow: p => call('lan:syncNow', p),
  lanDiscover: () => call('lan:discover'),
  lanAudit: p => call('lan:audit', p),
  lanVisitorLog: () => call('lan:visitorLog'),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 分享链接有效期/撤销、访问聚合、远端阅读短链取图 4 个桥 */
  lanSetLinkExpire: p => call('lan:setLinkExpire', p),
  lanRevokeLink: () => call('lan:revokeLink'),
  lanVisitorSummary: p => call('lan:visitorSummary', p),
  lanFetchImage: p => call('lan:fetchImage', p),
  lanVisitorRank: () => call('lan:visitorRank'),
  lanPostViewRank: () => call('lan:postViewRank'),
  lanMyStats: () => call('lan:myStats'),
  lanRequest: p => call('lan:request', p),
  /* 本地接口（MCP）：外部 AI 客户端接入口的开关与令牌。
   * 令牌明文只在这里出现一次（供用户复制到 mcp.json），不缓存、不改写。 */
  apiStatus: () => call('api:status'),
  apiSetEnabled: p => call('api:setEnabled', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 唯一编辑通道控制（浮窗用） */
  apiWriteChannelStatus: () => call('api:writeChannelStatus'),
  apiMcpPause: () => call('api:mcpPause'),
  apiMcpResume: () => call('api:mcpResume'),
  apiMcpTerminate: () => call('api:mcpTerminate'),
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 全权调试模式已删除（能力并入 AI 测试账户）。
   * apiFullDebugStatus 保留：语义改为读取「当前会话是否 AI 全权身份」，供需要显示的消费端查询；setFullDebug 开关删除。 */
  apiFullDebugStatus: () => call('api:fullDebugStatus'),
  apiToken: () => call('api:token'),
  apiResetToken: () => call('api:resetToken'),
  apiClients: () => call('api:clients'),
  apiClientConfig: p => call('api:clientConfig', p),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · MCP 补完通道：端口设置 / 连接自检 / 工具目录 / 最近调用 */
  apiSetPort: p => call('api:setPort', p),
  apiSelfCheck: () => call('api:selfCheck'),
  apiToolCatalog: () => call('api:toolCatalog'),
  apiRecentCalls: () => call('api:recentCalls'),
  /* 运行日志 */
  logRead: () => call('log:read'),
  logOpen: () => call('log:open'),
  logWrite: p => call('log:write', p),
  /* 托盘自绘弹窗：数据 / 动作 / 尺寸回报（弹窗渲染进程专用） */
  trayData: () => call('tray:data'),
  trayAction: p => call('tray:action', p),
  trayResize: p => call('tray:resize', p),
  /* 全局搜索独立窗口（Beta.348 第十六节）：开/关/初始化数据/结果跨窗口打开 */
  searchWindowOpen: p => call('search:open', p),
  searchWindowClose: () => call('search:close'),
  searchWindowData: () => call('search:data'),
  /* 窗口控制（Beta.352）：最小化 / 两态置顶；Beta.357 补放大 / 还原两态 */
  searchWindowMinimize: () => call('search:minimize'),
  searchWindowPin: p => call('search:pin', p),
  searchWindowMaximize: () => call('search:maximize'),
  searchOpenPost: p => call('search:openPost', p),
  /* 软件说明独立窗口（Beta.465）：开/关/外观数据 + 窗口控制 */
  guideWindowOpen: () => call('guide:open'),
  guideWindowClose: () => call('guide:close'),
  guideWindowData: () => call('guide:data'),
  guideWindowMinimize: () => call('guide:minimize'),
  guideWindowPin: p => call('guide:pin', p),
  guideWindowMaximize: () => call('guide:maximize'),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 工具独立窗口 API 已删（所有工具改主窗内弹窗，不再跨窗口） */
  /* 浏览打点：打开一篇已存在文档时记一笔，供托盘「最近浏览」使用 */
  markView: p => call('view:mark', p),
  /* 托盘悬停提示：文案由渲染层按当前语言推过来（fire-and-forget） */
  setTrayTooltip: text => ipcRenderer.send('tray:tooltip', text),
  /* 界面语言同步给主进程：原生对话框/菜单/错误屏要用它（fire-and-forget，无需回执） */
  setLang: lang => ipcRenderer.send('lang:set', lang),
  /* 事件订阅 */
  onWinState: cb => ipcRenderer.on('win:state', (e, s) => cb(s)),
  onProgress: cb => ipcRenderer.on('task:progress', (e, d) => cb(d)),
  onE2e: cb => ipcRenderer.on('e2e:goto', (e, d) => cb(d)),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · MCP 界面操作通道：
   * 主进程推动作，渲染层执行后必须回执（否则主进程那边等 5s 超时、AI 会以为没做成）。 */
  onUiAct: cb => ipcRenderer.on('ui:act', (e, d) => cb(d)),
  uiActResult: (requestId, result) => ipcRenderer.send('ui:actResult', { requestId, result }),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除确认：
   * 主进程请求「AI 要删某物，你同意吗」→ 渲染层弹框 → 回执只给 approved 布尔值。
   * 确认票由主进程自己签，渲染层拿不到也伪造不出授权（见 services/confirm-ticket.js）。 */
  onConfirmRequest: cb => ipcRenderer.on('confirm:request', (e, d) => cb(d)),
  confirmResult: (requestId, approved) => ipcRenderer.send('confirm:result', { requestId, approved: !!approved }),
  onClockAlert: cb => ipcRenderer.on('clock:alert', (e, d) => cb(d)),
  onLogLine: cb => ipcRenderer.on('log:line', (e, d) => cb(d)),
  /* 托盘菜单导航意图（打开某篇文档 / 新建文档）：主窗口渲染层消费 */
  onTrayNavigate: cb => ipcRenderer.on('tray:navigate', (e, d) => cb(d)),
  /* 时间提醒到点（Beta.398）：主进程轮询命中后推送，渲染层决定弹站内提示
   * 并把请求回执（reminderAck）—— fired_at 的落库由渲染层确认后触发，
   * 主进程只在「窗口没聚焦、走了系统通知」那条路上自己 ack。 */
  onReminderDue: cb => ipcRenderer.on('reminder:due', (e, d) => cb(d)),
  /* 用户点了系统通知 → 主进程请求跳到对应文档/便签 */
  onReminderJump: cb => ipcRenderer.on('reminder:jump', (e, d) => cb(d)),
  /* 独立搜索窗口：主进程推来的新检索参数 / 窗口开关状态 */
  onSearchParams: cb => ipcRenderer.on('search:params', (e, d) => cb(d)),
  onSearchWindowState: cb => ipcRenderer.on('search:windowState', (e, d) => cb(d)),
  /* 搜索窗置顶态回推（Beta.352）：主进程 setAlwaysOnTop 后推送真实状态 */
  onSearchPinned: cb => ipcRenderer.on('search:pinned', (e, d) => cb(d)),
  /* 搜索窗最大化态回推（Beta.357）：主进程读 isMaximized() 后推送真实状态 */
  onSearchMaximized: cb => ipcRenderer.on('search:maximized', (e, d) => cb(d)),
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 说明窗置顶/最大化态回推：
   * 与搜索窗同构，主进程 setAlwaysOnTop / isMaximized 后推送真实状态给说明窗自绘标题栏。 */
  onGuidePinned: cb => ipcRenderer.on('guide:pinned', (e, d) => cb(d)),
  onGuideMaximized: cb => ipcRenderer.on('guide:maximized', (e, d) => cb(d)),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 工具窗与站点预览窗的事件订阅已删（独立窗移除，工具改主窗内弹窗） */
  /* 换肤 / 毛玻璃 / 语言：任一窗口改动后主进程广播给所有窗口，各窗口只读应用 */
  onAppearanceChanged: cb => ipcRenderer.on('appearance:changed', (e, d) => cb(d)),
  /* 页面内查找的命中计数（每次 findInPage 结果更新都会推一次） */
  onFindResult: cb => ipcRenderer.on('find:result', (e, d) => cb(d)),
  /* 主进程请求「未保存修改」确认（关闭窗口 / 退出菜单），由前端弹应用内确认框后回执 */
  onConfirmClose: cb => ipcRenderer.on('win:confirmClose', (e, d) => cb(d)),
  /* 主进程拦下的标签快捷键（Ctrl+T/W/Tab/1..9）转给渲染端执行，见 services/tabKeys.js */
  onTabShortcut: cb => ipcRenderer.on('tabs:shortcut', (e, d) => cb(d)),
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.516 · 网站导出进度事件订阅（渲染层按 taskId 过滤；卸载时调用返回的函数退订） */
  onSiteExportProgress: cb => {
    const fn = (e, d) => cb(d);
    ipcRenderer.on('siteExport:progress', fn);
    return () => ipcRenderer.removeListener('siteExport:progress', fn);
  },
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 权限矩阵变更广播订阅（实时联动：矩阵改后界面同帧刷新，不用刷新按钮） */
  onPermissionChanged: cb => {
    const fn = (e, d) => cb(d);
    ipcRenderer.on('permission:changed', fn);
    return () => ipcRenderer.removeListener('permission:changed', fn);
  },
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.549 · MCP 长任务进度广播订阅（桌面浮窗消费 mcp:progress；返回退订函数） */
  onMcpProgress: cb => {
    const fn = (e, d) => cb(d);
    ipcRenderer.on('mcp:progress', fn);
    return () => ipcRenderer.removeListener('mcp:progress', fn);
  }
};

contextBridge.exposeInMainWorld('arch', api);
