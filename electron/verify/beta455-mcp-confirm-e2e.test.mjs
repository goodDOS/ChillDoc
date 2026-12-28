/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新建契约（真库全链路）：
 *   AI 调用 delete_post → 应用内弹确认框 → 人点「允许」→ 文档真的被删；
 *   人点「拒绝」→ 文档还在，且审计里有「被拦下」。
 *
 * 【为什么这条必须用真库跑，不能只做静态断言】
 *   Beta.455 的核心承诺是「没有人的点头，一个字都删不掉」。静态断言只能证明代码里
 *   出现了 `await consumeConfirm`，证明不了：
 *     (1) 确认框弹出来之后，工具是否**真的卡在那里等**（而不是发完请求就往下写）；
 *     (2) 人点「允许」后，签出来的系统票据是否**真的能穿透** db 层的 guarded 闸门；
 *     (3) 人点「拒绝」后，文档是否**真的还在**。
 *   这三条都是"看起来有判断、实际漏了"的典型形态，只能真建库、真调用、真查。
 *
 * 【为什么不用 Electron 真窗口】
 *   确认框的渲染由 McpConfirmDialog.vue 负责（已由 beta455-mcp-delete-confirm 静态覆盖），
 *   这里要验的是**主进程侧的往返**：请求发得出、回执收得回、票据签得对。
 *   故用 state.win 替身截获 confirm:request，再按真人的选择回执 —— 与真窗口走同一条 IPC 语义。
 *
 * 运行：node electron/verify/beta455-mcp-confirm-e2e.test.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setupAccount } from './_acct-fixture.mjs';
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 本轮契约根路径（台账锚点） */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);

/* electron 替身：只要 app.getPath / getVersion */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-b455-'));
const FAKE = path.join(TMP, 'fake-electron.js');
fs.writeFileSync(
  FAKE,
  `module.exports = {
  app: { getPath: () => ${JSON.stringify(TMP)}, getVersion: () => '0.9.0-TEST' },
  safeStorage: { isEncryptionAvailable: () => false },
  ipcMain: { handle() {}, on() {} },
  BrowserWindow: class {}
};`
);
const Module = require('module');
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  if (req === 'electron') return FAKE;
  return origResolve.call(this, req, ...rest);
};

const packSign = require(path.join(root, 'electron/services/pack-sign.js'));
packSign.configure(packSign.generateKeyPair());

const db = require(path.join(root, 'electron/db.js'));
const aiWrite = require(path.join(root, 'electron/services/ai-write.js'));
const confirmBridge = require(path.join(root, 'electron/services/confirm-bridge.js'));
const writeChannel = require(path.join(root, 'electron/services/write-channel.js'));
const state = require(path.join(root, 'electron/state.js'));
const { TOOL_MAP } = require(path.join(root, 'electron/api/tools.js'));

const acct = await setupAccount(db, { name: '确认闸测试员', mac: 'A-FAKE-MAC-B455', prefix: 'chilldoc-b455-db-' });
const uid = acct.uid;
db.saveRegion({ name: '华东', code: 'HD', color: '#3b6df0' }, uid);
const R = db.listRegions().find(r => r.name === '华东').id;
const code = db.resetAiCode(uid, '');
db.setSettingSafe('api.allowAiCode', true, uid);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 本场验删除确认流程，需矩阵放行删（默认最严关；默认拒绝语义由 beta548 契约守） */
try {
  const ap455 = require(path.join(root, 'electron/services/ai-permission.js'));
  db.setSettingSafe(ap455.KEY, ap455.normalize({
    defaults: { read: true, write: true, delete: true, confirmWrite: true, confirmDelete: true },
    regions: {}, fields: {}
  }), uid);
} catch (e) {
  /* 矩阵模块缺失时由 beta548 契约报红 */
}
/* 编辑通道交给 MCP：工具里 writer() 走 mcp 令牌时 db 层才认可（与真实运行态一致） */
writeChannel.handoff('mcp', 'test-455');

/* 窗口替身：截获 confirm:request，并按 human 的选择延迟回执 */
function fakeWindow(answer) {
  const sent = [];
  return {
    sent,
    isDestroyed: () => false,
    webContents: {
      send(ch, d) {
        sent.push({ ch, d });
        /* 模拟「人在 30ms 后点了按钮」：真窗口里这一跳是 IPC 往返，必须异步 */
        if (ch === 'confirm:request') {
          setTimeout(() => confirmBridge.settle({ requestId: d.requestId, approved: answer }), 30);
        }
      }
    }
  };
}

/* ============ 1. 允许：真的删掉 ============ */
section('1. 人点「允许」→ 文档真的被删');
let targetId;
{
  const p = db.savePost(
    { title: '待删文档甲', regionId: R, contentHtml: '<p>正文</p>', fields: {}, tags: [] },
    uid,
    { writer: writeChannel.writerToken('mcp') }
  );
  targetId = p.id;
  ok(!!targetId, `准备数据：文档 id=${targetId}`);

  const win = fakeWindow(true);
  const realWin = state.win;
  state.win = win;
  try {
    const r = await TOOL_MAP.get('delete_post').run({ id: targetId, code }, uid);
    ok(r && r.trashed === true, '工具返回 trashed=true');
    /* ★ 核心：请求确实发出去了（说明工具真的停下来等人，而不是直接写库） */
    const req = win.sent.find(x => x.ch === 'confirm:request');
    ok(!!req, '★ 工具在写库之前发出了 confirm:request（真的在等人）');
    ok(req.d.tool === 'delete_post' && String(req.d.id) === String(targetId), '请求载荷指向正确对象（工具名 + id）');
    ok(req.d.title === '待删文档甲', '★ 请求里带对象真名，供确认框显示（标题取自库，不是 AI 自述）');
    /* ★ 真的删了：回收站里能查到 */
    const trashed = db.listPosts({ trash: true }) || [];
    const found = trashed.find(x => x.id === targetId);
    ok(!!found, '★ 人点了允许 → 文档真的进了回收站（不是只返回成功）');
    /* 审计留痕 */
    const auditRows = db.listAudit ? db.listAudit({ limit: 50 }) : [];
    const hit = (auditRows.rows || auditRows || []).some(a => String(a.detail || '').includes('by=user-confirm'));
    ok(hit, '审计里有「AI 删除已确认 / by=user-confirm」留痕');
  } finally {
    state.win = realWin;
  }
}

