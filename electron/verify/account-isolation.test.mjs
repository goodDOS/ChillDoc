/**
 * 账户隔离契约测试（Beta.335）—— 纯 Node，不依赖 Electron。
 *
 * ★ 这个测试要守的是什么 ★
 *   一账户一库之后，「隔离」不再靠查询加 WHERE，而靠**物理上打不开对方的库**。
 *   于是隔离一旦破，症状不再是「筛选漏了一条」，而是「A 看到 B 的文档」这种
 *   最不能接受的事。本测试把几条最容易回退的路径逐条钉死：
 *
 *   ① 加密账户的 DEK 在打开库后不得被清零（清零 = 用全零密钥落盘 = 数据永久损坏）
 *   ② 两个账户的库目录必须物理分开，库文件互不可见
 *   ③ 局域网共享副本库必须落在当前账户目录里，不得共用
 *   ④ 访客/拷贝日志必须落在当前账户目录里
 *   ⑤ 审计与写路径的身份必须来自进程内账户上下文，不得读已废弃的会话键
 *   ⑥ 登出必须停掉按账户起的服务（LAN / MCP / 副本库）
 *
 * 运行：node electron/verify/account-isolation.test.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
const require = createRequire(import.meta.url);

const db = require(path.join(ROOT, 'electron/db.js'));
const core = require(path.join(ROOT, 'electron/db/core.js'));
const accounts = require(path.join(ROOT, 'electron/db/accounts.js'));
const share = require(path.join(ROOT, 'electron/db/share.js'));
const cryptoSvc = require(path.join(ROOT, 'electron/services/crypto.js'));
const packSign = require(path.join(ROOT, 'electron/services/pack-sign.js'));

/* 配好签名密钥：否则每次落盘都会打「pack-sign key not configured」噪音日志，
   掩盖真正的断言失败。测试环境用一次性密钥对，不落盘。 */
packSign.configure({ privateKeyPem: packSign.generateKeyPair().privateKeyPem });

/**
 * 剥掉 JS 注释，只留可执行代码。
 *
 * ★ 为什么静态契约断言必须用它 ★
 *   本项目的源码里大量用注释记录「改造前是什么样、为什么不能那样」，
 *   于是注释里经常**原样引用被禁用的写法**（例如 `LEFT JOIN users u ON ...`）。
 *   断言若直接对原文做关键词匹配，就会去拦「注释里提到了它」而不是「代码里还在用它」，
 *   造成恒红（假失败），久了就没人信这个断言。
 *   判定标准应是：**可执行代码里还有没有**。
 *
 * ★ 注意：字符串字面量**必须保留** ★
 *   本项目的 SQL 全写在模板字符串里，若把字符串也抹掉，
 *   「代码里还有没有 JOIN users」就永远查不出来 —— 断言会变成永远绿。
 *   抹注释、留字符串，才是这条断言该有的方向。
 */
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, ' ') // 块注释
    .replace(/(^|[^:])\/\/.*$/gm, '$1 '); // 行注释（避开 http:// 之类）
}

/** 关掉一切模块级单例，让下一个用例从干净世界开始 */
function resetAll() {
  try {
    db.closeDb();
  } catch (e) {
    /* 无库 */
  }
  try {
    db.accounts.closeIndex();
  } catch (e) {
    /* 无索引库 */
  }
  try {
    share.closeShare();
  } catch (e) {
    /* 无副本库 */
  }
}

/* ============================================================
 * ① 加密账户的 DEK 不得在开库后被清零
 * ============================================================ */
section('1. 加密账户的 DEK 生命周期（数据损坏级防线）');

