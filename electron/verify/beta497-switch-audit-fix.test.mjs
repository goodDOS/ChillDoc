/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.497 · 新建契约：修复「切换数据库/从备份恢复」审计漏记（关库后 safeAudit 失败）。
 *
 * 【联网对齐概念】审计写入时机（audit write timing）与状态生命周期：
 *   审计必须记录「已确认的事实」且写入时数据源必须存活。切库动作会关闭旧索引库并重开新根索引库，
 *   在 reloadDataDir 之后写审计 = 数据源已切换/失效，要么写不进（db=null 抛 errDbNotReady），
 *   要么写错库（写进新账户体系）。正解是在状态失效前 capture 身份并写入仍存活的旧索引库。
 *
 * 【本轮根因】storage.js 的 storage:openDb / storage:restore 在 await keystore.reloadDataDir(dir) 之后
 *   才调 safeAudit(currentUser(), …)。reloadDataDir 内 db.closeDb()+clearAccountContext()+closeIndex()，
 *   返回后 currentUser()=null、db=null → safeAudit 吞异常只打 WARN → 两处安全审计完全没写进库。
 *
 * 【修复】两处都在 reloadDataDir 之前 capture db.currentAccount()，用 db.accounts.event(...) 写进
 *   即将关闭的旧索引库（语义：谁从旧库切走），删除关库后失效的 safeAudit(currentUser(),…)。
 *   与退出登录范式（auth.js:377 关业务库后写 ACC().event，索引库保持打开）同一出口。
 *
 * 运行：node electron/verify/beta497-switch-audit-fix.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

let pass = 0;
let fail = 0;
const ok = (c, m) => {
  if (c) { pass++; console.log('  ✓ ' + m); }
  else { fail++; console.log('  ✗ ' + m); }
};
const section = n => console.log('\n[' + n + ']');
const done = () => {
  console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
  process.exitCode = fail ? 1 : 0;
};

const storageSrc = read('electron/ipc/storage.js');

/* 取某个 handle 块内文本：从 'name' 出现处到下一个 handle( 或块尾。
 * storage:restore 是多行写法 handle(\n 'storage:restore',\n async…)，故按 quoted name 定位。 */
function handlerBlock(name) {
  const at = storageSrc.indexOf(`'${name}'`);
  if (at < 0) return '';
  const next = storageSrc.indexOf('handle(', at + 10);
  return storageSrc.slice(at, next < 0 ? storageSrc.length : next);
}

/* ============ 1. 两处 handler 不得在 reloadDataDir 之后写 safeAudit(currentUser()) ============ */
section('1. 关库后失效的审计已移除');
for (const name of ['storage:openDb', 'storage:restore']) {
  const blk = handlerBlock(name);
  ok(blk.length > 0, `${name} handler 存在`);
  const reloadAt = blk.indexOf('reloadDataDir(');
  const after = reloadAt < 0 ? '' : blk.slice(reloadAt);
  ok(!/safeAudit\s*\(\s*currentUser\s*\(\s*\)\s*,\s*'/.test(after),
    `★ ${name}：reloadDataDir 后不再有 safeAudit(currentUser(),…)`);
}

/* ============ 2. 两处都在 reloadDataDir 之前 capture 身份 + 写索引库事件 ============ */
section('2. 切库前 capture 身份并写 ACC().event');
for (const [name, action] of [['storage:openDb', '切换数据库'], ['storage:restore', '从备份恢复']]) {
  const blk = handlerBlock(name);
  const reloadAt = blk.indexOf('reloadDataDir(');
  const before = reloadAt < 0 ? '' : blk.slice(0, reloadAt);
  ok(/db\.currentAccount\(\)/.test(before),
    `★ ${name}：reloadDataDir 前 capture db.currentAccount()`);
  ok(new RegExp(`(db\\.accounts|ACC\\(\\))\\.event\\([\\s\\S]{0,200}'${action}'`).test(before),
    `★ ${name}：reloadDataDir 前写 '${action}' 索引库事件`);
}

/* ============ 3. 事件参数含身份四项（id/name/mac）与来源 detail ============ */
section('3. 审计事件参数完整');
{
  const openBlk = handlerBlock('storage:openDb');
  const restBlk = handlerBlock('storage:restore');
  ok(/\.event\(\s*acc\.id\s*,\s*acc\.name\s*,\s*acc\.mac/.test(openBlk),
    '★ 切换数据库事件带账户 id/name/mac 身份');
  ok(/\.event\(\s*acc\.id\s*,\s*acc\.name\s*,\s*acc\.mac/.test(restBlk),
    '★ 从备份恢复事件带账户 id/name/mac 身份');
  ok(/source=storage/.test(openBlk) || /source:\s*'storage'/.test(openBlk) || /to:\s*dir/.test(openBlk),
    '切换数据库事件 detail 含目标目录标识');
}

/* ============ 4. 逐段就近追溯 + 台账/注册 ============ */
section('4. 追溯、台账与注册');
{
  ok(/Beta\.497[\s\S]{0,400}切换数据库/.test(storageSrc) || /Beta\.497/.test(storageSrc),
    'storage.js 有 Beta.497 就近追溯注释');
  const ledger = read('electron/verify/attribution-ledger.mjs');
  const runTests = read('scripts/run-tests.mjs');
  ok(/497: 'hy4flash-free'/.test(ledger), 'ROUND_MODEL 登记 497 轮型号');
  ok(/const R497 = \[/.test(ledger), 'R497 段清单存在');
  ok(/\.\.\.R496,[\s\S]{0,80}\.\.\.R497/.test(ledger), 'R497 并入 LEDGER');
  ok(/beta497-switch-audit-fix\.test\.mjs/.test(runTests), '契约已注册到 run-tests');
}

done();
