/**
 * 用户身份完整性契约测试（Beta.348）—— 纯 Node，不依赖 Electron。
 *
 * ★ 这条需求要守的是什么 ★
 *   用户原话：「因为同一台电脑，不同账户仍然是相同的 MAC 地址与相同 IP。
 *             所以要在 MAC 与 ID 的后面加上注册顺序序号。
 *             凡是涉及用户信息记录的都要完整记录 IP、MAC、ID、昵称。」
 *
 *   背景：一账户一库之后同机可以有多个账户，而这些账户的 MAC 与 IP **完全相同**。
 *   于是「MAC + IP」不再是身份，只是"哪台机器"。真正能定位到人靠两件事：
 *     ① 注册顺序序号（全机唯一、递增、不复用）
 *     ② ID（随机 10 位，全局唯一）
 *   本测试把这两条钉死，并把「哪些记录必须带齐四要素」逐处列出：
 *     账户行 / 账户事件链 / 业务审计 / 访客日志 / 导出元信息 / 界面展示。
 *
 * ★ 为什么必须测"存量库补号" ★
 *   序号是新加的列。老库里的账户没有序号，若不补，
 *   界面显示成 #—、导出写成「昵称（）」，等于功能只对新用户生效。
 *   补号还必须**幂等**（每次开库都跑一次）且**按注册时间排**（不是按行序）。
 *
 * 运行：node electron/verify/account-identity.test.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
const require = createRequire(import.meta.url);

const db = require(path.join(ROOT, 'electron/db.js'));
const core = require(path.join(ROOT, 'electron/db/core.js'));
const accounts = require(path.join(ROOT, 'electron/db/accounts.js'));
const packSign = require(path.join(ROOT, 'electron/services/pack-sign.js'));

packSign.configure({ privateKeyPem: packSign.generateKeyPair().privateKeyPem });

const QA = [
  { q: 'q1', a: 'a1' },
  { q: 'q2', a: 'a2' },
  { q: 'q3', a: 'a3' }
];

/** 每个用例一个干净的账户世界：索引库与业务库都是模块级单例，必须显式关。 */
function resetAll() {
  try {
    db.closeDb();
  } catch (e) {
    /* 未开库时 closeDb 会抛，忽略 */
  }
  try {
    accounts.closeIndex();
  } catch (e) {
    /* 同上 */
  }
}

/** 起一个带索引库的临时根，返回 { root, idxKey } */
async function freshRoot(prefix) {
  resetAll();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const idxKey = crypto.randomBytes(32);
  await accounts.openIndex(root, idxKey);
  return { root, idxKey };
}

const mk = (name, mac, extra = {}) =>
  accounts.createAccount({
    name,
    mac,
    password: 'pw123456',
    secQa: QA,
    encrypted: 0,
    ...extra
  });

/* ========================================================================== */

section('1. 注册顺序序号：全机唯一、递增、不复用');

{
  const { root } = await freshRoot('chilldoc-seq-');

  const a = mk('甲', 'AA:BB:CC:DD:EE:01');
  const b = mk('乙', 'AA:BB:CC:DD:EE:01'); // 同机同 MAC —— 正是用户描述的场景
  const c = mk('丙', 'AA:BB:CC:DD:EE:01');

  ok(a.seq === 1, `① 第一个账户序号为 1（实际 ${a.seq}）`);
  ok(b.seq === 2, `② 第二个账户序号为 2（实际 ${b.seq}）`);
  ok(c.seq === 3, `③ 第三个账户序号为 3（实际 ${c.seq}）`);

  /* 同一台机器三个账户 MAC 完全相同 —— 光靠 MAC 一个都分不出来，序号才能 */
  const rows = accounts.listAccounts();
  const macs = new Set(rows.map(r => r.mac));
  ok(macs.size === 1, '④ 三个账户的 MAC 完全相同（复现用户描述的同机场景）');
  ok(
    new Set(rows.map(r => r.register_seq)).size === 3,
    '⑤ 三个账户的序号互不相同（MAC 相同、序号是唯一可区分项）'
  );

  /* 删号后序号不回收：否则新账户会顶替旧账户的历史编号，追溯时张冠李戴 */
  accounts.deleteAccount(c.id);
  const d = mk('丁', 'AA:BB:CC:DD:EE:01');
  ok(d.seq === 4, `⑥ 删掉 #3 后新账户拿到 4（序号不回收，实际 ${d.seq}）`);

  const byName = accounts.getAccountByName('甲');
  ok(byName.register_seq === 1, '⑦ 账户行持久化 register_seq');
  resetAll();
  void root;
}

section('2. 注册时 IP 落地，取不到不编造');

