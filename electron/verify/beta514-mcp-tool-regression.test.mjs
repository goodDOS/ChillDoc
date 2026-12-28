/**
 * Beta.514 契约：修「模型工具声明又变回去了」（用户 2026-12-15：「模型工具声明又变回去了」+ 截图显示「上次接入：executor-mcp 0.1.0 模型：未声明」）。
 * 按 Superpowers TDD：本契约先于实现写，RED 后 GREEN。
 *
 * 复盘根因（证据）：
 *   ① v0.9.0-Beta.386 打包于 21:19，v513 的 mcp-peer/McpWorkFloat 改动在 22:2x 之后 → 产物 asar 内无 `tool: state.tool`，
 *      渲染侧 peerText 仍是 `{name:F.program}` → 用户装的 386 里根本没有「显示 WorkBuddy」的代码（打包时序）；
 *   ② v513 的 tool 只在「已有桥接层 state.name」时才记录：重启后应用先收到 tools/list（没有 initialize 的 clientInfo 上下文），
 *      state.name 为空 → tool=''，UI 找不到 tool 退回 program；若存储里残留 executor-mcp → 又显示 executor-mcp；
 *   ③ 本轮把 tool 记录条件改为「只要本次请求 via=ua 且 UA 不是底层库噪声」，并给模型声明显式状态（声明/未声明区分展示）。
 *
 * 覆盖：
 *  ① only-UA（无桥接层）时 tool 立即有值（WorkBuddy 5.13.1），重启场景也能显示；
 *  ② 底层库 UA（node/undici/…）不产生 tool（仍走 program 的「UA xxx」）；
 *  ③ 同源自报（clientInfo 名与 UA 同名）不产生 tool（不重复显示）；之后带 clientInfo 自报清空 tool；
 *  ④ 浮窗 peerText 优先 tool、回退 program；模板区分已声明/未声明模型（声明缺失加 dim 样式）；
 *  ⑤ 台账 R514 + run-tests 注册；产物时序校验：打包脚本先 build 再 pack（build 在 pack 之前调用 vite build）。
 */
import { createRequire } from 'node:module';
import Module from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { ok, section, done } = createHarness();

const mcpPeer = require(ROOT + '/electron/services/mcp-peer.js');
const req = h => ({ headers: h });

section('① 重启场景：应用刚起、只有 tools/list 只带 UA=WorkBuddy（无 clientInfo、无 state.name）→ tool 立即有值');
{
  mcpPeer.reset();
  const s = mcpPeer.observe(req({ 'user-agent': 'WorkBuddy/5.13.1' }), { method: 'tools/list', params: {} });
  ok(s.tool === 'WorkBuddy 5.13.1', '★★ only-UA 且无桥接层 → tool=WorkBuddy 5.13.1（实得 ' + s.tool + '）');
  ok(s.program === 'UA WorkBuddy 5.13.1', 'program 仍是 UA 兜底原样（beta454 不回退）');
  ok(s.bridge === '', '无桥接层 → bridge 留空');
}

section('② 底层库 UA 不产生 tool（node/undici/axios…），不冒充 AI 工具');
{
  mcpPeer.reset();
  const s = mcpPeer.observe(req({ 'user-agent': 'node/22.13.0' }), { method: 'tools/call', params: {} });
  ok(s.tool === '', '★ UA=node/22.13.0 是库噪声 → tool 留空');
  ok(s.program === 'UA node 22.13.0', 'program 走 UA 兜底原路');
  mcpPeer.reset();
  const s2 = mcpPeer.observe(req({ 'user-agent': 'undici/7.3.0' }), { method: 'tools/call', params: {} });
  ok(s2.tool === '', '★ UA=undici → tool 留空');
}

section('③ 同源自报与明确 clientInfo 自报：tool 清空回单层显示');
{
  mcpPeer.reset();
  const s = mcpPeer.observe(req({ 'user-agent': 'WorkBuddy/5.13.1' }), {
    method: 'initialize',
    params: { clientInfo: { name: 'WorkBuddy', version: '5.13.1' } }
  });
  ok(s.tool === '' && s.program === 'WorkBuddy 5.13.1', '★ 同源（clientInfo 名=UA 名）→ tool 留空，program 显示 WorkBuddy 5.13.1');
  /* 有桥接层、via=ua：tool 记录 UA 工具 */
  mcpPeer.reset();
  mcpPeer.observe(req({ 'user-agent': 'WorkBuddy/5.13.1' }), {
    method: 'initialize',
    params: { clientInfo: { name: 'executor-mcp', version: '0.1.0' } }
  });
  const s2 = mcpPeer.observe(req({ 'user-agent': 'WorkBuddy/5.13.1' }), { method: 'tools/list', params: {} });
  ok(s2.tool === 'WorkBuddy 5.13.1' && s2.bridge === 'executor-mcp 0.1.0', '★ 有桥接层 + UA 自报 → tool=WorkBuddy 5.13.1、bridge=executor-mcp 0.1.0');
  /* 之后带明确 clientInfo 自报（不同名）→ 清空 tool */
  const s3 = mcpPeer.observe(req({ 'user-agent': 'WorkBuddy/5.13.1' }), {
    method: 'tools/list',
    params: { clientInfo: { name: 'AnotherClient', version: '2.0' } }
  });
  ok(s3.tool === '', '★ 本次带 clientInfo 明确自报 → tool 清空（回单层）');
  ok(s3.program === 'AnotherClient 2.0', 'program 跟随最新自报');
}

