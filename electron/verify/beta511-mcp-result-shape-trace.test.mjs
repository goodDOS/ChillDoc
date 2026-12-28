/**
 * Beta.511 契约：MCP 出参现场日志（用户报告「list_fields 返回空但字段存在」，对照实验确认
 * 同构的 list_tags/list_regions 正常、get_stats fields=4，唯独 list_fields 空；沙箱复现不出来）。
 * 按 Superpowers TDD：本契约先于实现写，RED 后 GREEN。
 *
 * 静态证据：三工具在 tools.js 完全同构（都返回 {count,rows}），统一走 mcp.js 的
 *   JSON.stringify → content[0].text。故服务端不可能独有地让 list_fields 空。
 *   Beta.507 已改返回形态（裸数组→对象）而真机依旧 → 不能再猜着改形态（debug-fix-method §2）。
 * 本轮交付 = 抓「出参真实形态」的现场日志，把问题切成两半：
 *   服务端 content[0].text 有 JSON 但 AI 看到空 → 断在桥接/客户端；服务端 content 就空 → 断在服务端。
 *
 * 覆盖：
 *  ① mcp-peer.describeResult(result) 纯函数：记 content 块数/每块 type/textLen、structured 有无、isError、meta.code
 *  ② 绝不记 text 全文（可能是文档正文），只记长度 + 形态；list_fields 的 {count,rows} 能被识别为 object 形态
 *  ③ mcp.js 成功分支调试模式写 [MCP] 出参现场；mcp-api 成功返回结构零改动（不破坏既有契约）
 *  ④ 台账 R511 + run-tests 注册；本轮不改任何工具返回形态、不改数据层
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
/* RED 阶段函数缺失时用占位，让其余断言跑完而不是中途崩溃 */
if (typeof mcpPeer.describeResult !== 'function') mcpPeer.describeResult = () => '';

/* ---------- ① 纯函数：正常 list_fields 出参形态 ---------- */
section('① describeResult 记录出参形态');
const normal = {
  content: [{ type: 'text', text: '{\n  "count": 4,\n  "rows": [...]\n}' }]
};
const d1 = mcpPeer.describeResult(normal);
ok(/content\.len=1/.test(d1), '正常结果：content.len=1');
ok(/content\[0\]\.type=text/.test(d1), '记 content[0].type=text');
ok(/content\[0\]\.type=text textLen=\d+/.test(d1), '记 text 长度（证明服务端产出了非空 text）');
ok(/structured=no/.test(d1), '未带 structuredContent → structured=no');
ok(!/[[{]\s*"count"/.test(d1), '不记 text 全文（只记长度，正文不落日志）');

/* ---------- ② 空 content（AI 看到的「空」就是从这里来的） ---------- */
const empty = { content: [] };
const dEmpty = mcpPeer.describeResult(empty);
ok(/content\.len=0/.test(dEmpty), 'content 空数组 → content.len=0（定位「空返回」的关键信号）');

/* ---------- ③ structuredContent 存在（用户建议检查的形态） ---------- */
const structured = {
  content: [{ type: 'text', text: '{"count":4,"rows":[]}' }],
  structuredContent: { count: 4, rows: [] }
};
const dStruct = mcpPeer.describeResult(structured);
ok(/structured=yes/.test(dStruct), 'structuredContent 存在 → structured=yes（用户建议检查的字段）');
ok(/structuredKeys=count,rows|structured\.keys=count,rows/.test(dStruct), '记录 structuredContent 的顶层键名');

/* ---------- isError / code 形态（code 在错误分支位于 _meta.code） ---------- */
const errRes = { content: [{ type: 'text', text: '文档 12 不存在' }], isError: true, _meta: { code: 'NOT_FOUND' } };
const dErr = mcpPeer.describeResult(errRes);
ok(/isError=true/.test(dErr), '错误结果标注 isError=true');
ok(/code=NOT_FOUND/.test(dErr), '错误码记录进现场（机器可读分支依据，兼容 _meta.code 与顶层 code）');

/* ---------- ④ 不记正文：text 里的敏感正文不得出现在现场文本 ---------- */
const withBody = { content: [{ type: 'text', text: 'SECRET_DOC_BODY_字段定义正文' }] };
const dBody = mcpPeer.describeResult(withBody);
ok(!/SECRET_DOC_BODY/.test(dBody), 'text 正文绝不落现场日志（只记长度/形态），与 Beta.509 不记 arguments 值同口径');

/* ---------- ⑤ 多块 content 与缺字段容错 ---------- */
ok(/content.len=2/.test(mcpPeer.describeResult({ content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'bb' }] })), '多 content 块记录总数');
ok(/content.len=0/.test(mcpPeer.describeResult({})), '无 content 字段时记 len=0，不抛错');
ok(/content.len=0/.test(mcpPeer.describeResult(null)), 'result=null 容错');

/* ---------- ⑥ mcp.js 成功分支：调试模式写 [MCP] 出参现场，常态零输出 ---------- */
const mcpSrc = fs.readFileSync(path.join(ROOT, 'electron/api/mcp.js'), 'utf8');
ok(/logger\.isDebug\(\)/.test(mcpSrc), 'mcp.js 已有调试开关守卫（复用，不另造）');
ok(/\[MCP\] 出参现场/.test(mcpSrc), '成功分支写出参现场日志（[MCP] 前缀→镜像 mcp-<date>.log）');
ok(/describeResult\(/.test(mcpSrc), '出参现场复用 describeResult 单一来源');
ok(/const result = \{ content: \[\{ type: 'text', text: JSON\.stringify\(data, null, 2\) \}\] \}/.test(mcpSrc), '成功返回形态未变：content[0].text = JSON.stringify(data,null,2)（提取为 result 变量，不回退 Beta.451/507）');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 返回体经 done() 收尾（现代补 resultType，旧代原样）——断言改为 done({ jsonrpc, id, result }) 形态，result 内容判据不改 */
ok(/return done\(\{ jsonrpc: '2\.0', id, result \}\)/.test(mcpSrc), '出参现场后经 done() 原样返回 result（返回体零改动）');

/* ---------- ⑦ 台账 + 注册 ---------- */
const ledger = fs.readFileSync(path.join(ROOT, 'electron/verify/attribution-ledger.mjs'), 'utf8');
ok(/511:\s*'hy4flash-free'/.test(ledger), 'ROUND_MODEL[511] 已登记');
ok(/beta511-mcp-result-shape-trace\.test\.mjs/.test(ledger), 'R511 段注册');
const runner = fs.readFileSync(path.join(ROOT, 'scripts/run-tests.mjs'), 'utf8');
ok(/beta511-mcp-result-shape-trace\.test\.mjs/.test(runner), 'run-tests 注册契约');

done();
