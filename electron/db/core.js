'use strict';
/**
 * 数据层核心（core）：共享状态 + 基础工具 + 持久化 + 加密管理 + 审计 + 查询助手
 * 其它功能模块（users/taxonomy/posts/...）统一 require('./core') 调用本模块。
 * 本文件只依赖底层库，不依赖任何功能模块，避免循环依赖。
 */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const initSqlJs = require('sql.js');
const sanitizeHtml = require('sanitize-html');
const cryptoSvc = require('../services/crypto');
const packSign = require('../services/pack-sign');
const timefmt = require('../services/timefmt');
const datadir = require('../services/datadir');
// 图片显示尺寸的口径（Beta.322）：与渲染层 src/utils/imageSize.js 逐字对应，
// 一致性由 electron/verify/image-size.test.mjs 断言，改一边不改另一边会报红。
const { IMAGE_SIZE_STYLE_RULES } = require('../services/imageSize');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 操作来源上下文（MCP 程序/模型印记）：本文件只读，不反向依赖 db */
const actorCtx = require('../services/actor-context');
const i18n = require('../i18n');

/* ---------------- 共享状态（单例） ---------------- */
let db = null;
let dataDir = null;
let dbPath = null;
let persistTimer = null;
let cryptoOpts = null; // { key: Buffer(32), salt: Buffer(16) } —— 非 null 即加密模式
let pendingIntegrityWarn = null; // 启动时数据库完整性告警（供 UI 弹窗）

/* ---------------- 基础工具 ---------------- */
// 存储用时间戳（YYYY-MM-DD HH:MM:SS，本地时间）：统一走 timefmt.localTime，避免各处自造 pad。
// 保持纯净、不带时区，以便 SQLite 的 date() 解析；时区标注只在展示/日志层追加。
function nowIso() {
  return timefmt.localTime();
}
function todayStr() {
  return nowIso().slice(0, 10);
}
function nv(v) {
  return v === undefined ? null : v;
}
function uid() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 10; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return 'A' + s;
}
function rnd6() {
  return Math.random().toString(36).slice(2, 8);
}

