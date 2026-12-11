'use strict';
/**
 * 数据目录迁移：新建文件夹名必须是「ChillDoc」。
 *
 * 【为什么必须功能验证，不能只做静态断言】
 * 本次事故的本质是「静态看代码像对的，跑起来目录名却是错的」——
 * 静态断言只能证明源码里没有 'ChillDoc' 字面量，证明不了**真实迁移后盘上的目录名**。
 * 故这里起真实模块、走真实 storage:choose 处理器（对话框用替身返回临时目录），
 * 然后**看盘上实际生成了什么文件夹**。
 *
 * 运行：node electron/verify/storage-dirname.e2e.cjs [ROOT]
 */
const path = require('path');
const fs = require('fs');
const os = require('os');
const Module = require('module');

const ROOT = process.argv[2] || path.join(__dirname, '..', '..');

let pass = 0,
  fail = 0;
const ok = (c, m) => {
  if (c) {
    pass++;
    console.log('  ✓ ' + m);
  } else {
    fail++;
    console.log('  ✗ ' + m);
  }
};

const CFG = fs.mkdtempSync(path.join(os.tmpdir(), 'dirname-cfg-'));
const PICK = fs.mkdtempSync(path.join(os.tmpdir(), 'dirname-pick-'));

// Electron 替身。ipcMain.handle 把真实 handler 收进 global.__IPC__，
// 这样我们跑的是**生产代码本身**，而不是复制一份逻辑来测。
const stubPath = path.join(os.tmpdir(), '_esub-' + process.pid + '.js');
fs.writeFileSync(
  stubPath,
  `
const path = require('path')
const CFG = ${JSON.stringify(CFG)}
const PICK = ${JSON.stringify(PICK)}
global.__IPC__ = {}
module.exports = {
  app: {
    getPath: (k) => path.join(CFG, k),
    getName: () => 'ChillDoc',
    getVersion: () => 'test',
    isPackaged: false,
    whenReady: () => Promise.resolve(),
    on: () => {}, quit: () => {}
  },
  safeStorage: { isEncryptionAvailable: () => false, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() },
  dialog: {
    showOpenDialog: async () => ({ canceled: false, filePaths: [PICK] }),
    showSaveDialog: async () => ({ canceled: true, filePath: '' })
  },
  shell: { openPath: async () => '' },
  BrowserWindow: function () {},
  ipcMain: { handle: (ch, fn) => { global.__IPC__[ch] = fn }, on: () => {} }
}
`
);

const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  if (req === 'electron') return stubPath;
  return origResolve.call(this, req, ...rest);
};

