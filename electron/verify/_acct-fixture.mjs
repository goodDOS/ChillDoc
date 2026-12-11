/**
 * 一账户一库测试夹具（Beta.335）—— 纯 Node，不依赖 Electron。
 *
 * ★ 为什么需要它 ★
 *   一账户一库之前，DB 层测试只要 `db.init(dir)` + `db.createUser(...)` 就能拿到
 *   一个 uid 往下走。改造后身份搬去了索引库 accounts.idx.db，业务库里没有 users 表，
 *   `db.createUser` 已不存在 —— 于是所有 DB 层测试都在第一行就炸
 *   （TypeError: db.createUser is not a function）。
 *
 * ★ 为什么不把这些逻辑塞进各测试文件里 ★
 *   8 个测试文件各写一遍「开索引库 → 建账户 → 建目录 → 开业务库 → 注入上下文」，
 *   就是 8 份会漂移的副本（no-duplicate-code 规矩）。故收归此处。
 *
 * 用法：
 *   const acct = await setupAccount(db, { name: '测试员', mac: 'A-FAKE-MAC-X' });
 *   // acct.uid / acct.dir / acct.account
 *   // 之后正常用 db.savePost({...}, acct.uid)
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

/** 默认安全问答（3 组，accounts.createAccount 强校验组数） */
export const DEFAULT_QA = [
  { q: 'q1', a: 'a1' },
  { q: 'q2', a: 'a2' },
  { q: 'q3', a: 'a3' }
];

/**
 * 建一个测试账户并打开它的业务库。
 *
 * @param {object} db          electron/db.js 的导出
 * @param {object} opts
 * @param {string} opts.name   账户名
 * @param {string} opts.mac    绑定设备地址（假值即可）
 * @param {string} [opts.password]
 * @param {Array}  [opts.secQa]
 * @param {string} [opts.prefix] 临时目录前缀
 * @returns {Promise<{uid:string, name:string, mac:string, dir:string, root:string, account:object}>}
 */
export async function setupAccount(db, opts = {}) {
  const name = opts.name || '测试账户';
  const mac = opts.mac || 'A-FAKE-MAC-TEST01';
  const password = opts.password || 'pw123456';
  const secQa = opts.secQa || DEFAULT_QA;

  /* 数据根：accounts.idx.db + accounts/<uid>/archive.db 都在它下面。
   * opts.root 指定时用它（存储迁移类 e2e 需要在**指定的**根上建库，
   * 才能测「迁移把这个根整体搬走」）；否则现开一个临时目录。 */
  const root = opts.root || fs.mkdtempSync(path.join(os.tmpdir(), opts.prefix || 'chilldoc-acct-'));

  /* 索引库与业务库都是**模块级单例**（openIndex / core.init 都有 `if (已开) return`）。
   * 同一测试进程里要开第二个账户时，必须先把上一个关掉，
   * 否则 openIndex 会静默短路、db.init 也会短路 —— 症状是「换了账户却还在读上一个的库」。
   * 这里显式关一次，保证「一次 setupAccount = 一个干净的账户世界」。 */
  try {
    db.closeDb();
  } catch (e) {
    /* 尚未开库时 closeDb 会抛（无库可关），忽略 */
  }
  try {
    db.accounts.closeIndex();
  } catch (e) {
    /* 同上 */
  }

  /* 索引库的设备密钥：测试环境不经过 safeStorage，用一次性随机 32 字节 */
  const idxKey = crypto.randomBytes(32);
  await db.accounts.openIndex(root, idxKey);

  /* 建账户行（明文库：测试不需要验证加密路径） */
  const account = db.accounts.createAccount({
    name,
    mac,
    password,
    secQa,
    encrypted: 0
  });

  /* 建账户目录并开业务库。
   * opts.dbDir 指定时，业务库直接开在那个目录（不走 accounts/<uid>/ 布局）——
   * 完整性测试关心的是 archive.db 与 .sig 的位置，不关心目录结构。 */
  const dir = opts.dbDir || path.join(root, 'accounts', account.id);
  fs.mkdirSync(dir, { recursive: true });
  await db.init(dir);

  /* 注入账户上下文 —— 审计与写路径（authorName）都靠它认人。
   * ★ Beta.348：五项齐传（含 IP 与注册序号）★
   *   生产路径 keystore.openAccount 会传全五项；夹具若只传三项，
   *   测试里的审计就有 IP / 序号为空，测出来的是"夹具的省略"而不是产品行为。 */
  db.setAccountContext({
    id: account.id,
    name: account.name,
    mac: account.mac,
    ip: account.ip || '10.0.0.1',
    seq: account.seq
  });

  /* 把共享状态切到「已登录」态。
   * ★ 为什么夹具要管 state ★
   *   ipc/shared.js 的 handle() 有一道闸：`state.mode !== 'app'` 就拒绝一切业务通道
   *   （错误 settings.errDbLocked）。一账户一库之后 mode 有四态，
   *   业务库开着就是 'app' —— 夹具开了库却没切态，
   *   于是走真实 IPC 的 e2e 全部撞在这道闸上（"settings.errDbLocked"）。
   *   纯 DB 层测试不经过 IPC，不需要这个，故由 opts.setState 开关控制。 */
  if (opts.setState !== false) {
    try {
      const { createRequire } = await import('node:module');
      const req = createRequire(import.meta.url);
      const state = req('../state.js');
      state.mode = 'app';
      state.locked = false;
      state.account = { id: account.id, name: account.name, encrypted: false };
    } catch (e) {
      /* state 不可用（极简环境）时忽略 */
    }
  }

  return { uid: account.id, name: account.name, mac: account.mac, dir, root, account };
}

/**
 * 只建账户行、不开业务库（用于「索引库层」的测试，如操作码/AI 码）。
 * 业务库仍需自己 db.init(dir)。
 */
export async function setupIndexOnly(db, opts = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), opts.prefix || 'chilldoc-idx-'));
  const idxKey = crypto.randomBytes(32);
  await db.accounts.openIndex(root, idxKey);
  const account = db.accounts.createAccount({
    name: opts.name || '测试账户',
    mac: opts.mac || 'A-FAKE-MAC-IDX01',
    password: opts.password || 'pw123456',
    secQa: opts.secQa || DEFAULT_QA,
    encrypted: 0
  });
  return { uid: account.id, name: account.name, mac: account.mac, root, account };
}

/**
 * 在已建好的账户上下文里补开业务库（同一 root 下换账户时用）。
 */
export async function openAccountDb(db, root, uid, opts = {}) {
  const dir = path.join(root, 'accounts', uid);
  fs.mkdirSync(dir, { recursive: true });
  await db.init(dir);
  const row = db.accounts.getAccount(uid);
  db.setAccountContext({ id: row.id, name: row.name, mac: row.mac });
  return { uid, dir, account: row };
}
