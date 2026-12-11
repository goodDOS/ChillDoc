/**
 * 数据目录契约 + 全量备份的单测（纯 Node，不依赖 Electron）。
 *
 * 背景：share.db 曾在「迁移白名单」与「备份」两处被漏掉两次——根因是数据目录
 * 文件清单被各功能各写一遍。本测试锁死单一数据源（services/datadir.js）与
 * zip-backup.backupAll 的行为契约，防止回归。
 *
 * 运行：node electron/verify/datadir-backup.test.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const datadir = require('../services/datadir.js');
const zipBackup = require('../services/zip-backup.js');
// 备份改用「可选口令加密」：无口令时 checksums 纯哈希，不再依赖 packSign 签名
// （口令保护由 zip-backup.backupAll(dataDir, pass) 的可选参数承担）

let pass = 0;
let fail = 0;
function ok(cond, msg) {
  if (cond) {
    pass++;
    console.log('  ✓ ' + msg);
  } else {
    fail++;
    console.error('  ✗ ' + msg);
  }
}

// ---------- 1. 契约：两层文件清单（Beta.335） ----------
// ★ 为什么分成两层 ★
//   一账户一库之后「数据目录」不再是单层：
//     数据根   = accounts.idx.db + accounts.idx.db.sig（账号体系）
//     账户目录 = accounts/<uid>/ 下的 archive.db / share.db / lan-*.json / 历史文件
//   旧版单一清单 coreFileNames() 把两层的文件混在一个数组里，
//   用在「根目录兜底白名单复制」场景会漏掉 accounts/ 整棵子树 ——
//   迁移一次，所有账户的库就全丢了。故必须分层，且各自只放本层的文件。
console.log('[1] datadir.rootFileNames / accountFileNames 两层契约');
const rootNames = datadir.rootFileNames();
const acctNames = datadir.accountFileNames();
ok(rootNames.includes('accounts.idx.db'), '根层含 accounts.idx.db（账户索引库）');
ok(rootNames.includes('accounts.idx.db.sig'), '根层含 accounts.idx.db.sig');
ok(!rootNames.includes('archive.db'), '根层不含 archive.db（业务库在账户目录里）');
ok(!rootNames.includes('share.db'), '根层不含 share.db');
ok(acctNames.includes('archive.db'), '账户层含 archive.db');
ok(acctNames.includes('archive.db.sig'), '账户层含 archive.db.sig');
ok(acctNames.includes('share.db'), '账户层含 share.db（曾经被漏掉的文件）');
ok(acctNames.includes('lan-visitors.json'), '账户层含 lan-visitors.json');
ok(acctNames.includes('lan-copies.json'), '账户层含 lan-copies.json');
ok(acctNames.includes('search-history.json'), '账户层含 search-history.json（历史按账户隔离）');
ok(acctNames.includes('view-history.json'), '账户层含 view-history.json（历史按账户隔离）');
ok(
  !acctNames.includes('accounts.idx.db') && !acctNames.includes('accounts.idx.db.sig'),
  '账户层不含索引库（索引库是整机唯一的，不在某个账户里）'
);
// 两层清单不得有交集：混层正是旧实现漏 accounts/ 子树的根源
ok(!rootNames.some(n => acctNames.includes(n)), '两层清单无交集');

// ---------- 1b. 数据根体检：索引库 / 账户目录 ----------
console.log('[1b] datadir.inspectDataRoot 数据根体检');
{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-root-'));
  const accDir = path.join(root, 'accounts', 'UID0001');
  fs.mkdirSync(accDir, { recursive: true });
  fs.writeFileSync(path.join(root, 'accounts.idx.db'), 'IDX');
  fs.writeFileSync(path.join(root, 'accounts.idx.db.sig'), '{}');
  fs.writeFileSync(path.join(accDir, 'archive.db'), 'DB');
  fs.writeFileSync(path.join(accDir, 'archive.db.sig'), '{}');

  const ids = datadir.accountIds(root);
  ok(ids.length === 1 && ids[0] === 'UID0001', 'accountIds 列出账户目录');

  const insp = datadir.inspectDataRoot(root);
  ok(insp.ok === true && insp.hasIndex === true, 'inspectDataRoot 认定这是合法数据根');
  ok(insp.accounts.length === 1 && insp.accounts[0].ok === true, '账户目录体检通过（archive.db 在）');

  // 缺 archive.db 的账户目录必须被判为坏
  const badDir = path.join(root, 'accounts', 'UID0002');
  fs.mkdirSync(badDir, { recursive: true });
  const insp2 = datadir.inspectDataRoot(root);
  const bad = insp2.accounts.find(a => a.id === 'UID0002');
  ok(bad && bad.ok === false, '缺 archive.db 的账户目录被判为坏库');
  ok(bad && bad.missing.includes('archive.db'), '坏库报告缺 archive.db');

  // 账户子目录不能当数据根（boot 的「修复数据目录」与 storage 的「加载另一个数据库」共用此判定）
  ok(datadir.checkDataRoot(accDir).ok === false, '账户子目录不是数据根');
  ok(datadir.checkDataRoot(accDir).reason === 'not-root', '账户子目录的失败理由是 not-root');
  ok(datadir.checkDataRoot(root).ok === true, '数据根本身通过判定');
  ok(datadir.checkDataRoot(path.join(os.tmpdir(), 'nonexistent-root-xyz')).reason === 'empty', '空目录理由是 empty');

  fs.rmSync(root, { recursive: true, force: true });
}

// ---------- 2. listFiles 递归收集 + 跳过探针 ----------
console.log('[2] datadir.listFiles 递归收集');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-datadir-'));
fs.writeFileSync(path.join(tmp, 'archive.db'), Buffer.from('DB-BYTES'));
fs.writeFileSync(path.join(tmp, 'archive.db.sig'), '{"sha256":"x"}');
fs.writeFileSync(path.join(tmp, 'share.db'), Buffer.from('SHARE-BYTES'));
fs.writeFileSync(path.join(tmp, 'lan-visitors.json'), '[]');
fs.writeFileSync(path.join(tmp, '.write_probe'), 'ok'); // 应被跳过
fs.mkdirSync(path.join(tmp, 'sub'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'sub', 'nested.dat'), 'n');
const listed = datadir.listFiles(tmp);
ok(listed.includes('archive.db'), '列出 archive.db');
ok(listed.includes('share.db'), '列出 share.db');
ok(listed.includes('sub/nested.dat'), '递归列出子目录文件（相对路径 / 分隔）');
ok(!listed.includes('.write_probe'), '跳过 .write_probe 探针');

// ---------- 3. backupAll：打包目录下全部数据文件 ----------
console.log('[3] zip-backup.backupAll 覆盖全部数据文件');
const zipBuf = zipBackup.backupAll(tmp);
ok(Buffer.isBuffer(zipBuf) && zipBuf.length > 0, '生成非空 ZIP');
ok(zipBuf[0] === 0x50 && zipBuf[1] === 0x4b, 'ZIP 特征头 PK');

// 自校验：解包 + L1 哈希 + CRC32 全通过（无口令时纯哈希）
const v = zipBackup.verifyBackupZip(zipBuf);
ok(v.ok === true, '备份自校验通过（' + (v.reason || 'ok') + '）');
ok(v.encrypted === false, '无口令备份未加密（encrypted=false）');

// 关键：备份内必须含 share.db（回归防护）
const text = zipBuf.toString('latin1');
ok(text.includes('share.db'), '备份条目含 share.db');
ok(text.includes('archive.db'), '备份条目含 archive.db');
ok(text.includes('lan-visitors.json'), '备份条目含 lan-visitors.json');
ok(text.includes('checksums.json'), '备份含完整性摘要 checksums.json');

// ---------- 3b. 备份基准 = 数据根（Beta.335 核心契约） ----------
// ★ 为什么必须锁这一条 ★
//   备份与恢复的基准必须一致，且都必须是**数据根**：
//     · 备账户目录、恢复数据根 → 恢复出来的 archive.db 落在根层，没有主人
//       （索引库里没有这个账户，登录门列不出来，等于数据报废）；
//     · 不带索引库 → 换机后库还在、账号全没了。
//   listFiles 是递归的，所以只要基准给对，accounts/<uid>/ 整棵子树自动进包。
console.log('[3b] 备份以数据根为基准（含索引库与各账户子树）');
{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-backuproot-'));
  fs.writeFileSync(path.join(root, 'accounts.idx.db'), 'IDX-BYTES');
  fs.writeFileSync(path.join(root, 'accounts.idx.db.sig'), '{"sha256":"x"}');
  const a1 = path.join(root, 'accounts', 'UID0001');
  const a2 = path.join(root, 'accounts', 'UID0002');
  fs.mkdirSync(a1, { recursive: true });
  fs.mkdirSync(a2, { recursive: true });
  fs.writeFileSync(path.join(a1, 'archive.db'), 'DB1');
  fs.writeFileSync(path.join(a1, 'archive.db.sig'), '{"sha256":"y"}');
  fs.writeFileSync(path.join(a2, 'archive.db'), 'DB2');

  const zipBuf2 = zipBackup.backupAll(root);
  const t2 = zipBuf2.toString('latin1');
  ok(t2.includes('accounts.idx.db'), '备份含索引库（账号体系必须一起带走）');
  ok(t2.includes('accounts.idx.db.sig'), '备份含索引库签名');
  ok(t2.includes('accounts/UID0001/archive.db'), '备份含 accounts/UID0001/archive.db（账户 1 的库）');
  ok(t2.includes('accounts/UID0002/archive.db'), '备份含 accounts/UID0002/archive.db（账户 2 的库）');
  ok(t2.includes('DB1') && t2.includes('DB2'), '两个账户的库内容都在包里');

  const v2 = zipBackup.verifyBackupZip(zipBuf2);
  ok(v2.ok === true, '数据根备份自校验通过（' + (v2.reason || 'ok') + '）');

  fs.rmSync(root, { recursive: true, force: true });
}

// ---------- 4. 篡改检测：改动内容后校验失败 ----------
console.log('[4] 篡改检测');
const tampered = Buffer.from(zipBuf);
// 找到 share.db 的载荷字节并翻转一位（store 模式明文可搜）
const needle = Buffer.from('SHARE-BYTES');
const pos = tampered.indexOf(needle);
if (pos >= 0) {
  tampered[pos] = tampered[pos] ^ 0xff;
  const vt = zipBackup.verifyBackupZip(tampered);
  ok(vt.ok === false, '篡改 share.db 内容后校验失败（' + (vt.reason || '') + '）');
} else {
  ok(false, '未能在备份中定位 share.db 载荷（测试夹具问题）');
}

fs.rmSync(tmp, { recursive: true, force: true });

// ---------- 5. assertWritable / canWrite 契约 ----------
console.log('[5] datadir.assertWritable / canWrite');
ok(
  datadir.PROBE_NAMES.includes('.write_test') && datadir.PROBE_NAMES.includes('.write_probe'),
  'PROBE_NAMES 收录历史两个探针名（.write_test / .write_probe）'
);

const wtmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-writable-'));
// 可写目录：不抛错、留下零残留探针
let threw = false;
try {
  datadir.assertWritable(wtmp, '数据目录');
} catch (e) {
  threw = true;
}
ok(!threw, '可写目录 assertWritable 不抛错');
ok(fs.readdirSync(wtmp).length === 0, 'assertWritable 清理探针，无残留文件');
ok(datadir.canWrite(wtmp) === true, 'canWrite 对可写目录返回 true');

// 不存在的多级目录：assertWritable 会 mkdir -p 后成功
const deep = path.join(wtmp, 'a', 'b', 'c');
let threw2 = false;
try {
  datadir.assertWritable(deep, '数据目录');
} catch (e) {
  threw2 = true;
}
ok(!threw2 && fs.existsSync(deep), 'assertWritable 自动创建多级目录');

// 不可写目录（用一个文件充当目录，mkdir 必失败）
const asFile = path.join(wtmp, 'not-a-dir');
fs.writeFileSync(asFile, 'x');
let msg = '';
try {
  datadir.assertWritable(asFile, '目标数据目录');
} catch (e) {
  msg = e.message;
}
// Beta.271：文案改抛 i18n key（common.errDirNotWritable|{...}），label 落在参数里。
// 这里断「key 正确 + label 作为参数带上」，渲染层 errText 会把它翻成
// 「目标数据目录不可写：<dir>（<reason>）……」。
ok(
  /^common\.errDirNotWritable\|/.test(msg) && msg.includes('"label":"目标数据目录"'),
  'assertWritable 不可写时抛出带 label 的 i18n 错误：' + msg
);
ok(datadir.canWrite(asFile) === false, 'canWrite 对不可写路径返回 false');

fs.rmSync(wtmp, { recursive: true, force: true });

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
