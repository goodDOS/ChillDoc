'use strict';
/**
 * 数据目录契约（单一数据源 / single source of truth）
 *
 * ★ 为什么要有这个模块 ★
 *   数据目录下有哪些文件，此前在「迁移白名单」（ipc/storage.js）与「备份」
 *   （services/zip-backup.js）里各写了一遍，靠人肉维护同步——这正是 share.db
 *   被漏掉两次的根因。凡「数据移动 / 备份 / 恢复 / 校验」功能殊途同归，都是
 *   「搬运 / 打包数据目录里的文件」，因此把文件名与清单收敛到这一个模块，
 *   新增数据文件只改这里，所有功能自动跟上。
 *
 * ★★ Beta.335：数据目录分两层，本模块同时描述两层 ★★
 *   一账户一库之后，「数据目录」不再是单层：
 *
 *     数据根（root）  ← storage.json 指针指向这里，整机一套
 *       ├─ accounts.idx.db        账户索引库（身份、密码哈希、DEK 包裹）
 *       ├─ accounts.idx.db.sig    索引库完整性签名
 *       └─ accounts/<uid>/        ★ 每个账户一个库目录，互不可见
 *            ├─ archive.db        该账户的业务库
 *            ├─ archive.db.sig    该库完整性签名
 *            ├─ share.db          该账户的局域网共享副本库
 *            └─ lan-visitors.json 该账户的访客记录
 *
 *   ★ 备份 / 迁移 / 恢复的单位是**数据根**，不是账户目录 ★
 *     理由：索引库（账号体系）也必须一起带走，否则恢复出来的库没有主人；
 *     且根目录是唯一有「整份数据」语义的东西。
 *     备份基准与恢复基准若不一致（备账户目录、恢复数据根），
 *     恢复出来的文件会落在错的位置 —— 这正是 Beta.335 修掉的那类错位。
 *
 * 数据根下的文件（相对路径 → 用途）：
 *   accounts.idx.db         账户索引库
 *   accounts.idx.db.sig     索引库完整性签名
 *   accounts/<uid>/**       各账户的业务库及其衍生文件
 *
 * 注：加密口令文件 enc.key、数据目录指针 storage.json、clock.json、logs/ 等
 *     属于「本机运行时状态」，位于 userData 根，**不随数据目录迁移/备份**，
 *     故不在此列（备份/迁移它们反而有害：enc.key 绑定本机账户，指针会指回旧路径）。
 */
const path = require('path');
const fs = require('fs');
const i18n = require('../i18n');
const { listFiles } = require('./fs-utils');

/** 索引库文件名（与 db/accounts.js 的 IDX_FILE 同值；keystore 也引这里，避免三处各写一遍） */
const INDEX_FILE = 'accounts.idx.db';

/** 账户目录名（数据根下的子目录，每个账户一个） */
const ACCOUNTS_DIR = 'accounts';

/** 相对文件名常量（避免各功能散落字面量拼错） */
const FILES = {
  DB: 'archive.db',
  DB_SIG: 'archive.db.sig',
  DB_SIG_SUFFIX: '.sig', // archive.db 的伴随签名后缀（core.js 以 dbPath + suffix 生成）
  SHARE_DB: 'share.db',
  LAN_VISITORS: 'lan-visitors.json',
  LAN_COPIES: 'lan-copies.json',
  /* ★ Beta.335：搜索历史 / 浏览历史也从 userData 根挪进账户目录 ★
     它们按账户隔离才有意义 —— 落在 userData 根的一张大 map 里，
     换机器/换数据根时既不跟着账户走，也容易被误读成「全局共享」。 */
  SEARCH_HISTORY: 'search-history.json',
  VIEW_HISTORY: 'view-history.json',
  INDEX_DB: INDEX_FILE,
  INDEX_DB_SIG: INDEX_FILE + '.sig'
};

