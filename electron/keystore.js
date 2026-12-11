'use strict';
/**
 * 密钥文件 + 数据目录指针 + 启动引导。
 * - 数据目录指针（storage.json）指向真实数据库所在目录，可自定义并迁移
 * - 密钥文件（safeStorage/DPAPI 包裹口令，实现「记住口令」自动解锁）
 * - tryBootDb：明文库直接打开；加密库先试密钥文件，失败则进入 locked 等待解锁
 * 依赖：electron(app/safeStorage)、db、crypto 服务、日志、共享状态。
 */
const { app, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const db = require('./db');
const cryptoSvc = require('./services/crypto');
const packSign = require('./services/pack-sign');
const state = require('./state');
const opTicket = require('./services/op-ticket');
const arp = require('./services/arp-lookup');
const { DATA_SUBDIR } = require('./services/appinfo');
const i18n = require('./i18n');
const { getLog } = require('./services/logger');

/* ---------- 数据目录指针（数据库文件单独存储，可在设置中自定义并迁移） ---------- */
function pointerFile() {
  return path.join(app.getPath('userData'), 'storage.json');
}
/**
 * 数据根目录。★★ 一账户一库后语义变了 ★★
 *
 * 改造前：指针指向「含 archive.db 的目录」，数据目录里只有一个库。
 * 改造后：指针指向「**根**目录」，里面是 accounts.idx.db + accounts/<uid>/ 目录树。
 * 校验对象因此从 dir/archive.db 换成 dir/accounts.idx.db —— 这个细节很关键：
 * 若仍校验 archive.db，用户选到某个账户目录（accounts/<uid>/）时会被误判为合法根目录，
 * 写进去的 accounts/ 会嵌套在别人账户里面，索引库直接失联。
 */
function readDataDir() {
  try {
    const j = JSON.parse(fs.readFileSync(pointerFile(), 'utf8'));
    if (j && j.dataDir && fs.existsSync(path.join(j.dataDir, INDEX_FILE))) return j.dataDir;
  } catch (e) {}
  // 默认数据根 = userData/<DATA_SUBDIR>（与迁移后的结构保持一致，见 appinfo.js）
  return path.join(app.getPath('userData'), DATA_SUBDIR);
}

/** 索引库文件名与账户目录名（单一来源：services/datadir.js 的数据目录契约） */
const { INDEX_FILE, ACCOUNTS_DIR, accountDir: accountDirOf } = require('./services/datadir');

/** 某个账户的库目录：<root>/accounts/<uid>/ */
function accountDir(root, uid) {
  return accountDirOf(root || readDataDir(), uid);
}
function writeDataDir(dir) {
  fs.mkdirSync(path.dirname(pointerFile()), { recursive: true });
  fs.writeFileSync(pointerFile(), JSON.stringify({ dataDir: dir }, null, 2));
}

/* ---------- 本机 MAC（用户设备绑定） ---------- */
function getMac() {
  const nis = require('os').networkInterfaces();
  for (const list of Object.values(nis)) {
    for (const ni of list || []) {
      if (!ni.internal && ni.mac && ni.mac !== '00:00:00:00:00:00') return ni.mac.toUpperCase();
    }
  }
  return 'UNKNOWN-MAC';
}

/**
 * 取设备密钥；没有就生成一枚并落盘。
 *
 * ★ safeStorage 不可用时返回 null（= 明文索引库）★
 *   旧实现在这里无条件生成随机密钥并传给 openIndex ——
 *   但 safeStorage 不可用时 writeDeviceKey 写不盘（它自己 return false），
 *   于是这枚随机密钥**只存在于本次进程的内存里**：本次能加密落盘，
 *   下次启动又生成一枚新的，解不开旧索引库 → 「数据根打不开」且无法自愈。
 *   更糟的是它与同函数里那句警告（「以明文落盘」）自相矛盾。
 *   正确做法：safeStorage 不可用 → key 传 null → openIndex 走明文分支，
 *   与警告、与 openIndex 的实现三方一致。
 *
 * @returns {Buffer|null} 32 字节设备密钥；null 表示明文索引库
 */
function ensureDeviceKey() {
  const existing = readDeviceKey();
  if (existing) return existing;
  if (!safeStorage.isEncryptionAvailable()) return null;
  const key = require('crypto').randomBytes(32);
  writeDeviceKey(key);
  return key;
}

/**
 * 把**账户索引库**落盘到当前数据根。
 *
 * ★ 为什么备份/迁移前必须显式调它 ★
 *   索引库（accounts.idx.db）是 sql.js 实例，内容只在内存里，
 *   改了账户行（登录时间、UI 偏好、操作码…）不会自动写盘 ——
 *   `persistIdx` 得由调用方显式触发。
 *   备份/迁移若漏了这一步，包里带的是**旧索引**：
 *   恢复后新加的账户凭空消失、刚改的操作码回退，且毫无报错。
 *
 * @returns {boolean} 是否落盘成功
 */
function persistIndex() {
  try {
    if (!db.accounts.isOpen()) return false;
    db.accounts.persistIdx(ensureDeviceKey());
    return true;
  } catch (e) {
    /* 索引库没开（无设备密钥 / 未就绪）时静默跳过 */
    return false;
  }
}

/**
 * 把数据根**迁移**到新位置（数据目录变更）。
 *
 * ★ 与 reloadDataDir 的区别 ★
 *   reloadDataDir = 换到**别人的**数据根 → 必须回到登录门重新选人
 *   （账号体系整体换了，内存里的账户上下文与 DEK 都不再作数）。
 *   migrateDataRoot = 把**自己的**数据根搬到新位置 → 账号体系不变，
 *   当前账户的业务库要接着用，不能把人踢回登录门。
 *
 * ★ 索引库必须跟着搬 ★
 *   索引库是 sql.js 实例，`idxPath` 在内存里指着旧文件。
 *   只搬文件不搬指针的话，下一次 persistIdx 会把索引**写回旧目录**，
 *   新目录里的索引库从此不再更新 —— 症状是「迁移后新建的账户重启就没了」，
 *   极难查。故这里显式 closeIndex → 重新 openIndex 到新根。
 *
 * ★ 业务库为什么用 setDataDir 而不是重新 openAccount ★
 *   加密账户的 DEK 由登录密码派生，开库时用完即清零（见 openAccount）。
 *   内存里的 sql.js 实例仍持有解密后的数据与密钥副本，
 *   所以「搬家」= 改 dbPath + 重新落盘，而不是重新开库（那需要密码）。
 *
 * @param {string} newRoot 新数据根目录
 * @returns {Promise<{ok:boolean, reason?:string}>}
 */
async function migrateDataRoot(newRoot) {
  try {
    // ① 内存里的东西先落盘，保证搬走的是最新状态
    db.persistNow();
    persistIndex();
    /* ② 索引库换指向。
     *   用 db.accounts.moveIndex（内容与密钥都不变，只改落盘位置）而不是
     *   closeIndex + openIndex：后者需要调用方提供密钥，而实际开库用的密钥
     *   未必等于 keystore 手上那把设备密钥（测试夹具用一次性随机密钥），
     *   硬解会抛 sys.idxNeedKey —— 迁移把自己的账号体系锁死了。 */
    await db.accounts.moveIndex(newRoot);
    writeDataDir(newRoot);
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: String((e && e.message) || e) };
  }
}

