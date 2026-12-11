/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.485 · 本契约文件：MCP tools/list instructions 要求 AI 自报家门 */
/**
 * Beta.485 · 用户诉求「要求接入模型自报家门（让 ai 自动读取这条要求），目前无法准确识别接入工具与模型」。
 *
 * 概念联网对齐（concept-web-align）：
 *  - MCP 规范 server/discover 与 tools/list 的 result 支持 `instructions`：
 *    "Optional natural-language guidance for LLMs on how to use this server"——
 *    这是 server 给 AI 的自然语言指引，AI 客户端连接时读进上下文。
 *    来源：https://modelcontextprotocol.io/specification/2026-07-28/server/discover
 *  - MCP 协议不携带模型名，只能靠调用方显式声明（x-mcp-model 头 / _meta.model）；
 *    程序名可由 clientInfo 自动获取。来源：electron/services/mcp-peer.js Beta.454 概念对齐说明。
 *
 * 决策：在 tools/list 的 result 里加 instructions，要求 AI 首次连接时自报家门（程序名 + 模型名），
 *   通过 x-mcp-client / x-mcp-model 头或 _meta 声明；文案走 sys 域 i18n（12 语），不硬编码中文。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => readFileSync(path.join(ROOT, rel), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

let pass = 0;
let fail = 0;
const ok = (cond, label) => {
  if (cond) {
    pass++;
    console.log('  ✓ ' + label);
  } else {
    fail++;
    console.log('  ✗ ' + label);
  }
};
const section = t => console.log('\n== ' + t + ' ==');

section('1. tools/list 返回 instructions（AI 自动读取）');
const mcp = strip(read('electron/api/mcp.js'));
const tl = /case 'tools\/list':([\s\S]*?)case 'tools\/call'/.exec(mcp);
ok(Boolean(tl), '找到 tools/list 分支');
ok(tl && /instructions:/.test(tl[1]), '★ tools/list result 含 instructions 字段');
ok(tl && /t\('sys\.mcpSelfIntro'\)/.test(tl[1]), '★ instructions 走 i18n key sys.mcpSelfIntro（不硬编码）');

section('2. 自报家门文案含程序名与模型名声明方式');
const zh = read('electron/i18n/parts/sys.zh-CN.js');
const m = /mcpSelfIntro:\s*'([^']*)'/.exec(zh);
ok(Boolean(m), 'sys.zh-CN 有 mcpSelfIntro 文案');
const val = m ? m[1] : '';
ok(/自报|声明|告知/.test(val), '★ 文案要求 AI 自报/声明身份');
ok(/模型/.test(val), '★ 文案点明「模型名」');
ok(/x-mcp-model|_meta\.model|clientInfo/.test(val), '★ 文案给出声明途径（头或 _meta）');

section('3. 12 语齐全');
const langs = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'is', 'ar', 'it', 'es'];
for (const l of langs) {
  const s = read(`electron/i18n/parts/sys.${l}.js`);
  ok(/mcpSelfIntro:\s*'[^']+'/.test(s), `${l}: 有 mcpSelfIntro`);
}

section('4. 解析端已能读取声明（消费端接上，功能联动点）');
const peer = strip(read('electron/services/mcp-peer.js'));
ok(/x-mcp-model/.test(peer) && /meta\.model/.test(peer), '★ mcp-peer 已解析 x-mcp-model / _meta.model（声明后能被识别）');

section('5. 台账与编排');
const ledger = strip(read('electron/verify/attribution-ledger.mjs'));
ok(/const R485 = \[/.test(ledger), 'R485 段清单存在');
ok(/\.\.\.R484,\s*\.\.\.R485/.test(ledger), 'R485 并入 LEDGER');
ok(/beta485-self-intro\.test\.mjs/.test(read('scripts/run-tests.mjs')), '本契约注册进 run-tests.mjs');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