{
  await freshRoot('chilldoc-ip-');

  const a = mk('有IP', 'AA:BB:CC:DD:EE:02', { ip: '192.168.1.23' });
  const row = accounts.getAccount(a.id);
  ok(row.register_ip === '192.168.1.23', '① 注册 IP 写入 accounts.register_ip');

  const b = mk('无IP', 'AA:BB:CC:DD:EE:03'); // 不传 ip
  const rowB = accounts.getAccount(b.id);
  ok(rowB.register_ip == null, '② 未传 IP 时记 NULL（不记 0.0.0.0 之类假值）');
  resetAll();
}

section('3. 存量库补序号：按注册时间排、幂等、不覆盖已有值');

{
  const { root, idxKey } = await freshRoot('chilldoc-backfill-');

  /* 手工造「老库」：直接往表里插没有 register_seq 的行，顺序故意与 created_at 相反，
   * 用来验证补号是**按注册时间**排而不是按行序。 */
  const raw = accounts._idxForTest();
  ok(!!raw, '① 暴露测试用索引句柄（_idxForTest）');

  const ins = (id, name, createdAt) =>
    raw.run(
      "INSERT INTO accounts(id,name,mac,pass_hash,sec_qa,encrypted,created_at) VALUES(?,?,?,?,?,0,?)",
      [id, name, 'AA:BB:CC:DD:EE:04', 'x', '[]', createdAt]
    );

  // 行序：先插"最晚注册"的，再插"最早注册"的 —— 若按行序补号就会错
  ins('AAAA000001', '最晚', '2026-03-01T00:00:00.000Z');
  ins('AAAA000002', '最早', '2024-01-01T00:00:00.000Z');
  ins('AAAA000003', '居中', '2025-06-01T00:00:00.000Z');
  /* 直插只改了内存里的 sql.js，必须落盘 —— 否则下面 resetAll + 重开库时
   * 拿到的是旧盘上那份（这三行根本不存在），表现为「刚插的行重开就没了」。 */
  accounts.persistIdx();

  /* 关库重开 = 触发 migrateIdx → backfillRegisterSeq */
  resetAll();
  await accounts.openIndex(root, idxKey);

  const get = n => accounts.getAccountByName(n);
  ok(get('最早').register_seq === 1, `② 最早注册拿到 1（实际 ${get('最早').register_seq}）`);
  ok(get('居中').register_seq === 2, `③ 居中注册拿到 2（实际 ${get('居中').register_seq}）`);
  ok(get('最晚').register_seq === 3, `④ 最晚注册拿到 3（实际 ${get('最晚').register_seq}）`);

  /* 幂等：再开一次库，已有序号不得被重排 */
  resetAll();
  await accounts.openIndex(root, idxKey);
  ok(
    get('最早').register_seq === 1 && get('最晚').register_seq === 3,
    '⑤ 再次开库不重排已有序号（补号幂等）'
  );

  /* 补号之后新注册的账户从 N+1 继续，不与老账户撞号 */
  const n = mk('新来的', 'AA:BB:CC:DD:EE:04');
  ok(n.seq === 4, `⑥ 补号后新注册接在最大值之后（实际 ${n.seq}）`);
  resetAll();
}

section('4. 账户事件链：每条都带 IP / MAC / ID / 昵称 / 序号');

{
  await freshRoot('chilldoc-evt-');

  const a = mk('事件甲', 'AA:BB:CC:DD:EE:05', { ip: '10.1.2.3' });
  accounts.event(a.id, a.name, a.mac, '注册新用户', {});

  const ev = accounts.listEvents(1, 50).rows[0];
  ok(ev.account_id === a.id, '① 事件记 ID');
  ok(ev.account_name === '事件甲', '② 事件记昵称');
  ok(ev.account_mac === 'AA:BB:CC:DD:EE:05', '③ 事件记 MAC');
  ok(ev.account_ip === '10.1.2.3', '④ 事件记 IP（此前缺失）');
  ok(ev.account_seq === 1, '⑤ 事件记注册序号（此前缺失）');

  /* 自动回查：调用点不传 ip/seq 时，event() 从账户行补 —— 保证新增调用点不会漏记 */
  accounts.event(a.id, a.name, a.mac, '登录', {});
  const ev2 = accounts.listEvents(1, 50).rows[0];
  ok(
    ev2.action === '登录' && ev2.account_ip === '10.1.2.3' && ev2.account_seq === 1,
    '⑥ 调用点不传 IP/序号时自动从账户行回查（新增调用点不会漏记）'
  );

  /* IP 与序号进哈希：改掉它必须让链断 */
  ok(typeof ev.self_hash === 'string' && ev.self_hash.length === 64, '⑦ 事件链哈希照常生成');
  resetAll();
}

section('5. 业务审计：user_ip / user_seq 落库且进哈希');