const HTML_CFG = {
  /* ★ Beta.404：编辑器样式收敛到 Markdown 子集，白名单同口径收紧。
   * 允许标签 = Markdown（含 GFM）能表达的结构 + 图片尺寸属性所需容器。
   * 已移除：u / mark / sup / sub（无 Markdown 对应），以及 span/div 承载的
   * color / background-color / text-align / font-size（粘贴网页的这些样式一并剥掉）。
   * 保留 s / strike（GFM ~~ 删除线）；保留 img 的 width/height（独立特性，见下）。 */
  allowedTags: [
    'p',
    'h1',
    'h2',
    'h3',
    'h4',
    'strong',
    'b',
    'em',
    'i',
    's',
    'strike',
    'ul',
    'ol',
    'li',
    'blockquote',
    'hr',
    'br',
    'img',
    'a',
    'code',
    'pre',
    'div',
    'span',
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.503 · GFM 任务列表放行 input 复选框（- [ ] 勾选态可视载体，属性受下方白名单严格约束） */
    'input',
    'table',
    'thead',
    'tbody',
    'tr',
    'td',
    'th'
  ],
  /* 文本/块级标签不再放行 style —— 颜色/高亮/对齐/字号已无 Markdown 对应。
   * 仅 img 保留 src/alt/width/height/style（图片尺寸是独立特性，且值由 allowedStyles.img 约束）。 */
  allowedAttributes: {
    img: ['src', 'alt', 'width', 'height', 'style'],
    a: ['href', 'title', 'rel', 'target'],
    /* Beta.503：任务列表结构标记 + GFM `- [ ]` 勾选态所需属性。
     * data-type 标识 ul.taskList；data-checked 记录 li 勾选；input 为只读展示用复选框。 */
    ul: ['data-type'],
    li: ['data-checked'],
    input: ['type', 'checked', 'disabled']
  },
  /* 文本样式全部移除；只有 img 保留宽高（像素/百分比，见 imageSize.js）。 */
  allowedStyles: {
    img: IMAGE_SIZE_STYLE_RULES
  },
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 外链恢复配套白名单：scheme 按标签收口（a 只放 http/https/mailto，img 另放 data: 内联图），关掉协议相对地址防 //evil 绕过 */
  allowedSchemes: ['http', 'https', 'mailto', 'data'],
  allowedSchemesByTag: { a: ['http', 'https', 'mailto'], img: ['http', 'https', 'data'] },
  allowProtocolRelative: false,
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · a 标签 transform 仍统一落 rel/target，外链恒在新窗口且隔离 opener */
  transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' }) }
};
function cleanHtml(html) {
  return sanitizeHtml(String(html || ''), HTML_CFG);
}
function htmlToText(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ---------------- 初始化与持久化 ---------------- */
function resolveWasm() {
  let p = require.resolve('sql.js/dist/sql-wasm.wasm');
  if (p.includes('app.asar')) p = p.replace('app.asar', 'app.asar.unpacked');
  return p;
}

// 审计链的创世块（用于 prev_hash 链的初始值）
const GENESIS = crypto.createHash('sha256').update('ARCHAUDIT-GENESIS').digest('hex');

/**
 * 初始化数据库
 * @param {string} dir 数据目录
 * @param {{key?: Buffer}} opts.key 加密库的解密密钥（未提供且文件已加密时抛 DB_LOCKED）
 *
 * ★ 失败必须原子回滚 ★
 * 原先 dataDir / dbPath / db 都是「先赋值、后执行 migrate()」。当文件不是合法
 * SQLite 库时，`new SQL.Database(fileBuf)` 不抛错（惰性解析），真正的异常在
 * `migrate()` 才抛出 —— 而此时 db 已被赋成坏库对象、dataDir 已被写成目标目录。
 * 函数虽然抛了错，进程状态却被污染：再次调用 init 会被开头的 `if (db) return`
 * 短路，导致「重指目录修复」时指针换了、库还是坏的（Beta.202 报的
 * 「改正确目录后不跳转、要手动重启」正是这条链路）。
 * 故这里把「读文件 → 建库 → migrate → 落盘」整段包进 try，失败时把两个模块级
 * 变量清回 null，保证 init 要么完整成功、要么完全无副作用。
 */
async function init(dir, opts) {
  if (db) return;
  const prevDataDir = dataDir;
  const prevDbPath = dbPath;
  const targetDbPath = path.join(dir, 'archive.db');
  try {
    dataDir = dir;
    fs.mkdirSync(dataDir, { recursive: true });
    dbPath = targetDbPath;
    const SQL = await initSqlJs({ wasmBinary: fs.readFileSync(resolveWasm()) });
    let fileBuf = null;
    if (fs.existsSync(dbPath)) {
      fileBuf = fs.readFileSync(dbPath);
      // 完整性校验（L1+L2+CRC32）：在 migrate/persist 修改前，比对磁盘既有 .sig
      const integ = verifyBufferIntegrity(fileBuf);
      if (!integ.ok) {
        pendingIntegrityWarn = integ.reason;
        // 粘滞标记：本会话内 persistNow 不再自动重签（防篡改痕迹被洗白），并触发只读模式
        markIntegrityCompromised(integ.reason);
      }
    }
    if (fileBuf && cryptoSvc.isEncrypted(fileBuf)) {
      if (!opts || !Buffer.isBuffer(opts.key)) {
        const err = new Error(i18n.errKey('sys.dbLockedNeedPass'));
        err.code = 'DB_LOCKED';
        throw err;
      }
      const { plain, salt } = cryptoSvc.decryptBuffer(fileBuf, opts.key); // 认证失败即口令错误
      /* ★★ 密钥必须**拷贝一份**再持有 ★★
       * opts.key 是调用方（keystore.openAccount）传进来的 DEK 临时变量，
       * 它在 init 返回后会立刻 key.fill(0)（清内存的常规做法）。
       * 若这里直接持有同一个 Buffer 引用，那次 fill(0) 会把本模块的
       * cryptoOpts.key 一并清成全零 —— 之后每次 persistNow() 都用**全零密钥**
       * 加密落盘，用户下次用自己的密码再也解不开，整个账户的文档永久损坏。
       * （别名 bug：fill 改的是同一块内存，不是副本。）
       * 故此处显式拷贝，本模块持有独立副本；副本在 closeDb() 时清零。 */
      cryptoOpts = { key: Buffer.from(opts.key), salt };
      db = new SQL.Database(new Uint8Array(plain)); // 拷贝一份交给 sql.js，避免后续内存清零影响
      plain.fill(0); // 尽快清除解密明文副本（sql.js 内部已有自己的拷贝）
    } else if (!fileBuf && opts && Buffer.isBuffer(opts.key)) {
      /* ★★ 新建加密库：磁盘上还没有 archive.db ★★
       * 旧实现把这种情况落进 else 分支（cryptoOpts = null），后果是两条：
       *   ① 新建加密账户的**首次落盘是明文** —— 库里只有空表结构，
       *      但「这个账户是加密的」这件事已经对用户承诺了；
       *   ② 更糟的是下次启动：磁盘上是明文 → 不走解密分支 → 密钥被丢弃，
       *      而用户此时若已改过密码（KEK 变了）就再也进不去。
       * 正确做法：既然调用方带了密钥，就从此刻起进入加密模式，
       * 首次落盘即为密文（盐随机生成，写进文件头；重启时从文件头读回）。
       * 这也是「新建加密账户」与「打开已有加密账户」唯一该有的差别。 */
      cryptoOpts = { key: Buffer.from(opts.key), salt: cryptoSvc.randomSalt() };
      db = new SQL.Database();
    } else {
      cryptoOpts = null;
      db = fileBuf ? new SQL.Database(fileBuf) : new SQL.Database();
    }
    migrate();
    // 迁移若新增了列/重算了历史链，立即落盘（防止进程意外退出导致升级丢失）
    try {
      persistNow();
    } catch (e) {
      /* 加密模式前不应落盘，但 migrate 后无加密 */
    }
  } catch (e) {
    // 原子回滚：不留下「半初始化」的 db / dataDir，否则重指目录时会被 `if (db) return` 短路
    db = null;
    dataDir = prevDataDir;
    dbPath = prevDbPath;
    cryptoOpts = null;
    // ★ 但完整性标记【故意不回滚】★
    //   一个库被外部改坏到 sql.js 都解析不了（migrate 报 malformed schema）时，
    //   回滚 db/dataDir 是为了让「重指目录修复」链路能正常工作；而
    //   integrityCompromised / integrityReason 是「证据」，必须比这次失败的打开活得更久：
    //   否则上层连一句有意义的提示都给不出来，用户只看到「数据库打开失败」而无从得知
    //   是被改了。注意主进程是在 init 抛错前就调用过 recordIntegrityIncident 的，
    //   所以证据已经落进审计链。
    throw e;
  }
}

/**
 * 生成下一条文档编号：<分区代码>-<分类代码>-<年份>-<4位序号>
 * 未选分类时分类段用 'NC'；地区/分类缺代码时回退为 'R{id}'/'C{id}'
 * 序号取该前缀下已存在编号的最大数字 +1
 */
function nextPostNo(regionId, categoryId, year) {
  const rc = (get('SELECT code FROM regions WHERE id=?', [regionId]) || {}).code || 'R' + regionId;
  const cc = categoryId
    ? (get('SELECT code FROM categories WHERE id=?', [categoryId]) || {}).code || 'C' + categoryId
    : 'NC';
  const prefix = `${rc}-${cc}-${year}-`;
  let max = 0;
  all('SELECT no FROM posts WHERE substr(no,1,?) = ?', [prefix.length, prefix]).forEach(r => {
    const m = /(\d+)$/.exec(r.no || '');
    if (m) max = Math.max(max, parseInt(m[1], 10));
  });
  return prefix + String(max + 1).padStart(4, '0');
}

/** 代码字段最大长度（与 taxonomy.saveRegion/saveCategory 的 slice(0,20) 一致） */
const CODE_UNIQUE_MAX = 20;

/**
 * 为分区/分类的 code 建立唯一索引（Beta.217）。
 *
 * 【为什么不是写在 CREATE TABLE 里】
 *   `CREATE TABLE IF NOT EXISTS` 对**已存在的库**是空操作——把 UNIQUE 加在建表语句里，
 *   只对全新库生效，老库永远拿不到约束。所以约束必须用 CREATE UNIQUE INDEX 补，
 *   它对已有表同样生效。
 *
 * 【为什么用 UNIQUE INDEX 而不是 ALTER TABLE ADD CONSTRAINT】
 *   SQLite 不支持 `ALTER TABLE ADD CONSTRAINT`。想让既有表带上 UNIQUE，
 *   只能重建表（CREATE 新表 → 拷数据 → DROP → RENAME）。重建风险高：
 *   categories 被 posts.category_id 引用、还有 region_id 外键关系，
 *   且项目白名单里还有 share.db 同构表。CREATE UNIQUE INDEX 是等效且零风险的写法——
 *   在 SQLite 里它对写入的约束力与列级 UNIQUE 完全相同。
 *
 * 【先清重、再建索引：顺序不可颠倒】
 *   老库允许重码（Beta.215 之前没有任何查重），直接建唯一索引会因存量重复而失败。
 *   这里先把重复代码改写成「原代码+序号」（保留全部数据，不删任何分区/分类），
 *   再建索引。索引建不上时只记录日志、绝不抛错——否则 migrate 抛错会让整个应用起不来，
 *   而重码只是数据质量问题，不该阻断启动（与项目既有 migrate 段落一致：全部 try/catch 包裹）。
 *
 * 【NULL 的处理】
 *   SQLite 的唯一索引允许多行 NULL（NULL != NULL）。分区/分类的 code 有 NOT NULL 语义
 *   但列定义里没写 NOT NULL，故 migrate 前已用 `R{id}` / `C{id}` 回填空值。
 *   为了让「空字符串」也不重复，索引里再排一次空串兜底。
 */
function ensureCodeUniqueIndexes() {
  const dedupe = (table, prefix) => {
    try {
      // 找出所有重复代码（含空串），每组保留 id 最小的那条，其余改名
      const dups = all(`SELECT code FROM ${table}
        WHERE code IS NOT NULL AND code <> ''
        GROUP BY code HAVING COUNT(*) > 1`);
      let renamed = 0;
      for (const d of dups) {
        const rows = all(`SELECT id, code FROM ${table} WHERE code=? ORDER BY id`, [d.code]);
        // rows[0] 保持原代码不动，从第 2 条起依次找可用后缀
        for (let i = 1; i < rows.length; i++) {
          const base = String(rows[i].code || prefix).slice(0, CODE_UNIQUE_MAX);
          let cand = null;
          for (let n = 2; n <= 999; n++) {
            const suffix = String(n);
            const tryCode = base.slice(0, CODE_UNIQUE_MAX - suffix.length) + suffix;
            if (!get(`SELECT id FROM ${table} WHERE code=?`, [tryCode])) {
              cand = tryCode;
              break;
            }
          }
          if (!cand) {
            // 极端情况：999 个后缀都被占，退回带 id 的确定性写法
            cand = (prefix + rows[i].id).slice(0, CODE_UNIQUE_MAX);
          }
          run(`UPDATE ${table} SET code=? WHERE id=?`, [cand, rows[i].id]);
          renamed++;
        }
      }
      if (renamed) {
        console.error(`[migrate] ${table} 代码去重：改写 ${renamed} 条（原重复代码已加序号，数据未删除）`);
      }
      db.run(`CREATE UNIQUE INDEX IF NOT EXISTS uq_${table}_code ON ${table}(code)`);
      return true;
    } catch (e) {
      // 绝不 rethrow：索引建不上只是少了一层兜底，应用层查重仍在（Beta.215）。
      // 直接抛错会让数据库打不开 → 用户彻底进不去，代价远大于收益。
      console.error(`[migrate] ${table} 代码唯一索引建立失败（已跳过，应用层查重仍生效）`, e && e.message);
      return false;
    }
  };
  const okRegions = dedupe('regions', 'R');
  const okCategories = dedupe('categories', 'C');
  // 空串兜底：唯一索引允许多个 NULL，但空串会互相冲突。
  // 前面 migrate 段已把空 code 回填为 R{id}/C{id}，这里再兜一次防止极端脏数据。
  try {
    run(`UPDATE regions SET code='R'||id WHERE code IS NULL OR code=''`);
    run(`UPDATE categories SET code='C'||id WHERE code IS NULL OR code=''`);
  } catch (e) {
    /* 忽略 */
  }
  if (okRegions && okCategories) {
    try {
      persist();
    } catch (e) {
      /* 落盘交给正常流程 */
    }
  }
}

function migrate() {
  db.run(`
  /* users 表已移除（一账户一库）：身份移到 accounts.idx.db，见 db/accounts.js */
  CREATE TABLE IF NOT EXISTS regions(
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, code TEXT,
    color TEXT DEFAULT '#3b6df0', sort INTEGER DEFAULT 0,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS categories(
    id INTEGER PRIMARY KEY AUTOINCREMENT, region_id INTEGER NOT NULL,
    name TEXT NOT NULL, code TEXT, sort INTEGER DEFAULT 0,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tags(
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS field_defs(
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE, type TEXT NOT NULL,
    options TEXT DEFAULT '', required INTEGER DEFAULT 0,
    unique_field INTEGER DEFAULT 0, sort INTEGER DEFAULT 0,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS posts(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    region_id INTEGER NOT NULL, category_id INTEGER,
    title TEXT NOT NULL, content_html TEXT DEFAULT '', content_text TEXT DEFAULT '',
    status TEXT DEFAULT 'published' CHECK(status IN ('draft','published')),
    author_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS post_tags(
    post_id INTEGER NOT NULL, tag_id INTEGER NOT NULL,
    PRIMARY KEY(post_id, tag_id)
  );
  CREATE TABLE IF NOT EXISTS post_fields(
    post_id INTEGER NOT NULL, field_def_id INTEGER NOT NULL, value TEXT DEFAULT '',
    PRIMARY KEY(post_id, field_def_id)
  );
  CREATE TABLE IF NOT EXISTS post_versions(
    id INTEGER PRIMARY KEY AUTOINCREMENT, post_id INTEGER NOT NULL,
    version_no INTEGER NOT NULL, snapshot TEXT NOT NULL,
    user_id TEXT, created_at TEXT NOT NULL
  );
  /* 图片库（正文图片二进制入库）：正文 content_html 只存 chilldoc-img://{id} 协议短链，
   * 图片本体存本表。sha256 唯一约束天然去重（同一张图插多次只存一行）。
   * 提取/还原逻辑在 electron/services/db-images.js，本文件只负责 schema。 */
  CREATE TABLE IF NOT EXISTS images(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sha256 TEXT NOT NULL UNIQUE,
    mime TEXT NOT NULL,
    bytes INTEGER NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS notes(
    id INTEGER PRIMARY KEY AUTOINCREMENT, content TEXT DEFAULT '',
    color TEXT DEFAULT '#ffe58f', sort INTEGER DEFAULT 0,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS audit_log(
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, user_name TEXT, user_mac TEXT,
    user_ip TEXT, user_seq INTEGER,
    action TEXT NOT NULL, entity TEXT, entity_id TEXT, detail TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    prev_hash TEXT, self_hash TEXT
  );
  CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
  /* 时间提醒（Beta.398）：文档与便签共用的「到点提醒一次」。
   *
   * 【为什么单建一张表，不在 posts/notes 上加 remind_at 列】
   *   · post:save 是整条覆盖式保存，编辑器每次存盘都会把提醒状态一起冲掉；
   *   · 文档软删除进回收站后恢复，提醒会跟着丢（列随行存，回收站不动行，但语义混乱）；
   *   · fired_at（已弹过）这种运行态无处安放 —— 它不属于文档内容，也不该被保存链路碰。
   *   提醒是「时间触发的一次性事件」，与实体是 1:N、生命周期独立于编辑保存，故独立成表。
   *
   * entity_type 用 CHECK 收口：现在只有 post / note 两种宿主，以后加新宿主时
   * 报错在这里比「悄悄写进一条无人认领的记录」好查。
   * remind_at 存本地时间字符串 'YYYY-MM-DD HH:MM:SS'（core.nowIso 格式），
   * 定长可直接做字符串比较；时区只在展示层由 timefmt.withTz() 追加 —— 全站同一口径。
   * fired_at 为 NULL 表示未触发；索引 (fired_at, remind_at) 正对轮询的 WHERE 条件。 */
  CREATE TABLE IF NOT EXISTS reminders(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT NOT NULL CHECK(entity_type IN ('post','note')),
    entity_id INTEGER NOT NULL,
    remind_at TEXT NOT NULL,
    fired_at TEXT,
    note TEXT DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders(fired_at, remind_at);
  CREATE INDEX IF NOT EXISTS idx_reminders_entity ON reminders(entity_type, entity_id);
  CREATE TABLE IF NOT EXISTS usage_stats(
    date TEXT PRIMARY KEY,
    seconds INTEGER DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_posts_region ON posts(region_id);
  CREATE INDEX IF NOT EXISTS idx_posts_updated ON posts(updated_at);
  CREATE INDEX IF NOT EXISTS idx_fields_post ON post_fields(post_id);
  CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_log(created_at);
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 双链表 post_links（幂等）：source 出链 → target 反链 */
  CREATE TABLE IF NOT EXISTS post_links(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_id INTEGER NOT NULL,
    target_id INTEGER,
    target_title TEXT NOT NULL,
    raw TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_links_source ON post_links(source_id);
  CREATE INDEX IF NOT EXISTS idx_links_target ON post_links(target_id);
  CREATE INDEX IF NOT EXISTS idx_links_title ON post_links(target_title);
  `);

  // 兼容已有库：若旧表无 prev_hash/self_hash/user_mac 列则补列（幂等）
  try {
    const cols = all('PRAGMA table_info(audit_log)');
    const names = cols.map(c => c.name);
    if (!names.includes('prev_hash')) db.run('ALTER TABLE audit_log ADD COLUMN prev_hash TEXT');
    if (!names.includes('self_hash')) db.run('ALTER TABLE audit_log ADD COLUMN self_hash TEXT');
    if (!names.includes('user_mac')) {
      // 旧库升级：添加 user_mac 列 + 从 users 回填 MAC + 拆分旧 user_name 里的 (MAC) + 重算历史链
      db.run('ALTER TABLE audit_log ADD COLUMN user_mac TEXT');
      all("SELECT id, user_name FROM audit_log WHERE user_name LIKE '%(%)'").forEach(r => {
        const m = r.user_name.match(/^(.+)\(([0-9A-Fa-f:]{17})\)$/);
        if (m) run('UPDATE audit_log SET user_name=?, user_mac=? WHERE id=?', [m[1].trim(), m[2].toUpperCase(), r.id]);
      });
      let prev = GENESIS;
      all(
        'SELECT id,user_id,user_name,user_mac,action,entity,entity_id,detail,created_at FROM audit_log ORDER BY id ASC'
      ).forEach(r => {
        const h = auditHash(r, prev);
        run('UPDATE audit_log SET prev_hash=?, self_hash=? WHERE id=?', [prev, h, r.id]);
        prev = h;
      });
    }
    /* ★ Beta.348：补 IP 与注册序号两列 ★
     *
     *   用户要求「凡是涉及用户信息记录的都要完整记录 IP、MAC、ID、昵称」。
     *   旧库这里只有 user_id / user_name / user_mac，缺 IP 与序号，补列即可。
     *   ★ 不重算历史链★ 老记录本来就没有这两项数据，硬塞空串重算只会让
     *   「链完整」变成假象（等于宣称"这些老记录当时也没记 IP"被验证过）。
     *   新列对老记录保持 NULL，链照旧只覆盖它当初实际记录的字段。
     *   新写入的记录会把这两列纳入哈希（见 auditHash）。 */
    if (!names.includes('user_ip')) db.run('ALTER TABLE audit_log ADD COLUMN user_ip TEXT');
    if (!names.includes('user_seq')) db.run('ALTER TABLE audit_log ADD COLUMN user_seq INTEGER');
  } catch (e) {
    /* 全新库已含列，忽略 */
  }

  /* 旧 users 补列迁移已移除：身份与操作码/aicode 列现在在 accounts.idx.db，
   * 由 db/accounts.js 的 migrateIdx() 负责补列。 */

  // 兼容已有库：分区/分类空 code 回填为 R{id}/C{id}（需求④：代码改为必填，存量数据补默认）
  try {
    run("UPDATE regions SET code='R'||id WHERE code IS NULL OR code=''");
    run("UPDATE categories SET code='C'||id WHERE code IS NULL OR code=''");
  } catch (e) {
    /* 忽略 */
  }

  // 兼容已有库：重建 posts 表去掉 status 的 CHECK 约束（扩展到 template），并新增 no 列（文档自动编号）
  try {
    const pcols = all('PRAGMA table_info(posts)').map(c => c.name);
    if (!pcols.includes('no')) {
      run(`CREATE TABLE posts_new(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        region_id INTEGER NOT NULL, category_id INTEGER,
        title TEXT NOT NULL, content_html TEXT DEFAULT '', content_text TEXT DEFAULT '',
        status TEXT DEFAULT 'published',
        author_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
        no TEXT
      )`);
      run(`INSERT INTO posts_new(id,region_id,category_id,title,content_html,content_text,status,author_id,created_at,updated_at)
           SELECT id,region_id,category_id,title,content_html,content_text,status,author_id,created_at,updated_at FROM posts`);
      run('DROP TABLE posts');
      run('ALTER TABLE posts_new RENAME TO posts');
      run('CREATE INDEX IF NOT EXISTS idx_posts_region ON posts(region_id)');
      run('CREATE INDEX IF NOT EXISTS idx_posts_updated ON posts(updated_at)');
    }
  } catch (e) {
    console.error('migrate posts rebuild', e);
  }

  // 兼容已有库：存量 posts 回填 no（按 分区代码/分类代码/创建年份 生成，前缀无编号则顺延）
  try {
    const curYear = new Date().getFullYear();
    all("SELECT id, region_id, category_id, substr(created_at,1,4) y FROM posts WHERE no IS NULL OR no=''").forEach(
      p => {
        const no = nextPostNo(p.region_id, p.category_id, p.y || curYear);
        run('UPDATE posts SET no=? WHERE id=?', [no, p.id]);
      }
    );
  } catch (e) {
    console.error('migrate no backfill', e);
  }

  // 兼容已有库：posts 补 deleted_at 列（回收站软删除用；NULL=未删除）
  try {
    const pcols2 = all('PRAGMA table_info(posts)').map(c => c.name);
    if (!pcols2.includes('deleted_at')) db.run('ALTER TABLE posts ADD COLUMN deleted_at TEXT');
  } catch (e) {
    console.error('migrate posts deleted_at', e);
  }

  // 兼容已有库：posts 补「来源标记」列（供甄别由文档包导入的文档）
  //   imported_at   导入时间（ISO）；NULL=非导入文档（本机自建）
  //   imported_from 来源文档包标识（导出者指纹/文件名），便于溯源
  try {
    const pcols3 = all('PRAGMA table_info(posts)').map(c => c.name);
    if (!pcols3.includes('imported_at')) db.run('ALTER TABLE posts ADD COLUMN imported_at TEXT');
    if (!pcols3.includes('imported_from')) db.run('ALTER TABLE posts ADD COLUMN imported_from TEXT');
    db.run('CREATE INDEX IF NOT EXISTS idx_posts_imported ON posts(imported_at)');
  } catch (e) {
    console.error('migrate posts imported_at', e);
  }

  // 兼容已有库：posts 补「拷贝来源」列（供甄别由局域共享拷贝而来的文档）
  //   copied_at     拷贝时间（ISO）；NULL=非拷贝文档
  //   copied_from   来源共享源标识（共享名@IP:端口），便于溯源
  //   origin_author 原始作者名快照（拷贝那一刻对方叫什么；本机当前作者另见 author_id）
  // ★ 与 imported_at/imported_from 语义不同，不合并 ★
  try {
    const pcols4 = all('PRAGMA table_info(posts)').map(c => c.name);
    if (!pcols4.includes('copied_at')) db.run('ALTER TABLE posts ADD COLUMN copied_at TEXT');
    if (!pcols4.includes('copied_from')) db.run('ALTER TABLE posts ADD COLUMN copied_from TEXT');
    if (!pcols4.includes('origin_author')) db.run('ALTER TABLE posts ADD COLUMN origin_author TEXT');
    db.run('CREATE INDEX IF NOT EXISTS idx_posts_copied ON posts(copied_at)');
  } catch (e) {
    console.error('migrate posts copied_at', e);
  }

  /* 作者姓名快照列（一账户一库）。
   *
   * ★ 为什么不再 JOIN users 而改成快照 ★
   *   users 表已整体搬到账户索引库，业务库里根本没有这张表了。
   *   而「谁写的这篇」仍然要在列表、详情、版本面板、导出里显示 ——
   *   导出到别人的机器上尤其不能是空的。
   *   于是写入时把当时的账户名拷一份进文档行：
   *   代价是「改名后老文档仍显示旧名」，但这恰恰是审计想要的效果 ——
   *   一条 2024 年的文档就该显示当时的署名，而不是随时间漂移。
   *   历史文档（升级前就存在的）这列是 NULL，前端按「未知作者」渲染。 */
  try {
    const pcols5 = all('PRAGMA table_info(posts)').map(c => c.name);
    if (!pcols5.includes('author_name')) db.run('ALTER TABLE posts ADD COLUMN author_name TEXT');
    const vcols = all('PRAGMA table_info(post_versions)').map(c => c.name);
    if (!vcols.includes('user_name')) db.run('ALTER TABLE post_versions ADD COLUMN user_name TEXT');
  } catch (e) {
    console.error('migrate posts author_name', e);
  }

  // 分区/分类代码的唯一索引（见 ensureCodeUniqueIndexes 的说明）
  ensureCodeUniqueIndexes();
}

/**
 * 把 sql.js 导出的字节流写成正式库文件（加密模式下先加密），但不碰签名。
 *
 * 【为什么单独抽出来】正常落盘走 persistNow（写文件 + 重签）。而数据整理（VACUUM）
 *   的流程是「先备份 → 再落盘 → 再验签」，落盘与重签之间必须有空隙：签名要对着
 *   **磁盘上真实的字节**算，不能在写文件之前就签。所以这里只负责写，签名由调用方
 *   在必要时显式调用 writeDbSignature()。
 *
 * @param {Uint8Array} bytes sql.js db.export() 的返回值
 */
function persistExport(bytes) {
  if (!dbPath) throw new Error('persistExport: dbPath 未初始化');
  const buf = Buffer.from(bytes);
  const out = cryptoOpts ? cryptoSvc.encryptBuffer(buf, cryptoOpts.key, cryptoOpts.salt) : buf;
  fs.writeFileSync(dbPath, out);
}

/**
 * 打开 SQLite 的 auto_vacuum（FULL）。
 *
 * 【为什么值得做】默认 auto_vacuum=0：删数据只把页标为可复用，文件不缩，用户得手动
 *   点「数据库整理」。打开 FULL 之后，每次提交事务时 SQLite 会把空闲页搬到文件末尾
 *   再截掉，文件随删随缩。代价是删数据时多一次页移动（略慢，肉眼无感）。
 *
 * 【为什么之后必须再 VACUUM 一次】auto_vacuum 的取值写在库头第 52 字节附近，且
 *   SQLite 只允许在**写库头**时改它；对已有库单纯执行 PRAGMA 是空操作（实测：
 *   run 完再读仍是 0）。唯一生效路径是「PRAGMA 之后立刻 VACUUM」——VACUUM 会把
 *   整个库按新设置重建。所以本函数自带 VACUUM。
 *
 * @returns {{changed:boolean, mode:number}} changed 表示本次真的做了重建
 */
function enableAutoVacuum() {
  if (!db) return { changed: false, mode: 0 };
  const cur = get('PRAGMA auto_vacuum');
  const mode = cur ? Number(Object.values(cur)[0]) || 0 : 0;
  if (mode === 1) return { changed: false, mode };
  run('PRAGMA auto_vacuum = 1');
  run('VACUUM');
  const after = get('PRAGMA auto_vacuum');
  const now = after ? Number(Object.values(after)[0]) || 0 : 0;
  return { changed: now === 1, mode: now };
}

/**
 * 当前内存库的导出字节（sql.js 的整页快照）。库未初始化时返回 null。
 * 供「整理前先落盘备份」等需要在内存态与磁盘态之间显式掌控时序的场景使用。
 */
function exportBytes() {
  return db ? Buffer.from(db.export()) : null;
}

/** 当前库文件的绝对路径（供整理前的备份使用） */
function dbFilePath() {
  return dbPath;
}

function persist() {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      persistNow();
    } catch (e) {
      console.error('persist', e);
    }
  }, 500);
}
function persistNow() {
  if (!db) return;
  persistExport(db.export());
  // ★ 防「签名洗白」★
  //   旧写法无条件 writeDbSignature()：启动时即便已检出库被外部篡改，
  //   只要用户照常使用一次，persistNow 就会对篡改后的内容重新签名，
  //   篡改痕迹被抹平 → 下次启动查不出来。
  //   现在改为：完整性已判不通过时【不再自动重签】，签名继续指向原始内容，
  //   使「被改过」这件事在 .sig 上长期可见（直到用户显式重建基准或从备份恢复）。
  //   注意：只跳过「重新签名」，数据本身仍照常落盘 —— 只读拦截由上层 state.writable 负责，
  //   这样即便某条链路漏了拦截，最坏也只是写下去，而不会把证据毁掉。
  if (!integrityCompromised) {
    try {
      writeDbSignature();
    } catch (e) {
      console.error('db sign', e);
    }
  } else {
    console.warn('完整性不通过：跳过数据库重新签名，保留篡改痕迹（如需重建基准请人工确认）');
  }
}

