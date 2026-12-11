/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 契约随 AI 账户「正常账户化」重写。
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 契约随「完全免密」再次改写：
 *   用户要求取消 AI 账户登录密码体系——创建/进入/删除全免密。本契约守住的真实意图不变：
 *   ① 死锁根因从结构上消除（Beta.474：凭据由主进程内部生成、用户零接触，根本不存在「遗忘」）；
 *   ② 旧的「清空重建 / 一次性凭据」残留已清干净；③ 删除通道免验密且彻底；④ 12 语文案切换。
 *   （删除从「验密」改「免验密」是用户明确口径反转，本节断言随之如实改写，意图「彻底删除」不变。）
 *
 * 【背景演变】
 *   Beta.468 修的死锁根因是「沙盒 op_code 随机仅展示一次 + 无问答 + 密码遗忘」，
 *   三条重置路全断，故用「清空即重建凭据」自救。
 *   Beta.471 从结构上消除根因：AI 账户有用户自设密码 + 3 组安全问答。
 *   Beta.474 更彻底：凭据内部生成、用户不接触，创建/进入/删除全免密，连「找回密码」都无需存在。
 *
 * 运行：node electron/verify/beta468-sandbox-wipe-credential-deadlock.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');

const auth = read('electron/ipc/auth.js');
const authCode = strip(auth);
const gate = read('src/components/UserGate.vue');
const gateCode = strip(gate);
const accounts = strip(read('electron/db/accounts.js'));

/* ---------- 1. 死锁根因从结构上消除 ---------- */
section('1. 死锁根因消除：凭据内部生成 + 免密进出，用户零接触');

ok(/const secJson = normalizeSecQa\(secQa\);/.test(accounts), '★ createAccount 仍写 3 组问答（DB 不变量不放宽）');
/* Beta.474：AI 创建不再读 p.secQa，改由主进程内部生成 internalSecQa 满足不变量 */
ok(/secQa: internalSecQa/.test(authCode), '★ 创建时用内部生成问答（不再 secQa:p.secQa，用户零接触）');
ok(/function verifyPassword\(id, pw\)/.test(accounts), 'verifyPassword 存在（真人账户 by=password 重置路仍可用）');
ok(/function recoverByAnswers\(id, answers, newPass\)/.test(accounts), 'recoverByAnswers 存在（真人账户问答找回通道可用）');
ok(/'users:recover'/.test(authCode), 'users:recover 通道注册（真人账户可找回密码）');
ok(/'users:changePass'/.test(authCode), 'users:changePass 通道注册（真人账户改密路径保留）');

/* ---------- 2. 旧的「清空重建」残留清干净 ---------- */
section('2. 旧的清空重建逻辑已清除（不留死代码）');

ok(!/'users:aiTestReset'/.test(authCode), '★ users:aiTestReset 通道已删');
ok(!/resetOpCode/.test(authCode), '★ 清空时重置操作码的逻辑已删');
ok(!/creds/.test(authCode), '★ 主进程不再回传一次性明文凭据');
ok(!/aiCreds/.test(gateCode) && !/copyCred/.test(gateCode), '★ 前端一次性凭据层/复制逻辑已删');
ok(!/aiTestResetCreds|aiTestCredsHint|aiTestResetDone/.test(JSON.stringify(readdirSafe())), '★ i18n 旧清空/凭据文案键已清（12 语，见第 4 节逐语断言）');
function readdirSafe() {
  return ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'is', 'ar', 'it', 'es'].map(l => read(`src/i18n/parts/settings.${l}.js`)).join('\n');
}
ok(!/resetAiTest/.test(gateCode), '前端 resetAiTest 函数已删');

/* ---------- 3. 删除通道：免验密 + 彻底删除（Beta.474 完全免密）---------- */
section('3. 删除通道：免验密 + 连同数据删');

const deleteBody = authCode.slice(authCode.indexOf("'users:aiTestDelete'"), authCode.indexOf("'accounts:list'"));
ok(!/verifyPassword/.test(deleteBody), '★ 删除不验密码（Beta.474 完全免密）');
ok(/getAiTest\(\)/.test(deleteBody), '★ 按 kind 取全机唯一 AI 行（人类账户结构上不可达）');
ok(/fs\.rmSync\(dir, \{ recursive: true, force: true \}\)/.test(deleteBody), '★ 删库目录（连同文档数据）');
ok(/ACC\(\)\.deleteAccount\(row\.id\)/.test(deleteBody), '★ 删索引行（账户身份彻底移除）');
ok(/keystore\.closeAccount\(\)/.test(deleteBody), '删前关库（不在库开着时 rm 目录）');
ok(/persistIdx\(/.test(deleteBody), '删后落盘索引库');
ok(/askDeleteAi/.test(gateCode) && /confirmDeleteAi/.test(gateCode), '前端：垃圾桶 → 确认弹窗 → 免密删除');

/* ---------- 4. 12 语文案：新删除模型 ---------- */
section('4. 12 语文案：新删除模型');

const langs = ['ar', 'de', 'en', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru', 'zh-CN', 'zh-TW'];
for (const l of langs) {
  const s = read(`src/i18n/parts/settings.${l}.js`);
  ok(/aiTestDelete:/.test(s) && /aiTestDeleteBody:/.test(s), `${l}：aiTestDelete / aiTestDeleteBody 存在`);
  ok(!/aiTestResetCredsTitle:|aiTestCredsHint:|aiTestResetDone:/.test(s), `${l}：旧清空/凭据文案已清`);
}

done();