{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-iso-key-'));
  resetAll();

  const idxKey = crypto.randomBytes(32);
  await db.accounts.openIndex(root, idxKey);

  /* 建一个**加密**账户：DEK 随机生成，由登录口令派生的 KEK 包裹 */
  const dek = crypto.randomBytes(32);
  const kekSalt = cryptoSvc.randomSalt();
  const acc = db.accounts.createAccount({
    name: '加密账户',
    mac: 'A-FAKE-MAC-ENC01',
    password: 'pw123456',
    secQa: [
      { q: 'q1', a: 'a1' },
      { q: 'q2', a: 'a2' },
      { q: 'q3', a: 'a3' }
    ],
    encrypted: 1,
    dek,
    kekSalt
  });

  const row = db.accounts.getAccount(acc.id);
  const unwrapped = db.accounts.unwrapAccountDek(row, 'pw123456');
  ok(Buffer.isBuffer(unwrapped), '①-a 登录口令能解开 DEK');
  ok(
    Buffer.from(unwrapped).equals(dek) && !unwrapped.equals(Buffer.alloc(32)),
    '①-b 解出的 DEK 与原始一致且非全零'
  );

  /* ★ 复现 Beta.335 的致命别名 bug ★
     keystore.openAccount 的写法是：
         const key = unwrapAccountDek(...);
         await db.init(dir, { key });
         if (key) key.fill(0);        // ← 想清的是「临时变量」
     若 core.init 直接持有 opts.key 的引用，这次 fill(0) 会把
     core.cryptoOpts.key 一并清零 → 之后每次落盘都用全零密钥加密。 */
  const dir = path.join(root, 'accounts', acc.id);
  fs.mkdirSync(dir, { recursive: true });
  await db.init(dir, { key: unwrapped });
  unwrapped.fill(0); // 模拟 keystore.openAccount 的清零动作

  const opts = core.isEncryptedMode() ? null : null;
  ok(core.isEncryptedMode(), '①-c 库处于加密模式');

  /* 落盘一次（会走 cryptoOpts.key 加密） */
  db.persistNow();
  const dbFile = path.join(dir, 'archive.db');
  ok(fs.existsSync(dbFile), '①-d 加密库已落盘');
  const raw = fs.readFileSync(dbFile);
  ok(cryptoSvc.isEncrypted(raw), '①-e 落盘内容确实是密文');

  /* ★ 关键断言：用**原始 DEK** 必须能解开 ★
     若 cryptoOpts.key 被清零，这一步会抛「解密失败」——
     意味着用户下次用自己的密码登录时也解不开，整个账户永久损坏。 */
  let decryptOk = true;
  let decryptErr = '';
  try {
    const { plain } = cryptoSvc.decryptBuffer(raw, dek);
    plain.fill(0);
  } catch (e) {
    decryptOk = false;
    decryptErr = e.message;
  }
  ok(
    decryptOk,
    '①-f ★ 落盘后仍能用原 DEK 解密（清零动作没有波及 core 持有的密钥）' +
      (decryptOk ? '' : ' → ' + decryptErr)
  );

  /* 反向断言：全零密钥解不开（证明 ①-f 不是「碰巧」通过） */
  let zeroOk = true;
  try {
    cryptoSvc.decryptBuffer(raw, Buffer.alloc(32));
  } catch (e) {
    zeroOk = false;
  }
  ok(!zeroOk, '①-g 反向验证：全零密钥确实解不开（说明 ①-f 是真通过，不是恒真）');

  db.closeDb();
  fs.rmSync(root, { recursive: true, force: true });
}

/* ============================================================
 * ② 两个账户的库目录必须物理分开
 * ============================================================ */
section('2. 账户库目录的物理隔离');

{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-iso-dir-'));
  resetAll();
  await db.accounts.openIndex(root, crypto.randomBytes(32));

  const mk = async (name, mac) => {
    const a = db.accounts.createAccount({
      name,
      mac,
      password: 'pw123456',
      secQa: [
        { q: 'q1', a: 'a1' },
        { q: 'q2', a: 'a2' },
        { q: 'q3', a: 'a3' }
      ],
      encrypted: 0
    });
    const d = path.join(root, 'accounts', a.id);
    fs.mkdirSync(d, { recursive: true });
    return { a, d };
  };

  const A = await mk('账户甲', 'A-FAKE-MAC-A001');
  const B = await mk('账户乙', 'A-FAKE-MAC-B002');
  ok(A.d !== B.d, '②-a 两个账户的库目录不同');
  ok(A.a.id !== B.a.id, '②-b 两个账户 id 不同');

  /* 甲的库里写一条文档，切到乙后必须查不到 */
  await db.init(A.d);
  db.setAccountContext({ id: A.a.id, name: A.a.name, mac: A.a.mac });
  db.saveRegion({ name: '测试分区', code: 'TS', color: '#3b6df0' }, A.a.id);
  const regionId = db.listRegions()[0].id;
  db.savePost(
    { title: '甲的机密文档', regionId, categoryId: null, contentHtml: '<p>x</p>', status: 'published' },
    A.a.id
  );
  ok(core.all('SELECT COUNT(*) n FROM posts')[0].n === 1, '②-c 甲的库里有一条文档');

  db.closeDb();
  await db.init(B.d);
  db.setAccountContext({ id: B.a.id, name: B.a.name, mac: B.a.mac });
  ok(core.all('SELECT COUNT(*) n FROM posts')[0].n === 0, '②-d ★ 乙的库里查不到甲的文档');
  ok(
    core.all("SELECT COUNT(*) n FROM posts WHERE title='甲的机密文档'")[0].n === 0,
    '②-e 按标题精确查也查不到'
  );

  /* 乙库里不得出现甲的用户身份 */
  ok(
    core.all("SELECT name FROM sqlite_master WHERE type='table' AND name='users'").length === 0,
    '②-f 业务库里没有 users 表（身份只在索引库）'
  );

  db.closeDb();
  fs.rmSync(root, { recursive: true, force: true });
}