/**
 * 重新指向**数据根**并重新打开索引库（「数据根不可用」屏的修复通道）。
 *
 * ★ 语义变化（一账户一库）★
 *   旧版换的是「单个 archive.db 所在目录」；现在换的是「含 accounts.idx.db 的根」。
 *   调用方必须先确认目标目录真的是根目录 —— 若用户误选了 accounts/<uid>/，
 *   我们在这里写进去的 accounts/ 会嵌套在别人账户里面，索引库直接失联。
 *   该校验放在 ipc/boot.js 的 app:repairDataDir（那里知道文案与用户意图）。
 *
 * ★ 必须在这里重载而不是只写指针 ★
 *   只写指针的话，当前进程的 state.dbError 仍非 null、索引库仍没开；
 *   渲染层 location.reload() 重载的是同一个坏进程，用户看到的还是同一张错误屏。
 */
async function reloadDataDir(dir) {
  db.closeDb();
  db.clearAccountContext();
  db.accounts.closeIndex();
  /* ★ Beta.335：换根 = 换一整套账户体系，按账户起的服务必须先停 ★
     否则 LAN / MCP 服务会拿着旧根下的数据继续对外应答。 */
  require('./services/account-scope').stopAccountScopedServices('切换数据根目录');
  writeDataDir(dir);
  /* 换根 = 换一整套账户体系，必须回到登录门重新选人。
   * 旧模型这里是「清 session.user_id」，现在账户上下文只活在进程内存里，
   * 清上下文就是清会话，不需要再往库里写东西。 */
  state.mode = 'account-gate';
  state.locked = true;
  state.account = null;
  state.dbError = null;
  state.indexError = null;
  state.writable = false;
  opTicket.clear();
  return openIndexDb();
}

