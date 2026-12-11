/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · AI 账户正常账户化契约（Beta.474 反转重写，历史标注保留）
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · 契约随 AI 账户「完全免密」需求反转重写。
 *
 * 【需求演变】
 *   Beta.466：AI 测试隔离账户（免密直进、随机密码一次性展示、无问答、一键清空）。
 *   Beta.471：用户要求「完全等同正常账户」，进入输密码、创建设密码+问答、删除验密。
 *   Beta.474（本轮）：用户明确「取消 AI 测试账户的登录密码体系 — 完全免密」：
 *             创建无需密码/问答、进入免密直进、删除不验密。回到 Beta.466 之前形态，
 *             但保留 Beta.471 的「全权靠 kind 判据」「删除连同文档数据一起删」「12 语齐全」。
 *
 * 【联网对齐（concept-web-align）】
 *   「免密登录 / passwordless」= 以账户身份本身作为授权凭据、不再要求用户记忆口令。
 *   参考 Microsoft passwordless（https://www.microsoft.com/en-us/security/blog/passwordless/）
 *   与 FIDO Alliance（https://fidoalliance.org/passwordless/）：本场景用「本机物理机 + kind=ai-test
 *   唯一身份」替代口令，符合「受控专用账户、减少交互摩擦」的适用条件。
 *
 * 【守住的模型】
 *   ① kind='ai-test' 全机唯一判据不变；
 *   ② createAccount 不变量（密码≥6、3组问答）零改动 —— AI 账户由主进程内部生成强凭据满足它；
 *   ③ users:aiTestCreate 不收用户密码/问答（内部随机生成凭据，不回显）；
 *   ④ users:aiTestEnter 免密直进（按 kind 取账户 → 统一登录收尾）；
 *   ⑤ users:aiTestDelete 不验密（按 kind 删库+删行+审计）；
 *   ⑥ 登录收尾抽单一来源 finishLogin，login/aiTestEnter 共用（no-duplicate-code）；
 *   ⑦ 全权身份仍由 mcp-debug 读 kind；首页说明卡片/侧栏徽标/12 语齐全不回退。
 *
 * 运行：node electron/verify/beta466-ai-test-account.test.mjs
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(import.meta.url.replace('file://', '')), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');

const acc = read('electron/db/accounts.js');
const accCode = strip(acc);
const auth = read('electron/ipc/auth.js');
const authCode = strip(auth);
const keystore = read('electron/keystore.js');
const boot = read('electron/ipc/boot.js');
const preload = read('electron/preload.js');
const gate = read('src/components/UserGate.vue');
const gateCode = strip(gate);
const sidebar = read('src/components/Sidebar.vue');
const sidebarCode = strip(sidebar);
const components = read('src/styles/components.css');

/* ---------- 1. 数据层：kind 列与不变量不变 ---------- */
section('1. 数据层：kind 列与凭据不变量（本轮零改动）');

ok(/add\('kind', "TEXT DEFAULT 'human'"\)/.test(accCode), 'accounts 迁移补 kind 列（缺省 human，存量零迁移）');
ok(/SELECT id,name,mac,register_seq,register_ip,created_at,last_login,encrypted,ui_theme,ui_lang,kind,/.test(accCode), 'listAccounts SELECT 带 kind');
ok(/function getAiTest\(\) \{\s*return get\(`SELECT \* FROM accounts WHERE kind='ai-test' LIMIT 1`\);\s*\}/.test(accCode), 'getAiTest 按 kind 判据取全机唯一沙盒行');
ok(/const accKind = kind === 'ai-test' \? 'ai-test' : 'human';/.test(accCode), 'createAccount 归一 kind');
/* 关键不变量：createAccount 仍强制密码≥6 + 3组问答 —— 免密是「内部生成凭据」，不是「放宽 DB 校验」 */
ok(/if \(pw\.length < 6\) throw new Error\(i18n\.errKey\('settings\.errPassMin6'\)\);/.test(accCode), '★ createAccount 密码≥6 不变量不变（免密账户靠内部生成凭据满足，不放宽 DB）');
ok(/const secJson = normalizeSecQa\(secQa\);/.test(accCode), '★ createAccount 3组问答不变量不变（AI 账户传内部问答满足）');
ok(/\n\s*getAiTest,\n/.test(acc), 'getAiTest 已导出');

