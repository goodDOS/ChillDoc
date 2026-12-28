/**
 * Beta.513 契约：接入工具显示 WorkBuddy（用户原话「工具名显示是对的：executor-mcp 来自 clientInfo，但我用的是 workbuddy」，选 ①「显示 WorkBuddy」）。
 * 按 Superpowers TDD：本契约先于实现写，RED 后 GREEN。
 *
 * 现场证据（用户真机 [MCP] 身份现场日志）：
 *   parsed={"name":"","version":"","model":"","ua":"WorkBuddy/5.13.1","via":"ua"}  headers 有 user-agent: WorkBuddy/5.13.1；
 *   clientInfo={} _meta={} → 当前请求只有 UA 自报 WorkBuddy；显示 executor-mcp 0.1.0 是上次 initialize 的 clientInfo 历史残留（桥接层）。
 *
 * 设计（尊重 beta454 已锁死断言：UA 不冒充 name、后到 UA 不冲掉已识别程序名）：
 *   - state.name/version（clientInfo 桥接层）与 program() 一字不动；
 *   - snapshot() 新增 tool = UA 自报的真实工具可读名（仅当与 state.name 不同=存在桥接层时），bridge = state.name；
 *   - 浮窗优先显示 tool（WorkBuddy 5.13.1），无 tool 时退回 program（原行为）；模型显示逻辑不变。
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { ok, section, done } = createHarness();

const mcpPeer = require(ROOT + '/electron/services/mcp-peer.js');
const req = h => ({ headers: h });

section('① 场景复现：initialize 带 clientInfo=executor-mcp，之后每请求只带 UA=WorkBuddy');
{
  mcpPeer.reset();
  /* 首次 initialize：桥接层 clientInfo 自报 executor-mcp 0.1.0 */
  const first = mcpPeer.observe(req({ 'user-agent': 'WorkBuddy/5.13.1' }), {
    method: 'initialize',
    params: { clientInfo: { name: 'executor-mcp', version: '0.1.0' } }
  });
  ok(first.name === 'executor-mcp', 'state.name 仍是 clientInfo 自报的 executor-mcp（beta454 不回退）');
  /* 之后每请求：clientInfo 为空，UA 为 WorkBuddy/5.13.1（用户现场日志形态） */
  const snap = mcpPeer.observe(req({ 'user-agent': 'WorkBuddy/5.13.1' }), { method: 'tools/list', params: {} });
  ok(typeof snap.tool === 'string' && snap.tool === 'WorkBuddy 5.13.1', '★★ snapshot.tool = UA 自报工具可读名 WorkBuddy 5.13.1（实得 ' + snap.tool + '）');
  ok(snap.bridge === 'executor-mcp 0.1.0', '★ snapshot.bridge = 桥接层 clientInfo 身份（实得 ' + snap.bridge + '）');
  ok(snap.program === 'executor-mcp 0.1.0', '★ program 不变（beta454 锁定，UI 自行优先用 tool）');
}

section('② 无桥接层（clientInfo 自报就是工具名）时不产生 tool，原行为不变');
{
  mcpPeer.reset();
  const s = mcpPeer.observe(req({ 'user-agent': 'WorkBuddy/5.13.1' }), {
    method: 'initialize',
    params: { clientInfo: { name: 'WorkBuddy', version: '5.13.1' } }
  });
  ok(s.program === 'WorkBuddy 5.13.1', 'program = WorkBuddy 5.13.1（原行为）');
  ok(s.tool === '', '★ 同源（UA 与 clientInfo 同一工具）→ tool 留空（不重复显示）');
  ok(s.bridge === '', '★ 无桥接层 → bridge 留空');
}

section('③ 只有 UA（无 clientInfo）时：beta454 原断言不回退（program 仍走 UA 前缀）');
{
  mcpPeer.reset();
  const s = mcpPeer.observe(req({ 'user-agent': 'node/22.13.0' }), { method: 'tools/call', params: {} });
  ok(s.program === 'UA node 22.13.0', '★ 无程序名时 program 仍是「UA node 22.13.0」（beta454 锁定）');
  ok(s.tool === '', '★ 无桥接层时不额外给 tool（让 UI 走 program 原路）');
}

section('④ 后到的 UA 不覆盖已识别程序名（beta454 断言 2 不回退）；tool 与 name 分栏不互相覆盖');
{
  mcpPeer.reset();
  mcpPeer.observe(req({ 'user-agent': 'WorkBuddy/1.2.3' }), {
    method: 'initialize',
    params: { clientInfo: { name: 'WorkBuddy', version: '1.2.3' } }
  });
  const second = mcpPeer.observe(req({ 'user-agent': 'undici/7.3.0' }), { method: 'tools/call', params: { name: 'get_post' } });
  ok(second.program === 'WorkBuddy 1.2.3', '★ 后续 undici UA 不覆盖已识别程序名（program 锁定）');
  ok(second.name === 'WorkBuddy' && second.version === '1.2.3', '★ state.name/version 也不被 UA 覆盖');
}

section('⑤ 浮窗显示：优先显示 tool（WorkBuddy），无 tool 退回 program');
{
  const src = read('src/components/McpWorkFloat.vue');
  ok(/status\.peer\.tool/.test(src) || /p\.tool/.test(src), '★ 浮窗读取 snapshot.tool');
  ok(/peerText/.test(src), '★ peerText 仍在');
  /* peerText 要优先用 tool，其次 program */
  const pt = /const peerText = computed\(\(\) => \{([\s\S]*?)\n\}\);/.exec(src);
  ok(!!pt, 'peerText computed 存在');
  ok(!!pt && /tool/.test(pt[1]) && /program/.test(pt[1]), '★★ peerText 同时引用 tool 与 program（tool 优先）');
  ok(!!pt && /tool/.test(pt[1]) && /(\|\||\?\?|\? \s*[^:]*\s*:)/.test(pt[1]), '★ peerText 有回退链（tool 空则 program）');
}

section('⑥ 台账 + 注册');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/513:\s*'hy4flash-free'/.test(ledger), 'ROUND_MODEL[513] 已登记');
  ok(/beta513-mcp-tool-from-ua\.test\.mjs/.test(ledger), 'R513 段注册');
  ok(/beta513-mcp-tool-from-ua\.test\.mjs/.test(read('scripts/run-tests.mjs')), 'run-tests 注册契约');
}

done();
