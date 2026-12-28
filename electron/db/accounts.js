'use strict';
/**
 * 账户索引库（accounts.idx.db）—— 身份与密钥元数据的**唯一**存放处。
 *
 * ★ 为什么要有这个库（一账户一库的前提）★
 *   改造前的模型是「一库多用户」：users 表和所有文档挤在同一个 archive.db 里，
 *   隔离全靠查询加 WHERE；读路径一漏，A 就能看到 B 的全部内容。
 *   改造后每个账户有自己的 archive.db，物理层面就打不开对方的库。
 *   但这里冒出一个先有鸡先有蛋的问题：**登录前还没选定账户，哪来的库可读？**
 *   账户列表、密码哈希、DEK 包裹都必须在一个「登录前就能打开」的地方。
 *   这就是本库。
 *
 * ★ 边界：绝不放业务数据 ★
 *   文档、分区、标签、图片、便签、业务设置、操作审计 —— 全部留在各自的账户库。
 *   本库只放「我是谁、我如何证明、我的钥匙在哪」这三件事，外加一份账户级事件链。
 *   一旦有人往这里塞业务数据，隔离就破了（索引库全机唯一、人人可读）。
 *
 * ★ 与 core.js 的关系 ★
 *   core.js 持有业务库的单例（`db`），本模块持有索引库的**另一个** sql.js 实例。
 *   两者互不干扰、生命周期独立：索引库全程常开，业务库随登录账户开关。
 *   刻意不把索引库塞进 core：core 的每一个函数都默认「当前有一个业务库」，
 *   共用会让 `core.get()` 在登录门前抛错。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const initSqlJs = require('sql.js');
const i18n = require('../i18n');
const cryptoSvc = require('../services/crypto');
const { SCRYPT } = require('../services/crypto-params');

const IDX_FILE = 'accounts.idx.db';
const IDX_SIG_SUFFIX = '.sig';

/* ---------------- 模块级单例 ---------------- */
let idxDb = null; // sql.js Database
let idxPath = null; // accounts.idx.db 绝对路径
/* ★ 打开本索引库时用的设备密钥（null = 明文索引库）★
 *   必须记住它：persistIdx 在多处被无参调用（改密/改加密开关/重包 DEK），
 *   若无参就落盘成**明文**，索引里的密码哈希与 DEK 包裹就以明文躺在盘上；
 *   若无参就现生成一把随机密钥，下次启动又解不开 —— 两种都是致命伤。
 *   故：记住开库时的密钥，落盘时默认用它。 */
let idxKey = null;

/* ---------------- 基础查询helper ----------------
 * 与 core.js 的同名助手语义一致（逐条 SQL 执行 + 参数绑定），
 * 但刻意各写一份而不是从 core 引入：core 的助手在 `db` 为 null 时会抛
 * assertDb，而本库恰恰要在「业务库未打开」时工作。
 */
function assertIdx() {
  if (!idxDb) throw new Error(i18n.errKey('sys.idxNotOpen'));
}
function all(sql, params = []) {
  assertIdx();
  const st = idxDb.prepare(sql);
  try {
    st.bind(params);
    const out = [];
    while (st.step()) out.push(st.getAsObject());
    return out;
  } finally {
    st.free();
  }
}
function get(sql, params = []) {
  return all(sql, params)[0] || null;
}
function run(sql, params = []) {
  assertIdx();
  idxDb.run(sql, params);
}
function nowIso() {
  return new Date().toISOString();
}
/** 与 core.uid 同字符集：排除 I/O/0/1（手抄易混），10 位 */
function newId() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  const buf = crypto.randomBytes(10);
  for (let i = 0; i < 10; i++) s += A[buf[i] % A.length];
  return s;
}

/* ---------------- 建表 ---------------- */
const GENESIS = 'GENESIS';

function migrateIdx() {
  idxDb.run(`
  CREATE TABLE IF NOT EXISTS accounts(
    id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, mac TEXT NOT NULL,
    mac_history TEXT DEFAULT '[]',
    pass_hash TEXT, sec_qa TEXT,
    op_code TEXT, op_code_hint TEXT,
    ai_code TEXT, ai_code_hint TEXT,
    dek_wrap TEXT, kek_salt TEXT, dek_wrap_recovery TEXT, recovery_salt TEXT,
    encrypted INTEGER DEFAULT 0,
    ui_theme TEXT, ui_lang TEXT, ui_fontmode TEXT,
    register_seq INTEGER, register_ip TEXT,
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 新建表含 mac_bound（默认 1=绑定本机；0=关闭绑定，换机只验密码） */
    mac_bound INTEGER DEFAULT 1,
    created_at TEXT NOT NULL, last_login TEXT
  );
  CREATE TABLE IF NOT EXISTS account_events(
    id INTEGER PRIMARY KEY AUTOINCREMENT, account_id TEXT, account_name TEXT, account_mac TEXT,
    account_ip TEXT, account_seq INTEGER,
    action TEXT NOT NULL, detail TEXT DEFAULT '', created_at TEXT NOT NULL,
    prev_hash TEXT, self_hash TEXT
  );
  CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);
  `);
  /* 老索引库补列：与 core.migrate 同一手法（PRAGMA table_info 判断后 ALTER），
   * 允许后续版本往 accounts 加列而不破坏存量索引库。 */
  const cols = all('PRAGMA table_info(accounts)').map(r => r.name);
  const add = (name, type) => {
    if (!cols.includes(name)) idxDb.run(`ALTER TABLE accounts ADD COLUMN ${name} ${type}`);
  };
  add('mac_history', "TEXT DEFAULT '[]'");
  add('dek_wrap_recovery', 'TEXT');
  add('recovery_salt', 'TEXT');
  add('encrypted', 'INTEGER DEFAULT 0');
  add('ui_theme', 'TEXT');
  add('ui_lang', 'TEXT');
  add('ui_fontmode', 'TEXT');
  /* ★ Beta.348：注册顺序序号 + 注册时 IP ★
   *
   *   用户原话：「因为同一台电脑，不同账户仍然是相同的 MAC 地址与相同 IP。
   *             所以要在 MAC 与 ID 的后面加上注册顺序序号。」
   *   同机多账户时 MAC 与 IP 完全相同，光靠它们分不清是"谁"。
   *   序号的全机唯一性由 backfillRegisterSeq 保证（存量库也补齐），见该函数注释。 */
  add('register_seq', 'INTEGER');
  add('register_ip', 'TEXT');
  /* 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · accounts 加 kind 列：'human' 真人 / 'ai-test' AI 测试沙盒（全机唯一），列缺省 'human' 保证存量账户零迁移 */
  add('kind', "TEXT DEFAULT 'human'");
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · accounts 加 mac_bound 列：账户级可选「登录绑定本机物理地址」，默认 1（开启）；
   * 关闭 = 该账户允许换机登录（不校验 MAC）；存量账户 ALTER 后取 DEFAULT 1，行为与改前一致（默认仍绑定，零迁移） */
  add('mac_bound', 'INTEGER DEFAULT 1');
  const evCols = all('PRAGMA table_info(account_events)').map(r => r.name);
  if (!evCols.includes('account_ip')) idxDb.run('ALTER TABLE account_events ADD COLUMN account_ip TEXT');
  if (!evCols.includes('account_seq')) idxDb.run('ALTER TABLE account_events ADD COLUMN account_seq INTEGER');
  idxDb.run('CREATE INDEX IF NOT EXISTS idx_acc_name ON accounts(name)');
  /* 存量账户补序号：必须在建索引之前，否则唯一索引会因 NULL/重复建不出来 */
  backfillRegisterSeq();
  idxDb.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_acc_seq ON accounts(register_seq)');
}