/**
 * 关闭当前数据库并释放模块级状态（切换数据目录前调用）。
 *
 * 仅供「数据库不可用屏 → 选择其它数据目录」的修复链路使用：reloadDataDir 在切到
 * 新目录前必须先关掉旧库。否则一旦某个库已成功打开（db 不为 null），
 * 再指向另一个目录时 db.init 会被开头的 `if (db) return` 短路，
 * 指针换了、库却没换（且会误报成功）。
 *
 * ★ 必须先 persistNow 再关闭：把内存中的改动落盘到「旧目录」，
 *   否则未落盘的改动会随 db 释放而丢失。
 */
function closeDb() {
  if (!db) return;
  try {
    persistNow();
  } catch (e) {
    console.error('closeDb persist', e);
  }
  try {
    db.close();
  } catch (e) {
    /* sql.js close 可能对已释放对象抛错，忽略 */
  }
  db = null;
  dataDir = null;
  dbPath = null;
  /* ★ 清零本模块持有的密钥副本 ★
     关库（切账户 / 登出 / 换根）后密钥不应继续留在内存里。
     注意只能清本模块的副本 —— 若与调用方共用同一 Buffer，
     清零会波及对方（见 init 里的拷贝说明）。 */
  if (cryptoOpts && cryptoOpts.key && Buffer.isBuffer(cryptoOpts.key)) {
    try {
      cryptoOpts.key.fill(0);
    } catch (e) {
      /* 忽略 */
    }
  }
  cryptoOpts = null;
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
}