/**
 * 可写探针文件名清单（历史遗留的两个字面量：core 用 .write_probe、
 * storage/boot/backup/auto-backup 用 .write_test）。收敛到此处：
 * listFiles 跳过它们、assertWritable 用统一的一个写入再删除。
 */
const PROBE_NAMES = ['.write_test', '.write_probe'];

/**
 * **数据根目录**下的核心文件（就平铺在根这一层）。
 *
 * ★ Beta.335：业务库不在根层了 ★
 *   改造前根层就是 archive.db；现在根层只剩「账号体系」：
 *   索引库本体与它的完整性签名。迁移白名单、备份范围判定都按这份清单来。
 *
 * @returns {string[]} 相对文件名数组
 */
function rootFileNames() {
  return [FILES.INDEX_DB, FILES.INDEX_DB_SIG];
}

/**
 * **账户目录**下的核心文件（每个 accounts/<uid>/ 里一份）。
 *
 *   archive.db / archive.db.sig —— 该账户的业务库与其签名
 *   share.db                     —— 该账户的局域网共享副本库
 *   lan-visitors.json            —— 该账户的访客记录
 *   lan-copies.json              —— 该账户的拷贝上报记录
 *   search-history.json          —— 该账户的全局搜索历史词
 *   view-history.json            —— 该账户的托盘「最近浏览」
 *
 * @returns {string[]} 相对文件名数组
 */
function accountFileNames() {
  return [
    FILES.DB,
    FILES.DB_SIG,
    FILES.SHARE_DB,
    FILES.LAN_VISITORS,
    FILES.LAN_COPIES,
    FILES.SEARCH_HISTORY,
    FILES.VIEW_HISTORY
  ];
}

/**
 * 某个账户的库目录：`<root>/accounts/<uid>/`。
 *
 * ★ 单一来源 ★
 *   keystore.js 的 accountDir() 与这里的实现是同一件事，
 *   过去各写一遍（keystore 拼 'accounts'、db 层按 'accounts/' + id 拼），
 *   拼法一漂移就会出现「库建到 A 处、签名写到 B 处」这种查不出的错。
 *   现在统一由本模块提供，keystore 与 db 层都引这里。
 *
 * @param {string} root 数据根目录
 * @param {string} uid  账户 id
 * @returns {string} 账户库目录绝对路径
 */
function accountDir(root, uid) {
  return path.join(root, ACCOUNTS_DIR, String(uid));
}

/**
 * 列出数据根下的**账户目录**（`<root>/accounts/<uid>/` 的 uid 部分）。
 *
 * @param {string} root 数据根目录
 * @returns {string[]} 账户 id 数组（目录不存在时为空数组）
 */
function accountIds(root) {
  try {
    return fs
      .readdirSync(path.join(root, ACCOUNTS_DIR), { withFileTypes: true })
      .filter(e => e.isDirectory())
      .map(e => e.name);
  } catch {
    return [];
  }
}

/**
 * 检查某个账户目录里「核心文件」是否齐全。
 *
 * ★ 为什么不只看 archive.db 存在 ★
 *   缺 archive.db.sig 时程序会把它当「首次运行」重新签基线 ——
 *   看似能继续用，实际上篡改痕迹被洗白了。缺 archive.db 则是库打不开。
 *   所以两者都要在，缺了要能报出来。
 *
 * @param {string} dir 账户目录
 * @returns {{ok:boolean, missing:string[]}}
 */
function checkAccountDir(dir) {
  const missing = accountFileNames().filter(n => !fs.existsSync(path.join(dir, n)));
  // archive.db 是唯一必答题；其余（.sig / share.db / 日志）缺失不算坏库，
  // 但要在报告里列出来，让用户知道少了什么。
  const fatal = missing.includes(FILES.DB);
  return { ok: !fatal, missing, fatal };
}

