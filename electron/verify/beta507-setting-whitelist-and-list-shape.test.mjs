/**
 * Beta.507 契约：书写设置白名单 + 列表工具返回形态（MCP 实测报告两项）。
 * 按 Superpowers TDD：本契约先于实现写，RED 后 GREEN。
 *
 * 覆盖：① SETTING_KEYS 登记 writing.autoSave / writing.autoSaveInterval / writing.typewriter
 *      ② 端到端：setSettingSafe 对三键不抛错且读回同值；未知 key 仍被拒（白名单没被放开）
 *      ③ list_fields 返回 { count, rows } 对象（不再顶层裸数组），rows 项为 { code, name, type }
 *      ④ list_regions / list_tags 同样统一为 { count, rows }（举一反三）
 *      ⑤ 台账/编排注册
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { ok, section, done } = createHarness();

/* ---------------- 环境夹具：假 electron 顶替（与 mcp-api.test 同法） ---------------- */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-b507-'));
const FAKE = path.join(TMP, 'fake-electron.js');
fs.writeFileSync(
  FAKE,
  `module.exports = {
  app: { getPath: () => ${JSON.stringify(TMP)}, getVersion: () => '0.9.0-TEST' },
  safeStorage: { isEncryptionAvailable: () => false },
  ipcMain: { handle() {} },
  BrowserWindow: class {}
};`
);
const Module = require('module');
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  if (req === 'electron') return FAKE;
  return origResolve.call(this, req, ...rest);
};
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;

const { setupAccount } = await import('./_acct-fixture.mjs');
const db = require(path.join(ROOT, 'electron/db.js'));
const tools = require(path.join(ROOT, 'electron/api/tools.js'));
const i18n = require(path.join(ROOT, 'electron/i18n'));

const acct = await setupAccount(db, { name: '表格田', mac: 'A-FAKE-MAC-B507', prefix: 'b507-' });
const uid = acct.uid;

section('1. 白名单登记：writing.* 三键进 SETTING_KEYS');
{
  const src = read('electron/db/settings.js');
  const m = /const SETTING_KEYS = \[([\s\S]*?)\n\];/.exec(src);
  const block = m ? m[1] : '';
  ok(/'writing\.autoSave'/.test(block), '★★ SETTING_KEYS 含 writing.autoSave');
  ok(/'writing\.autoSaveInterval'/.test(block), '★★ SETTING_KEYS 含 writing.autoSaveInterval');
  ok(/'writing\.typewriter'/.test(block), '★★ SETTING_KEYS 含 writing.typewriter');
}

section('2. 端到端写入：三键不再抛 errUnsupportedSetting，未知键仍拒绝');
{
  let err = null;
  try {
    db.setSettingSafe('writing.typewriter', true, uid);
    db.setSettingSafe('writing.autoSave', false, uid);
    db.setSettingSafe('writing.autoSaveInterval', 10, uid);
  } catch (e) {
    err = e;
  }
  ok(!err, `★★ setSettingSafe 对三键不抛错${err ? '（实得：' + err.message + '）' : ''}`);
  ok(db.getSetting('writing.typewriter') === true, '★ reading back writing.typewriter === true');
  ok(db.getSetting('writing.autoSave') === false, '★ reading back writing.autoSave === false');
  ok(db.getSetting('writing.autoSaveInterval') === 10, '★ reading back writing.autoSaveInterval === 10');

  let unknownErr = null;
  try {
    db.setSettingSafe('writing.notARealKey', 1, uid);
  } catch (e) {
    unknownErr = e;
  }
  ok(!!unknownErr, '★★ 未知键仍被拒（白名单没有被放开成通配）');
  const want = i18n.errKey('settings.errUnsupportedSetting');
  ok(!!unknownErr && String(unknownErr.message) === String(want), '★ 拒绝文案仍是 settings.errUnsupportedSetting');
}

section('3. list_fields 返回对象形态 { count, rows }（不再顶层裸数组）');
{
  for (const [code, name, type] of [
    ['level', '级别', 'text'],
    ['score', '评分', 'number'],
    ['owner', '负责人', 'text'],
    ['deadline', '截止', 'date']
  ]) {
    db.saveFieldDef({ code, name, type }, uid);
  }
  const out = await tools.TOOL_MAP.get('list_fields').run({}, uid);
  ok(out && !Array.isArray(out), '★★ list_fields 返回对象（不是顶层数组 — 客户端不再吞返回体）');
  ok(out && out.count === 4, `★★ count === 4（实得 ${out && out.count}）`);
  ok(out && Array.isArray(out.rows) && out.rows.length === 4, '★★ rows 是长度 4 的数组');
  const first = out && out.rows && out.rows[0];
  ok(!!first && first.code === 'level' && first.name === '级别' && first.type === 'text', '★ rows 项保留 { code, name, type }');
  ok(!!first && Object.keys(first).sort().join(',') === 'code,name,type', '★ 项字段集仍是 code/name/type（不多不少）');
}

section('4. list_regions / list_tags 同样统一为 { count, rows }（举一反三）');
{
  db.saveRegion({ name: '表格田区', code: 'B507', color: '#3b6df0' }, uid);
  db.saveTag({ name: '前端' }, uid);
  const regs = await tools.TOOL_MAP.get('list_regions').run({}, uid);
  ok(regs && !Array.isArray(regs) && Array.isArray(regs.rows), '★★ list_regions 返回 { count, rows } 对象');
  ok(!!regs && !!regs.rows && regs.count === regs.rows.length && regs.rows.length >= 1, '★ list_regions count 与 rows 长度一致');
  ok(!!regs && !!regs.rows && regs.rows.some(r => r.name === '表格田区' && Array.isArray(r.categories)), '★ list_regions 项仍带 categories');

  const tags = await tools.TOOL_MAP.get('list_tags').run({}, uid);
  ok(tags && !Array.isArray(tags) && Array.isArray(tags.rows), '★★ list_tags 返回 { count, rows } 对象');
  ok(!!tags && !!tags.rows && tags.count === tags.rows.length && tags.rows.some(t => t.name === '前端'), '★ list_tags 项仍是 { id, name }');
}

section('5. 台账与编排');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/\b507:\s*'/.test(ledger), '★★ ROUND_MODEL 登记 507 型号');
  ok(/const R507\b/.test(ledger), '★★ 台账存在 R507 段');
  ok(/\.\.\.R506,\s*\.\.\.R507/.test(ledger), '★★ R507 并入 LEDGER');
  ok(/beta507-setting-whitelist-and-list-shape\.test\.mjs/.test(read('scripts/run-tests.mjs')), '★★ 契约注册进 run-tests.mjs');
}

done();