/* ---------------- 数据库完整性（L1+L2+CRC32） ---------------- */
function dbSigPath() {
  return dbPath + '.sig';
}

/**
 * 完整性是否已被判定为「不通过」（本会话内的粘滞标记）。
 *
 * 【为什么需要粘滞】
 *   启动时若检出 archive.db 与 .sig 不一致，说明库被外部改过。此时若照常允许写库，
 *   persistNow 会立刻对**被篡改后的内容**重新签名 —— 等于把篡改痕迹洗白，
 *   下次启动再也查不出来（这正是本模块要堵的漏洞）。
 *   所以一旦判定不通过，本会话内保持 integrityCompromised=true：
 *     - persistNow 不再自动重签（签名保持「指向原始内容」，篡改痕迹长期留存）；
 *     - 上层据此进入只读模式（见 main.js / state.writable）。
 *   只有用户显式执行「确认为误报并重建基准」或从备份恢复时才会清除。
 */
let integrityCompromised = false;
/** 启动时完整性不通过的原因（供 UI 展示与审计），null 表示未检出 */
let integrityReason = null;

/**
 * 清空完整性状态（**切换账户时必须调用**）。
 *
 * ★ 为什么必须有这个函数（一账户一库引入的新风险）★
 *   改造前只有「一个库」，粘滞标记跟着进程活一辈子无所谓 —— 本来就没有第二个库。
 *   改造后一次进程里要先后打开 A、B 两个库，而 `closeDb()` 刻意不清这两个标记
 *   （它的注释写明了「证据要比失败的打开活得更久」）。于是：
 *   A 的库被外部改过 → integrityCompromised=true → 切到 B
 *   → B 一打开就看到 `writable=false`，用户什么也没干就被锁成只读。
 *   这个 bug 只在「同一次运行里切过账户」才复现，日常开发几乎撞不到，
 *   所以放在 openAccount 的第一行，用测试锁死（见 account-isolation.test.mjs）。
 */