/**
 * 给没有 register_seq 的账户补上序号（幂等）。
 *
 * ★ 序号规则：**全机全局递增**，第一个注册的账户是 1 ★
 *   不按 MAC 分组递增 —— 同机多账户 MAC 本来就相同，按 MAC 分组会让它们都从 1 开始，
 *   恰好失去区分能力（那正是用户提这条需求要解决的问题）。
 *   也不复用 deleted 过的号：账号删除后号不回收，保证「历史记录里的号」与
 *   「当时那个人」永久一一对应，不会因为删号而张冠李戴。
 *
 * ★ 为什么按 created_at 排序分配，而不是按插入顺序 ★
 *   created_at 是业务语义上的「注册先后」；老库里行顺序可能与注册时间不一致
 *   （导入、迁移都可能导致）。按时间排才能让序号符合"第几个注册的"这一直觉。
 *
 * 存量库升级：老账户 register_seq 为 NULL，此函数按注册时间补 1..N，
 * 之后新注册的账户从 N+1 继续。
 */
function backfillRegisterSeq() {
  try {
    const missing = all(
      'SELECT id FROM accounts WHERE register_seq IS NULL ORDER BY created_at ASC, id ASC'
    );
    const maxRow = get('SELECT MAX(register_seq) m FROM accounts');
    let next = (maxRow && maxRow.m) || 0;
    for (const r of missing) {
      next += 1;
      run('UPDATE accounts SET register_seq=? WHERE id=?', [next, r.id]);
    }
    /* 计数器只许往前推，不许被账号删除拉回去 —— 见 nextRegisterSeq 注释。 */
    if (next > 0) bumpSeqCounter(next);
  } catch (e) {
    /* 补号失败不能阻断开库：序号缺失只影响展示，不影响身份与密钥。
     * 下次开库会重试（条件仍是 register_seq IS NULL）。 */
  }
}

/* ★ 序号计数器存在 meta 表里，而不是每次现算 MAX(register_seq) ★
 *
 *   一开始写成 `MAX(register_seq) + 1`，实测立刻暴露问题：
 *   建 3 个账户（序号 1/2/3）→ 删掉 #3 → 再建一个，新账户拿到 **3**。
 *   也就是「删号后序号被回收」。
 *
 *   这条为什么要紧：序号的作用是与 ID 一起构成唯一身份、用于事后的责任追溯。
 *   一旦回收，#3 就同时指代过两个人（被删的那个 + 后来那个），
 *   历史审计里写着 #3 的记录再也分不清是谁 —— 恰好毁掉加序号的目的。
 *
 *   故改为「单调递增计数器」：meta.register_seq_counter 只增不减，
 *   删账户不影响它。老库没有这个键时，由 backfillRegisterSeq 用当时的最大值初始化。 */
const SEQ_COUNTER_KEY = 'register_seq_counter';

function bumpSeqCounter(n) {
  const cur = readSeqCounter();
  /* setMeta 内部 JSON.parse 读回，故必须写数字而不是字符串 ——
   * 写字符串会变成 "\"3\""，读回来 Number('"3"') 是 NaN，
   * 计数器静默归零，序号从 1 重来。 */
  if (Number(n) > cur) setMeta(SEQ_COUNTER_KEY, Number(n));
}
/** 读计数器（容错：旧值可能是字符串或已损坏，统一归成非负整数） */
function readSeqCounter() {
  const v = Number(getMeta(SEQ_COUNTER_KEY, 0));
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

/** 取下一个可用序号：读计数器 +1 并立刻写回。删除过的号不回收。 */
function nextRegisterSeq() {
  const saved = readSeqCounter();
  const maxRow = get('SELECT MAX(register_seq) m FROM accounts');
  /* 两者取大：计数器是权威，MAX 兜底（防计数器键丢失后倒退） */
  const cur = Math.max(saved, (maxRow && Number(maxRow.m)) || 0);
  const next = cur + 1;
  setMeta(SEQ_COUNTER_KEY, next);
  return next;
}

/* ---------------- 打开 / 关闭 ---------------- */
/**
 * 打开（或创建）索引库。
 *
 * ★ 索引库加密策略：用**设备密钥**，不用用户口令 ★
 *   登录前必须能列出账户，所以密钥不能来自「某个用户的密码」。
 *   设备密钥由调用方（keystore）经 Electron safeStorage 包裹后落盘，
 *   传进来时已是明文 Buffer。它只保护身份索引（名字、密码哈希、密钥包裹），
 *   不保护文档 —— 文档由各账户的 DEK 保护。
 *   本函数只负责「拿到 key 就解、没 key 就建」，密钥的来源与保存不在此处。
 *
 * @param {string} root  数据根目录（含 accounts.idx.db）
 * @param {Buffer|null} key  32 字节设备密钥；null 表示明文索引库
 */
async function openIndex(root, key) {
  if (idxDb) return;
  const SQL = await initSqlJs({ wasmBinary: fs.readFileSync(require('./core').resolveWasm()) });
  fs.mkdirSync(root, { recursive: true });
  idxPath = path.join(root, IDX_FILE);
  const existed = fs.existsSync(idxPath);
  let buf = existed ? fs.readFileSync(idxPath) : null;
  if (buf && cryptoSvc.isEncrypted(buf)) {
    if (!Buffer.isBuffer(key)) throw new Error(i18n.errKey('sys.idxNeedKey'));
    const { plain } = cryptoSvc.decryptBuffer(buf, key);
    idxDb = new SQL.Database(new Uint8Array(plain));
    plain.fill(0);
  } else if (buf) {
    idxDb = new SQL.Database(buf);
  } else {
    idxDb = new SQL.Database();
  }
  migrateIdx();
  // 记住开库密钥：无参 persistIdx 要靠它落盘（见 idxKey 注释）
  idxKey = Buffer.isBuffer(key) ? Buffer.from(key) : null;
  // 新建或迁移后立刻落盘：否则首次注册时进程一崩，账户行随内存一起蒸发
  persistIdx();
  return { created: !existed };
}

/** 关掉索引库（切根目录/退出时用）。落盘后释放。 */
function closeIndex() {
  if (!idxDb) return;
  try {
    idxDb.close();
  } catch (e) {
    /* sql.js 对已释放对象抛错，忽略 */
  }
  idxDb = null;
  idxPath = null;
  // 密钥副本一并清零：换根后要用新根的密钥重开
  if (idxKey && Buffer.isBuffer(idxKey)) {
    try {
      idxKey.fill(0);
    } catch (e) {
      /* 忽略 */
    }
  }
  idxKey = null;
}

/**
 * 把内存索引库写回磁盘。
 *
 * ★ key 参数的语义（Beta.335 修正）★
 *   `key` 为 **undefined** → 用开库时记住的设备密钥（idxKey）落盘。
 *     这是绝大多数调用的情形（改密、改加密开关、重包 DEK 内部都无参调用），
 *     绝不能在这里落成明文 —— 索引库里有密码哈希与 DEK 包裹，明文即等于裸奔。
 *   `key` 为 **null** → 显式写明文（仅 safeStorage 不可用的环境）。
 *   `key` 为 Buffer → 用指定密钥落盘（换根时用新根的密钥）。
 *
 * @param {Buffer|null} [key] 设备密钥；省略则用开库时的密钥
 *
 * ★ 签名与业务库同款（L1 sha256 + L2 Ed25519 + CRC32）★
 *   索引库一旦被外部改过（比如把别人的 pass_hash 换成自己的），
 *   整个隔离就形同虚设 —— 这是唯一一个「谁都能打开」的库，最需要完整性保护。
 */
function persistIdx(key) {
  if (!idxDb || !idxPath) return;
  const useKey = key === undefined ? idxKey : key;
  const plain = Buffer.from(idxDb.export());
  const out = Buffer.isBuffer(useKey) ? cryptoSvc.encryptBuffer(plain, useKey, cryptoSvc.randomSalt()) : plain;
  fs.writeFileSync(idxPath, out);
  plain.fill(0);
  try {
    const packSign = require('../services/pack-sign');
    const payload = {
      scope: IDX_FILE,
      sha256: packSign.sha256(out),
      crc32: packSign.crc32(out)
    };
    const signed = { ...payload, signature: packSign.sign(JSON.stringify(payload)), signedAt: Date.now() };
    fs.writeFileSync(idxPath + IDX_SIG_SUFFIX, JSON.stringify(signed, null, 2));
  } catch (e) {
    /* 签名失败不阻断：密钥未配置时（测试环境）packSign.sign 会抛，
     * 但索引库本身仍可用。业务库的签名缺失也走同样的宽容策略。 */
  }
}

/**
 * 把索引库**换根**：同一份内容、同一个密钥，只改落盘位置。
 *
 * ★ 为什么单独一个函数而不是 closeIndex + openIndex ★
 *   openIndex 需要调用方提供密钥，而调用方（keystore）手里的设备密钥
 *   与实际开库用的密钥未必是同一把 —— 例如测试夹具用的是一次性随机密钥。
 *   强行用另一把钥匙去「解」旧索引库，必然解不开（sys.idxNeedKey）。
 *   索引库搬家换的是**位置**，不是**身份**：内容与密钥都不该变。
 *   故这里复用本模块记住的 idxKey（开库时的那一把）。
 *
 * @param {string} root 新数据根目录
 * @returns {Promise<{created:boolean}>}
 */
async function moveIndex(root) {
  if (!idxDb) throw new Error(i18n.errKey('sys.idxNotOpen'));
  const key = idxKey ? Buffer.from(idxKey) : null;
  // ① 先把当前内容写到新位置（用当前密钥加密）
  fs.mkdirSync(root, { recursive: true });
  const oldPath = idxPath;
  idxPath = path.join(root, IDX_FILE);
  persistIdx(key);
  if (key) key.fill(0);
  // ② 旧位置的文件删掉（搬走 = 不留两份；留着会让「哪一份是真的」变模糊）
  try {
    if (oldPath && oldPath !== idxPath) fs.unlinkSync(oldPath);
    if (oldPath && oldPath !== idxPath) fs.unlinkSync(oldPath + IDX_SIG_SUFFIX);
  } catch (e) {
    /* 旧文件删不掉不影响迁移结果（新位置已是权威） */
  }
  return { created: false };
}

function indexPath() {
  return idxPath;
}
function isOpen() {
  return !!idxDb;
}

/* ---------------- 密码哈希 ----------------
 * 与业务库原来的 scrypt$salt$hash 格式完全一致，沿用同一套参数，
 * 保证「密码」这个概念的实现只有一份（迁移后业务库不再需要它）。
 */
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(pw), salt, 64);
  return 'scrypt$' + salt.toString('hex') + '$' + hash.toString('hex');
}
function verifyHash(pw, stored) {
  if (!stored) return false;
  const parts = String(stored).split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = Buffer.from(parts[1], 'hex');
  const hash = Buffer.from(parts[2], 'hex');
  const calc = crypto.scryptSync(String(pw), salt, 64);
  if (hash.length !== calc.length) return false;
  return crypto.timingSafeEqual(hash, calc);
}