/**
 * 数据根的整体体检：索引库在不在、各账户目录的库文件齐不齐。
 *
 * 用在「加载另一个数据库」「从备份恢复」之后 ——
 * 这两处都是把别人给的（或旧的）目录当成自己的数据根，
 * 目录结构不对就必须立刻说清，而不是等到登录时才发现「没有账户」。
 *
 * @param {string} root 数据根目录
 * @returns {{ok:boolean, hasIndex:boolean, accounts:Array<{id:string,ok:boolean,missing:string[]}>}}
 */
function inspectDataRoot(root) {
  const hasIndex = fs.existsSync(path.join(root, INDEX_FILE));
  const accounts = accountIds(root).map(id => {
    const c = checkAccountDir(path.join(root, ACCOUNTS_DIR, id));
    return { id, ok: c.ok, missing: c.missing };
  });
  return { ok: hasIndex || accounts.length > 0, hasIndex, accounts };
}

/**
 * 判断一个目录是不是**合法的数据根**。
 *
 * ★ 为什么必须有这个判定 ★
 *   数据根下面还有一层 `accounts/<uid>/`。用户很容易选到后者 ——
 *   那里确实有 archive.db，看着像数据目录。但它不是根：
 *   写进去的 accounts/ 会嵌在那个人账户里面，索引库与其余账户当场失联。
 *   boot 的「修复数据目录」与 storage 的「加载另一个数据库」都要过这道闸。
 *
 * @param {string} dir 待判定目录
 * @returns {{ok:boolean, reason?:string}} reason 为 'not-root' | 'empty'
 */
function checkDataRoot(dir) {
  const abs = path.resolve(String(dir || ''));
  // 自己就在 accounts/ 下面 → 是账户目录，不是根
  if (path.basename(path.dirname(abs)) === ACCOUNTS_DIR) {
    return { ok: false, reason: 'not-root' };
  }
  const hasIdx = fs.existsSync(path.join(abs, INDEX_FILE));
  const hasAcc = fs.existsSync(path.join(abs, ACCOUNTS_DIR));
  if (!hasIdx && !hasAcc) return { ok: false, reason: 'empty' };
  return { ok: true };
}

/**
 * 递归列出数据目录下的全部数据文件（含未来新增），返回相对路径数组。
 * 用于「整目录备份」等不需要白名单的场景——新增文件天然覆盖。
 * 跳过自检探针等临时文件。实现已收敛到 fs-utils.listFiles（单一来源）。
 * @param {string} dataDir
 * @returns {string[]} 相对路径数组（以 '/' 分隔）
 */

/**
 * 数据目录可写断言：写一个探针文件再删除，不可写则抛错。
 *
 * 此前这段「writeFileSync → unlinkSync」在 5 处各写一遍，且探针文件名还不一致
 * （.write_probe / .write_test）。收敛到这里后，凡「写数据目录 / 备份目录」前
 * 都调本函数，行为与提示文案统一。
 *
 * @param {string} dir 目标目录（数据目录 / 备份目录 / 迁移目标目录）
 * @param {string} [label] 用于报错的目录中文名，如「数据目录」「备份目录」
 * @throws {Error} 不可写时抛出带可读文案的错误
 */
function assertWritable(dir, label = '数据目录') {
  const probe = path.join(dir, PROBE_NAMES[0]);
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
  } catch (e) {
    throw new Error(
      i18n.errKey('common.errDirNotWritable', {
        label,
        dir,
        reason: (e && e.message) || i18n.t('common.errUnknownReason')
      })
    );
  }
}

/**
 * 数据目录可写探测（不抛错版，供启动时置 state.writable 用）。
 * @returns {boolean}
 */
function canWrite(dir) {
  try {
    assertWritable(dir);
    return true;
  } catch (e) {
    return false;
  }
}

module.exports = {
  FILES,
  PROBE_NAMES,
  INDEX_FILE,
  ACCOUNTS_DIR,
  rootFileNames,
  accountFileNames,
  accountIds,
  checkAccountDir,
  inspectDataRoot,
  listFiles,
  accountDir,
  checkDataRoot,
  assertWritable,
  canWrite
};