/* ---------- 数据库加密：密钥文件（safeStorage/DPAPI 包裹口令，实现「记住口令」） ---------- */
function keyFile() {
  return path.join(app.getPath('userData'), 'enc.key');
}
function readKeyFile() {
  try {
    const j = JSON.parse(fs.readFileSync(keyFile(), 'utf8'));
    if (j && j.v === 1 && j.wrappedPass) {
      if (!safeStorage.isEncryptionAvailable()) return null;
      return { pass: safeStorage.decryptString(Buffer.from(j.wrappedPass, 'base64')) };
    }
  } catch (e) {}
  return null;
}
function writeKeyFile(pass) {
  if (!safeStorage.isEncryptionAvailable()) return false;
  fs.writeFileSync(
    keyFile(),
    JSON.stringify(
      {
        v: 1,
        algo: 'AES-256-GCM + scrypt',
        wrappedPass: safeStorage.encryptString(String(pass)).toString('base64'),
        note: '口令经操作系统凭据保护（Windows DPAPI）包裹，仅本机当前系统账户可解'
      },
      null,
      2
    )
  );
  return true;
}
function removeKeyFile() {
  try {
    fs.unlinkSync(keyFile());
  } catch (e) {}
}

/* ---------- 用户数据签名密钥（文档包/备份/数据库 .sig 的 L2 签名） ----------
 *
 * 每个用户在本机首次使用时生成一对 Ed25519 密钥，私钥以 PEM 明文存于
 * userData/sign.key（它只用于「本机数据完整性自证」，不含任何机密信息；
 * 被拷走也不会泄露用户文档内容 —— 那由数据库加密口令另外守护）。
 * 私钥不落盘到仓库、不随源码分发，彻底移除此前「内置私钥」的公开泄露面。
 */
function signKeyFile() {
  return path.join(app.getPath('userData'), 'sign.key');
}

/**
 * 初始化用户数据签名密钥：读已有密钥，否则生成一对并落盘。
 * 必须在任何 packSign.sign/verify 调用（数据库 .sig 的写入/校验）之前执行。
 */
function initSigningKey() {
  const f = signKeyFile();
  try {
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (j && j.v === 1 && typeof j.privateKeyPem === 'string' && j.privateKeyPem) {
      packSign.configure({ privateKeyPem: j.privateKeyPem });
      return;
    }
  } catch (e) {}
  // 生成新密钥对并落盘
  const kp = packSign.generateKeyPair();
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify({ v: 1, algo: 'ed25519', privateKeyPem: kp.privateKeyPem }, null, 2));
  packSign.configure({ privateKeyPem: kp.privateKeyPem });
}