async function main() {
  console.log('\n[i] 夹具');
  console.log('  配置根:   ' + CFG);
  console.log('  拟选目录: ' + PICK);

  const { APP_DIR_NAME, APP_NAME, DATA_SUBDIR } = require(path.join(ROOT, 'electron/services/appinfo'));
  console.log('\n[1] appinfo 单一数据源');
  ok(APP_NAME === 'ChillDoc', `APP_NAME = 「${APP_NAME}」`);
  ok(APP_DIR_NAME === 'ChillDoc', `APP_DIR_NAME = 「${APP_DIR_NAME}」`);
  ok(DATA_SUBDIR === 'data', `DATA_SUBDIR = 「${DATA_SUBDIR}」`);

  const db = require(path.join(ROOT, 'electron/db'));
  const keystore = require(path.join(ROOT, 'electron/keystore'));
  /* 配好签名密钥：db.persistNow 会给库内容签名并写 archive.db.sig，
     未配置时签名会抛（被 core 捕获）→ .sig 缺失 → 迁移内容不完整的假象。 */
  const packSign = require(path.join(ROOT, 'electron/services/pack-sign.js'));
  packSign.configure({ privateKeyPem: packSign.generateKeyPair().privateKeyPem });

  /* ★ Beta.335：一账户一库之后，数据根下是 accounts.idx.db + accounts/<uid>/ ★
     迁移搬的是**数据根**（索引库 + 各账户子树），不是某个账户的库目录。
     这里用统一夹具建一个账户并开它的库，让迁移有真实内容可搬。 */
  const { setupAccount } = await import(path.join(ROOT, 'electron/verify/_acct-fixture.mjs'));
  const dataDir0 = keystore.readDataDir();
  fs.mkdirSync(dataDir0, { recursive: true });
  const acct = await setupAccount(db, {
    name: '迁移测试员',
    mac: 'A-FAKE-MAC-DIR01',
    root: dataDir0
  });
  db.seed();
  keystore.writeDataDir(dataDir0);

  console.log('\n[2] 初始数据目录');
  const before = keystore.readDataDir();
  ok(fs.existsSync(before), `数据目录已建: ${before}`);
  ok(fs.existsSync(path.join(before, 'accounts.idx.db')), '索引库 accounts.idx.db 存在（数据根的标志物）');
  const accDir0 = path.join(before, 'accounts', acct.uid);
  ok(fs.existsSync(path.join(accDir0, 'archive.db')), '账户业务库 archive.db 存在');
  // 造两个「非白名单 / 白名单」文件，验证整目录迁移
  fs.writeFileSync(path.join(accDir0, 'lan-copies.json'), JSON.stringify([{ probe: true }]));
  fs.writeFileSync(path.join(accDir0, 'share.db'), 'SHARE-DB-PLACEHOLDER');

  console.log('\n[3] 走真实 IPC 处理器执行迁移');
  const { registerStorage } = require(path.join(ROOT, 'electron/ipc/storage.js'));
  registerStorage();
  const choose = global.__IPC__['storage:choose'];
  ok(typeof choose === 'function', 'storage:choose 已注册（拿到生产实现本身）');

  // handle() 统一把结果包成 { ok, data }（见 ipc/shared.js），故此处取 .data
  const raw = await choose();
  if (raw && raw.ok === false) console.log('  [调试] storage:choose 失败: ' + String(raw.error || raw.message));
  const res = raw && raw.data;
  ok(!!(res && res.dataDir), '迁移返回 dataDir: ' + (res && res.dataDir));

  console.log('\n[4] ★ 核心断言：盘上实际生成的文件夹层级 ★');
  // 迁移目标 = <所选目录>/ChillDoc/data（两层），与默认数据目录结构一致。
  // 曾经只拼到 <所选目录>/ChillDoc，archive.db 少了 data 这一层，
  // 于是「迁移前 …\data\archive.db、迁移后 …\archive.db」两种结构并存（用户实测反馈）。
  const expect = path.join(PICK, 'ChillDoc', DATA_SUBDIR);
  ok(res.dataDir === expect, `返回路径 = 「${expect}」`);
  ok(fs.existsSync(expect), `盘上确实存在「${expect}」`);
  // 名下不得把 archive.db 直接留在「ChillDoc」层（少 data 的旧形态）
  const noDataLayer = path.join(PICK, 'ChillDoc');
  ok(
    !fs.existsSync(path.join(noDataLayer, 'archive.db')),
    `★ 「${noDataLayer}」下没有裸的 archive.db（data 层未被省略）`
  );
  ok(
    !fs.existsSync(path.join(expect, 'archive.db')),
    '★ 数据根下没有裸的 archive.db（业务库在 accounts/<uid>/ 里）'
  );
  const oldWrong = path.join(PICK, 'ChillDoc');
  ok(!fs.existsSync(oldWrong), `★ 未生成旧名目录「${oldWrong}」（Beta.208 修复的核心）`);
  ok(path.basename(expect) === DATA_SUBDIR, `末级目录 === DATA_SUBDIR（${DATA_SUBDIR}）`);
  ok(path.basename(path.dirname(expect)) === APP_DIR_NAME, `上一级 === APP_DIR_NAME（${APP_DIR_NAME}）`);
  ok(APP_DIR_NAME.includes(' '), '目录名含空格（与 app.setName 的产品名逐字一致）');
  // 与「默认数据目录」结构同源：都是 <某目录>/data/archive.db
  ok(DATA_SUBDIR === 'data', `DATA_SUBDIR 常量 = data（与 keystore 兜底同源）`);

  console.log('\n[5] 迁移内容完整性');
  const expAccDir = path.join(expect, 'accounts', acct.uid);
  ok(fs.existsSync(path.join(expect, 'accounts.idx.db')), '索引库 accounts.idx.db 已迁移（账号体系跟着走）');
  ok(fs.existsSync(path.join(expAccDir, 'archive.db')), '账户业务库 archive.db 已迁移');
  ok(fs.existsSync(path.join(expAccDir, 'archive.db.sig')), 'archive.db.sig 已迁移');
  ok(fs.existsSync(path.join(expAccDir, 'lan-copies.json')), '非白名单文件 lan-copies.json 一并带走（整目录迁移）');
  ok(fs.existsSync(path.join(expAccDir, 'share.db')), 'share.db 一并带走');
  /* 索引库是「搬家」而非「复制留底」：它的落盘位置必须唯一，
     否则「哪一份才是真的」变模糊（下次 persistIdx 写哪一份？）。
     业务库则保留在原目录作备份（整目录复制，不删源）。 */
  ok(!fs.existsSync(path.join(before, 'accounts.idx.db')), '原目录的索引库已搬走（不留下两份）');

  console.log('\n[6] 指针已指向新目录');
  ok(keystore.readDataDir() === expect, 'storage.json 指针 = 新目录');
  ok(
    db.dataDirPath() === expAccDir,
    `运行库已切到新根下的当前账户目录（db.dataDirPath = ${db.dataDirPath()}）`
  );

  console.log('\n[7] 重复迁移到同一目录被守卫拦下（防原地递归复制）');
  // 替身始终返回同一个 PICK，此时当前目录已是 PICK/ChillDoc，故应触发「相同」守卫。
  // handle() 捕获异常后返回 { ok:false, message }，故断言在 message 上。
  const again = await choose();
  ok(again && again.ok === false, '第二次迁移未成功（被守卫拦下）');
  /* 主进程抛的是 i18n key（common.errSameDir），不是渲染层译文「相同」——
     错误文案由渲染层 errText() 按当前语言翻译（见 ipc/shared.js 的 errKey 约定）。 */
  ok(
    /errSameDir/.test(String(again && (again.message || again.error || ''))),
    '拒绝理由为「新目录与当前目录相同」：' + (again && (again.message || again.error))
  );
  // 且没有因为「整目录复制到自身子目录」而把数据搞坏
  ok(fs.existsSync(path.join(expect, 'accounts.idx.db')), '守卫拦下后原数据安然无恙');

  console.log(`\n=========== ${pass} 通过 / ${fail} 失败 ===========`);
  try {
    fs.unlinkSync(stubPath);
  } catch (e) {}
  process.exit(fail ? 1 : 0);
}

main().catch(e => {
  console.error('崩溃:', (e && e.stack) || e);
  process.exit(2);
});