function resetIntegrityState() {
  integrityCompromised = false;
  integrityReason = null;
  pendingIntegrityWarn = null;
}

/* ---------------- 账户上下文（一账户一库） ----------------
 * 改造前「当前用户」是从 settings 表读 session.user_id —— 但那条会话本身
 * 就存在该账户的库里，登录前根本读不到。现在由 keystore.openAccount 在开库成功后
 * 直接注入，审计与写路径都从这里取，不再依赖库里的一行设置。
 */
let accountCtx = null;
/**
 * @param {{id:string, name:string, mac?:string, ip?:string, seq?:number}} ctx
 * ★ Beta.348：上下文扩到五项（ID / 昵称 / MAC / IP / 注册序号）★
 *   用户要求「凡是涉及用户信息记录的都要完整记录 IP、MAC、ID、昵称」。
 *   审计的写入点有几十处，逐一改调用方传参会漏；
 *   统一在这里一次注入、由 audit() 从上下文取，才是单一来源。
 *   ip / seq 允许为空（离线机器无 IP、极老的数据无序号），此时记 null 而不是编造。
 */
function setAccountContext(ctx) {
  accountCtx = ctx
    ? {
        id: String(ctx.id),
        name: String(ctx.name),
        mac: ctx.mac ? String(ctx.mac) : null,
        ip: ctx.ip ? String(ctx.ip) : null,
        seq: ctx.seq == null || Number.isNaN(Number(ctx.seq)) ? null : Number(ctx.seq),
        /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 上下文透传 kind 供 mcp-debug 判全权身份 */
        kind: ctx.kind === 'ai-test' ? 'ai-test' : 'human'
      }
    : null;
}
function clearAccountContext() {
  accountCtx = null;
}
function currentAccount() {
  return accountCtx;
}

