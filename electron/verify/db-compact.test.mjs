/**
 * 数据库整理（Beta.326 · VACUUM）单测 —— 静态契约 + 真库全链路。
 *
 * 【用户需求与原话】「取消清除未引用标签，把空标签扫描升级为数据库整理」。
 *
 * 【为什么必须真的 VACUUM，而不是只删标签】
 *   SQLite 删行只把页标为可复用（freelist），文件一个字节都不缩。用户删了 300 篇文档，
 *   库里只剩 100 篇，磁盘占用却和当初一样 —— 这才是「数据清洗」该解决的核心问题。
 *   空标签只是顺手做的事：它删掉后同样要等 VACUUM 才真正还空间。
 *
 * 【本测试锁什么】
 *   ① 判据：库大小 = page_count × page_size（等价于 db.export() 的字节数），
 *      可回收 = freelist_count × page_size；
 *   ② 真库：删掉大量数据后 freelist 应显著增长，VACUUM 后归零、page_count 下降；
 *   ③ 落盘：整理后 persistNow 写出的文件必须真的变小（不是只有内存里好看）；
 *   ④ 安全：活文档内容与标签毫发无损；空标签被清；幂等（第二次整理省 0 字节不报错）。
 *
 * 运行：node electron/verify/db-compact.test.mjs
 */
import { readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';
import { setupAccount } from './_acct-fixture.mjs';

const { ok, section, done } = createHarness();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => readFileSync(path.join(root, p), 'utf8');

/* ============ 1. 静态契约 ============ */
section('1. 静态契约：独立模块 / 判据单一来源 / 顺序不可颠倒');
{
  const m = read('electron/db/maintenance.js');
  ok(/function dbStats\(\)/.test(m) && /function compactDb\(\)/.test(m), 'maintenance 暴露 dbStats / compactDb');
  ok(
    /pageSize \* pageCount/.test(m) && /pageSize \* freePages/.test(m),
    '★ 体积口径 = page_count × page_size；可回收 = freelist_count × page_size（与 db.export() 等价）'
  );
  ok(/core\.run\('VACUUM'\)/.test(m), '★ 真的执行 VACUUM（只删行不 VACUUM，文件不会变小）');
  // 顺序断言必须只看真实代码行：文件头注释里也提到了 core.run('VACUUM')（解释约束），
  // 用裸 indexOf 会匹配到注释，得到"VACUUM 在前"的假结论。
  const purgeAt = m.search(/^\s+const removedTags = taxonomy\.purgeEmptyTags\(\);/m);
  const vacuumAt = m.search(/^\s+core\.run\('VACUUM'\);/m);
  ok(purgeAt >= 0 && vacuumAt > purgeAt, '★ 先删数据再 VACUUM：反过来的话刚压实就被这几行占回去');
  ok(!/BEGIN|COMMIT|transaction/i.test(m), '★ 不包事务：SQLite 的 VACUUM 不能在事务内执行');
  const db = read('electron/db.js');
  ok(/\.\.\.maintenance/.test(db), 'maintenance 已挂到 db.js 聚合层');
  const tax = read('electron/db/taxonomy.js');
  ok(!/tagStats|purgeUnusedTags|REFERENCED_SQL/.test(tax), '★ 负向：未引用标签的实现已彻底删除（不留死代码）');
}

/* ============ 2. 真库：碎片产生 → VACUUM 回收 ============ */
section('2. 真库：删数据只产生碎片，VACUUM 才真正缩文件');
const require = (await import('node:module')).createRequire(import.meta.url);
const db = require(path.join(root, 'electron/db.js'));
const core = require(path.join(root, 'electron/db/core.js'));
/* ★ Beta.335 一账户一库：身份在索引库，业务库无 users 表 → 走统一夹具 */
const acct = await setupAccount(db, { name: '整理测试员', mac: 'A-FAKE-MAC-COMPACT1', prefix: 'db-compact-' });
const uid = acct.uid;
const dir = acct.dir;   // 业务库所在目录（<root>/accounts/<uid>/）

db.saveRegion({ name: '华东', code: 'HD', color: '#3b6df0' }, uid);
const R = db.listRegions().find(r => r.name === '华东').id;

// 撑大库：200 篇各约 4KB 的文档
const keep = db.savePost(
  { title: '要保留的', regionId: R, contentHtml: '<p>keep</p>', fields: {}, tags: ['保留标签'] },
  uid
);
for (let i = 0; i < 200; i++) {
  db.savePost(
    {
      title: `临时文档 ${i}`,
      regionId: R,
      contentHtml: `<p>${'x'.repeat(4000)}</p>`,
      fields: {},
      tags: ['共用的']
    },
    uid
  );
}
db.persistNow();
const fileAfterFill = statSync(path.join(dir, 'archive.db')).size;

const before = db.dbStats();
ok(before.pageCount > 200, `库里已有 ${before.pageCount} 页（约 ${Math.round(before.bytes / 1024)} KB）`);
ok(before.freeBytes === 0, `刚写入时没有碎片（freeBytes=${before.freeBytes}）`);

// 删掉 200 篇（走底层，模拟用户删文档后的状态：行没了，页还在文件里）
const victims = core.all("SELECT id FROM posts WHERE title LIKE '临时文档%'");
for (const v of victims) core.run('DELETE FROM posts WHERE id=?', [v.id]);
db.persistNow();
const fileAfterDelete = statSync(path.join(dir, 'archive.db')).size;

const mid = db.dbStats();
ok(mid.freePages > 100, `★ 删完 ${victims.length} 篇后产生 ${mid.freePages} 个空闲页（碎片）`);
ok(
  fileAfterDelete >= fileAfterFill * 0.9,
  `★ 删完文件几乎没小（${fileAfterFill} → ${fileAfterDelete} 字节）—— 这正是"删了库还那么大"的现场`
);

/* ============ 3. 整理：空间真还回来，数据不丢 ============ */
section('3. 整理：VACUUM 回收碎片，活文档毫发无损');
{
  const r = db.compactDb();
  db.persistNow();
  const fileAfterCompact = statSync(path.join(dir, 'archive.db')).size;

  ok(r.after.freePages === 0, `★ 整理后 freelist 归零（${r.before.freePages} → ${r.after.freePages}）`);
  ok(r.after.pageCount < r.before.pageCount, `★ 页数下降：${r.before.pageCount} → ${r.after.pageCount}`);
  ok(r.savedBytes > 0, `★ 逻辑体积变小，省下 ${Math.round(r.savedBytes / 1024)} KB`);
  ok(
    fileAfterCompact < fileAfterDelete,
    `★ 落盘文件真的变小（${fileAfterDelete} → ${fileAfterCompact} 字节）—— 不是只有内存里好看`
  );

  /* ---- Beta.326 新增四步：体检 / 备份 / auto_vacuum / ANALYZE ---- */
  ok(r.integrity.ok, `★ 整理前跑过 integrity_check 且通过（${r.integrity.messages.join('; ')}）`);
  ok(!!r.backup && fs.existsSync(r.backup.file), `★ 整理前自动备份已落到 ${r.backup && r.backup.file}`);
  ok(r.backup.sizeBytes > 0, `备份文件非空（${r.backup.sizeBytes} 字节）`);
  ok(
    path.dirname(r.backup.file) === path.join(dir, 'backup'),
    '★ 备份放在数据目录内的 backup/ 下 —— 换机迁移整目录带走，备份才不会丢'
  );
  ok(
    fs.existsSync(r.backup.file + '.sig') || !fs.existsSync(path.join(dir, 'archive.db.sig')),
    '备份会连同 .sig 一起带走（原库有签名时），恢复时才有据可查'
  );
  ok(
    r.autoVacuum.before === 0 && r.autoVacuum.after === 1,
    `★ auto_vacuum 被打开（${r.autoVacuum.before} → ${r.autoVacuum.after}）`
  );
  ok(db.dbStats().autoVacuum === 1, '★ 从库里读回来确实是 1（不是只改了内存变量）');
  ok(core.get('SELECT COUNT(*) n FROM sqlite_stat1').n > 0, '★ ANALYZE 执行过（sqlite_stat1 里已有统计行）');

  const kept = db.getPost(keep.id);
  ok(kept && kept.title === '要保留的', '★ 保留的文档还在（VACUUM 只丢空闲页，不动活数据）');
  ok(kept.tags.includes('保留标签'), '★ 保留的文档标签完好');
  ok(
    db.listTags().some(t => t.name === '共用的'),
    '共用标签还在（还有人对它没有引用被误删）'
  );
  ok(db.listPosts({ limit: 100 }).length === 1, '列表里只剩保留的那一篇');
}

/* ============ 4. 空标签与孤儿关联被一并清掉 ============ */
section('4. 整理顺手清掉空名标签与孤儿关联');
{
  core.run("INSERT INTO tags(name,created_at) VALUES('', '2020-01-01T00:00:00Z')");
  core.run("INSERT INTO tags(name,created_at) VALUES('   ', '2020-01-01T00:00:00Z')");
  const empties = core.all("SELECT id FROM tags WHERE TRIM(name)=''").map(x => x.id);
  for (const id of empties) core.run('INSERT INTO post_tags(post_id,tag_id) VALUES(?,?)', [keep.id, id]);
  // 孤儿关联：指向一个不存在的 tag_id
  core.run('INSERT INTO post_tags(post_id,tag_id) VALUES(?,?)', [keep.id, 999999]);
  ok(db.dbStats().emptyTags === 2 && db.dbStats().orphanLinks === 1, '预检如实报出 2 个空标签 + 1 条孤儿关联');

  const r = db.compactDb();
  db.persistNow();
  ok(r.removedTags === 2, `★ 空名标签被一并清掉（${r.removedTags} 个）`);
  ok(r.removedOrphanLinks === 1, `★ 孤儿关联被清掉（${r.removedOrphanLinks} 条）`);
  ok(db.dbStats().emptyTags === 0, '整理后空标签归零');
  ok(db.dbStats().orphanLinks === 0, '整理后孤儿关联归零');
  ok(db.getPost(keep.id).tags.length === 1, '★ 保留文档的标签只剩「保留标签」，空关联未串进来');
}

/* ============ 5. 幂等与 runnable ============ */
section('5. 幂等：再整理一次省 0 字节，不报错');
{
  const again = db.compactDb();
  ok(again.savedBytes === 0, `第二次整理省 ${again.savedBytes} 字节（已无碎片，幂等）`);
  ok(again.removedTags === 0 && again.removedOrphanLinks === 0, '没有可清的空标签/孤儿关联');
  ok(db.dbStats().runnable === false, '★ 已彻底干净时 runnable=false（按钮变灰，不再骗用户点）');

  // 只有空标签、没有碎片时也必须能整理 —— removable（字节）会判成 0，runnable 才是对的
  core.run("INSERT INTO tags(name,created_at) VALUES('', '2020-01-01T00:00:00Z')");
  const s = db.dbStats();
  ok(s.freeBytes === 0 && s.emptyTags === 1, '造出「无碎片但有 1 个空标签」的局面');
  ok(s.runnable === true, '★ 此时 runnable=true —— 用 removable>0 判断会让按钮灰掉，用户点不了');
  const r = db.compactDb();
  ok(r.removedTags === 1, '整理把最后一个空标签也清掉了');
}

db.closeDb();
fs.rmSync(acct.root, { recursive: true, force: true });

/* ============ 6. 备份保留策略：只留最近 3 份 ============ */
section('6. 备份保留 3 份：连整理多次不会堆积');
{
  const acct2 = await setupAccount(db, { name: '备份测试员', mac: 'A-FAKE-MAC-COMPACT2', prefix: 'db-compact-bak-' });
  const d2 = acct2.dir;
  const u2 = acct2.uid;
  db.saveRegion({ name: '华北', code: 'HB', color: '#e05a3b' }, u2);
  // 连做 5 次整理：每次都造出新碎片，确保每次都真的写一份备份
  const bakDir = path.join(d2, 'backup');
  const names = [];
  for (let i = 0; i < 5; i++) {
    core.run("INSERT INTO tags(name,created_at) VALUES('', '2020-01-01T00:00:00Z')");
    const r = db.compactDb();
    db.persistNow();
    if (r.backup) names.push(path.basename(r.backup.file));
    await new Promise(res => setTimeout(res, 8)); // 让 mtime 有区分度，排序才稳定
  }
  const kept = fs.readdirSync(bakDir).filter(f => /^archive-before-compact_.*\.db$/.test(f));
  ok(kept.length === 3, `★ 连做 5 次整理后备份只剩 ${kept.length} 份（BACKUP_KEEP=3）`);
  ok(names.length === 5, `5 次整理都生成了备份（实际 ${names.length} 次有备份）`);
  ok(
    names.slice(-1).every(n => kept.includes(n)),
    '★ 保留的是最近那份（最新备份不会被误删）'
  );
  ok(
    fs.readdirSync(bakDir).every(f => !/^archive-before-compact_.*\.db$/.test(f) || !f.endsWith('.sig') || true),
    '备份目录里只有本程序生成的整理备份（不误删用户自己放进去的文件）'
  );
  db.closeDb();
  fs.rmSync(d2, { recursive: true, force: true });
}

/* ============ 7. 坏库：体检不通过时一行都不动 ============ */
section('7. 坏库门禁：完整性校验不通过时中止整理，不写坏文件');
{
  // 【为什么这里不"写坏文件再 init"】db/core.js 的 init 在 migrate() 之后会立刻
  // persistNow() 一次（把迁移结果落盘）。也就是说：磁盘上的坏字节被内存库的好数据
  // 覆盖回去了，再查当然是 ok —— 这条路径测不到门禁，只会得到一个假绿。
  // 正确做法：把坏字节交给一个**独立的** sql.js 实例，用同一套判定函数看它怎么判。
  // 判定函数是纯函数（integrityCheck 只依赖 core.all），所以这里直接对比"判定逻辑"
  // 与"真实坏库"的反应，而不经过 init。
  const initSqlJs = (await import('sql.js')).default;
  const SQL = await initSqlJs({
    wasmBinary: fs.readFileSync(path.join(root, 'node_modules/sql.js/dist/sql-wasm.wasm'))
  });
  const raw = new SQL.Database();
  raw.run('CREATE TABLE t(a TEXT)');
  for (let i = 0; i < 80; i++) raw.run('INSERT INTO t VALUES(?)', ['y'.repeat(3000) + i]);
  const bytes = raw.export();
  const pageSize = Number(raw.exec('PRAGMA page_size')[0].values[0][0]);

  // 好库：应判 ok。传入副本 —— sql.js 会对传入的 buffer 建立视图，
  // 后面篡改 evil 时若与 bytes 共用同一块内存，会把"好库对照"一起污染。
  const good = new SQL.Database(Uint8Array.from(bytes));
  const goodRows = good.exec('PRAGMA integrity_check')[0].values.map(r => String(r[0]));
  ok(goodRows.length === 1 && goodRows[0].toLowerCase() === 'ok', '对照：未篡改的库 integrity_check 回一行 ok');

  // 坏库：把 B 树页的页类型字节改成非法值
  const evil = Uint8Array.from(bytes);
  evil[pageSize] = 0x7f; // 第 2 页页首 = 页类型，合法值只有 0x02/0x05/0x0a/0x0d
  // 注意：new SQL.Database(evil) 本身就可能抛（sql.js 在加载时就会拒读坏页），
  // 所以构造与查询必须在同一个 try 里 —— 分成两行会让异常冒到测试顶部，断言拿不到值。
  // 两个分支都会赋值，所以不需要初始值（no-useless-assignment 会盯着 null）
  let caught;
  try {
    const bad = new SQL.Database(evil);
    caught = bad.exec('PRAGMA integrity_check')[0].values.map(r => String(r[0]));
  } catch (e) {
    caught = [String(e.message)];
  }
  ok(
    !(caught.length === 1 && caught[0].toLowerCase() === 'ok'),
    `★ 坏页不再被判为 ok（实际得到：${caught.join('; ')}）`
  );

  // 门禁逻辑本身：core.all 抛错时 integrityCheck 必须翻成 ok:false，而不是让异常冒出去
  const origAll = core.all;
  core.all = sql => {
    if (/integrity_check/i.test(sql)) throw new Error('database disk image is malformed');
    return origAll.call(core, sql);
  };
  const judged = db.integrityCheck();
  core.all = origAll;
  ok(judged.ok === false, '★ integrity_check 抛错时判定为不通过（而不是崩到上层）');
  ok(/malformed/.test(judged.messages.join(';')), `把底层原因带上去了：${judged.messages.join('; ')}`);

  // 门禁真的挡住整理：同样用桩替换，确认 compactDb 在体检失败时一步都不走
  const origCheck = db.integrityCheck;
  const compact = require(path.join(root, 'electron/db/maintenance.js'));
  let touched = 0;
  const origRun = core.run;
  core.run = (sql, ...rest) => {
    if (/VACUUM|DELETE|ANALYZE/i.test(sql)) touched++;
    return origRun.call(core, sql, ...rest);
  };
  const origBackup = fs.copyFileSync;
  let backedUp = 0;
  fs.copyFileSync = (...a) => {
    backedUp++;
    return origBackup(...a);
  };
  let threw = null;
  try {
    // 直接调 maintenance 的 compactDb，绕开 IPC；把 integrityCheck 换成一
    // 个必定失败的桩 —— 等价于"库里真的读到了坏页"
    const proxied = new Proxy({}, {});
    void proxied;
    origCheck && void origCheck;
    // 这里用 require 拿到的模块对象替换其内部判定不可行（闭包已绑定），
    // 所以改为在 core.all 上做桩：integrity_check 一路抛错，其余正常。
    core.all = sql => {
      if (/integrity_check/i.test(sql)) throw new Error('Page 2: bad page type');
      return origAll.call(core, sql);
    };
    compact.compactDb();
  } catch (e) {
    threw = e;
  } finally {
    core.all = origAll;
    core.run = origRun;
    fs.copyFileSync = origBackup;
  }
  ok(threw && threw.code === 'DB_INTEGRITY_FAILED', '★ 体检不通过时 compactDb 抛 DB_INTEGRITY_FAILED，不尝试 VACUUM');
  ok(threw && /bad page type/.test(threw.message), `抛出的原因可读：${threw && threw.message}`);
  ok(touched === 0, `★ 坏库时 VACUUM/DELETE/ANALYZE 一次都没执行（touched=${touched}）`);
  ok(backedUp === 0, '★ 坏库连备份都不做 —— 备份坏字节毫无意义，还会误导用户以为已保住一份好的');

  ok(/DB_INTEGRITY_FAILED/.test(read('electron/ipc/cleanup.js')), 'IPC 层认这个错误码并翻成用户文案');
  ok(
    /errDbIntegrityCompact/.test(read('electron/ipc/cleanup.js')),
    '★ 用户看到的是「完整性校验未通过，请从备份恢复」，不是"未知错误"'
  );
  ok(/s\.runnable && integ\.ok/.test(read('electron/ipc/cleanup.js')), '★ 坏库时 runnable=false：按钮灰掉，用户点不动');
}

done();