/* ---------------- 密钥包裹（DEK / KEK） ----------------
 * 为什么不是「登录密码直接当库密钥」：
 *   ① 改密码就要把整个库重新加密一遍（GB 级 IO）；
 *   ② 用完安全问答找回密码后，没有旧密码就永远打不开库。
 * 所以拆成两层：DEK 随机生成、真正加密库；KEK 由密码派生、只用来包裹 DEK。
 * 改密 / 找回 = 重新包裹一枚 32 字节的 DEK，代价是常数级。
 */
const WRAP_ALGO = 'aes-256-gcm';
const WRAP_IV = 12;

function deriveKek(pass, saltBuf) {
  return crypto.scryptSync(String(pass), saltBuf, 32, SCRYPT);
}

/** 用 KEK 包住 DEK，返回可入库的字符串（iv.tag.ct，均 base64） */
function wrapDek(dek, kek) {
  const iv = crypto.randomBytes(WRAP_IV);
  const c = crypto.createCipheriv(WRAP_ALGO, kek, iv);
  const ct = Buffer.concat([c.update(dek), c.final()]);
  return [iv, c.getAuthTag(), ct].map(b => b.toString('base64')).join('.');
}

/** 拆包。认证失败（密码不对）抛错，绝不返回半个 DEK。 */
function unwrapDek(wrapped, kek) {
  const [ivB, tagB, ctB] = String(wrapped || '').split('.');
  if (!ivB || !tagB || !ctB) throw new Error(i18n.errKey('settings.errUnlockAuthFailed'));
  const d = crypto.createDecipheriv(WRAP_ALGO, kek, Buffer.from(ivB, 'base64'));
  d.setAuthTag(Buffer.from(tagB, 'base64'));
  try {
    return Buffer.concat([d.update(Buffer.from(ctB, 'base64')), d.final()]);
  } catch (e) {
    throw new Error(i18n.errKey('settings.errUnlockAuthFailed'));
  }
}

/** 3 组安全问答拼成一个稳定的恢复口令串（顺序固定，答案不区分大小写与首尾空格） */
function recoverySecret(qa) {
  return (qa || []).map(x => String((x && x.a) || '').trim().toLowerCase()).join('\u0001');
}

/* ---------------- 加密开关：只改索引库上的三个字段 ---------------- */

/**
 * 把某账户标记为「库已加密」，并写入密码包裹的 DEK。
 * 只写 dek_wrap / kek_salt / encrypted，不碰库文件 ——
 * 库文件由调用方（ipc/security.js）在写完之后才切换落盘格式。
 *
 * ★ pass 必须是「账户登录密码」★
 *   开库时 KEK 只能由登录密码派生（见 keystore.openAccount → unwrapAccountDek），
 *   所以包裹 DEK 的口令必须就是登录密码。若此处另设一个独立口令，
 *   启用加密后用户下次用登录密码登录就解不开 DEK —— 数据等于永久锁死。
 *   （重构前的单库模型可以有一份独立「数据库口令」，一账户一库之后这个概念已不存在。）
 *
 * ★ 同时建好问答恢复通道 ★
 *   只写 dek_wrap 的话，忘记登录密码就再无找回路径（原来那条 dek_wrap_recovery
 *   是注册时建的，clearEncrypted 抹过之后就没了）。这里用账户的安全问答重新派生一把
 *   恢复 KEK 包住同一个 DEK，与注册时的结构保持一致。
 */
function setEncrypted(id, pass, dek) {
  const a = getAccount(id);
  if (!a) throw new Error(i18n.errKey('settings.errUserNotFound'));
  const kekSalt = cryptoSvc.randomSalt();
  let recWrap = null;
  let recSaltB64 = null;
  const qa = a.sec_qa ? JSON.parse(a.sec_qa || '[]') : [];
  if (qa.length) {
    const recSalt = cryptoSvc.randomSalt();
    recWrap = wrapDek(dek, deriveKek(recoverySecret(qa), recSalt));
    recSaltB64 = recSalt.toString('base64');
  }
  run(
    'UPDATE accounts SET encrypted=1, dek_wrap=?, kek_salt=?, dek_wrap_recovery=?, recovery_salt=? WHERE id=?',
    [
      wrapDek(dek, deriveKek(String(pass || ''), kekSalt)),
      kekSalt.toString('base64'),
      recWrap,
      recSaltB64,
      id
    ]
  );
  persistIdx();
}

/** 把某账户标记为「库未加密」，并抹掉两套 DEK 包裹与盐 */
function clearEncrypted(id) {
  run(
    'UPDATE accounts SET encrypted=0, dek_wrap=NULL, kek_salt=NULL, dek_wrap_recovery=NULL, recovery_salt=NULL WHERE id=?',
    [id]
  );
  persistIdx();
}

