/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · 本契约文件：AI 操作码人工设置——前端弹窗复用 */
/**
 * Beta.487 · 前端：AI 码设置不再一键随机生成，复用全局 OpCodeResetDialog（全套：自填+重复+验身份）。
 *
 * 全局思维/单一来源：OpCodeResetDialog 参数化 kind=opcode|aicode，一套 UI 服务两种码，
 * 不另写一份 AI 码设置弹窗（避免两处表单/校验漂移）。默认 kind=opcode 保持人工码行为不变。
 * 用户拍板：保留 AI 码的风险确认勾选 + 启用开关（AI 码特有护栏，与人工码无关）。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => readFileSync(path.join(ROOT, rel), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');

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

section('1. 全局弹窗状态支持 kind（单一来源）');
const gd = strip(read('src/composables/useGlobalDialogs.js'));
ok(/opcode:\s*\{[^}]*kind:/.test(gd), '★ state.opcode 含 kind 字段');
ok(/kind\s*=\s*'opcode'/.test(gd), 'kind 默认 opcode（人工码行为不变）');
ok(/state\.opcode\.kind\s*=\s*kind/.test(gd), 'openOpcodeReset 写入 kind');

section('2. App.vue 把 kind 传给弹窗');
const app = read('src/App.vue');
ok(/:kind="globalDialogs\.opcode\.kind"/.test(app), '★ App.vue 传 kind 给 OpCodeResetDialog');

section('3. 弹窗按 kind 选 API（一套 UI 两种码）');
const dlg = strip(read('src/components/OpCodeResetDialog.vue'));
ok(/kind:/.test(dlg) && /'opcode'/.test(dlg), '★ 弹窗有 kind prop，默认 opcode');
ok(/kind === 'aicode'/.test(dlg) || /kind === "aicode"/.test(dlg), '★ 按 kind 分流');
ok(/A\.aiCodeStatus\(\)/.test(dlg), 'aicode 分支状态走 A.aiCodeStatus()');
ok(/A\.aiCodeReset\(/.test(dlg), 'aicode 分支提交走 A.aiCodeReset()');
ok(/A\.opcodeStatus\(\)/.test(dlg) && /A\.opcodeIssue\(/.test(dlg), 'opcode 分支仍走原 API（行为不变）');
// current 身份验证（仅 AI 码有「当前AI码」）
ok(/'current'/.test(dlg) && /oldCode/.test(dlg), '★ 弹窗支持 by=current（验当前AI码）');

section('4. AiCodeSection 改用弹窗，保留风险确认+开关');
const sec = strip(read('src/components/settings/AiCodeSection.vue'));
ok(/openOpcodeReset/.test(sec), '★ AiCodeSection 调用全局弹窗');
ok(/kind:\s*'aicode'/.test(sec), '★ 传 kind=aicode');
ok(!/A\.aiCodeReset\(\{\}\)/.test(sec), '不再一键随机生成（空参 reset）');
// 风险确认与开关保留（Beta.523 起风险确认勾选取消：风险列表保留为提示但不拦路；启用开关保留）
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · 用户「取消风险确认」：断言从「ai-ack/acked 保留」改为「风险确认勾选已取消、风险提示保留」 */
ok(!/ai-ack/.test(sec) && !/acked/.test(sec), '★ 风险确认勾选已取消（不再有 acked 拦路）');
ok(/ai-warn/.test(sec) && /aiCodeWarnTitle/.test(sec), '风险提示列表保留（只作提示不拦路）');
ok(/ai-switch/.test(sec) && /st\.allowed/.test(sec), '★ 启用开关保留');

section('5. preload 已支持传参（无需新增通道）');
const pre = read('electron/preload.js');
ok(/aiCodeReset:\s*p\s*=>\s*call\('aicode:reset',\s*p\)/.test(pre), 'aiCodeReset 透传 p（kind 复用现有通道，不新增 IPC）');

section('6. 台账与编排');
const ledger = strip(read('electron/verify/attribution-ledger.mjs'));
ok(/const R487 = \[/.test(ledger), 'R487 段清单存在');
ok(/\.\.\.R486,\s*\.\.\.R487/.test(ledger), 'R487 并入 LEDGER');
ok(/beta487-aicode-manual-frontend\.test\.mjs/.test(read('scripts/run-tests.mjs')), '本契约注册进 run-tests.mjs');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