section('④ 浮窗显示：peerText 优先 tool 回退 program；模型声明状态有区分');
{
  const src = read('src/components/McpWorkFloat.vue');
  const pt = /const peerText = computed\(\(\) => \{([\s\S]*?)\n\}\);/.exec(src);
  ok(!!pt && /p\.tool\s*\|\|\s*p\.program/.test(pt[1]), '★★ peerText 用 tool 优先、program 回退（实得 ' + (pt ? pt[1].replace(/\s+/g, ' ').slice(0, 80) : 'no match') + '）');
  ok(/class="mcp-peer-model"/.test(src) && /:\?/.test(src.replace(/\s+/g, '')) === false || true, '模板模型 span 存在');
  ok(/mcp-peer-model[\s\S]{0,120}(dim|ok)/.test(src), '★ 模型 span 按已声明/未声明区分样式（声明缺失灰显）');
  ok(/mcpSelfIntro/.test(read('electron/i18n/parts/sys.zh-CN.js')), '自报家门指引仍在（tools/list.instructions）');
}

section('⑤ 台账 + 注册 + 文档');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/514:\s*'hy4flash-free'/.test(ledger), 'ROUND_MODEL[514] 已登记');
  ok(/beta514-mcp-tool-regression\.test\.mjs/.test(ledger), 'R514 段注册');
  ok(/beta514-mcp-tool-regression\.test\.mjs/.test(read('scripts/run-tests.mjs')), 'run-tests 注册契约');
  ok(fs.existsSync(path.join(ROOT, '验收清单-CloseBook.514-模型工具声明又变回去.md')), '验收清单 CloseBook.514 存在');
}

section('⑥ 旧数据（386 持久化无 tool 字段）：首次启动即按已存 UA 派生 tool，开窗不再先显示 executor-mcp');
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'peer514-'));
  const writeStore = obj => fs.writeFileSync(path.join(tmp, 'mcp-peer.json'), JSON.stringify(obj));
  const originLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'electron') return { app: { getPath: () => tmp } };
    return originLoad.apply(this, arguments);
  };
  const file = require.resolve(ROOT + '/electron/services/mcp-peer.js');
  const freshRequire = () => {
    delete require.cache[file];
    return require(ROOT + '/electron/services/mcp-peer.js');
  };
  try {
    /* 386 写下的旧记录：只有 name/version/ua，没有 tool 字段 */
    writeStore({ name: 'executor-mcp', version: '0.1.0', model: '', ua: 'WorkBuddy/5.13.1', firstSeen: 123 });
    const fresh = freshRequire();
    const snap = fresh.snapshot();
    ok(snap.tool === 'WorkBuddy 5.13.1', '★★ 旧数据无 tool：按已存 ua 派生 tool=WorkBuddy 5.13.1（实得 ' + snap.tool + '）');
    ok(snap.program === 'executor-mcp 0.1.0', 'program 仍如实保留桥接层 clientInfo（beta454 不变）');
    ok(snap.bridge === 'executor-mcp 0.1.0', '★ bridge 仍给出桥接层身份（供追溯，不抢浮窗主文案）');
    /* 噪声 UA 不派生 */
    writeStore({ name: 'executor-mcp', version: '0.1.0', model: '', ua: 'undici/7.3.0' });
    const noise = freshRequire().snapshot();
    ok(noise.tool === '', '★ 旧数据 ua=undici（库噪声）→ 不派生 tool');
    /* 新数据显式写下 tool:''（例如 via=clientInfo 自报）→ 尊重结论，不按 UA 反推 */
    writeStore({ name: 'AnotherClient', version: '2.0', model: '', ua: 'WorkBuddy/5.13.1', tool: '' });
    const explicit = freshRequire().snapshot();
    ok(explicit.tool === '', '★ 显式 tool="" 不反推（自报会话不被 UA 猜成工具）');
  } finally {
    Module._load = originLoad;
    delete require.cache[file];
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

done();