/**
 * 当前账户的库目录（`<root>/accounts/<uid>/`）。
 *
 * ★ Beta.335：凡「按账户隔离的旁路文件」都必须落在这里 ★
 *   共享副本库 share.db、局域网访客/拷贝日志等是「本账户的衍生物」，
 *   若落在数据根目录，A、B 两个账户就会共用同一份 —— A 共享出去的文档，
 *   B 打开局域网就能看见。落在这个目录下，物理上就分开了。
 *
 * @returns {string|null} 未打开任何账户库时返回 null
 */
function currentAccountDir() {
  return dataDir || null;
}

/** 对当前 archive.db 落盘字节计算 sha256+crc32 并 Ed25519 签名，写入伴随文件 archive.db.sig */
function writeDbSignature() {
  if (!dbPath || !fs.existsSync(dbPath)) return;
  const buf = fs.readFileSync(dbPath);
  const payload = { scope: 'archive.db', sha256: packSign.sha256(buf), crc32: packSign.crc32(buf) };
  const signed = { ...payload, signature: packSign.sign(JSON.stringify(payload)), signedAt: Date.now() };
  fs.writeFileSync(dbSigPath(), JSON.stringify(signed, null, 2));
}

/**
 * 标记完整性不通过（粘滞）。
 * @param {string} reason 人类可读原因；可以是 i18n errKey 编码串（见 i18n.errKey），
 *                        由取用点在语言确定后经 i18n.logText 还原。
 */
function markIntegrityCompromised(reason) {
  integrityCompromised = true;
  if (!integrityReason) integrityReason = String(reason || 'integDefault');
}

/** 查询当前会话是否处于「完整性不通过」状态（供只读模式判定） */
function isIntegrityCompromised() {
  return integrityCompromised;
}
/** 取完整性不通过的原因（无则返回 null）。返回值保持原始编码串，
 *  由取用点按用途处理：显示走 i18n.logText，进审计链同样走 logText（审计用中文）。 */
function getIntegrityReason() {
  return integrityReason;
}

/**
 * 用户显式确认「接受当前内容并重建签名基准」——唯一的洗白出口，必须人工触发。
 * 调用后清除粘滞标记并立即以当前字节重签，使后续启动以现状为基准。
 */
function acceptCurrentAsBaseline() {
  if (!dbPath || !fs.existsSync(dbPath)) return false;
  writeDbSignature();
  integrityCompromised = false;
  integrityReason = null;
  return true;
}

/**
 * 校验任意 db 字节缓冲区与既有 .sig 是否一致（L1 哈希 + L2 签名 + CRC32）
 * @returns {{ok:boolean, reason?:string}}
 */
function verifyBufferIntegrity(buf) {
  const sigPath = dbSigPath();
  if (!fs.existsSync(sigPath)) return { ok: true, note: i18n.t('sys.integNoSig') };
  let signed;
  try {
    signed = JSON.parse(fs.readFileSync(sigPath, 'utf8'));
  } catch (e) {
    return { ok: false, reason: i18n.errKey('sys.integSigBroken') };
  }
  const payload = { scope: signed.scope, sha256: signed.sha256, crc32: signed.crc32 };
  if (!packSign.verify(JSON.stringify(payload), signed.signature))
    return { ok: false, reason: i18n.errKey('sys.integSigFail') };
  if (packSign.sha256(buf) !== signed.sha256) return { ok: false, reason: i18n.errKey('sys.integHashMismatch') };
  if (packSign.crc32(buf) !== signed.crc32) return { ok: false, reason: i18n.errKey('sys.integCrcMismatch') };
  return { ok: true };
}

/** 重新读取磁盘 archive.db 并校验完整性（供 UI/启动后调用） */
function verifyDbIntegrity() {
  if (!dbPath || !fs.existsSync(dbPath)) return { ok: true, note: i18n.t('sys.integNoDbFile') };
  return verifyBufferIntegrity(fs.readFileSync(dbPath));
}

/** 取启动时的完整性告警（init 内已在校验前设置），取后清空。
 *
 * ★ 返回值是**已本地化的文本**：取用点（main.js 弹窗、审计链 detail）都需要文字，
 *   且取用点的语言此刻已确定（main.js 在 tryBootDb 后已 initFromSettings）。
 *   把 errKey 的翻译放在这里而不是取用点，是因为 reason 必须先经 logText/t 落到
 *   一条字符串上——它要进审计链、进错误屏，这些都存字符串。 */
function getPendingIntegrityWarn() {
  const w = pendingIntegrityWarn;
  pendingIntegrityWarn = null;
  return w === null || w === undefined ? w : i18n.logText(w);
}

/**
 * 把「完整性不通过」这件事写进审计链 —— 让篡改有迹可循。
 *
 * 【为什么必须进审计链，而不是只弹个窗】
 *   弹窗是一次性的：用户点「我知道了」就没了，下次谁也不知道曾经被改过。
 *   审计链是 SHA-256 链式的、任何删除/插入/改字段都会让后续 self_hash 对不上，
 *   因此「曾经被篡改」会成为一条永久留痕、且自身受链保护的历史记录。
 *
 * 【为什么每次启动都要写一条】
 *   需求是「告警不可自动清除」。若只写一次，用户（或攻击者）清掉那条记录即可抹去痕迹；
 *   每次启动都追加一条，说明「每次开机都仍然处于不通过状态」——
 *   想彻底消除，只能真正把库修复回与签名一致，或人工确认重建基准（两者都有明确审计）。
 *
 * 【为什么 userId 传 null】
 *   篡改是外部对文件的改动，与当前登录用户无关；归到操作者名下会误导排查。
 *   用 actorName='系统' 明确标识来源，detail 里带上具体原因便于定位。
 *
 * @returns {boolean} 是否成功写入
 */
function recordIntegrityIncident() {
  if (!integrityCompromised) return false;
  try {
    audit(null, i18n.t('sys.auditDbIntegrity'), 'integrity', 'archive.db', {
      reason: i18n.logText(integrityReason || 'sys.integDefault'),
      sigPath: dbSigPath(),
      action: i18n.t('sys.auditIntegrityAction')
    });
    return true;
  } catch (e) {
    console.error('recordIntegrityIncident', e);
    return false;
  }
}

