/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 新建契约：
 *   账户级可选「登录绑定本机」（mac_bound）—— MAC 绑定由硬性改为可按账户关闭，换机可凭密码登录。
 *
 * 概念对齐（concept-web-align）：
 *   · 「device binding / machine binding」= 把账号与一台设备的硬件标识（MAC）绑定的认证策略；
 *     业界（VPN 零信任、企业管理）通常是**管理员策略可配**、不是写死的硬约束；
 *     单机个人软件里做成「账户级可选」正对应这个语义：默认开启（安全优先），
 *     用户自己关掉后换机只验密码。
 *   · 参照既有「账户级设置」模式（Beta.348 ui_theme/ui_lang 在 accounts 表的同账户列）：
 *     开关值放 accounts.mac_bound（默认 1），不落业务库 settings —— 登录时业务库还没开。
 *
 * 运行：node electron/verify/beta543-mac-bind-optional.test.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const require = createRequire(import.meta.url);

const db = require(path.join(ROOT, 'electron/db.js'));
const accounts = require(path.join(ROOT, 'electron/db/accounts.js'));

const QA = [
  { q: 'q1', a: 'a1' },
  { q: 'q2', a: 'a2' },
  { q: 'q3', a: 'a3' }
];
const HOME = 'AA:BB:CC:DD:EE:01';
const OTHER = 'FF:FF:00:00:EE:02';

function resetAll() {
  try {
    db.closeDb();
  } catch (e) {
    /* 未开库 */
  }
  try {
    accounts.closeIndex();
  } catch (e) {
    /* 同上 */
  }
}

async function freshRoot() {
  resetAll();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-macbind-'));
  await accounts.openIndex(root, crypto.randomBytes(32));
  return root;
}

function mk(name, mac, extra = {}) {
  return accounts.createAccount({ name, mac, password: 'pw123456', secQa: QA, encrypted: 0, ...extra });
}

/* ================= 1. 数据层：列、默认值、判据与开关 ================= */
section('1. accounts.mac_bound 列 + 默认开启 + isMacBound/setMacBound');
{
  await freshRoot();
  const a = mk('甲', HOME);

  /* 新账户默认开启绑定（存量行为不变） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.543 · 验新账户默认开启绑定 */
  ok(accounts.isMacBound(accounts.getAccount(a.id)) === true, '① 新账户默认 mac_bound 开启');

  /* 默认开启时：本机 MAC 可登录，别机 MAC 被拦（MAC_BOUND） */
  ok(accounts.verifyLogin('甲', HOME, 'pw123456').id === a.id, '② 默认开启：本机 MAC 登录通过');
  let blocked = null;
  try {
    accounts.verifyLogin('甲', OTHER, 'pw123456');
  } catch (e) {
    blocked = e;
  }
  ok(blocked && blocked.code === 'MAC_BOUND', '③ 默认开启：别机 MAC 登录被拦（MAC_BOUND）');

  /* 关闭绑定后：别机 MAC 凭正确密码可登录；错密码照样不行 */
  const off = accounts.setMacBound(a.id, false);
  ok(accounts.isMacBound(off) === false, '★ ④ setMacBound(false) 后 isMacBound 为 false');
  ok(accounts.verifyLogin('甲', OTHER, 'pw123456').id === a.id, '★ ⑤ 关闭绑定后：别机 MAC + 正确密码可登录');
  let wrong = null;
  try {
    accounts.verifyLogin('甲', OTHER, 'bad-password');
  } catch (e) {
    wrong = e;
  }
  ok(wrong && String(wrong.message) && wrong.code !== 'MAC_BOUND', '★ ⑥ 关闭绑定后错密码仍被拒（只跳过 MAC，不跳过密码）');

  /* 再开回来：恢复原行为 */
  accounts.setMacBound(a.id, true);
  let blocked2 = null;
  try {
    accounts.verifyLogin('甲', OTHER, 'pw123456');
  } catch (e) {
    blocked2 = e;
  }
  ok(blocked2 && blocked2.code === 'MAC_BOUND', '★ ⑦ 重新开启后：别机 MAC 再次被拦（开关可逆）');
  resetAll();
}