/* ---------- 2. IPC：创建 + 免密进入 + 免验密删除 ---------- */
section('2. IPC：创建 / 免密进入 / 免验密删除');

ok(/'users:aiTestCreate'/.test(authCode) && /'users:aiTestEnter'/.test(authCode) && /'users:aiTestDelete'/.test(authCode), '★ 创建/免密进入/删除三条通道已注册');
ok(!/'users:aiTestReset'/.test(authCode), '一键清空通道不复活（删除仍走 aiTestDelete）');
const createBody = authCode.slice(authCode.indexOf("'users:aiTestCreate'"), authCode.indexOf("'users:aiTestEnter'"));
const enterBody = authCode.slice(authCode.indexOf("'users:aiTestEnter'"), authCode.indexOf("'users:aiTestDelete'"));
const deleteBody = authCode.slice(authCode.indexOf("'users:aiTestDelete'"), authCode.indexOf("'accounts:list'"));
ok(/if \(ACC\(\)\.getAiTest\(\)\) throw/.test(createBody), '★ 全机唯一：已存在则拒绝再建');
/* 内部凭据生成：主进程生成强密码 + 3组问答，不收用户传参 */
ok(/randomBytes\(/.test(createBody) || /randomUUID\(/.test(createBody), '★ 创建用随机源生成内部凭据（不向用户要密码）');
ok(/password:\s*[A-Za-z]/.test(createBody) || /password,\s*secQa/.test(createBody) || /internalPass/.test(createBody), '内部生成的密码/问答传给 createAccount（满足 DB 不变量）');
ok(!/p\.password/.test(createBody), '★ 创建不再读取用户传入的 password');
ok(!/p\.secQa/.test(createBody), '★ 创建不再读取用户传入的 secQa');
ok(/kind: 'ai-test'/.test(createBody), '创建时 kind=ai-test');
ok(/finishLogin\(/.test(enterBody), '★ 免密进入复用统一登录收尾 finishLogin（no-duplicate-code）');
ok(/getAiTest\(\)/.test(enterBody), '免密进入按 kind 取账户（不按用户名/密码）');
ok(!/verifyLogin\(/.test(enterBody), '★ 免密进入不验密码（无 verifyLogin）');
ok(!/verifyPassword/.test(deleteBody), '★ 删除不验密码（完全免密）');
ok(/fs\.rmSync\(dir, \{ recursive: true, force: true \}\);/.test(deleteBody), '★ 删除连同文档数据一起删（删库目录）');
ok(/ACC\(\)\.deleteAccount\(row\.id\)/.test(deleteBody), '★ 删除索引行（账户身份彻底移除）');
ok(/if \(state\.account && state\.account\.id === row\.id\) keystore\.closeAccount\(\);/.test(deleteBody), '防御：当前登录的就是它时先关库再删目录');
ok(/'删除 AI 测试账户'/.test(auth), '删除动作进索引事件链 + 业务审计（可追溯）');
/* 单一来源：finishLogin 被 login 与 aiTestEnter 两处调用 */
ok(/async function finishLogin\(/.test(authCode), '★ finishLogin 单一来源存在');
ok((authCode.match(/finishLogin\(/g) || []).length >= 3, '★ finishLogin 被 login + aiTestEnter 共用（定义+2处调用）');

/* ---------- 3. 会话与载荷带 kind（结构性断言不变） ---------- */
section('3. 会话与载荷带 kind');

ok(/kind: account\.kind === 'ai-test' \? 'ai-test' : 'human'/.test(keystore), 'state.account 带 kind');
ok(/kind: a\.kind === 'ai-test' \? 'ai-test' : 'human',/.test(boot), 'boot gate 账户列表带 kind');
ok(/kind: a\.kind === 'ai-test' \? 'ai-test' : 'human',/.test(authCode), 'accounts:list 带 kind');
ok(/kind: ctx\.kind === 'ai-test' \? 'ai-test' : 'human'/.test(read('electron/db/core.js')), 'core.setAccountContext 透传 kind');
ok(/acc\.kind === 'ai-test'/.test(read('electron/services/mcp-debug.js')), '★ mcp-debug.isActive 读账户 kind（全权身份单一判据）');

/* ---------- 4. preload 桥 ---------- */
section('4. preload 桥');

ok(/aiTestCreate: p => call\('users:aiTestCreate', p\)/.test(preload), 'aiTestCreate 桥');
ok(/aiTestEnter:/.test(preload) && /call\('users:aiTestEnter'/.test(preload), '★ aiTestEnter 免密进入桥已恢复');
ok(/aiTestDelete: p => call\('users:aiTestDelete', p\)/.test(preload), 'aiTestDelete 桥');

/* ---------- 5. 登录门：AI 行免密直进 / 一键创建 / 免验密删除 ---------- */
section('5. 登录门');

ok(/function pickUser\(u\)[\s\S]{0,200}u\.kind === 'ai-test'[\s\S]{0,120}aiTestEnter/.test(gateCode), '★ AI 账户行点击走 aiTestEnter 免密直进');
ok(/'ai-row': u\.kind === 'ai-test'/.test(gateCode), '沙盒行带 ai-row 类');
ok(/<em v-if="u\.kind === 'ai-test'" class="badge-ai">/.test(gateCode), '沙盒行文字徽标');
ok(/@click\.stop="askDeleteAi\(u\)"/.test(gateCode), '垃圾桶删除 stop 防冒泡进入');
ok(/class="btn btn-icon ai-wipe"/.test(gateCode) && /:aria-label="t\('settings\.aiTestDelete'\)"/.test(gateCode), '删除按钮 btn-icon 方形 + aria-label/title 齐全');
ok(/class="btn ai-entry"/.test(gate), '创建入口按钮存在');
ok(/async function doAiCreate\(\)/.test(gateCode) && /A\.aiTestCreate\(/.test(gateCode), '★ 创建调 aiTestCreate（不收密码字段）');
ok(!/A\.aiTestCreate\(\{ password:/.test(gateCode), '★ 创建调用不传 password');
ok(/A\.aiTestDelete\(\)/.test(gateCode) || /A\.aiTestDelete\(\{/.test(gateCode), '删除调 aiTestDelete');
ok(!/A\.aiTestDelete\(\{ password: deletePass\.value \}\)/.test(gateCode), '★ 删除不再传密码（无验密）');
ok(/const aiTestUser = computed\(\(\) => users\.value\.find\(u => u\.kind === 'ai-test'\) \|\| null\);/.test(gateCode), 'aiTestUser 从列表派生');
ok(!/aiCreds/.test(gateCode) && !/copyCred/.test(gateCode), '一次性凭据层无残留');

/* ---------- 6. 首页顶部 AI 说明卡片 ---------- */
section('6. 首页说明卡片');
const home = read('src/pages/Home.vue');
ok(/store\.user\.kind === 'ai-test'/.test(home) && /ai-tip-card/.test(home), '★ 首页顶部说明卡片仅 AI 账户显示');

/* ---------- 7. 侧栏身份徽标 + 共享样式单一来源 ---------- */
section('7. 侧栏徽标 + 单一样式');

ok(/<b>\{\{ store\.user\.name \}\}<em v-if="store\.user\.kind === 'ai-test'" class="badge-ai">/.test(sidebarCode), '侧栏显示 AI 测试徽标');
ok(/\.badge-ai \{/.test(components), '.badge-ai 单一来源在 components.css');

/* ---------- 8. i18n：12 语键集一致 + 免密文案 ---------- */
section('8. i18n：12 语键集一致');

const settingsLangs = readdirSync(path.join(ROOT, 'src/i18n/parts')).filter(f => /^settings\.[^.]+\.js$/.test(f));
ok(settingsLangs.length === 12, `settings 域文件数=12（实际 ${settingsLangs.length}）`);
for (const key of ['aiTestBadge', 'aiTestDelete', 'aiTestDeleteBody', 'aiTestCreatedTip', 'aiTestDeletedTip', 'aiCreateDesc', 'errAiTestExists', 'errAiTestNoEncryptionChange']) {
  const missing = settingsLangs.filter(f => !new RegExp(key + ':').test(read(`src/i18n/parts/${f}`)));
  ok(missing.length === 0, `12 语 ${key} 全部存在${missing.length ? '，缺：' + missing.join(',') : ''}`);
}
ok(/aiTestBadge: 'AI 測試',/.test(read('src/i18n/parts/settings.zh-TW.js')), '繁体由 sync 机械转写（AI 測試）');

done();