/**
 * 把「程序文件与签名清单不一致」写进审计链。
 *
 * 与 recordIntegrityIncident（数据完整性）分开成两个动作名，理由：
 *   - 两者的处置完全不同：数据被改 → 只读 + 从备份恢复；程序被改 → 换回官方程序包；
 *   - 审计列表按 action 筛选时，混在一起会让管理员无法区分「谁的库被改了」与
 *     「谁在用改过的程序」——而后者往往意味着整台机器都不可信。
 *
 * @param {{modified?:string[], missing?:string[], added?:string[], checked?:number, reason?:string}} report
 *        verifyAppFiles 的返回值
 * @returns {boolean} 是否成功写入
 */
function recordAppIntegrityIncident(report) {
  if (!report || report.ok !== false) return false;
  try {
    audit(null, i18n.t('sys.auditAppIntegrity'), 'app-integrity', 'resources/app', {
      reason: report.reason || i18n.t('sys.auditAppIntegrityReason'),
      checked: report.checked || 0,
      modified: (report.modified || []).slice(0, 20),
      missing: (report.missing || []).slice(0, 20),
      added: (report.added || []).slice(0, 20),
      truncated: {
        modified: Math.max(0, (report.modified || []).length - 20),
        missing: Math.max(0, (report.missing || []).length - 20),
        added: Math.max(0, (report.added || []).length - 20)
      }
    });
    return true;
  } catch (e) {
    console.error('recordAppIntegrityIncident', e);
    return false;
  }
}

/* ---------------- 透明加密管理 ---------------- */
/** 当前会话是否处于加密模式（加密读入 / 已启用加密） */
function isEncryptedMode() {
  return !!cryptoOpts;
}
/** 磁盘上的数据库文件当前是否为加密格式（无需口令即可探测） */
function isDbFileEncrypted() {
  try {
    return fs.existsSync(dbPath) && cryptoSvc.isEncrypted(fs.readFileSync(dbPath));
  } catch (e) {
    return false;
  }
}
/** 启用/切换加密密钥：立即以新密钥加密落盘 */
function enableEncryption({ key, salt }) {
  if (!db) throw new Error(i18n.errKey('common.errDbNotInit'));
  if (!Buffer.isBuffer(key) || key.length !== 32) throw new Error(i18n.errKey('common.errDbInvalidKey'));
  cryptoOpts = { key, salt: Buffer.isBuffer(salt) ? salt : cryptoSvc.randomSalt() };
  persistNow();
}
/** 关闭加密：立即以明文落盘 */
function disableEncryption() {
  if (!cryptoOpts) return false;
  cryptoOpts = null;
  persistNow();
  return true;
}
/** 验证口令是否与当前加密密钥一致（常数时间比较，用于关闭加密/改口令前的确认） */
function verifyPass(pass) {
  if (!cryptoOpts) return false;
  return cryptoSvc.keysEqual(cryptoSvc.deriveKey(pass, cryptoOpts.salt), cryptoOpts.key);
}
function setDataDir(dir) {
  dataDir = dir;
  dbPath = path.join(dir, 'archive.db');
  persistNow();
}
function dataDirPath() {
  return dataDir;
}

/** 检测数据库文件所在目录是否可写（启动时探针）——复用 datadir.canWrite 统一探针名与逻辑 */
function checkWritable() {
  return datadir.canWrite(dataDir);
}

/* ---------------- 查询助手 ---------------- */
/**
 * 数据库就绪断言：db 为 null 时（明文库打开失败 / 加密库未解锁 / 初始化异常）
 * 任何查询都不应再抛 `Cannot read properties of null (reading 'prepare')` 这种天书，
 * 而是给出可读的引导，把"崩溃到注册框/卡死"变成明确的"数据库不可用"提示。
 */
function assertDb() {
  if (!db) {
    throw new Error(i18n.errKey('common.errDbNotReady'));
  }
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 唯一编辑通道闸门的**单一调用面**。
 *
 * 【为什么放在 core】
 *   所有写函数（posts/taxonomy/notes/reminders）都已经 require('./core')，
 *   放在这里各模块直接解构取用即可；core 不反向依赖任何功能模块，不产生循环引用。
 *
 * 【为什么是一个函数，而不是每个写函数里各写一遍 if】
 *   旧实现只在 db.savePost 一处过闸，删除/彻底删除/恢复/合并/还原版本/
 *   分区分类标签字段/便签提醒全都不受约束 —— 「暂停 MCP」只停住了新建。
 *   逐处补 if 必然漏（新增写函数的人不会记得），所以收敛为一个入口：
 *   写函数一律首行 guardWrite(opts)，调用方不传 writer 视为 human。
 *
 * 【不传 writer = human】
 *   UI 与内部链路有几十个调用点，逐个补令牌不现实且易漏。默认 human 的语义是
 *   「界面上的人发起的写」——这正是 MCP 模式下应当被拒的一方，方向是对的。
 *   内部链路（导入/拷贝/seed）如需越权，显式传 { actor: 'system' }。
 */
function guardWrite(opts) {
  const wc = require('../services/write-channel');
  const o = opts || {};
  const writer = o.writer || { actor: 'human', epoch: wc.status().epoch };
  const gate = wc.assertCanWrite(writer);
  if (!gate.ok) {
    const e = new Error(gate.message);
    e.code = gate.code;
    throw e;
  }
}

function all(sql, params = []) {
  assertDb();
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params.map(nv));
    const out = [];
    while (stmt.step()) out.push(stmt.getAsObject());
    return out;
  } finally {
    stmt.free();
  }
}
function get(sql, params = []) {
  assertDb();
  return all(sql, params)[0] || null;
}
function run(sql, params = []) {
  assertDb();
  db.run(sql, params.map(nv));
}
function insert(sql, params = []) {
  assertDb();
  db.run(sql, params.map(nv));
  return get('SELECT last_insert_rowid() AS id').id;
}

/* ---------------- 审计 ---------------- */
/**
 * 计算一条审计记录的 self_hash：绑定除自身外的全部业务字段 + 前条 hash。
 *
 * ★ Beta.348：哈希纳入 user_ip / user_seq ★
 *
 *   用户要求「凡是涉及用户信息记录的都要完整记录 IP、MAC、ID、昵称」。
 *   只存不算等于没记：改了 IP 链也不会断，防篡改就漏了一个字段。
 *
 * ★ 不做版本化兼容（用户 2026-11-06：「不必兼容」）★
 *
 *   Beta.348 首版曾引入 hash_ver 做 v1/v2 双规则，让老记录按老规则重算。
 *   用户明确否掉：不为旧数据背包袱。
 *   故此处只有**一套规则**，老库的历史记录按新规则重算必然对不上 ——
 *   这是不做兼容层的直接后果，已知且接受（见验收清单「已知限制」）。
 *   代码里不保留任何"猜版本"的分支，避免把已废弃的兼容逻辑带进后续维护。
 */
function auditHash(row, prevHash) {
  const parts = [
    String(prevHash || ''),
    String(row.user_id || ''),
    String(row.user_name || ''),
    String(row.user_mac || ''),
    String(row.user_ip || ''),
    String(row.user_seq == null ? '' : row.user_seq),
    String(row.action || ''),
    String(row.entity || ''),
    String(row.entity_id || ''),
    String(row.detail || ''),
    String(row.created_at || '')
  ];
  return crypto.createHash('sha256').update(parts.join('¦')).digest('hex');
}

/**
 * 写一条审计记录（SHA-256 链式防篡改）。
 * @param {string} action 动作名，如 '登录' / '登录失败'
 * @param {object} [opts] 可选：{ actorName, actorMac }
 *   用于「用户不存在 / 身份未确认」场景显式指定操作者——此时 userId 查不到用户，
 *   若不显式传入会回退成「系统」，丢失登录尝试者线索（安全审计必需）。
 */
