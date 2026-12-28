/**
 * Beta.508 契约：调试模式报错详尽化（用户原话「开启调试模式后报错应详尽详」）。
 * 按 Superpowers TDD：本契约先于实现写，RED 后 GREEN。
 *
 * 覆盖：① err-detail 详描器：stack / code / 自定义属性 / cause 链 / 循环 cause / AggregateError / 非 Error 值 / 脱敏摘要
 *      ② logger：开着调试模式时带堆栈 + code + cause，无 err 参数时带调用点栈；关闭时保持简短
 *      ③ mcp.dispatch 端到端：调试开启 text 含 [debug] 详尽块（工具名/参数/堆栈）+ _meta 扩展；关闭时不暴露
 *      ④ 单一来源：logger / ipc/shared / api/mcp / api/server 都复用 err-detail，不各写堆栈拼接
 *      ⑤ 台账 R508 + run-tests 注册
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

/* ---------------- 环境夹具：假 electron 顶替（与 beta507 同法） ---------------- */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-b508-'));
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

section('1. 单一来源 err-detail：formatError 行为');
{
  const p = path.join(ROOT, 'electron/services/err-detail.js');
  ok(fs.existsSync(p), '★★ 新增 electron/services/err-detail.js（统一错误详描器）');
  /* 文件缺失时用空实现占位，让 RED 阶段能跑完其余断言而不是中途崩溃 */
  const ed = fs.existsSync(p) ? require(p) : { formatError: () => '', describeArgs: () => '' };
  ok(typeof ed.formatError === 'function' && typeof ed.describeArgs === 'function', '★★ 导出 formatError / describeArgs');

  const e = new Error('boom');
  e.code = 'E_TEST';
  e.reason = 'wrong-code';
  e.extraField = 'x';
  const s = ed.formatError(e);
  ok(/Error: boom/.test(s), '★ 头行含错误名与消息');
  ok(/code: E_TEST/.test(s), '★ 输出 code');
  ok(/reason: wrong-code/.test(s), '★ 输出 reason');
  ok(/extraField/.test(s), '★ 非标准自定义属性也输出（详尽）');
  ok(/stack:/.test(s) && /\n\s+at\s/.test(s), '★ 输出完整缩进堆栈');

  const root = new Error('root-boom');
  const mid = new Error('mid-boom', { cause: root });
  const top = new Error('top-boom', { cause: mid });
  const cs = ed.formatError(top);
  ok(/caused by \(1\): Error: mid-boom/.test(cs), '★ 展开 cause 第 1 层');
  ok(/caused by \(2\): Error: root-boom/.test(cs), '★ 展开 cause 第 2 层（根因可见）');

  /* 循环 cause：不能死循环 */
  const cyc = new Error('cyc-a');
  const cyc2 = new Error('cyc-b');
  cyc.cause = cyc2;
  cyc2.cause = cyc;
  const cycText = (() => {
    try {
      return ed.formatError(cyc);
    } catch (err) {
      return '';
    }
  })();
  ok(!!cycText && /cyc-a/.test(cycText) && /cyc-b/.test(cycText) && /循环|circular/i.test(cycText), '★ 循环 cause 安全终止并标明循环');

  const agg = new AggregateError([new Error('inner-1'), new Error('inner-2')], 'many failed');
  const as = ed.formatError(agg);
  ok(/AggregateError: many failed/.test(as), '★ AggregateError 头行');
  ok(/inner-1/.test(as) && /inner-2/.test(as), '★ AggregateError.errors 逐项展开');

  const nonErr = ed.formatError('just-a-string');
  ok(/just-a-string/.test(nonErr), '★ 非 Error 值也能输出');
  const ctx = ed.formatError(new Error('x'), { context: { tool: 'get_post', ms: 3 } });
  ok(/context:/.test(ctx) && /get_post/.test(ctx), '★ 支持 context 上下文块');

  const rs = ed.describeArgs({
    password: 'secret123',
    aiCode: '654321',
    __opTicket: 'tk',
    code: '123456',
    oldCode: '111111',
    qa: ['qa-secret'],
    id: 12,
    fieldCode: 'level',
    nested: { token: 'abc', ok: 1 }
  });
  ok(!/secret123/.test(rs) && !/654321/.test(rs) && !/"tk"/.test(rs) && !/abc/.test(rs), '★★ describeArgs 对 password/aiCode/__opTicket/token 脱敏');
  ok(!/123456/.test(rs) && !/111111/.test(rs) && !/qa-secret/.test(rs), '★★ 操作码 code/oldCode 与安全问答 qa 同样脱敏（IPC 载荷防泄漏）');
  ok(/"fieldCode":"level"/.test(rs), '★ fieldCode 等业务参数不被误伤');
  ok(/"id":12/.test(rs) && /"ok":1/.test(rs), '★ describeArgs 保留普通字段');
  ok(/pass/.test(rs) && /"\*\*\*"/.test(rs), '★ 脱敏值为 ***');
  ok(typeof ed.describeArgs(undefined) === 'string' && ed.describeArgs(undefined) === '', '★ describeArgs(undefined) 返回空串');
  const cycArg = { a: 1 };
  cycArg.self = cycArg;
  const argText = (() => {
    try {
      return ed.describeArgs(cycArg);
    } catch (err) {
      return '';
    }
  })();
  ok(!!argText && /"a":1/.test(argText), '★ describeArgs 循环引用安全');
  const longArgs = ed.describeArgs({ body: 'x'.repeat(2000) });
  ok(longArgs.length <= 900, `★ describeArgs 有总长上限（实得 ${longArgs.length}）`);
  ok(/…/.test(longArgs), '★ 超长值截断带省略号');
}