/**
 * 探测磁盘上的数据库文件是否为加密格式（无需口令）。
 *
 * ★ Beta.335：探测路径变了 ★
 *   旧实现探 `<数据根>/archive.db` —— 一账户一库后数据根下**没有** archive.db
 *   （只有 accounts.idx.db 与 accounts/<uid>/），于是这个函数恒返回 false，
 *   谁拿它做判断就会得出「库没加密」的错误结论。
 *   现在探当前账户的真实库路径；没有打开任何账户库时，
 *   退而扫一遍 accounts/ 下各账户的库，只要有一个是密文即认为「本机有密文库」。
 */
function dbFileIsEncrypted() {
  try {
    const acc = db.currentAccount();
    if (acc) {
      const p = path.join(accountDir(readDataDir(), acc.id), 'archive.db');
      if (fs.existsSync(p)) return cryptoSvc.isEncrypted(fs.readFileSync(p));
    }
    const root = readDataDir();
    const accDir = path.join(root, ACCOUNTS_DIR);
    if (!fs.existsSync(accDir)) return false;
    for (const uid of fs.readdirSync(accDir)) {
      const p = path.join(accDir, uid, 'archive.db');
      try {
        if (fs.existsSync(p) && cryptoSvc.isEncrypted(fs.readFileSync(p))) return true;
      } catch (e) {
        /* 单个账户读不了不影响整体判定 */
      }
    }
    return false;
  } catch (e) {
    return false;
  }
}

/**
 * 打开**账户索引库**（登录门之前）。
 *
 * 索引库的密钥来自设备密钥文件（`userData/index.key`，经 Electron safeStorage
 * 即 Windows DPAPI 包裹），**不来自任何用户口令** —— 因为登录门在用户输密码之前
 * 就要列出账户列表。它保护的只是身份索引（名字、密码哈希、DEK 包裹），
 * 不保护文档；文档由各账户自己的 DEK 保护。
 *
 * 首次运行时自动生成设备密钥并落盘，用户无感。
 *
 * @returns {Promise<{ok:boolean, reason?:string}>}
 */
async function openIndexDb() {
  initSigningKey();
  const root = readDataDir();
  /* ★ safeStorage 不可用时 key 为 null（明文索引库）★
   * 旧实现无条件生成随机密钥并传下去，但那种环境 writeDeviceKey 写不盘，
   * 密钥只活在本次进程内存里 → 下次启动解不开旧索引库，且与本函数下面
   * 那句「以明文落盘」的警告自相矛盾。详见 ensureDeviceKey 的注释。 */
  const key = ensureDeviceKey();
  try {
    /* safeStorage 不可用时（极少数 Linux 无 keyring 环境）只能写明文索引库。
     * 这是可接受的取舍：索引库不含文档，且此时用户在登录门按密码校验仍然有效。
     * 但必须记一条 warn，否则「索引库为什么是明文」将来无从查起。 */
    if (!key) {
      getLog().warn('safeStorage 不可用：账户索引库将以明文落盘（不含文档数据）');
    }
    await db.accounts.openIndex(root, key);
    state.indexError = null;
    state.dbError = null;
    return { ok: true };
  } catch (e) {
    state.indexError = i18n.t('sys.dbOpenFailed', { dir: root, msg: e.message });
    state.dbError = state.indexError;
    state.mode = 'error';
    return { ok: false, reason: state.indexError };
  }
}