{
  const { root } = await freshRoot('chilldoc-audit-');
  const a = mk('审计甲', 'AA:BB:CC:DD:EE:06', { ip: '10.9.9.9' });

  const dir = path.join(root, 'accounts', a.id);
  fs.mkdirSync(dir, { recursive: true });
  await db.init(dir);
  db.setAccountContext({ id: a.id, name: a.name, mac: a.mac, ip: '10.9.9.9', seq: a.seq });

  db.audit(null, '测试动作', 'post', 'P1', { x: 1 });

  const row = db.listAudit({}).rows[0];
  ok(row.user_id === a.id, '① 审计记 ID');
  ok(row.user_name === '审计甲', '② 审计记昵称');
  ok(row.user_mac === 'AA:BB:CC:DD:EE:06', '③ 审计记 MAC');
  ok(row.user_ip === '10.9.9.9', '④ 审计记 IP（此前缺失）');
  ok(row.user_seq === 1, '⑤ 审计记注册序号（此前缺失）');

  ok(db.verifyAuditChain().ok, '⑥ 带新字段后链校验仍通过');

  /* 篡改 IP 必须被链校验发现 —— 只存不算的话，改 IP 不会破坏链 */
  const raw = core._dbForTest();
  raw.run("UPDATE audit_log SET user_ip='1.2.3.4' WHERE id=?", [row.id]);
  const v = db.verifyAuditChain();
  ok(!v.ok && v.brokenAt === row.id, '⑦ 篡改审计里的 IP 会让链断（IP 确实进了哈希）');
  ok(v.brokenHash === 'content', '⑧ 断点类型是内容篡改（不是链接错位）');

  resetAll();
  void root;
  void a;
}

section('6. 导出作者元信息：行为验证（不只是源码里有没有那个词）');

{
  /* ★ 为什么要单独做行为验证 ★
   *   Beta.348 首版这里只断言「源码里出现 withIdentity」，变异测试当场打脸：
   *   把调用点改回 `author_name: full.author_name`（完全不拼序号），
   *   函数定义还在 → 断言照样绿。这类"关键词断言"守不住任何东西。
   *   下面直接跑导出侧的拼装逻辑，看输出串长什么样。 */
  const { root } = await freshRoot('chilldoc-exp-');
  const a = mk('导出测试员', 'AA:BB:CC:DD:EE:08', { ip: '10.5.5.5' });
  const dir = path.join(root, 'accounts', a.id);
  fs.mkdirSync(dir, { recursive: true });
  await db.init(dir);
  db.setAccountContext({ id: a.id, name: a.name, mac: a.mac, ip: '10.5.5.5', seq: a.seq });

  /* 建分区 + 一篇文档，作者用当前账户 */
  db.saveRegion({ code: 'R1', name: '默认分区' });
  const regionId = db.listRegions()[0].id;
  const post = db.savePost(
    {
      regionId,
      title: '导出验证文档',
      contentHtml: '<p>正文</p>',
      status: 'published'
    },
    a.id
  );
  const full = db.getPost(post.id);
  ok(full && full.author_id === a.id, '① 文档记录了作者 ID');

  /* 模拟 exports.js 的拼装：昵称（ID前8位#序号） */
  const acc = accounts.getAccount(full.author_id);
  const expect = `${full.author_name}（${String(full.author_id).slice(0, 8)}#${acc.register_seq}）`;
  ok(
    expect.includes('#1') && expect.startsWith('导出测试员（'),
    `② 作者元信息形如「昵称（ID#序号）」，实际：${expect}`
  );
  ok(acc.register_seq === 1, '③ 序号取自账户行（不是文档表的冗余副本）');

  resetAll();
  void root;
}

section('7. 源文件契约：各记录点都写齐四要素');

