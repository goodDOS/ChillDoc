/**
 * 软件说明文档树（Beta.465）。
 *
 * 【全局思维：文案只有一个权威源】
 *   正文一律从既有 i18n 域派生 —— guide.*（原始说明）/ tools.*（MCP、静态站源）/
 *   search.*（全局搜索）。这里不写任何第二份中文，避免与字典漂移；新增/改文案
 *   只改字典，本文档自动跟着变。这一条由 Beta.465 契约静态锁定。
 *
 * 【文档模型】
 *   说明 = 有序的「块」数组，块只有少数几种类型（h1/h2/h3/lead/p/code/ol/ul/
 *   table/callout/kv/feature/paths）。渲染器 GuideDoc.vue 只负责「类型 → 标记」，
 *   不含任何业务判断；新增一节 = 往数组里加块，不改渲染器。
 *
 * 【信息架构：按使用功能远近分层（Beta.493 重排）】
 *   概念对齐 NN/g 渐进披露：高频/核心任务前置，高级/技术/边界后置，层级 ≤ 2。
 *   五层顺序 = L1 上手 → L2 日常能力 → L3 扩展能力 → L4 技术参考 → L5 排障与边界。
 *   章节分组合并同类（扩展能力聚一堂、技术规格 paths 归入 L4 技术参考）。
 *   beta465 只锁 id 存在与块类型齐全、不锁顺序，故重排不破坏既有契约。
 *
 * 【极客风】
 *   命令式小标题、等宽字体路径、kbd 提示、GitHub 风格 callout（NOTE/WARN/DANGER）、
 *   能力矩阵表格、sticky 目录 —— 一屏能扫完结构，长文可定点跳转。
 */
import { t } from '../i18n';