/* ============ 2. 拒绝：一个字都不动 ============ */
section('2. 人点「拒绝」→ 文档还在，且报错不执行');
{
  const p = db.savePost(
    { title: '待删文档乙', regionId: R, contentHtml: '<p>正文</p>', fields: {}, tags: [] },
    uid,
    { writer: writeChannel.writerToken('mcp') }
  );
  const id2 = p.id;
  const before = (db.listPosts({ trash: true }) || []).length;

  const win = fakeWindow(false);
  const realWin = state.win;
  state.win = win;
  try {
    let err = null;
    try {
      await TOOL_MAP.get('delete_post').run({ id: id2, code }, uid);
    } catch (e) {
      err = e;
    }
    ok(!!err, '★ 拒绝后工具抛错（而不是静默返回成功）');
    ok(err && err.code === 'CONFIRM_REQUIRED', `错误带 CONFIRM_REQUIRED（实得 ${err && err.code}）`);
    const after = (db.listPosts({ trash: true }) || []).length;
    ok(after === before, '★ 回收站数量未变（文档真的没被删）');
    const still = (db.listPosts({ trash: true }) || []).find(x => x.id === id2);
    ok(!still, '被拒绝的文档不在回收站里');
    /* 审计留痕：被拦下也是要能查到的事 */
    const auditRows = db.listAudit ? db.listAudit({ limit: 50 }) : [];
    const hit = (auditRows.rows || auditRows || []).some(a => String(a.detail || '').includes('confirm=denied'));
    ok(hit, '审计里有「AI 删除被拦下 / confirm=denied」留痕');
  } finally {
    state.win = realWin;
  }
}

/* ============ 3. 带票路径：一次性，重放必失败 ============ */
section('3. 带 confirm_token 的路径：票一次性，重放删不掉第二条');
{
  const p1 = db.savePost({ title: '票测甲', regionId: R, contentHtml: '<p>x</p>', fields: {}, tags: [] }, uid, { writer: writeChannel.writerToken('mcp') });
  const p2 = db.savePost({ title: '票测乙', regionId: R, contentHtml: '<p>y</p>', fields: {}, tags: [] }, uid, { writer: writeChannel.writerToken('mcp') });

  /* 人在界面确认 → 主进程签票（与真路径一致：issue 后交给调用方） */
  const confirmTicket = require(path.join(root, 'electron/services/confirm-ticket.js'));
  const token = confirmTicket.issue({ uid, tool: 'delete_post', entity: 'post', id: p1.id });
  ok(/^[0-9a-f]{48}$/.test(token), '已签出一张确认票');

  const r1 = await TOOL_MAP.get('delete_post').run({ id: p1.id, code, confirm_token: token }, uid);
  ok(r1.trashed === true, '带有效票 → 执行成功');
  const inTrash1 = (db.listPosts({ trash: true }) || []).some(x => x.id === p1.id);
  ok(inTrash1, '★ 带票路径也真的删掉了');

  /* 重放同一张票删第二条：必须失败（票已消费且绑对象） */
  let err = null;
  try {
    await TOOL_MAP.get('delete_post').run({ id: p2.id, code, confirm_token: token }, uid);
  } catch (e) {
    err = e;
  }
  ok(!!err, '★ 同一张票重放 → 抛错（不能一票多用）');
  const inTrash2 = (db.listPosts({ trash: true }) || []).some(x => x.id === p2.id);
  ok(!inTrash2, '★ 第二条文档仍在（重放没有真的删掉它）');
}

/* ============ 4. 无窗口：立刻拒绝，不挂起 ============ */
section('4. 没有窗口时不能删除（fail closed）');
{
  const p = db.savePost({ title: '无窗口甲', regionId: R, contentHtml: '<p>z</p>', fields: {}, tags: [] }, uid, { writer: writeChannel.writerToken('mcp') });
  const realWin = state.win;
  state.win = null;
  try {
    ok(confirmBridge.canAsk() === false, 'canAsk()=false');
    let err = null;
    try {
      await TOOL_MAP.get('delete_post').run({ id: p.id, code }, uid);
    } catch (e) {
      err = e;
    }
    ok(!!err, '★ 无窗口时抛错（不静默成功）');
    ok(confirmBridge.size() === 0, '没有留下悬空确认');
    const inTrash = (db.listPosts({ trash: true }) || []).some(x => x.id === p.id);
    ok(!inTrash, '★ 文档没被删');
  } finally {
    state.win = realWin;
  }
}

done();
fs.rmSync(TMP, { recursive: true, force: true });