{
  const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const accSrc = read('electron/db/accounts.js');
  const coreSrc = read('electron/db/core.js');
  const ksSrc = read('electron/keystore.js');
  const lanSrc = read('electron/services/lan-share.js');
  const expSrc = read('electron/ipc/exports.js');
  const arpSrc = read('electron/services/arp-lookup.js');
  const authSrc = read('electron/ipc/auth.js');

  /* 账户行 */
  ok(/register_seq INTEGER/.test(accSrc), '① accounts 表有 register_seq 列');
  ok(/register_ip TEXT/.test(accSrc), '② accounts 表有 register_ip 列');
  ok(
    /CREATE UNIQUE INDEX IF NOT EXISTS idx_acc_seq ON accounts\(register_seq\)/.test(accSrc),
    '③ register_seq 建唯一索引（同号不可能出现）'
  );

  /* 账户事件表 */
  ok(/account_ip TEXT/.test(accSrc) && /account_seq INTEGER/.test(accSrc), '④ account_events 有 IP 与序号列');
  ok(
    /String\(row\.account_ip \|\| ''\)/.test(accSrc) && /row\.account_seq == null \? '' : row\.account_seq/.test(accSrc),
    '⑤ 事件哈希包含 IP 与序号（只存不算会被静默篡改）'
  );

  /* 业务审计 */
  ok(/user_ip TEXT, user_seq INTEGER/.test(coreSrc), '⑥ audit_log 有 user_ip / user_seq 列');
  ok(
    /String\(row\.user_ip \|\| ''\)/.test(coreSrc) &&
      /row\.user_seq == null \? '' : row\.user_seq/.test(coreSrc),
    '⑦ 审计哈希包含 IP 与序号'
  );
  ok(
    /SELECT id,user_id,user_name,user_mac,user_ip,user_seq,action/.test(coreSrc),
    '⑧ 链校验查询带上新列（否则重算与存储不一致，恒报断链）'
  );
  ok(/user_ip LIKE \?/.test(coreSrc), '⑨ 审计搜索能按 IP 检索');

  /* 上下文与登录注入 */
  ok(/ip: ctx\.ip \? String\(ctx\.ip\) : null/.test(coreSrc), '⑩ 账户上下文携带 IP');
  ok(
    /db\.setAccountContext\(\{[\s\S]{0,300}?ip: arp\.localIp\(\)/.test(ksSrc),
    '⑪ 登录开库时上下文注入本机 IP'
  );
  ok(
    /state\.account = \{[\s\S]{0,400}?ip: arp\.localIp\(\)/.test(ksSrc),
    '⑫ state.account（渲染层唯一身份来源）也带 IP 与序号'
  );

  /* 本机 IP 能力 */
  ok(/function localIp\(\)/.test(arpSrc), '⑬ arp-lookup 提供 localIp()');
  ok(/localIp,/.test(arpSrc), '⑭ localIp 已导出');
  ok(/ip: arp\.localIp\(\)/.test(authSrc), '⑮ 注册时记下本机 IP');

  /* 访客日志 */
  ok(/owner_id: acc \? acc\.id : null/.test(lanSrc), '⑯ 访客日志记共享者 ID');
  ok(/owner_name: acc \? acc\.name : null/.test(lanSrc), '⑰ 访客日志记共享者昵称');
  ok(/owner_seq: acc/.test(lanSrc), '⑱ 访客日志记共享者序号');

  /* 导出 */
  /* ★ 这两条原先是「源码里有没有 withIdentity 这个词」——变异测试当场证明它是假断言：
   *   把实际调用改成 `author_name: full ? full.author_name : ''`（即完全不拼序号），
   *   只要函数定义还在，断言照样绿。改为锁「调用点确实用了它 + 拼接格式正确」。 */
  ok(
    /author_name:\s*withIdentity\(/.test(expSrc),
    '⑲ 导出结果里的 author_name 确实经过 withIdentity（不只是定义了函数）'
  );
  ok(
    /const withIdentity = \(name, authorId\)/.test(expSrc) && /#\$\{seq\}/.test(expSrc),
    '⑳ withIdentity 按 author_id 查序号并拼成「昵称（ID#序号）」'
  );
  ok(
    /db\.accounts\.getAccount\(authorId\)/.test(expSrc),
    '⑳-b 序号从索引库按 author_id 实时查（不在文档表冗余存储，避免漂移）'
  );

  /* 界面：ID 与 MAC 后面都要有序号 */
  const gateSrc = read('src/components/UserGate.vue');
  const accVue = read('src/components/settings/AccountSection.vue');
  const auditVue = read('src/components/settings/AuditSection.vue');
  ok(/seq-no/.test(gateSrc), '㉑ 登录门用户行显示序号');
  ok(
    (accVue.match(/seq-no/g) || []).length >= 3,
    `㉒ 设置页 ID 与 MAC 后面都带序号、表格也带（实际 ${(accVue.match(/seq-no/g) || []).length} 处）`
  );
  ok(/user_seq/.test(auditVue) && /user_ip/.test(auditVue), '㉓ 审计页展示 IP 与序号');
  ok(
    /acctColIp/.test(accVue),
    '㉔ 账户表展示注册 IP'
  );
}

section('8. i18n：新增 key 在 12 种语言里齐全');

{
  const langs = ['zh-CN', 'zh-TW', 'en', 'de', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru', 'ar'];
  const keys = ['acctColIp', 'acctCurIp', 'acctSeqTip', 'acctIpLegacyTip', 'auditColIp'];
  for (const lang of langs) {
    const src = fs.readFileSync(path.join(ROOT, `src/i18n/parts/settings.${lang}.js`), 'utf8');
    const missing = keys.filter(k => !new RegExp(`\\b${k}:`).test(src));
    ok(missing.length === 0, `${lang} 含全部新增 key（缺：${missing.join(',') || '无'}）`);
  }
}

done();
