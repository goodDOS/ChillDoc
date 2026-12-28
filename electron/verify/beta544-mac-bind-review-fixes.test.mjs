/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 新建契约：
 *   Beta.543「账户级可选登录绑定本机」复审修正。
 *
 * 复审发现三处会在真实使用中咬人的问题（均非"风格意见"，各有可复现路径）：
 *   ① 换机后开启绑定绑回旧 MAC：A 机关闭绑定 → B 机登录 → 在 B 机点「开启绑定」只翻
 *      mac_bound=1，mac 仍记着 A 机地址 → 下次在 B 机登录立刻 MAC_BOUND，还得多走一次改绑。
 *      修正：开启绑定时若当前设备 MAC 与记录不符，同一验密会话内改绑到当前设备（复用 rebindMac）。
 *   ② 开关意图按提交时状态反推：若弹窗期间状态被别处改动会翻反。改为点击时锁定意图。
 *   ③ 登录门「已关闭绑定」徽标借用 .badge-ai 类（AI 测试专用类名/配色），语义错位。新增中性 .badge-off。
 *
 * 运行：node electron/verify/beta544-mac-bind-review-fixes.test.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash） · Beta.544 · 新建契约：Beta.543 MAC 绑定复审修正（换机开启绑定改绑当前设备 / 意图锁定 / 中性徽标） */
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
const HOME = 'AA:BB:CC:DD:EE:11';
const OTHER = 'FF:FF:00:00:EE:22';

function resetAll() {
  try {
    db.closeDb();
  } catch (e) {}
  try {
    accounts.closeIndex();
  } catch (e) {}
}
async function freshRoot() {
  resetAll();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-macfix-'));
  await accounts.openIndex(root, crypto.randomBytes(32));
  return root;
}

section('1. 数据层：换机开启绑定 → 改绑当前设备 → 本机可登录、旧机被拦');
{
  await freshRoot();
  const a = accounts.createAccount({
    name: '甲',
    mac: HOME,
    password: 'pw123456',
    secQa: QA,
    encrypted: 0
  });
  accounts.setMacBound(a.id, false);
  ok(accounts.isMacBound(accounts.getAccount(a.id)) === false, '先关闭绑定（换机前）');
  ok(accounts.verifyLogin('甲', OTHER, 'pw123456').id === a.id, '关闭后：新机器 MAC 可登录');

  /* 模拟 Beta.544 修正后的动作：在 B 机开启绑定 = 改绑 B 机 MAC + 打开开关 */
  accounts.rebindMac(a.id, OTHER, { type: 'password', password: 'pw123456' });
  accounts.setMacBound(a.id, true);

  const row = accounts.getAccount(a.id);
  ok(accounts.isMacBound(row) === true, '开启后开关为开');
  ok(row.mac === OTHER, '★ 绑定 MAC 已改为当前设备（不再停留旧机地址）');
  ok(accounts.verifyLogin('甲', OTHER, 'pw123456').id === a.id, '★ 当前设备（B 机）下次登录直接通过，不再弹 MAC_BOUND');
  let blocked = null;
  try {
    accounts.verifyLogin('甲', HOME, 'pw123456');
  } catch (e) {
    blocked = e;
  }
  ok(blocked && blocked.code === 'MAC_BOUND', '旧设备（A 机）被 MAC_BOUND 拦住');
  const hist = accounts.macHistory(a.id);
  ok(
    hist.history.some(x => x.mac === HOME),
    '★ 改绑留底：旧 MAC 进 mac_history（可追溯设备变更）'
  );
}

section('2. setMacBound 早退判据统一走 isMacBound（单一判据）');
{
  const src = read('electron/db/accounts.js');
  ok(/if \(isMacBound\(a\) === !!on\) return a;/.test(src), '★ 早退用 isMacBound，不再手写 0/1 归一');
  ok(accounts.isMacBound({ mac_bound: '0' }) === false, '字符串 0 也判为关闭（与列读出一致）');
  ok(accounts.isMacBound(null) === true, '缺省行按绑定处理（保守默认）');
}

section('3. IPC：开启绑定在同一验密会话内改绑当前设备并回执 mac/rebound');
{
  const auth = read('electron/ipc/auth.js');
  const i = auth.indexOf("'users:setMacBound'");
  const block = i >= 0 ? auth.slice(i, i + 2600) : '';
  ok(block.length > 0, '（依据）users:setMacBound 处理器存在');
  ok(
    /ACC\(\)\.rebindMac\(uid, keystore\.getMac\(\), \{ type: 'password', password: pass \}\)/.test(block),
    '★ 开启绑定时把 MAC 改绑到当前设备（复用 rebindMac，密码已验）'
  );
  ok(/if \(cur && cur\.mac !== keystore\.getMac\(\)\)/.test(block), '仅当前设备 MAC 与记录不一致时才改绑（同机不产生噪音历史）');
  ok(/let rebound = false;/.test(block) && /rebound = true;/.test(block), '记录本次是否发生改绑');
  ok(
    /return \{ id: row\.id, macBound: ACC\(\)\.isMacBound\(row\), mac: row\.mac, rebound \}/.test(block),
    '★ 回执带 mac 与 rebound（前端就地刷新绑定地址）'
  );
  ok(/\{ macBound: want, rebound \}/.test(block), '审计 detail 记录 rebound');
}

section('4. 前端：点击即锁定开关意图；开启后刷新绑定 MAC');
{
  const sec = read('src/components/settings/AccountSection.vue');
  ok(/const pendingMacBind = ref\(null\)/.test(sec), '新增 pendingMacBind 暂存意图');
  ok(/pendingMacBind\.value = store\.user\.macBound === false;/.test(sec), '★ 点开关时记录目标状态（关→开 true / 开→关 false）');
  ok(
    /const want = pendingMacBind\.value !== null \? pendingMacBind\.value : !!\(store\.user && store\.user\.macBound === false\);/.test(sec),
    '★ 提交按点击时锁定的意图，不再按提交时状态反推'
  );
  ok(/if \(r && r\.mac\) store\.user\.mac = r\.mac;/.test(sec), '★ 成功后就地刷新 store.user.mac（页面绑定地址紧跟）');
  ok(/pendingMacBind\.value = null;/.test(sec), '提交成功/关闭弹窗均清空待定意图');
}

section('5. 登录门徽标语义：.badge-off 不再借用 .badge-ai');
{
  const gate = read('src/components/UserGate.vue');
  ok(
    /u\.kind === 'human' && u\.macBound === false[^\n]*class="badge-off"/.test(gate),
    '★ 「已关闭绑定」徽标改用中性 .badge-off'
  );
  ok(
    !/u\.macBound === false[^\n]*badge-ai/.test(gate),
    '不再把 .badge-ai（AI 测试徽标）挪作登录绑定状态'
  );
  const css = read('src/styles/components.css');
  ok(/\.badge-off \{/.test(css), '.badge-off 样式已上收共享层');
  ok(/\.badge-off \{[^}]*var\(--text-2\)[^}]*var\(--surface-2\)/.test(css), '.badge-off 走主题变量（随主题联动，无硬编码色值）');
}

done();