/** 设备密钥文件（DPAPI 包裹的 32 字节 Buffer，base64 存） */
function deviceKeyFile() {
  return path.join(app.getPath('userData'), 'index.key');
}
function readDeviceKey() {
  try {
    const j = JSON.parse(fs.readFileSync(deviceKeyFile(), 'utf8'));
    if (j && j.v === 1 && j.wrapped) {
      if (!safeStorage.isEncryptionAvailable()) return null;
      return Buffer.from(safeStorage.decryptString(Buffer.from(j.wrapped, 'base64')), 'base64');
    }
  } catch (e) {}
  return null;
}
function writeDeviceKey(key) {
  if (!safeStorage.isEncryptionAvailable()) return false;
  fs.mkdirSync(path.dirname(deviceKeyFile()), { recursive: true });
  fs.writeFileSync(
    deviceKeyFile(),
    JSON.stringify(
      {
        v: 1,
        algo: 'AES-256-GCM（索引库）',
        wrapped: safeStorage.encryptString(key.toString('base64')).toString('base64'),
        note: '索引库设备密钥，经操作系统凭据保护（Windows DPAPI）包裹；仅本机当前系统账户可解'
      },
      null,
      2
    )
  );
  return true;
}

/**
 * 打开某个账户的业务库，并把它设为当前账户。
 *
 * ★ 三个必做动作，顺序不能换 ★
 *   ① `db.closeDb()` —— core.init 开头有 `if (db) return`，不先关就会出现
 *      「切了账户、看到的还是上一个人数据」且全程返回成功（最阴的一类 bug）。
 *   ② `db.resetIntegrityState()` —— 完整性粘滞标记跨库不清，A 被改过会把 B 也锁成只读。
 *   ③ `db.setAccountContext()` —— 审计与写路径靠它认人；业务库里已没有 users 表。
 *
 * @param {{id:string,name:string,mac:string,encrypted:number,dek_wrap:string,kek_salt:string}} account 索引库里的账户行
 * @param {string} password 登录密码（加密账户用它解 DEK）
 * @returns {Promise<{ok:boolean, reason?:string}>}
 */
async function openAccount(account, password) {
  initSigningKey();
  const root = readDataDir();
  const dir = accountDir(root, account.id);
  db.closeDb();
  db.resetIntegrityState();
  /* ★ Beta.335：切换账户前先停掉上一个账户的对外服务与副本库 ★
     openAccount 可能发生在「A 还在用 → 直接登录 B」的路径上（未走登出）。
     若不停止，LAN 服务仍从 A 的副本库应答、MCP 仍用 A 的令牌读 B 的库。 */
  require('./services/account-scope').stopAccountScopedServices('切换账户');
  try {
    let key = null;
    if (account.encrypted) {
      key = db.accounts.unwrapAccountDek(account, password);
      if (!key) throw new Error(i18n.errKey('settings.errUnlockAuthFailed'));
    }
    await db.init(dir, key ? { key } : undefined);
    if (key) key.fill(0);
    /* ★ Beta.348：上下文带齐五项 ★
     *   账户行里的 register_seq 是"这台机器上第几个注册的"，
     *   本机 IP 走 arp.localIp()（取不到记 null）。
     *   这两项直接决定审计能否「完整记录 IP / MAC / ID / 昵称」，
     *   所以放在**开库成功后立刻**注入，早于任何业务写入。 */
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 账户上下文加 kind：
     * mcp-debug.isActive() 据此判断「当前登录的是否 AI 测试账户（=全权身份）」，
     * 与 state.account.kind 同源（都取自 account.kind），单一判据不漂移。 */
    db.setAccountContext({
      id: account.id,
      name: account.name,
      mac: account.mac,
      ip: arp.localIp(),
      seq: account.register_seq,
      kind: account.kind === 'ai-test' ? 'ai-test' : 'human'
    });
    state.mode = 'app';
    state.locked = false;
    /* ★ Beta.348：state.account 补齐五项 ★
     *   它是渲染层唯一能拿到的"当前登录用户"，设置页、侧栏、审计页都从这里取。
     *   缺 IP / 序号时，界面上就只能显示 ID 与昵称，达不到「完整记录」的要求。 */
    state.account = {
      id: account.id,
      name: account.name,
      mac: account.mac,
      ip: arp.localIp(),
      seq: account.register_seq == null ? null : Number(account.register_seq),
      encrypted: !!account.encrypted,
      /* 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · 会话带 kind：侧栏/设置页/工具页据此显示「AI 测试」身份 */
      kind: account.kind === 'ai-test' ? 'ai-test' : 'human'
    };
    state.accountError = null;
    state.writable = db.checkWritable() && !db.isIntegrityCompromised();
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · 登录后按当前账户开关恢复 MCP：
     *   开关/令牌已按账户隔离（account-files），main.js 登录前无法自启。这里在开库并注入账户上下文后，
     *   读当前账户 mcp-config 的 enabled：开则启动服务并 handoff mcp（恢复编辑权），关则什么都不做。
     *   惰性 require 避开循环依赖（api/server → mcp → db → keystore）；延迟到调用栈外，避免 db 初始化中途起服务。
     *   联动点：与 stopMcpServer 的 handoff(human) 成对——登录恢复 mcp / 登出切账户交回 human，owner 始终跟随服务。 */
    setImmediate(() => {
      try {
        const apiServer = require('./api/server');
        if (apiServer.getConfig().enabled) {
          Promise.resolve(apiServer.start())
            .then(() => require('./services/write-channel').handoff('mcp', 'mcp-account-restore'))
            .catch(e => getLog().error('[MCP] 账户恢复启动失败: ' + (e && e.message)));
        }
      } catch (e) {
        getLog().error('[MCP] 账户恢复检查失败: ' + (e && e.message));
      }
    });
    return { ok: true };
  } catch (e) {
    // 原子复位：不留「半打开」状态，前端据此留在登录门并显示原因
    db.closeDb();
    db.clearAccountContext();
    state.mode = 'account-gate';
    state.locked = true;
    state.account = null;
    state.writable = false;
    const integ = db.isIntegrityCompromised()
      ? '\n' + i18n.t('sys.dbTampered', { reason: i18n.logText(db.getIntegrityReason()) })
      : '';
    const reason = i18n.t('sys.dbOpenFailed', { dir, msg: e.message }) + integ;
    state.accountError = reason;
    return { ok: false, reason };
  }
}