/* ============================================================
 * ③ 局域网共享副本库必须按账户分目录
 * ============================================================ */
section('3. 局域网共享副本库按账户隔离');

{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-iso-share-'));
  resetAll();
  await db.accounts.openIndex(root, crypto.randomBytes(32));

  const mk = async (name, mac) => {
    const a = db.accounts.createAccount({
      name,
      mac,
      password: 'pw123456',
      secQa: [
        { q: 'q1', a: 'a1' },
        { q: 'q2', a: 'a2' },
        { q: 'q3', a: 'a3' }
      ],
      encrypted: 0
    });
    const d = path.join(root, 'accounts', a.id);
    fs.mkdirSync(d, { recursive: true });
    return { a, d };
  };

  const A = await mk('共享甲', 'A-FAKE-MAC-SA01');
  const B = await mk('共享乙', 'A-FAKE-MAC-SB02');

  /* 甲开副本库 */
  await db.init(A.d);
  db.setAccountContext({ id: A.a.id, name: A.a.name, mac: A.a.mac });
  await share.initShare(A.d);
  /* ★ 副本库路径必须落在甲的目录里 ★
     注意：initShare() 只在内存建表，share.db 要到 persistShare() 才落盘，
     所以「文件是否存在」不能用来判归属，「路径属于谁」才是隔离契约的核心。 */
  ok(
    share.shareDbPath() === path.join(A.d, 'share.db'),
    '③-a 甲的副本库路径落在甲的目录里（' + share.shareDbPath() + '）'
  );
  share.persistShare();
  ok(
    fs.existsSync(path.join(A.d, 'share.db')),
    '③-a2 甲的副本库落盘后确实在甲的目录里'
  );
  ok(
    !fs.existsSync(path.join(root, 'share.db')),
    '③-b ★ 副本库没有落在数据根目录（落根目录 = A/B 共用）'
  );

  /* 切到乙：副本库必须重开到乙的目录，不能继续用甲的 */
  db.closeDb();
  await db.init(B.d);
  db.setAccountContext({ id: B.a.id, name: B.a.name, mac: B.a.mac });
  await share.initShare(B.d);
  ok(
    share.shareDbPath() === path.join(B.d, 'share.db'),
    '③-c 乙的副本库路径落在乙的目录里（' + share.shareDbPath() + '）'
  );
  ok(
    share.shareDbPath() !== path.join(A.d, 'share.db'),
    '③-c2 ★ 切账户后副本库路径不再指向甲的目录'
  );
  /* 甲目录里的旧副本库仍在磁盘上（不删用户数据），但当前进程不再持有它 */
  ok(
    fs.existsSync(path.join(A.d, 'share.db')),
    '③-d （甲目录里的旧副本库仍在磁盘上，但当前进程不再持有它）'
  );

  /* 副本库不得含账户身份表：直接查落盘的 share.db 里有没有 users 表 */
  ok(Array.isArray(share.listRegions()), '③-e 副本库 API 可用');
  const shareBytes = fs.readFileSync(path.join(A.d, 'share.db')).toString('utf8');
  ok(
    !/CREATE TABLE\s+["']?users/i.test(shareBytes),
    '③-f ★ 副本库磁盘文件里没有 users 表（访客拿不到账号体系）'
  );
  ok(
    !/password_hash|sec_qa|mac_addr/i.test(shareBytes),
    '③-g ★ 副本库里没有任何口令/密保/MAC 字段'
  );

  db.closeDb();
  share.closeShare();
  fs.rmSync(root, { recursive: true, force: true });
}

/* ============================================================
 * ④⑤ 静态契约：审计主体来源、访客日志目录、登出停服
 * ============================================================ */
section('4. 静态契约（防止后人把隔离改回去）');

{
  const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

  const lanShareSrc = read('electron/services/lan-share.js');
  ok(
    !/db\.getSetting\('session\.user_id'\)/.test(lanShareSrc),
    '④-a lan-share.js 不再读已废弃的 session.user_id'
  );
  ok(
    /db\.currentAccount\(\)/.test(lanShareSrc),
    '④-b lan-share.js 的审计主体取自进程内账户上下文'
  );
  ok(
    /lan-visitors\.json/.test(lanShareSrc) && /lan-copies\.json/.test(lanShareSrc),
    '④-c 访客/拷贝日志文件名仍在（只是改了落盘目录）'
  );
  ok(
    !/keystore\.readDataDir\(\),\s*'lan-visitors\.json'/.test(lanShareSrc),
    '④-d ★ 访客日志不再落在数据根目录（落根目录 = A 的访客记录被 B 看到）'
  );

  const mcpSrc = read('electron/api/mcp.js');
  ok(
    !/getSetting\('session\.user_id'\)/.test(mcpSrc),
    '④-e api/mcp.js 不再读已废弃的会话键'
  );
  ok(/db\.currentAccount\(\)/.test(mcpSrc), '④-f api/mcp.js 用账户上下文判登录态');

  const ipcLanSrc = read('electron/ipc/lanshare.js');
  ok(
    !/getSetting\('session\.user_id'\)/.test(ipcLanSrc),
    '④-g ipc/lanshare.js 不再读已废弃的会话键'
  );
  ok(
    /db\.currentAccountDir\(\)/.test(ipcLanSrc),
    '④-h ipc/lanshare.js 的副本库目录取自 db.currentAccountDir()'
  );
  ok(
    /stopForLogout/.test(ipcLanSrc) && /stopForLogout/.test(read('electron/ipc/api.js')),
    '④-i ★ 两个域都导出 stopForLogout（登出必须能真正停服）'
  );

  const authSrc = read('electron/ipc/auth.js');
  ok(
    /stopForLogout/.test(authSrc),
    '④-j 登出流程确实调用 stopForLogout'
  );

  const scopeSrc = read('electron/services/account-scope.js');
  ok(
    /stopAccountScopedServices/.test(scopeSrc),
    '④-k 存在统一的「停止按账户起的服务」入口'
  );
  const scopeCallers = ['electron/keystore.js'];
  for (const c of scopeCallers) {
    ok(
      read(c).includes('stopAccountScopedServices'),
      '④-l ' + c + ' 调用了统一停止口（切账户/换根/登出都会停服）'
    );
  }

  const coreSrc = read('electron/db/core.js');
  ok(
    /cryptoOpts = \{ key: Buffer\.from\(opts\.key\), salt \}/.test(coreSrc),
    '④-m ★ core 持有密钥的**拷贝**而非引用（否则调用方 fill(0) 会清掉加密密钥）'
  );

  const shareSrc = read('electron/db/share.js');
  ok(
    /if \(sdb && sdataDir === dir\) return;/.test(shareSrc),
    '④-n 副本库按目录变化重开（不重开 = 切账户后仍读上一个账户的副本）'
  );
  /* ★ 必须剥掉注释再匹配 ★
     改造说明的注释里就写着「不再 JOIN users」这句话（含 `LEFT JOIN users u ON ...`），
     直接对原文做 /LEFT JOIN users/ 匹配会**恒红** —— 这是上一版把断言写错的原因：
     它拦的不是「代码里还有 JOIN」，而是「注释里提到了 JOIN」。
     正确做法：剥掉 // 与 /* *\/ 注释，只对**可执行代码**做匹配。 */
  const shareCode = stripComments(shareSrc);
  ok(
    !/\bJOIN\s+users\b/i.test(shareCode),
    '④-o 副本库可执行代码里不再 JOIN users（该表已不存在；注释不计入）'
  );

  const searchSrc = read('src/pages/SearchPage.vue');
  ok(!/author/i.test(searchSrc), '④-p 搜索页已无「按作者筛选」入口（作者筛选恒等于全部）');
}

/* ============================================================
 * ⑥ 登出必须停掉按账户起的服务
 * ============================================================ */
section('5. 登出 / 切账户时的服务停止');

{
  const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
  const ks = read('electron/keystore.js');

  const closeBody = (ks.match(/function closeAccount\(\)\s*\{[\s\S]*?\n\}/) || [''])[0];
  ok(
    /stopAccountScopedServices/.test(closeBody),
    '⑤-a closeAccount（登出）会停掉按账户起的服务'
  );

  const openBody = (ks.match(/async function openAccount\([\s\S]*?\n\}/) || [''])[0];
  ok(
    /stopAccountScopedServices/.test(openBody),
    '⑤-b openAccount（切账户）会停掉上一个账户的服务'
  );

  const reloadBody = (ks.match(/async function reloadDataDir\([\s\S]*?\n\}/) || [''])[0];
  ok(
    /stopAccountScopedServices/.test(reloadBody),
    '⑤-c reloadDataDir（换根）会停掉按账户起的服务'
  );

  /* account-scope 必须真的停了 LAN / MCP / 副本库三样 */
  const scope = read('electron/services/account-scope.js');
  ok(/stopShare\(\)/.test(scope), '⑤-d 停止口里停 LAN 服务（stopShare）');
  ok(/api\/server/.test(scope) && /\.stop\(\)/.test(scope), '⑤-e 停止口里停 MCP 服务');
  ok(/db\/share/.test(scope) && /closeShare\(\)/.test(scope), '⑤-f 停止口里关副本库');
}

done();