/* ================= 2. 存量库：老库没有 mac_bound 列 → 补列且默认 1 ================= */
section('2. 迁移：老库补 mac_bound 列，缺省/空值按 1（绑定）处理');
{
  await freshRoot();
  const raw = accounts._idxForTest();
  /* 模拟老库行：不带 mac_bound 插入（列缺省用 DEFAULT 1） */
  raw.run(
    "INSERT INTO accounts(id,name,mac,pass_hash,sec_qa,encrypted,created_at) VALUES(?,?,?,?,?,0,?)",
    ['OLD0000001', '老用户', HOME, 'x', '[]', '2025-01-01T00:00:00.000Z']
  );
  accounts.persistIdx();
  const row = accounts.getAccount('OLD0000001');
  ok(row.mac_bound === 1 || row.mac_bound === '1', '★ ① 经 DEFAULT 1 补列的老行 mac_bound = 1（默认仍绑定）');
  ok(accounts.isMacBound(row) === true, '② 未显式设置过开关的账户按绑定处理（零迁移）');

  /* 判据兜底：字段缺失/空值也按「绑定」而非「关闭」 */
  ok(accounts.isMacBound({ mac: HOME }) === true, '★ ③ 列缺失时 isMacBound 偏安全（按开启）');
  ok(accounts.isMacBound(null) === true, '④ null 账户按开启');
  ok(accounts.isMacBound({ mac_bound: 0 }) === false, '⑤ 显式 0 才视为关闭');
  resetAll();
}

/* ================= 3. IPC：get/set 通道（验密后才改）+ preload 桥 ================= */
section('3. IPC：users:getMacBound / users:setMacBound 与 preload');
{
  const ipc = read('electron/ipc/auth.js');
  ok(ipc.includes("handle(\n    'users:getMacBound'") || ipc.includes("'users:getMacBound'"), '★ ① auth.js 注册 users:getMacBound');
  ok(ipc.includes("'users:setMacBound'"), '★ ② auth.js 注册 users:setMacBound');
  ok(/verifyPassword\(uid, pass\)/.test(ipc), '★ ③ setMacBound 先验当前登录密码，验不过抛错');
  ok(/isMacBound/.test(ipc) && /setMacBound/.test(ipc), '④ IPC 走 accounts 的单一判据/写法');

  const pre = read('electron/preload.js');
  ok(/getMacBound:\s*p => call\('users:getMacBound', p\)/.test(pre), '⑤ preload 暴露 getMacBound');
  ok(/setMacBound:\s*p => call\('users:setMacBound', p\)/.test(pre), '⑥ preload 暴露 setMacBound');

  /* 登录门 / boot 载荷 / accounts:list 三处都带 macBound（前端才能显示开关状态） */
  const boot = read('electron/ipc/boot.js');
  ok(/macBound:\s*db\.accounts\.isMacBound\(a\)/.test(boot), '★ ⑦ boot gate 账户列表带 macBound');
  ok(/macBound:\s*ACC\(\)\.isMacBound\(a\)/.test(ipc), '★ ⑧ accounts:list 带 macBound');
  /* finishLogin 返回载荷带 macBound */
  ok(/macBound:\s*ACC\(\)\.isMacBound/.test(ipc), '⑨ 登录载荷带 macBound');

  /* 主进程状态 account 带 macBound（设置页开关读 store.user.macBound） */
  const ks = read('electron/keystore.js');
  ok(/macBound:\s*db\.accounts\.isMacBound\(account\)/.test(ks), '★ ⑩ state.account 注入 macBound');

  /* verifyLogin 的 MAC 校验走 isMacBound 判据，不再直接比较 */
  const acc = read('electron/db/accounts.js');
  ok(/if \(isMacBound\(a\) && a\.mac !== mac\)/.test(acc), '★ ⑪ verifyLogin 改为 isMacBound(a) && a.mac !== mac');
  resetAll();
}

