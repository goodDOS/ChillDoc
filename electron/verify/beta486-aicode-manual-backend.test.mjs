/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.486 · 本契约文件：AI 操作码人工设置——后端能力（DB+IPC） */
/**
 * Beta.486 · AI 操作码改为人工设置（全套移植人工操作码功能）· 后端部分。
 *
 * 概念对齐：step-up authentication（重置凭据前二次验证身份）——人工操作码 opcode:issue 已有完整实现：
 *   首次设置(自填码+重复)、重置(当前码/密码/安全问答 + 新码+重复)、格式校验、一次性展示。
 *   参考项目内 electron/ipc/opcode.js + src/utils/opcodeIssue.js 的既有模式（本案以其为权威源，不另造规则）。
 *   MCP 侧 clientInfo/serverInfo 自报身份已由 Beta.485 处理，与本轮无关。
 *
 * 全局思维（global-thinking-code）：人工码 resetOpCodeByPassword/Answers 写死 op_code 列，
 *   若给 AI 码再写一套写 ai_code 列的函数 = 重复实现。抽 resetCodeByIdentity(id, col, hintCol, by, credential, want)
 *   作单一来源，两种码都是参数不同。验证原函数签名保持不变（调用方不感知）。
 *
 * 决策（用户拍板）：全套含验身份（当前AI码/密码/安全问答），保留 AI 码的风险确认与启用开关。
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

section('1. DB 单一来源：按身份重置任意凭据列');
const acc = strip(read('electron/db/accounts.js'));
ok(/function resetCodeByIdentity\s*\(/.test(acc), '★ accounts.js 有 resetCodeByIdentity 单一来源');
const rc = /function resetCodeByIdentity\s*\([^)]*\)\s*\{([\s\S]*?)\n\}/.exec(acc);
const rcBody = rc ? rc[1] : '';
ok(/by === 'current'/.test(rcBody) && /verifyCode/.test(rcBody), '★ current 分支用 verifyCode 验当前码');
ok(/by === 'password'/.test(rcBody) && /verifyPassword/.test(rcBody), '★ password 分支验登录密码');
ok(/by === 'answers'/.test(rcBody) && /verifyAnswersOrThrow|answersMatch/.test(rcBody), '★ answers 分支验安全问答');
ok(/writeCode\(id, col, hintCol/.test(rcBody), '★ 写库用参数化的 col/hintCol（不写死 op_code）');
// 两种码都走单一来源
ok(/resetOpCodeByPassword[\s\S]{0,200}resetCodeByIdentity/.test(acc) || /function resetOpCodeByPassword[\s\S]{0,120}resetCodeByIdentity/.test(acc), '人工码 password 重置走单一来源');
ok(/function resetAiCodeByIdentity|resetAiCodeByIdentity/.test(acc), '★ AI 码有按身份重置入口');
// 原签名保持（调用方不感知）
ok(/function resetOpCodeByPassword\(id, password, want\)/.test(acc), '人工码原函数签名保持');
ok(/function resetOpCodeByAnswers\(id, answers, want\)/.test(acc), '人工码原函数签名保持');

section('2. IPC aicode:status 补可重置途径');
const ipc = strip(read('electron/ipc/aicode.js'));
ok(/canResetByPwd/.test(ipc) && /canResetByAnswers/.test(ipc), '★ aicode:status 返回 canResetByPwd/canResetByAnswers（弹窗据此选身份方式）');

section('3. IPC aicode:reset 支持验身份分支');
const reset = /handle\('aicode:reset'[\s\S]*?\n {2}\}\);/.exec(ipc);
const rb = reset ? reset[0] : '';
ok(/by === 'current'/.test(rb), '★ reset 支持 by=current（验当前AI码）');
ok(/by === 'password'/.test(rb), '★ reset 支持 by=password');
ok(/by === 'answers'/.test(rb), '★ reset 支持 by=answers');
ok(/resetAiCodeByIdentity|verifyAiCode/.test(rb), '★ reset 走 AI 码身份验证（非直接写库）');
ok(/normalizeOpCode\(want\)/.test(rb), '自定义码经过格式校验（不静默生成随机码）');

section('4. DB 导出新能力');
ok(/resetAiCodeByIdentity/.test(acc), 'resetAiCodeByIdentity 已定义/导出');
ok(/verifyAiCode/.test(acc), 'verifyAiCode 可供 current 分支使用');

section('5. 台账与编排');
const ledger = strip(read('electron/verify/attribution-ledger.mjs'));
ok(/const R486 = \[/.test(ledger), 'R486 段清单存在');
ok(/\.\.\.R485,\s*\.\.\.R486/.test(ledger), 'R486 并入 LEDGER');
ok(/beta486-aicode-manual-backend\.test\.mjs/.test(read('scripts/run-tests.mjs')), '本契约注册进 run-tests.mjs');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