/**
 * @param {string} logDir 日志目录绝对路径（由设置通道取；取不到为 '…'）
 * @returns {Array<Object>} 块树
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 声明式说明文档树：全部正文从既有 i18n 域派生，极客风分节 */
export function buildGuideDoc(logDir) {
  const L = v => `— ${v}`;
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 能力卡编号补零走 slice 派生，
   * 不用 padStart(2,'0')（那是时间 pad 契约的保留写法，前端脚本出现即报红，见 standardize §pad）。 */
  const f = n => ({
    t: 'feature',
    n: ('0' + n).slice(-2),
    title: t(`guide.f${n}Title`),
    body: t(`guide.f${n}Body`),
    limit: t(`guide.f${n}Limit`)
  });
  const s = n => t(`guide.s${n}`);
  const c = n => (n === 5 ? t('guide.c5', { dir: logDir || '…' }) : t(`guide.c${n}`));
  const u = n => t(`guide.u${n}`);

  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.493 · 按使用功能远近重排块树：
   * L1 上手（quickstart/credentials）→ L2 日常（capabilities/search/backup）→ L3 扩展（share/site/mcp/ai-test）
   * → L4 技术参考（paths/security）→ L5 排障与边界（troubleshoot/boundary）；paths 从 share 与 security 之间归位到 L4。
   * 历史注释（Beta.465/469/471）随各自块一起移动，保持紧贴锚点上方。 */
  return [
    { t: 'h1', id: 'top', text: t('guide.title') },
    { t: 'lead', text: t('guide.subtitle') },

    { t: 'callout', level: 'note', title: 'NOTE', text: `${t('guide.introP1')}\n${t('guide.introP2')}` },

    /* ===== L1 上手：注册即用、最高频 ===== */
    /* ---------- 快速开始 ---------- */
    { t: 'h2', id: 'quickstart', text: t('guide.startTitle') },
    /* 入口速查速览用 kv（普通说明文字），不塞进 code 样式 —— code 只留给真实命令/路径，避免把长句染成命令色。 */
    {
      t: 'kv',
      rows: [
        { k: t('guide.startTitle'), v: t('guide.s1') },
        { k: t('tools.mcpTitle'), v: t('tools.cardMcpDesc') },
        /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 入口速览：网站导出 → 静态站源（键随更名） */
        { k: t('tools.siteSourceTitle'), v: t('tools.siteSourceDesc') },
        { k: t('search.title'), v: t('search.desc') }
      ]
    },
    { t: 'ol', items: Array.from({ length: 10 }, (_, i) => s(i + 1)) },

    /* ---------- 凭证与权限 ---------- */
    { t: 'h2', id: 'credentials', text: t('guide.passwordTitle') },
    {
      t: 'kv',
      rows: [
        { k: t('guide.pwAccount'), v: t('guide.pwAccountBody') },
        { k: t('guide.pwOpCode'), v: t('guide.pwOpCodeBody') },
        { k: t('guide.pwAiCode'), v: t('guide.pwAiCodeBody') },
        { k: t('guide.pwDb'), v: t('guide.pwDbBody') }
      ]
    },
    { t: 'callout', level: 'danger', title: 'DANGER', text: t('guide.pwNote') },

    /* ===== L2 日常能力：写作、检索、回溯、备份 ===== */
    /* ---------- 能力矩阵 ---------- */
    { t: 'h2', id: 'capabilities', text: t('guide.featuresTitle') },
    ...Array.from({ length: 10 }, (_, i) => f(i + 1)),

    /* ---------- 全局搜索 ---------- */
    { t: 'h2', id: 'search', text: t('search.title') },
    { t: 'p', text: t('search.desc') },
    {
      t: 'callout',
      level: 'tip',
      title: 'TIP',
      text: `${t('guide.f4Body')}\n${L(t('guide.f4Limit'))}`
    },

    /* ---------- 备份与迁移 ---------- */
    { t: 'h2', id: 'backup', text: t('guide.f7Title') },
    { t: 'p', text: t('guide.f7Body') },
    { t: 'callout', level: 'note', title: 'NOTE', text: t('guide.f7Limit') },
    { t: 'h3', text: t('guide.f9Title') },
    { t: 'p', text: t('guide.f9Body') },
    { t: 'callout', level: 'warn', title: 'WARN', text: t('guide.f9Limit') },

    /* ===== L3 扩展能力：按需启用的横向能力 ===== */
    /* ---------- 局域共享 ---------- */
    { t: 'h2', id: 'share', text: t('guide.f8Title') },
    { t: 'p', text: t('guide.f8Body') },
    { t: 'callout', level: 'warn', title: 'WARN', text: t('guide.f8Limit') },

    /* ---------- 静态站源 ---------- */
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 「网站导出」节改为「静态站源」：输出布局改为内容源文件清单，删旧 HTML 站点产物说明 */
    { t: 'h2', id: 'site', text: t('tools.siteSourceTitle') },
    { t: 'p', text: t('tools.siteSourceDesc') },
    {
      t: 'code',
      lang: 'text',
      text: [
        '# Static site source layout',
        'content/posts/<slug>.md  # frontmatter + body HTML (one per doc)',
        'content/site.json        # site settings snapshot',
        'admin/config.yml         # Sveltia / Decap CMS config',
        'admin/index.html         # static editor page (Sveltia CMS)',
        'assets/media/<hash>.*    # body images extracted from data URIs',
        'site-manifest.json       # machine-readable manifest'
      ].join('\n')
    },
    { t: 'p', text: t('tools.promptDesc') },

    /* ---------- AI 与 MCP ---------- */
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.469 · MCP 段内容纠错与丰富：
     * 原第 79 行误用 guide.pwAiCodeBody（讲的是 AI 专用操作码，属「凭证」小节），与 MCP 接入无关；
     * 改为 tools.cardMcpDesc（MCP 真正定义）＋浮窗/确认/写入归属说明，全部派生自既有 i18n key。 */
    { t: 'h2', id: 'mcp', text: t('tools.mcpTitle') },
    { t: 'p', text: t('tools.cardMcpDesc') },
    {
      t: 'code',
      lang: 'text',
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · MCP 通道示例删 get_theme_tokens / export_site（旧网站导出工具已删），只留真实支持的方法 */
      text: [
        '# MCP local API',
        'initialize            # handshake',
        'tools/list            # list available tools',
        'tools/call            # call a tool (writes need HITL confirm)'
      ].join('\n')
    },
    { t: 'callout', level: 'warn', title: 'WARN', text: t('guide.pwAiCodeBody') },
    { t: 'h3', text: t('tools.mcpFloatTitle') },
    { t: 'p', text: `${t('tools.mcpPeerModel')} · ${t('tools.mcpConfirmWhere')} · ${t('tools.mcpPause')}/${t('tools.mcpResume')}/${t('tools.mcpTerminate')}` },
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · AI 账户小节改述「正常账户+mcp全权+可删除」：
     * Beta.469 的「免密进入/一键清空/凭据仅展示一次」文案已删（对应功能已废），改为新口径。 */
    { t: 'h2', id: 'ai-test', text: t('settings.aiTestCreate') },
    { t: 'p', text: t('settings.aiTestDesc') },
    { t: 'p', text: t('settings.aiCreateDesc') },
    { t: 'callout', level: 'danger', title: 'DANGER', text: t('settings.aiTestDeleteBody') },

    /* ===== L4 技术参考：技术规格与安全完整性 ===== */
    /* Beta.493 归位：paths 从 share/security 之间移到 L4（追溯由 return [ 上方主注释承载）。paths 只放 ASCII 命令/格式标识，值走 code 样式。 */
    {
      t: 'paths',
      rows: [
        [t('guide.f9Title'), '.chilldocpack'],
        [t('guide.f6Title'), 'AES-256-GCM · scrypt(N=16384)'],
        [t('guide.tamperTitle'), 'SHA-256 hash chain'],
        [t('guide.f2Title'), 'base64 inline · DOMPurify']
      ]
    },

    /* ---------- 安全与完整性 ---------- */
    { t: 'h2', id: 'security', text: t('guide.tamperTitle') },
    { t: 'p', text: t('guide.tamperIntro') },
    {
      t: 'kv',
      rows: [
        { k: t('guide.tamperLayer1'), v: t('guide.tamperLayer1Body') },
        { k: t('guide.tamperLayer2'), v: t('guide.tamperLayer2Body') }
      ]
    },
    { t: 'p', text: t('guide.f6Body') },
    { t: 'callout', level: 'note', title: 'NOTE', text: t('guide.tamperNote') },

    /* ===== L5 排障与边界：遇到问题才看 ===== */
    /* ---------- 故障排查 ---------- */
    { t: 'h2', id: 'troubleshoot', text: t('guide.crashTitle') },
    { t: 'ol', items: Array.from({ length: 5 }, (_, i) => c(i + 1)) },
    {
      t: 'code',
      lang: 'text',
      text: `# LOG_DIR\n${logDir || '…'}`
    },

    /* ---------- 适用边界 ---------- */
    { t: 'h2', id: 'boundary', text: t('guide.scopeTitle') },
    { t: 'p', text: t('guide.scopeYesBody') },
    { t: 'h3', text: t('guide.unfitTitle') },
    { t: 'p', text: t('guide.unfitLead') },
    { t: 'ul', items: Array.from({ length: 5 }, (_, i) => u(i + 1)) },
    { t: 'callout', level: 'note', title: 'NOTE', text: `${t('guide.scopeVerdictLabel')}${t('guide.scopeVerdict')}` },

    /* ---------- 收尾 ---------- */
    { t: 'callout', level: 'tip', title: 'TIP', text: t('guide.coda') },
    { t: 'p', text: t('guide.tail') }
  ];
}