/* ================= 4. UI：设置页开关行 + 密码验证弹窗 + 登录门徽标 ================= */
section('4. 界面：AccountSection 开关、VerifyPassModal、UserGate 徽标');
{
  const sec = read('src/components/settings/AccountSection.vue');
  ok(/macBindTitle/.test(sec) && /macBindDesc/.test(sec), '★ ① AccountSection 有绑定开关行（标题/说明走 i18n）');
  ok(/askToggleMacBind/.test(sec) && /submitMacBind/.test(sec), '② 切换前经 askToggleMacBind → submitMacBind');
  ok(/VerifyPassModal/.test(sec), '★ ③ 切换使用 VerifyPassModal 验当前密码');
  ok(/A\.setMacBound\(\{ macBound: want, password \}\)/.test(sec), '④ 提交调 A.setMacBound({macBound, password})');
  ok(/store\.user\.macBound/.test(sec), '⑤ 状态读 store.user.macBound（与登录载荷同源）');

  const modal = read('src/components/settings/VerifyPassModal.vue');
  ok(/SecretInput/.test(modal), '★ ⑥ 密码框复用 SecretInput（默认遮蔽可揭示）');
  ok(/emit\('confirmed', password\.value\)/.test(modal), '⑦ 确认时把密码交回调用方验');

  const gate = read('src/components/UserGate.vue');
  ok(/u\.macBound === false/.test(gate) && /macBindOff/.test(gate), '★ ⑧ 登录门对已关闭绑定的账户打徽标');
  ok(/e\.code === 'MAC_BOUND'/.test(gate), '⑨ 登录门仍保留 MAC_BOUND → 改绑引导（默认开启时那条路径不变）');

  /* 样式：新增 modal 不需自写弹窗骨架（复用 Modal） */
  ok(/<Modal\b/.test(modal), '⑩ VerifyPassModal 复用共享 Modal（不退场动画/无障碍规范自造）');
}

/* ================= 5. i18n：12 语 10 键 + 繁体机械转写 ================= */
section('5. i18n：12 语新增 10 键，繁体 = 简体转写');
{
  const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'es', 'it', 'ar', 'is'];
  const KEYS = [
    'macBindTitle', 'macBindOn', 'macBindOff', 'macBindEnable', 'macBindDisable',
    'macBindDesc', 'macBindVerifyTitle', 'macBindVerifyDesc', 'macBindEnabledToast', 'macBindDisabledToast'
  ];
  for (const l of LANGS) {
    const src = read(`src/i18n/parts/settings.${l}.js`);
    const missing = KEYS.filter(k => !new RegExp(`\\b${k}:\\s*'`).test(src));
    ok(missing.length === 0, `settings.${l} 新键齐全${missing.length ? '（缺 ' + missing.join(',') + '）' : ''}`);
  }
  const cn = read('src/i18n/parts/settings.zh-CN.js');
  ok(/macBindTitle:\s*'登录绑定本机'/.test(cn), '★ zh-CN macBindTitle 口径');
  const tw = read('src/i18n/parts/settings.zh-TW.js');
  ok(/macBindTitle:\s*'登錄綁定本機'/.test(tw), '★ zh-TW 由简体机械转写（登錄綁定本機）');
  ok(/macBindDesc:[^\n]*登錄/.test(tw) && /macBindEnabledToast:\s*'已開啟登錄綁定本機'/.test(tw), '繁体与简体同义转写');
  /* 禁用词：繁体里不得出现台湾化意译（沿用 i18n 规矩） */
  for (const bad of ['介面', '檔案', '網路', '資料夾']) {
    ok(!new RegExp(`macBind[^\\n]*${bad}`).test(tw), `繁体新键不含禁用词「${bad}」`);
  }
}

/* ================= 6. 台账 / 注册 ================= */
section('6. run-tests 注册与归因台账');
{
  const rt = read('scripts/run-tests.mjs');
  ok(rt.includes('beta543-mac-bind-optional.test.mjs'), '★ 新契约已注册进 run-tests');
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/543:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 543 型号');
  ok(/const R543\s*=/.test(ledger), 'R543 台账段存在');
}

done();