section('2. logger 调试模式：带完整详情与调用点栈兜底');
{
  const logger = require(path.join(ROOT, 'electron/services/logger.js'));
  logger.initLogger({ getPath: () => TMP }, false);
  const captured = [];
  logger.onWrite(x => captured.push(x));
  const lastMsg = () => (captured.length ? captured[captured.length - 1].msg : '');

  /* 关闭：保持简短，不附堆栈/详情 */
  logger.setDebug(false);
  logger.getLog().error('B508_OFF_CASE', Object.assign(new Error('off-boom'), { code: 'E_OFF' }));
  const offMsg = lastMsg();
  ok(offMsg.includes('B508_OFF_CASE'), '★ 关闭调试时仍记录错误消息');
  ok(!/stack:/.test(offMsg) && !/\n\s+at\s/.test(offMsg) && !/code: E_OFF/.test(offMsg), '★★ 关闭调试：不附堆栈/详情（行为保持简洁）');

  /* 打开：带 stack + code + cause */
  logger.setDebug(true);
  const top = new Error('top-boom', { cause: new Error('root-boom') });
  top.code = 'E_TOP';
  logger.getLog().error('B508_ON_OBJ', top);
  const onMsg = lastMsg();
  ok(onMsg.startsWith('B508_ON_OBJ'), '★ 消息保持首行（既有日志格式不被破坏）');
  ok(/stack:/.test(onMsg) && /\n\s+at\s/.test(onMsg), '★★ 开启调试：error 附完整堆栈');
  ok(/code: E_TOP/.test(onMsg), '★★ 开启调试：error 附错误码');
  ok(/caused by \(1\): Error: root-boom/.test(onMsg), '★★ 开启调试：error 附 cause 链');

  /* 只有 message 没传 err：用调用点栈补回定位 */
  logger.getLog().error('B508_ON_NOOBJ');
  const noObj = lastMsg();
  ok(noObj.includes('B508_ON_NOOBJ'), '★ 无 err 的 error 仍记录消息');
  ok(/调用点|call-site/i.test(noObj), '★★ 开启调试：无 err 时标注调用点堆栈来源');
  ok(noObj.includes('beta508-debug-verbose-errors.test.mjs'), '★★ 无 err 时的调用点栈指向真正调用处（本测试文件）');

  /* warn 带 err 在调试模式下也详尽 */
  logger.getLog().warn('B508_WARN_OBJ', top);
  const warnMsg = lastMsg();
  ok(warnMsg.includes('B508_WARN_OBJ') && /stack:/.test(warnMsg), '★ 开启调试：warn 传入 err 时也附详情');
  logger.setDebug(false);
}

