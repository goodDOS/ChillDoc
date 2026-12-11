/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 契约随 AI 账户「正常账户化」重写。
 *
 * 【背景演变】
 *   Beta.467 修的三个沙盒 bug 中，两个的前提随 Beta.471 改变：
 *   · BUG-1「单账户自动选中排除沙盒」——旧因：沙盒免密+随机密码遗忘+无问答，自动选中会死锁。
 *     新因：AI 账户有密码+问答，自动选中落密码步正常，故排除逻辑**故意反转**。
 *   · BUG-3「沙盒禁改密」——旧因：无问答找回，改密即锁死。新因：有问答，改密放开；
 *     但「禁切换加密」保留（为 MCP 无人值守开库）。
 *   · BUG-2「固定 ASCII 名」——前提不变，仍有效。
 *
 * 运行：node electron/verify/beta467-mcp-account-bugs.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');

const gate = read('src/components/UserGate.vue');
const gateCode = strip(gate);
const auth = read('electron/ipc/auth.js');
const authCode = strip(auth);
const security = read('electron/ipc/security.js');
const securityCode = strip(security);

/* ---------- 1. 单账户自动选中：新模型不再排除 AI 账户 ---------- */
section('1. 单账户自动选中（Beta.471 反转 Beta.467 的排除）');

ok(/users\.value\.length === 1/.test(gateCode), '依据：β288 单账户自动选中规则仍在');
ok(/else if \(users\.value\.length === 1\) selected\.value = users\.value\[0\]/.test(gateCode), '★ 单账户统一自动选中（含 AI 账户，落密码步不再死锁）');
ok(!/kind !== 'ai-test'/.test(gateCode), '★ Beta.467 的排除沙盒逻辑已删（死锁根因消失）');
const reloadBlock = gateCode.slice(gateCode.indexOf('async function reloadUsers'), gateCode.indexOf('async function doRegister'));
ok(/selected\.value = users\.value\[0\]/.test(reloadBlock), '自动选中赋值落在 reloadUsers 内');

/* ---------- 2. 固定 ASCII 名（前提不变） ---------- */
section('2. 固定 ASCII 名，不随语言漂移');

ok(/const AI_TEST_ACCOUNT_NAME = 'AI Test Account'/.test(authCode), '★ 账户名固定 ASCII 常量（跨语言一致、落库身份不漂移）');
ok(!/i18n\.t\('sys\.aiTestName'\)/.test(authCode), '主进程不再按语言取账户名');
ok(/name: AI_TEST_ACCOUNT_NAME/.test(authCode), '创建分支使用固定名');
ok(!/pickAiTestName/.test(gateCode + authCode), 'pickAiTestName 助手零死代码');

/* ---------- 3. 改密放开 / 禁加密保留 ---------- */
section('3. 改密放开，禁切换加密保留');

const changeBlock = authCode.slice(authCode.indexOf("handle('users:changePass'"), authCode.indexOf("handle('user:verify'"));
ok(/changePassword\(uid/.test(changeBlock), '★ 改密通道直接改密（AI 账户已放开，与真人同口径）');
ok(!/kind === 'ai-test'/.test(changeBlock), '★ changePass 不再对 ai-test fail-closed（有问答可找回）');

for (const ch of ['security:enable', 'security:disable']) {
  const i = securityCode.indexOf(`handle('${ch}'`);
  ok(i >= 0, `${ch} 通道存在`);
  const block = securityCode.slice(i, securityCode.indexOf("handle('", i + 8));
  ok(/kind === 'ai-test'/.test(block), `★ ${ch} 仍检查 kind（AI 账户为 MCP 无人值守保持不加密）`);
}

/* ---------- 4. 纵深防御：新不变量 ---------- */
section('4. 纵深防御：新不变量仍成立');

ok(/kind: 'ai-test'/.test(authCode), '创建仍显式写 kind=ai-test');
ok(/getAiTest\(\)/.test(authCode), '创建仍按 kind 查全机唯一（固定名不改变唯一性判据）');
ok(/secQa: p\.secQa/.test(authCode), '★ 创建写用户自设问答（不再是 secQa:null）');
ok(/@click\.stop="askDeleteAi\(u\)"/.test(gateCode), '删除按钮仍 stop（不冒泡触发进入）');
ok(/kind === 'ai-test'/.test(read('electron/services/mcp-debug.js')), '全权判据仍读 kind（下游未断链）');

done();