function audit(userId, action, entity, entityId, detail, opts) {
  /* ★ 身份来源：账户上下文，而不是查 users 表 ★
   * 一账户一库后，users 表已不存在 —— 每个库里只剩一个人的文档，
   * 「这条审计是谁写的」不再需要 JOIN，开库时注入的账户上下文就是答案。
   * 但登录失败等「身份未确认」场景仍要能写字：此时 accountCtx 为 null，
   * 回退到 opts.actorName / actorMac（与改造前同一套兜底）。 */
  const ctx = accountCtx;
  const uid = userId ? String(userId) : ctx ? ctx.id : null;
  const uname = userId && ctx && ctx.id === String(userId) ? ctx.name : opts && opts.actorName ? String(opts.actorName) : ctx ? ctx.name : '系统';
  const umac = userId && ctx && ctx.id === String(userId) ? ctx.mac : opts && opts.actorMac ? String(opts.actorMac) : ctx ? ctx.mac : null;
  /* ★ Beta.348：IP 与注册序号 ★
   *   opts 显式给了就用给的（登录失败等"身份未确认"场景，账户上下文可能是空的）；
   *   否则从账户上下文取；再取不到记 null（不编造 IP）。
   *   accountCtx 在 openAccount 时注入，含 { id, name, mac, ip, seq } 五项 ——
   *   这就是「完整记录 IP / MAC / ID / 昵称」的统一来源。 */
  const uip = opts && opts.actorIp != null ? String(opts.actorIp) : ctx && ctx.ip ? String(ctx.ip) : null;
  const useq =
    opts && opts.actorSeq != null
      ? Number(opts.actorSeq)
      : ctx && ctx.seq != null
        ? Number(ctx.seq)
        : null;
  const act = String(action || '');
  const ent = String(entity || '');
  const eid = String(entityId == null ? '' : entityId);
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 审计 detail 统一追加操作来源。
   *   写审计的路径有几十条（各工具 + db 内部），在调用点各拼一遍必然漏；
   *   放在审计的唯一出口，MCP 上下文中产生的每一条记录都自动带 by=mcp;client=…;model=…。
   *   真人操作无上下文，detail 保持原样（不写 by=human，避免把历史格式全改一遍）。 */
  const mark = actorCtx.auditMark();
  let payload = detail || {};
  if (mark) {
    payload = typeof payload === 'string' ? `${payload}；${actorCtx.formatAuditMark(mark)}` : { ...payload, ...mark };
  }
  const det = JSON.stringify(payload);
  const ts = nowIso();
  // 取上一条记录的 self_hash 作为 prev_hash（链式）
  const last = get('SELECT self_hash FROM audit_log ORDER BY id DESC LIMIT 1');
  const prevHash = (last && last.self_hash) || GENESIS;
  const selfHash = auditHash(
    {
      user_id: uid,
      user_name: uname,
      user_mac: umac,
      user_ip: uip,
      user_seq: useq,
      action: act,
      entity: ent,
      entity_id: eid,
      detail: det,
      created_at: ts
    },
    prevHash
  );
  insert(
    'INSERT INTO audit_log(user_id,user_name,user_mac,user_ip,user_seq,action,entity,entity_id,detail,created_at,prev_hash,self_hash) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
    [uid, uname, umac, uip, Number.isNaN(useq) ? null : useq, act, ent, eid, det, ts, prevHash, selfHash]
  );
  persist();
}

/**
 * 审计链完整性校验：逐条重算 self_hash 并比对 prev_hash 链式关系
 * 任何记录被篡改/删除/插入都会让链断裂，返回 brokenAt 指向首条异常记录
 * @returns {{ok:boolean, total:number, chained:number, brokenAt:?number, brokenHash:?string, detail:string}}
 */
function verifyAuditChain() {
  const rows = all(
    'SELECT id,user_id,user_name,user_mac,user_ip,user_seq,action,entity,entity_id,detail,created_at,prev_hash,self_hash FROM audit_log ORDER BY id ASC'
  );
  const total = rows.length;
  if (total === 0) return { ok: true, total: 0, chained: 0, brokenAt: null, detail: i18n.t('sys.chainDetailNone') };
  let prevHash = GENESIS;
  let chained = 0;
  for (const r of rows) {
    // 兼容历史无链记录：prev_hash/self_hash 为空视为「未链化历史」，不参与校验但不报错
    if (!r.self_hash) continue;
    // 链式校验：prev_hash 必须等于上一条 self_hash
    if (r.prev_hash !== prevHash) {
      return {
        ok: false,
        total,
        chained,
        brokenAt: r.id,
        brokenHash: 'chain',
        detail: i18n.t('sys.chainBrokenPrev', { id: r.id })
      };
    }
    // 内容校验：重算 self_hash 必须一致（单一规则，无版本分支）
    const recomputed = auditHash(r, r.prev_hash);
    if (recomputed !== r.self_hash) {
      return {
        ok: false,
        total,
        chained,
        brokenAt: r.id,
        brokenHash: 'content',
        detail: i18n.t('sys.chainBrokenContent', { id: r.id })
      };
    }
    prevHash = r.self_hash;
    chained++;
  }
  return { ok: true, total, chained, brokenAt: null, detail: i18n.t('sys.chainOkDetail', { n: chained }) };
}

/* ---------------- 操作日志 ---------------- */
function listAudit(f = {}) {
  const page = Math.max(1, parseInt(f.page || 1, 10));
  const size = 50;
  const where = [];
  const params = [];
  if (f.q) {
    where.push(
      '(action LIKE ? OR entity LIKE ? OR user_name LIKE ? OR user_id LIKE ? OR user_mac LIKE ? OR user_ip LIKE ? OR detail LIKE ?)'
    );
    const l = `%${f.q}%`;
    params.push(l, l, l, l, l, l, l);
  }
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = get(`SELECT COUNT(*) n FROM audit_log${w}`, params).n;
  const rows = all(
    `SELECT id,user_id,user_name,user_mac,user_ip,user_seq,action,entity,entity_id,detail,created_at,prev_hash,self_hash FROM audit_log${w} ORDER BY id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`,
    params
  );
  return { total, page, rows };
}

module.exports = {
  // 公开 API（聚合文件 db.js 会按原签名导出以下子集）
  init,
  closeDb,
  persist,
  persistNow,
  persistExport,
  exportBytes,
  enableAutoVacuum,
  dbFilePath,
  setDataDir,
  dataDirPath,
  checkWritable,
  verifyDbIntegrity,
  getPendingIntegrityWarn,
  writeDbSignature,
  markIntegrityCompromised,
  isIntegrityCompromised,
  getIntegrityReason,
  acceptCurrentAsBaseline,
  recordIntegrityIncident,
  recordAppIntegrityIncident,
  isEncryptedMode,
  isDbFileEncrypted,
  enableEncryption,
  disableEncryption,
  verifyPass,
  nowIso,
  todayStr,
  uid,
  rnd6,
  cleanHtml,
  HTML_CFG,
  listAudit,
  verifyAuditChain,
  /* 账户上下文与完整性粘滞标记（一账户一库改造新增） */
  resetIntegrityState,
  setAccountContext,
  clearAccountContext,
  currentAccount,
  currentAccountDir,
  // 内部助手（供功能模块复用；聚合文件 db.js 仅导出上方公开子集，不会外泄）
  all,
  get,
  run,
  insert,
  audit,
  auditHash,
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 导出写入闸门单一入口（写函数首行调用） */
  guardWrite,
  htmlToText,
  migrate,
  GENESIS,
  resolveWasm,
  nv,
  nextPostNo,
  /* ★ 测试专用句柄（Beta.348）★
   *   account-identity.test.mjs 需要绕过封装直接 UPDATE 审计行，
   *   来验证「改掉 IP 会让链校验报内容篡改」。
   *   正式代码不得引用（preload 不暴露、ipc 不调用）。 */
  _dbForTest: () => db
};