section('3. MCP tools/call 调试模式：text 本身详尽（客户端可见）');
let acct;
{
  const { setupAccount } = await import('./_acct-fixture.mjs');
  const db = require(path.join(ROOT, 'electron/db.js'));
  acct = await setupAccount(db, { name: '调试田', mac: 'A-FAKE-MAC-B508', prefix: 'b508-' });
  const logger = require(path.join(ROOT, 'electron/services/logger.js'));
  const mcp = require(path.join(ROOT, 'electron/api/mcp.js'));

  logger.setDebug(true);
  const req = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_post', arguments: { id: 999999 } } };
  const r1 = await mcp.dispatch(req);
  const block1 = r1 && r1.result && r1.result.content && r1.result.content[0];
  const t1 = (block1 && block1.text) || '';
  ok(!!(r1 && r1.result && r1.result.isError === true), '★ 工具错误仍走 isError（协议形状不变）');
  ok(/\[debug\]/.test(t1), '★★ 开启调试：content[0].text 含 [debug] 详尽块（不只看 _meta）');
  ok(/tool: get_post/.test(t1), '★ 详尽块含工具名');
  ok(/"id":\s*999999/.test(t1), '★ 详尽块含参数摘要');
  ok(/stack:/.test(t1) && /\n\s+at\s/.test(t1), '★★ 详尽块含完整堆栈');
  ok(!!(r1.result._meta && r1.result._meta.debug === true && !!r1.result._meta.stack), '★★ 旧 _meta.debug/_meta.stack 保留（beta450 契约不回退）');
  ok(r1.result._meta.tool === 'get_post' && typeof r1.result._meta.detail === 'string', '★ _meta 增 tool 与 detail');

  logger.setDebug(false);
  const r2 = await mcp.dispatch(req);
  const t2 = (r2 && r2.result && r2.result.content && r2.result.content[0] && r2.result.content[0].text) || '';
  ok(r2 && r2.result && r2.result.isError === true, '★ 关闭调试后仍 isError');
  ok(!!t2 && !/\[debug\]/.test(t2) && !/stack:/.test(t2) && !/\n\s+at\s/.test(t2), '★★ 关闭调试：text 仅简短消息，不暴露堆栈/内部细节');
  ok(!r2.result._meta || r2.result._meta.debug !== true, '★ 关闭调试：_meta 不含 debug 详情');
  void acct;
}

section('4. 单一来源与各边界接入（源码级）');
{
  const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const loggerSrc = strip(read('electron/services/logger.js'));
  ok(/require\(['"]\.\/err-detail['"]\)/.test(loggerSrc), '★★ logger 复用 err-detail（唯一详描实现）');
  ok(/formatError/.test(loggerSrc) && /captureStackTrace/.test(loggerSrc), '★★ logger 使用 formatError + captureStackTrace 补调用点栈');

  const shared = strip(read('electron/ipc/shared.js'));
  ok(/require\(['"]\.\.\/services\/err-detail['"]\)/.test(shared), '★★ ipc/shared 复用 err-detail');
  ok(/describeArgs\(/.test(shared), '★★ IPC 失败日志附脱敏参数摘要 args=');
  ok(/isDebug\b/.test(shared) && /formatError\(/.test(shared), '★★ 预期业务分支（EXPECTED_ERRORS）在调试模式下也带详情');

  const mcpSrc = strip(read('electron/api/mcp.js'));
  ok(/require\(['"]\.\.\/services\/err-detail['"]\)/.test(mcpSrc), '★★ api/mcp 复用 err-detail');
  ok(/meta\.debug\s*=\s*true/.test(mcpSrc) && /meta\.stack\s*=\s*String\(err\.stack\)/.test(mcpSrc), '★ 保留 beta450 的 meta.debug / meta.stack 写法');
  ok(/meta\.tool\s*=/.test(mcpSrc) && /meta\.detail\s*=/.test(mcpSrc), '★ MCP _meta 增 tool / detail');
  ok(/describeArgs\(/.test(mcpSrc) && /\[debug\]/.test(mcpSrc), '★ MCP 调试文本块用 [debug] 前缀 + describeArgs');

  const server = strip(read('electron/api/server.js'));
  ok(/require\(['"]\.\.\/services\/err-detail['"]\)/.test(server), '★★ api/server 复用 err-detail');
  ok(/isDebug\b/.test(server), '★★ HTTP 层按调试模式切换详细错误响应');
  ok(/data:\s*\{/.test(server) && /detail/.test(server), '★ 调试模式下 JSON-RPC error.data 带 detail');
  ok(/失败详情/.test(server), '★ 调试模式下 MCP 工具失败写入运行日志详情');
}

section('5. 台账与编排');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/\b508:\s*'/.test(ledger), '★★ ROUND_MODEL 登记 508 型号');
  ok(/const R508\b/.test(ledger), '★★ 台账存在 R508 段');
  ok(/\.\.\.R507,\s*\.\.\.R508/.test(ledger), '★★ R508 并入 LEDGER');
  ok(/beta508-debug-verbose-errors\.test\.mjs/.test(read('scripts/run-tests.mjs')), '★★ 契约注册进 run-tests.mjs');
}

done();