/**
 * 登出：关业务库、清账户上下文、作废票据，回到账户选择页。
 * 索引库**保持打开**（否则下次登录要重新解密设备密钥，且账户列表会闪一下空）。
 */
function closeAccount() {
  try {
    db.closeDb();
  } catch (e) {
    /* 落盘失败不阻断登出：登出是安全动作，必须无条件完成 */
  }
  db.clearAccountContext();
  /* ★ Beta.335：登出必须停掉按账户起的服务 ★
     LAN 共享的 HTTP 服务 / UDP 信标与 MCP 服务若继续跑着，
     A 登出后局域网里仍能翻到 A 的文档，A 配的 AI 客户端也能直接读到
     下一个人（B）的库。停服务放在关库之后、返回之前，保证「登出」这个
     动作返回时对外已经没有 A 的任何入口。 */
  require('./services/account-scope').stopAccountScopedServices('退出登录');
  /* ★ 票据必须在这里作废 ★
   * 票据只带 uid、不带账户库身份；A 的票若活到 B 登录之后，
   * 就是一条「免验证码删文档」的暗门。 */
  opTicket.clear();
  state.mode = 'account-gate';
  state.locked = true;
  state.account = null;
  state.accountError = null;
  state.writable = false;
}

/** 启动流程：只开索引库，业务库等用户选完账户再开 */
async function tryBootDb() {
  return openIndexDb();
}

module.exports = {
  pointerFile,
  readDataDir,
  writeDataDir,
  getMac,
  keyFile,
  readKeyFile,
  writeKeyFile,
  removeKeyFile,
  initSigningKey,
  dbFileIsEncrypted,
  tryBootDb,
  reloadDataDir,
  migrateDataRoot,
  persistIndex,
  ensureDeviceKey,
  accountDir,
  openIndexDb,
  openAccount,
  closeAccount,
  deviceKeyFile,
  readDeviceKey,
  writeDeviceKey,
  ACCOUNTS_DIR,
  INDEX_FILE
};