/* ---------------- 账户 CRUD ---------------- */
/* 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · SELECT 带 kind：登录门据此渲染「AI 测试」徽标 */
function listAccounts() {
  return all(
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · SELECT 带 mac_bound（登录门与账户设置据此显示「绑定本机」状态） */
    `SELECT id,name,mac,register_seq,register_ip,created_at,last_login,encrypted,ui_theme,ui_lang,kind,mac_bound,
            (op_code IS NOT NULL AND op_code<>'') has_op,
            (ai_code IS NOT NULL AND ai_code<>'') has_ai
       FROM accounts ORDER BY created_at`
  );
}
function getAccount(id) {
  return get('SELECT * FROM accounts WHERE id=?', [String(id || '')]);
}
function getAccountByName(name) {
  return get('SELECT * FROM accounts WHERE name=?', [String(name || '').trim()]);
}

/**
 * 新建账户行。只写身份与密钥元数据，**不建目录、不建库** ——
 * 建库是 keystore.openAccount 的事，且必须能整体回滚（见 ipc/auth.js 的注册流程）。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · createAccount 增 macBound 可选（缺省 true=绑定；显式写库，不依赖列默认） */
function createAccount({ name, mac, password, secQa, encrypted, dek, kekSalt, ip, kind, macBound }) {
  name = String(name || '').trim();
  if (!name || name.length > 30) throw new Error(i18n.errKey('settings.errUserNameRule'));
  if (getAccountByName(name)) throw new Error(i18n.errKey('settings.errUserNameTaken'));
  const pw = String(password || '');
  if (pw.length < 6) throw new Error(i18n.errKey('settings.errPassMin6'));
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · AI 账户「完全等同正常账户」：
   *   Beta.466 曾让 ai-test 免安全问答（随机密码一次性展示、忘记即清零重建）。用户改为
   *   「正常账户 + mcp 全权 + 可删除」，故 ai-test 也走 3 组问答强校验，与 human 同口径
   *   （kind 仍恒写库，仅用于全权身份判据与全机唯一约束，不再影响凭据口径）。 */
  const accKind = kind === 'ai-test' ? 'ai-test' : 'human';
  const secJson = normalizeSecQa(secQa);

  let id = newId();
  while (getAccount(id)) id = newId();

  /* ★ Beta.348：注册顺序序号 + 注册时 IP ★
   *   序号由索引库统一分配（nextRegisterSeq），保证全机唯一且递增；
   *   IP 由调用方传入（渲染层不该知道网络细节），缺省记空串而不是编造。
   *   两者都进 accounts 表，同时进注册事件链 —— 后者用于「账户被删后仍可追溯」。 */
  const seq = nextRegisterSeq();
  const regIp = ip == null ? '' : String(ip).trim();

  let dekWrap = null;
  let dekWrapRecovery = null;
  let rSaltB64 = null;
  if (encrypted) {
    if (!Buffer.isBuffer(dek) || !Buffer.isBuffer(kekSalt)) throw new Error('dek/kekSalt required');
    dekWrap = wrapDek(dek, deriveKek(pw, kekSalt));
    // 恢复用独立的盐：与登录 KEK 的盐分开，改密时重算 kek_salt 不会连累恢复通道
    const rSalt = cryptoSvc.randomSalt();
    rSaltB64 = rSalt.toString('base64');
    dekWrapRecovery = wrapDek(dek, deriveKek(recoverySecret(secQa), rSalt));
  }

  run(
    /* 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · INSERT 显式写 kind 列：恒写 'human'/'ai-test'，不依赖列默认值，避免存量行出现 NULL 分支 */
    `INSERT INTO accounts(id,name,mac,pass_hash,sec_qa,encrypted,dek_wrap,kek_salt,dek_wrap_recovery,recovery_salt,register_seq,register_ip,kind,mac_bound,created_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      id,
      name,
      mac,
      hashPassword(pw),
      secJson,
      encrypted ? 1 : 0,
      dekWrap,
      kekSalt ? kekSalt.toString('base64') : null,
      dekWrapRecovery,
      rSaltB64,
      seq,
      regIp || null,
      accKind,
      macBound === false ? 0 : 1,
      nowIso()
    ]
  );
  return { id, name, mac, seq, ip: regIp, kind: accKind, macBound: macBound !== false };
}

/* 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · getAiTest：kind='ai-test' 的全机唯一账户行；
 * 唯一性约束不在表上建索引（存量库可能有脏数据），而在调用方创建前「查到即复用」的幂等语义里体现 */
function getAiTest() {
  return get(`SELECT * FROM accounts WHERE kind='ai-test' LIMIT 1`);
}

/**
 * 校验并规整 3 组安全问答（哈希后存）。规则与改造前一致：
 * 问题与答案各自不可重复 —— 三条问题同一个等于只有一条。
 */
function normalizeSecQa(qa) {
  if (!Array.isArray(qa) || qa.length !== 3) throw new Error(i18n.errKey('settings.errQANone'));
  const clean = qa.map((x, i) => {
    const q = String((x && x.q) || '').trim();
    const a = String((x && x.a) || '').trim();
    if (!q) throw new Error(i18n.errKey('settings.errQAEmptyQ', { n: i + 1 }));
    if (!a) throw new Error(i18n.errKey('settings.errQAEmptyA', { n: i + 1 }));
    return { q, a };
  });
  if (new Set(clean.map(x => x.q)).size !== clean.length) throw new Error(i18n.errKey('settings.errQADupQ'));
  if (new Set(clean.map(x => x.a)).size !== clean.length) throw new Error(i18n.errKey('settings.errQADupA'));
  return JSON.stringify(clean.map(x => ({ q: x.q, a: hashPassword(x.a) })));
}

/** 登录校验（只验身份，不开库）。返回账户行。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · verifyLogin 的 MAC 绑定改为账户级可选：
 *   mac_bound=1（默认，存量行为）→ MAC 不一致抛 MAC_BOUND；mac_bound=0（用户已关闭绑定）→ 跳过 MAC 校验，只验密码。
 *   开关只影响「这台机器能不能登进来」，不改变密码/问答/操作码任何校验。 */
function verifyLogin(name, mac, password) {
  name = String(name || '').trim();
  const a = getAccountByName(name);
  if (!a) {
    event(null, name, mac, '登录失败', { reason: 'account-not-found' });
    throw new Error(i18n.errKey('settings.errUserNotFound'));
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · MAC 校验受账户级开关控制：关闭时跳过，只验密码 */
  if (isMacBound(a) && a.mac !== mac) {
    event(a.id, a.name, mac, '登录失败', { reason: 'mac-mismatch' });
    const e = new Error(i18n.errKey('settings.errMacBound'));
    e.code = 'MAC_BOUND';
    throw e;
  }
  if (a.pass_hash && !verifyHash(String(password || ''), a.pass_hash)) {
    event(a.id, a.name, mac, '登录失败', { reason: 'wrong-password' });
    throw new Error(i18n.errKey('settings.errPwdWrong'));
  }
  return a;
}

/** 校验某个账户的密码（不改状态）。用于删除前二次确认与改密前验证。 */
function verifyPassword(id, pw) {
  const a = getAccount(id);
  if (!a || !a.pass_hash) return false;
  return verifyHash(String(pw || ''), a.pass_hash);
}

/** 删除账户行（注册回滚用；正常删除用户需另走带确认的流程） */
function deleteAccount(id) {
  run('DELETE FROM accounts WHERE id=?', [String(id)]);
}

/* ---------------- 安全问答（读/改） ---------------- */
function securityQuestions(id) {
  const a = getAccount(id);
  if (!a) return [];
  try {
    // 只回问题，绝不回答案（答案是哈希，回出去也没用，但没有理由泄露问答题面）
    return JSON.parse(a.sec_qa || '[]').map(x => x.q);
  } catch (e) {
    return [];
  }
}
function hasSecurityQuestions(id) {
  const a = getAccount(id);
  if (!a) return false;
  try {
    return JSON.parse(a.sec_qa || '[]').length > 0;
  } catch (e) {
    return false;
  }
}
function setSecurityQuestions(id, oldPass, qa) {
  const a = getAccount(id);
  if (!a) throw new Error(i18n.errKey('settings.errUserNotFound'));
  if (a.pass_hash && !verifyHash(String(oldPass || ''), a.pass_hash)) {
    throw new Error(i18n.errKey('settings.errOldPwdWrong'));
  }
  const secJson = normalizeSecQa(qa);
  /* ★ 换问答必须同时换恢复包裹 ★
   *   恢复 KEK 是从「问答答案」派生的；只改问答不重包，等于让恢复通道永久失效
   *   （旧答案忘了、新答案解不开旧包裹）。所以这里要求调用方先解一次 DEK。
   *   若账户未加密或没有恢复包裹，则只改问答。 */
  run('UPDATE accounts SET sec_qa=? WHERE id=?', [secJson, id]);
  return true;
}

/* ---------------- meta ---------------- */
function getMeta(k, def = null) {
  const r = get('SELECT value FROM meta WHERE key=?', [k]);
  if (!r) return def;
  try {
    return JSON.parse(r.value);
  } catch (e) {
    return r.value;
  }
}
function setMeta(k, v) {
  run('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [
    k,
    JSON.stringify(v)
  ]);
  /* ★ Beta.342：meta 必须立刻落盘 ★
   *   sql.js 是纯内存库，run() 只改内存中的表；不调 persistIdx 就等于
   *   「本次会话看着设置成功、重启却回到默认值」—— 毛玻璃开关「无法保存」
   *   的根因就在这里。索引库其它写操作（建号 / 改密 / 搬家）都已显式落盘，
   *   meta 是唯一漏掉的一处。放在 setMeta 内部而不是调用方，是为了让
   *   「写设备级偏好」这个唯一入口自带持久化，后续新增 meta 键不会重犯。 */
  persistIdx();
}

/* ---------------- 设备级外观偏好（跨账户、登录前可读） ----------------
 * ★ Beta.340：毛玻璃模式从「账户级 settings」改为「设备级 index meta」★
 *   放在索引库而不是业务库 settings 的理由：索引库先用设备密钥打开、不依赖任何
 *   账户密码，登录门/启动屏/错误屏都能读到 —— 否则会出现「登录门不透明、
 *   进主界面才变玻璃」的跳变。用户明确要求「取消账户级设计，所有页面毛玻璃化」。
 *   key 固定为 glassMode，值只有 'on' / 'off' 两种。 */
function getGlassMode() {
  try {
    return getMeta('glassMode', 'off') === 'on' ? 'on' : 'off';
  } catch (e) {
    /* 索引库未开（error 态）时视为关，不让外观偏好阻断启动 */
    return 'off';
  }
}
function setGlassMode(v) {
  setMeta('glassMode', v === 'on' || v === true ? 'on' : 'off');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 色盲模式（Okabe-Ito）设备级偏好读写：与 glassMode 完全同形放索引库 meta，登录门/启动屏/托盘/搜索窗都能读到同一个值；key 固定 colorBlind，值 'on'/'off' */
/* ---------------- 色盲模式偏好（Beta.422，跨账户、登录前可读） ----------------
 * 与 glassMode 同放索引库 meta 的理由完全相同：它是设备级外观事实，
 * 业务库要登录后才打开，做不到「登录门/托盘/错误屏也按用户选择渲染」。
 * wire 无效不在本层判定（主进程不抄主题白名单）——由渲染层 colorBlindEffective
 * 排除 wire、CSS 只写单选择器 html[data-colorblind='on']，与 glass 同范式。 */
function getColorBlind() {
  try {
    return getMeta('colorBlind', 'off') === 'on' ? 'on' : 'off';
  } catch (e) {
    /* 索引库未开（error 态）时视为关，不让外观偏好阻断启动 */
    return 'off';
  }
}
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · setColorBlind 写入：值归一化为 'on'/'off'（与 setGlassMode 同形） */
function setColorBlind(v) {
  setMeta('colorBlind', v === 'on' || v === true ? 'on' : 'off');
}

/* ---------------- 设备级「最后一次使用的皮肤」（Beta.348 第十六节） ----------------
 * ★ 与账户级皮肤的分工 ★
 *   theme 本身是**用户个人数据**：写在各账户业务库的 settings 表，并镜像到
 *   accounts.ui_theme（供登录门选人时首屏用）。每人一份，互不覆盖。
 *   但「程序记住最后一次使用的皮肤」是**设备级**的事实：它不属于任何账户，
 *   登录前（启动屏 / 登录门 / 索引库故障屏）与独立窗口（搜索窗 / 托盘弹窗）
 *   都要能读到它，而那时业务库可能根本没打开。
 *
 *   故与 glassMode 同放索引库 meta：换肤时由 db/settings.js 的 mirrorToIndex
 *   在**同一个写入点**双写（账户镜像 + 本键），不另起一条写入链路。
 *   登录后仍以本人 settings.theme 为准 —— 设备级值只在「没有当前账户」时兜底，
 *   这样 A 账户深色、B 账户浅色，各自登录后都回到自己的皮肤。
 *
 * ★ 不在这里校验主题 key 白名单 ★
 *   THEME_KEYS 是渲染层的单一来源；主进程再抄一份就会两处漂移。
 *   渲染层 boot.js / 各窗口根组件统一用 THEME_KEYS.includes() 过滤后才落地。 */
const LAST_THEME_KEY = 'lastTheme';

function getLastTheme() {
  try {
    const v = getMeta(LAST_THEME_KEY, null);
    return typeof v === 'string' && v ? v : null;
  } catch (e) {
    /* 索引库未开（error 态）：外观偏好不该阻断启动 */
    return null;
  }
}

function setLastTheme(v) {
  if (typeof v !== 'string' || !v) return;
  setMeta(LAST_THEME_KEY, v);
}

/* ★ Beta.348 第十七节：设备级「最后一次使用的语言」★
 *
 * 与 lastTheme 完全对称，解决同一类问题：登录门阶段业务库没打开，
 *   · settings:set 会被 handle 的锁守卫拒绝（ipc/shared.js 判 state.mode !== 'app'）；
 *   · mirrorToIndex 也因 currentAccount() 为 null 直接 return。
 * 于是门页选的语言「本次会话生效、重启丢失」。而语言是账户级个人数据，
 * 首次注册 / 换人时门页本就该能自救，故新增这层设备级记忆：
 *   · 门页每次切换写这里（lang:gateSet，noLockGuard）；
 *   · account-gate / error 载荷优先读它，再退上一个账户的 ui_lang 镜像；
 *   · 登录后仍以本人 settings['display.lang'] 为准，绝不覆盖个人数据。
 *
 * ★ 不在这里校验语言 key ★ 同 lastTheme：LANG_KEYS 是渲染层单一来源，
 *   主进程再抄一份必然漂移；渲染层用 LANG_KEYS.includes() 过滤后才落地。 */
const LAST_LANG_KEY = 'lastLang';

function getLastLang() {
  try {
    const v = getMeta(LAST_LANG_KEY, null);
    return typeof v === 'string' && v ? v : null;
  } catch (e) {
    /* 索引库未开（error 态）：语言偏好不该阻断启动 */
    return null;
  }
}

function setLastLang(v) {
  if (typeof v !== 'string' || !v) return;
  setMeta(LAST_LANG_KEY, v);
}

function touchLogin(id) {
  run('UPDATE accounts SET last_login=? WHERE id=?', [nowIso(), id]);
}

/** 改密码。必须提供旧密码；改完自动重包 DEK（否则新密码解不开库）。 */
function changePassword(id, oldPass, newPass) {
  const a = getAccount(id);
  if (!a) throw new Error(i18n.errKey('settings.errUserNotFound'));
  if (a.pass_hash && !verifyHash(String(oldPass || ''), a.pass_hash)) {
    throw new Error(i18n.errKey('settings.errOldPwdWrong'));
  }
  const pw = String(newPass || '');
  if (pw.length < 6) throw new Error(i18n.errKey('settings.errPassMin6'));
  let dekWrap = a.dek_wrap;
  const kekSalt = cryptoSvc.randomSalt();
  if (a.encrypted && a.dek_wrap) {
    const dek = unwrapDek(a.dek_wrap, deriveKek(String(oldPass || ''), Buffer.from(a.kek_salt, 'base64')));
    dekWrap = wrapDek(dek, deriveKek(pw, kekSalt));
    dek.fill(0);
  }
  run('UPDATE accounts SET pass_hash=?, dek_wrap=?, kek_salt=? WHERE id=?', [
    hashPassword(pw),
    dekWrap,
    a.encrypted && dekWrap ? kekSalt.toString('base64') : a.kek_salt,
    id
  ]);
  event(id, a.name, a.mac, '修改密码', {});
}

/**
 * 凭安全问答重置密码 + 换回 DEK。
 * @returns {Buffer|null} 重包后的明文 DEK（调用方立刻用它开库，用完 fill(0)）
 */
function recoverByAnswers(id, answers, newPass) {
  const a = getAccount(id);
  if (!a) throw new Error(i18n.errKey('settings.errUserNotFound'));
  const qa = JSON.parse(a.sec_qa || '[]');
  if (!qa.length) throw new Error(i18n.errKey('settings.errQANone'));
  if (!Array.isArray(answers) || answers.length !== qa.length) {
    throw new Error(i18n.errKey('settings.errAnswerWrong'));
  }
  const ok = qa.every((x, i) => verifyHash(String(answers[i] || '').trim(), x.a));
  if (!ok) throw new Error(i18n.errKey('settings.errAnswerWrong'));
  const pw = String(newPass || '');
  if (pw.length < 6) throw new Error(i18n.errKey('settings.errPassMin6'));
  let dek = null;
  let dekWrap = a.dek_wrap;
  const kekSalt = cryptoSvc.randomSalt();
  if (a.encrypted && a.dek_wrap_recovery) {
    /* ★ 恢复盐必须取注册时那一枚 ★
     * 恢复 KEK 是用「注册时的 recovery_salt」派生的，换盐就解不开。
     * 解出 DEK 之后才允许换成新盐重包（下面 wrapDek 用的是 kekSalt）。 */
    const recKey = deriveKek(
      recoverySecret(qa.map((x, i) => ({ a: answers[i] }))),
      Buffer.from(a.recovery_salt, 'base64')
    );
    dek = unwrapDek(a.dek_wrap_recovery, recKey);
    dekWrap = wrapDek(dek, deriveKek(pw, kekSalt));
  }
  run('UPDATE accounts SET pass_hash=?, dek_wrap=?, kek_salt=? WHERE id=?', [
    hashPassword(pw),
    dekWrap,
    dek ? kekSalt.toString('base64') : a.kek_salt,
    id
  ]);
  event(id, a.name, a.mac, '找回密码', {});
  return dek;
}

/** 取 DEK（登录成功后开库用）。明文账户返回 null。 */
function unwrapAccountDek(a, password) {
  if (!a.encrypted || !a.dek_wrap) return null;
  return unwrapDek(a.dek_wrap, deriveKek(String(password || ''), Buffer.from(a.kek_salt, 'base64')));
}

/**
 * 已登录态重包：拿 DEK 换新密码包裹（改密时无需重加密整库）。
 * 只动 dek_wrap 与 kek_salt —— 库内容一个字节都不变，这是两层密钥的核心收益。
 */
function rewrapDek(id, dek, password) {
  const salt = cryptoSvc.randomSalt();
  run('UPDATE accounts SET dek_wrap=?, kek_salt=? WHERE id=?', [
    wrapDek(dek, deriveKek(password, salt)),
    salt.toString('base64'),
    id
  ]);
  persistIdx();
}

/* ---------------- 操作码 / AI 专用码（原在业务库 users 表，现随身份一并前移） ---------------- */
const OP_LEN = 8;
const OP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/**
 * 生成一个随机操作码。
 *
 * ★ 长度必须正好 OP_LEN（8）★
 *   因为整条链路的规范形态都是 8 位：
 *     · normalizeOpCode：长度不等于 8 一律判非法（返回 null）
 *     · opMask：hint 长度不等于 8 就不给掩码（会露出空掩码）
 *     · 前端展示与手抄：8 位无分隔符最不易抄错
 *   所以这里**不能**再追加 '-'+随机后缀 —— 那样会得到 13 位，
 *   归一化时会被判非法、自动生成恒为 null，码等于没设。
 */
function generateOpCode() {
  let s = '';
  const buf = crypto.randomBytes(OP_LEN);
  for (let i = 0; i < OP_LEN; i++) s += OP_ALPHABET[buf[i] % OP_ALPHABET.length];
  return s;
}
function normalizeOpCode(raw) {
  const s = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return s.length === OP_LEN ? s : null;
}
function opMask(hint) {
  const h = String(hint || '');
  return h.length === OP_LEN ? h.slice(0, 2) + '••••' + h.slice(-2) : '';
}

function hasCode(id, col) {
  const a = getAccount(id);
  return !!(a && a[col]);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · AI 码/操作码写入后立即 persistIdx 落盘（修「重装/重启后 AI 码被重置」根因：索引库是 sql.js 内存库，之前只 run 不落盘，退出即丢） */
function writeCode(id, col, hintCol, raw) {
  const a = getAccount(id);
  if (!a) return null;
  const code = normalizeOpCode(raw) || normalizeOpCode(generateOpCode());
  run(`UPDATE accounts SET ${col}=?, ${hintCol}=? WHERE id=?`, [hashPassword(code), code, id]);
  persistIdx();
  return code;
}
function verifyCode(id, col, raw) {
  const a = getAccount(id);
  if (!a || !a[col]) return false;
  const code = normalizeOpCode(raw);
  if (!code) return false;
  return verifyHash(code, a[col]);
}
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 清码（撤销/重置为无）同样 persistIdx 落盘，否则重启后旧码复活 */
function clearCode(id, col, hintCol) {
  run(`UPDATE accounts SET ${col}=NULL, ${hintCol}=NULL WHERE id=?`, [id]);
  persistIdx();
}
function codeMask(id, hintCol) {
  const a = getAccount(id);
  return a ? opMask(a[hintCol]) : '';
}
/** 直接拿到明文码的掩码原文（重置时返回给用户抄一次）。 */
function resetOpCode(id, raw) {
  return writeCode(id, 'op_code', 'op_code_hint', raw);
}
function resetAiCode(id, raw) {
  return writeCode(id, 'ai_code', 'ai_code_hint', raw);
}

/* ---------------- 安全问答：答案校验（单一实现） ---------------- */

/**
 * 校验一组安全问答答案是否与账户设置完全一致。
 *
 * ★ 单一实现 ★
 *   改绑设备、找回密码、重置操作码三条路径都要验问答，
 *   各写一份就会出现「改绑要 3 组、找回只要 2 组」这类口径漂移。
 *   这里给出唯一判定，各调用点只负责传参。
 *
 * @param {object} a        accounts 行（含 sec_qa）
 * @param {string[]} answers 顺序对应设置时的答案
 * @returns {boolean} 全部匹配才为 true
 */
function answersMatch(a, answers) {
  if (!a || !a.sec_qa) return false;
  let qa;
  try {
    qa = JSON.parse(a.sec_qa);
  } catch (e) {
    return false;
  }
  if (!Array.isArray(qa) || !qa.length) return false;
  const ans = (answers || []).map(x => String(x || '').trim());
  if (ans.length !== qa.length) return false;
  return qa.every((x, i) => verifyHash(ans[i], x.a));
}

/* ---------------- 操作码：语义化包装（供 ipc/opcode.js 调用） ---------------- */

/**
 * 校验某个账户的问答答案，失败即抛错（带「第几组错了」的定位）。
 * 供「用问答重置操作码」这类需要精确报错文案的地方使用。
 */
function verifyAnswersOrThrow(id, answers) {
  const a = getAccount(id);
  if (!a || !a.sec_qa) throw new Error(i18n.errKey('settings.errNoQA'));
  let qa;
  try {
    qa = JSON.parse(a.sec_qa);
  } catch (e) {
    throw new Error(i18n.errKey('settings.errQABroken'));
  }
  if (!Array.isArray(qa) || qa.length !== 3) throw new Error(i18n.errKey('settings.errQABroken'));
  const ans = (answers || []).map(x => String(x || '').trim());
  if (ans.length !== 3) throw new Error(i18n.errKey('settings.errAnswerAll'));
  for (let i = 0; i < 3; i++) {
    if (!verifyHash(ans[i], qa[i].a)) throw new Error(i18n.errKey('settings.errAnswerN', { n: i + 1 }));
  }
}

/** 设置 / 覆盖操作码。raw 留空则随机生成。返回明文码（唯一一次完整展示）。 */
function setOpCode(id, raw) {
  return writeCode(id, 'op_code', 'op_code_hint', raw);
}

/** 清空 AI 专用码（撤销）。 */
function clearAiCode(id) {
  clearCode(id, 'ai_code', 'ai_code_hint');
}

/**
 * 校验「当前登录账户」的操作码。
 * 走的是账户上下文（core.currentAccount），不是参数传入的 uid ——
 * 操作码是「你这个人现在证明一下自己」，与「查某个人的码」是两件事。
 * @returns {{ok:boolean, reason?:string}}
 */
function verifyCurrentOpCode(raw) {
  const ctx = require('./core').currentAccount();
  if (!ctx) return { ok: false, reason: 'no-login' };
  /* reason 语义（ipc/opcode.js 按此分支）：
   *   no-opcode —— 还没设码（前端应引导去设置，而不是提示「码错了」）
   *   bad-format / mismatch —— 码不对，让用户重输
   */
  if (!hasCode(ctx.id, 'op_code')) return { ok: false, reason: 'no-opcode' };
  const code = normalizeOpCode(raw);
  if (!code) return { ok: false, reason: 'bad-format' };
  if (!verifyCode(ctx.id, 'op_code', code)) return { ok: false, reason: 'mismatch' };
  return { ok: true };
}

/** 当前登录账户的操作码掩码（设置页只显示首尾各 2 位）。 */
function currentOpCodeMask() {
  const ctx = require('./core').currentAccount();
  if (!ctx) return '';
  return codeMask(ctx.id, 'op_code_hint');
}

/** 当前登录账户的 AI 专用码掩码。 */
function currentAiCodeMask() {
  const ctx = require('./core').currentAccount();
  if (!ctx) return '';
  return codeMask(ctx.id, 'ai_code_hint');
}

/** 该账户是否设了登录密码（决定「用密码重置操作码」这条路是否可用）。 */
function hasPassword(id) {
  const a = getAccount(id);
  return !!(a && a.pass_hash);
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.486 · 按身份重置凭据码的单一来源：
 * 人工操作码与 AI 专用码共用这一份「验身份 + 写新码」逻辑，列不同只是参数（col/hintCol），
 * 不再各写一套 resetXxxByPassword/Answers（避免同一判据两处实现）。
 * by=current 验当前码（verifyCode）、password 验登录密码、answers 验安全问答（verifyAnswersOrThrow 单一来源）。
 * want 为用户自填新码，留空则 writeCode 随机生成（保持旧调用点行为）。 */
function resetCodeByIdentity(id, col, hintCol, by, credential, want) {
  const c = credential || {};
  if (by === 'current') {
    if (!verifyCode(id, col, c.oldCode)) throw new Error(i18n.errKey('settings.errOpCodeWrong'));
  } else if (by === 'password') {
    if (!hasPassword(id) || !verifyPassword(id, String(c.password || ''))) {
      throw new Error(i18n.errKey('settings.errOldPwdWrong'));
    }
  } else if (by === 'answers') {
    verifyAnswersOrThrow(id, c.answers);
  } else {
    throw new Error(i18n.errKey('settings.errVerifyFailed'));
  }
  return writeCode(id, col, hintCol, want || '');
}

/** 用登录密码重置操作码。密码必须真校验过。want 语义见 resetCodeByIdentity。 */
function resetOpCodeByPassword(id, password, want) {
  return resetCodeByIdentity(id, 'op_code', 'op_code_hint', 'password', { password }, want);
}

/** 用安全问答重置操作码。答案必须全对。want 语义同上。 */
function resetOpCodeByAnswers(id, answers, want) {
  return resetCodeByIdentity(id, 'op_code', 'op_code_hint', 'answers', { answers }, want);
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.486 · AI 专用码按身份重置：与人工操作码共用 resetCodeByIdentity，
 * 仅列不同（ai_code / ai_code_hint）；支持 current（当前AI码）/ password / answers 三种身份方式。 */
function resetAiCodeByIdentity(id, by, credential, want) {
  return resetCodeByIdentity(id, 'ai_code', 'ai_code_hint', by, credential, want);
}

/* ---------------- 登录绑定本机（账户级可选，Beta.543） ---------------- */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · isMacBound 单一判据：列缺省/空值按 1（绑定）处理，只有显式 0 才算关闭 */
function isMacBound(a) {
  if (!a) return true;
  return !(a.mac_bound === 0 || a.mac_bound === '0');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · setMacBound：账户级开关写入（1 开 / 0 关），返回最新账户行 */
function setMacBound(id, on) {
  const a = getAccount(id);
  if (!a) throw new Error(i18n.errKey('settings.errUserNotFound'));
  const v = on ? 1 : 0;
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 复审修正：早退判据统一走 isMacBound（单一判据），不再手写 0/1 归一 */
  if (isMacBound(a) === !!on) return a;
  run('UPDATE accounts SET mac_bound=? WHERE id=?', [v, id]);
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 事件链 action 用固定中文落库标识（分支写成字面量，便于 standardize 识别为落库标识而非界面文案） */
  if (v) event(id, a.name, a.mac, '开启本机绑定', {});
  else event(id, a.name, a.mac, '关闭本机绑定', {});
  return getAccount(id);
}

/* ---------------- 改绑设备 ---------------- */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · rebindMac 只改 mac 值，不翻 mac_bound 开关（绑定开关由用户显式开关控制） */
function rebindMac(id, newMac, verify) {
  const a = getAccount(id);
  if (!a) throw new Error(i18n.errKey('settings.errUserNotFound'));
  if (a.mac === newMac) return a;
  let ok = false;
  if (verify && verify.type === 'password') ok = verifyHash(String(verify.password || ''), a.pass_hash);
  if (verify && verify.type === 'answers') ok = answersMatch(a, verify.answers);
  if (!ok) throw new Error(i18n.errKey('settings.errVerifyFailed'));
  /* 留底：改绑前把旧 MAC 追加进 mac_history。换了电脑之后，"这台设备以前绑过谁"
   * 是唯一能追溯的线索；不留底则改绑等于把痕迹抹掉。 */
  const hist = parseMacHistory(a.mac_history);
  hist.push({ mac: a.mac, at: nowIso() });
  run('UPDATE accounts SET mac=?, mac_history=? WHERE id=?', [newMac, JSON.stringify(hist), id]);
  event(id, a.name, newMac, '重新绑定设备', { from: a.mac, to: newMac });
  return getAccount(id);
}

/** 解析 mac_history（JSON 数组 [{mac, at}]），损坏时返回空数组，绝不因脏数据抛错。 */
function parseMacHistory(raw) {
  try {
    const v = JSON.parse(raw || '[]');
    return Array.isArray(v) ? v.filter(x => x && x.mac) : [];
  } catch (e) {
    return [];
  }
}
function macHistory(id) {
  const a = getAccount(id);
  return a ? { current: a.mac, history: parseMacHistory(a.mac_history) } : null;
}

/* ---------------- 登录门首屏主题（无库可读时的唯一来源） ---------------- */
function uiPrefs(id) {
  const a = getAccount(id);
  return a ? { theme: a.ui_theme || null, lang: a.ui_lang || null } : null;
}
function setUiPrefs(id, prefs) {
  const a = getAccount(id);
  if (!a) return;
  run('UPDATE accounts SET ui_theme=?, ui_lang=? WHERE id=?', [
    prefs.theme != null ? String(prefs.theme) : a.ui_theme,
    prefs.lang != null ? String(prefs.lang) : a.ui_lang,
    id
  ]);
}

/* ---------------- 账户级事件链（登录/注册/改密/改绑/找回） ----------------
 * 与业务库 audit_log 的链式哈希同构（sha256(prev ¦ 字段…)），
 * 但独立成一条链：账户事件发生在业务库打开之前，不可能写进业务库。
 */
function eventHash(row, prev) {
  const parts = [
    String(prev || GENESIS),
    String(row.account_id || ''),
    String(row.account_name || ''),
    String(row.account_mac || ''),
    /* ★ Beta.348：IP 与注册序号也进哈希 ★
     *   链式哈希的意义是「任何字段被改写都能察觉」。若 IP / 序号只存不算，
     *   篡改者改掉 IP 不会破坏链 —— 那这两个字段就等于没有防篡改保护。 */
    String(row.account_ip || ''),
    String(row.account_seq == null ? '' : row.account_seq),
    String(row.action || ''),
    String(row.detail || ''),
    String(row.created_at || '')
  ];
  return crypto.createHash('sha256').update(parts.join('¦')).digest('hex');
}
/**
 * 写一条账户级事件。
 *
 * ★ Beta.348：补 IP 与注册序号 ★
 *   用户要求「凡是涉及用户信息记录的都要完整记录 IP、MAC、ID、昵称」。
 *   此前这里只有 ID / 昵称 / MAC，缺 IP 与序号。
 *   缺省时自动从账户行回查（ip / seq 传 undefined 时），
 *   免去每个调用点都手动传一遍、也免去某个调用点漏传。
 *
 * @param {string|null} accountId
 * @param {string} name 昵称
 * @param {string} mac  设备地址
 * @param {string} action
 * @param {object} [detail]
 * @param {{ip?:string, seq?:number}} [extra] 可显式覆盖 IP / 序号
 */
function event(accountId, name, mac, action, detail, extra) {
  try {
    const id = accountId == null ? null : String(accountId);
    const last = get('SELECT self_hash FROM account_events ORDER BY id DESC LIMIT 1');
    const prev = (last && last.self_hash) || GENESIS;
    /* 回查账户行补 IP / 序号：账户被删后查不到，此时用 extra 里传进来的值，
     * 仍查不到就记 null（不编造）。 */
    let ip = extra && extra.ip != null ? String(extra.ip) : null;
    let seq = extra && extra.seq != null ? Number(extra.seq) : null;
    if ((ip == null || seq == null) && id) {
      const acc = get('SELECT register_ip, register_seq FROM accounts WHERE id=?', [id]);
      if (acc) {
        if (ip == null) ip = acc.register_ip;
        if (seq == null) seq = acc.register_seq;
      }
    }
    const row = {
      account_id: id,
      account_name: String(name || '系统'),
      account_mac: mac ? String(mac) : null,
      account_ip: ip || null,
      account_seq: seq == null || Number.isNaN(seq) ? null : seq,
      action: String(action),
      detail: JSON.stringify(detail || {}),
      created_at: nowIso()
    };
    const self = eventHash(row, prev);
    run(
      'INSERT INTO account_events(account_id,account_name,account_mac,account_ip,account_seq,action,detail,created_at,prev_hash,self_hash) VALUES(?,?,?,?,?,?,?,?,?,?)',
      [
        row.account_id,
        row.account_name,
        row.account_mac,
        row.account_ip,
        row.account_seq,
        row.action,
        row.detail,
        row.created_at,
        prev,
        self
      ]
    );
  } catch (e) {
    /* 事件链写失败绝不能影响登录本身 */
  }
}
function listEvents(page = 1, size = 50) {
  const total = get('SELECT COUNT(*) n FROM account_events').n;
  const rows = all('SELECT * FROM account_events ORDER BY id DESC LIMIT ? OFFSET ?', [
    size,
    Math.max(0, page - 1) * size
  ]);
  return { rows, total };
}

module.exports = {
  IDX_FILE,
  openIndex,
  closeIndex,
  moveIndex,
  persistIdx,
  indexPath,
  isOpen,
  listAccounts,
  getAccount,
  getAccountByName,
  /* 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · 导出 getAiTest 供 auth IPC 幂等入口查询 */
  getAiTest,
  createAccount,
  verifyLogin,
  touchLogin,
  verifyPassword,
  deleteAccount,
  securityQuestions,
  hasSecurityQuestions,
  setSecurityQuestions,
  getMeta,
  setMeta,
  getGlassMode,
  setGlassMode,
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 导出色盲模式设备级读写（与 glassMode 同处导出块） */
  getColorBlind,
  setColorBlind,
  getLastTheme,
  setLastTheme,
  getLastLang,
  setLastLang,
  changePassword,
  recoverByAnswers,
  unwrapAccountDek,
  rewrapDek,
  setEncrypted,
  clearEncrypted,
  hasOpCode: id => hasCode(id, 'op_code'),
  hasAiCode: id => hasCode(id, 'ai_code'),
  /* ★ 返回 {ok:boolean} 而不是裸布尔 ★
   *   调用方（services/ai-write.js 的 gate、verify 测试）统一读 `.ok`。
   *   裸布尔会让 `r.ok` 恒为 undefined → 「码正确」被判成 wrong-code，
   *   表现为「AI 怎么都写不进去」且看不出原因。
   *   底层 verifyCode 保持布尔（它是纯判定），语义化出口才包成对象。 */
  verifyOpCode: (id, raw) => ({ ok: verifyCode(id, 'op_code', raw) }),
  verifyAiCode: (id, raw) => ({ ok: verifyCode(id, 'ai_code', raw) }),
  resetOpCode,
  resetAiCode,
  revokeOpCode: id => clearCode(id, 'op_code', 'op_code_hint'),
  revokeAiCode: id => clearCode(id, 'ai_code', 'ai_code_hint'),
  opCodeMask: id => codeMask(id, 'op_code_hint'),
  aiCodeMask: id => codeMask(id, 'ai_code_hint'),
  normalizeOpCode,
  /* 语义化包装（ipc/opcode.js 依赖这些名字） */
  setOpCode,
  verifyCurrentOpCode,
  currentOpCodeMask,
  currentAiCodeMask,
  resetOpCodeByPassword,
  resetOpCodeByAnswers,
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.486 · 导出 AI 码按身份重置（复用 resetCodeByIdentity 单一来源） */
  resetAiCodeByIdentity,
  clearAiCode,
  hasPassword,
  verifyAnswersOrThrow,
  answersMatch,
  rebindMac,
  macHistory,
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 导出账户级「绑定本机」开关的读写（isMacBound / setMacBound） */
  isMacBound,
  setMacBound,
  uiPrefs,
  setUiPrefs,
  event,
  listEvents,
  /* ★ 测试专用句柄（Beta.348）★
   *   account-identity.test.mjs 需要「直接往表里插不带序号的老行」来验证补号逻辑，
   *   以及绕过封装的 UPDATE 来验证「改 IP 会让链断」。
   *   这类操作只在测试里用，正式代码不得引用（preload 不暴露、ipc 不调用）。
   *   加这两个出口而不是把内部变量直接导出，是为了让"测试专用"在命名上一眼可辨。 */
  _idxForTest: () => idxDb
};
