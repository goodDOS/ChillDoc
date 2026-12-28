/**
 * AI 专用操作码 · 真库全链路（Beta.332）。
 *
 * 【为什么这一场必须用真库，不能只做静态断言】
 *   本功能的安全承诺是「三把锁都锁上才放行」：
 *     (1) 已设 AI 专用码  (2) 本机开关打开  (3) 码对得上。
 *   静态断言只能证明代码里出现了 `if`，证明不了「换个组合就被拒」。
 *   而这一类缺陷的典型形态恰恰是"看起来有判断、实际某个分支漏了"，
 *   例如开关读了但没短路、码错了仍落库。必须真建库、真设码、真调用，逐条打。
 *
 * 【为什么单独一场而不是并进 mcp-api】
 *   mcp-api 验的是「传输与协议」（HTTP 三道门、JSON-RPC 语义），它甚至不需要真数据库。
 *   这一场验的是「授权与落库」，两者失败原因完全不同，混在一起报红时看不出是哪一类。
 *
 * 运行：node electron/verify/ai-code.test.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setupAccount } from './_acct-fixture.mjs';
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const require = createRequire(import.meta.url);

/* electron 替身：只需要 app.getPath / getVersion 这几个宿主 API */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-aicode-'));
const FAKE = path.join(TMP, 'fake-electron.js');
fs.writeFileSync(
  FAKE,
  `module.exports = {
  app: { getPath: () => ${JSON.stringify(TMP)}, getVersion: () => '0.9.0-TEST' },
  safeStorage: { isEncryptionAvailable: () => false },
  ipcMain: { handle() {} },
  BrowserWindow: class {}
};`
);
const Module = require('module');
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  if (req === 'electron') return FAKE;
  return origResolve.call(this, req, ...rest);
};

/* pack-sign 必须先配一对自造密钥：db.init / persistNow 会对库内容签名，
 * 没有密钥时每次落盘都往 stderr 喷一条 "key not configured"。
 * 这里不读 release-private.pem —— 那是发布方签名，与用户数据签名是两套密钥
 * （见 data-security-rules），测试里混用会掩盖真实的密钥分离问题。 */
const packSign = require(path.join(root, 'electron/services/pack-sign.js'));
packSign.configure(packSign.generateKeyPair());

const db = require(path.join(root, 'electron/db.js'));
const aiWrite = require(path.join(root, 'electron/services/ai-write.js'));
const { TOOL_MAP } = require(path.join(root, 'electron/api/tools.js'));

/* ============ 0. 前置：建库与账号 ============ */
const MAC = 'A-FAKE-MAC-AICODE1';
/* ★ Beta.335 一账户一库：身份在索引库，业务库无 users 表 → 走统一夹具。
 * 顺带把「登录」这一步也去掉了：登录不再是往 settings 写一行 session，
 * 而是打开该账户的库并注入进程内账户上下文（落库的会话可被伪造，故不落库）。 */
const acct = await setupAccount(db, { name: 'AI 码测试员', mac: MAC, prefix: 'chilldoc-aicode-db-' });
const uid = acct.uid;
db.saveRegion({ name: '华东', code: 'HD', color: '#3b6df0' }, uid);
const R = db.listRegions().find(r => r.name === '华东').id;
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 本场验「AI 码三闸」的既有语义（矩阵默认最严与 matrix-denied 由 beta548 契约独立验）——
 *   夹具把矩阵写成「允许写」：defaults.write=true，避免矩阵先判的 matrix-denied 覆盖掉 switch-off/no-code/wrong-code 的原断言顺序。 */
try {
  const ap = require(path.join(root, 'electron/services/ai-permission.js'));
  db.setSettingSafe(ap.KEY, ap.normalize({
    defaults: { read: true, write: true, delete: true, confirmWrite: true, confirmDelete: true },
    regions: {}, fields: {}
  }), uid);
} catch (e) {
  /* 矩阵模块缺失时由 beta548 契约报红，此处不阻断原断言 */
}

/* 登录态：进程内账户上下文（core.currentAccount）*/
const sessionUid = () => {
  const a = db.currentAccount();
  return a ? a.id : null;
};

section('1. 默认态：什么都不做时，AI 一个字也写不进去');
{
  ok(sessionUid() === uid, '已建立登录会话（后续判定的前提）');
  ok(db.hasAiCode(uid) === false, '新账号默认没有 AI 专用码');
  ok(aiWrite.isAllowed() === false, '★ 开关默认关闭（未配置 ≠ 放行）');
  const g = aiWrite.gate(sessionUid(), 'save_post', 'AAAA2222');
  ok(g.ok === false, '★ 默认态下写入被拒');
  ok(g.reason === 'switch-off', `拒绝理由为 switch-off（实得 ${g.reason}）`);

  const st = aiWrite.status(uid);
  ok(st.canWrite === false, 'status.canWrite = false（界面据此显示"AI 只能读取"）');
  ok(st.has === false && st.allowed === false, 'status 如实反映 has=false / allowed=false');
}

section('2. 只设码、不开开关：仍然拒（两把锁必须都开）');
let code;
{
  code = db.resetAiCode(uid, '');
  ok(/^[A-HJ-NP-Z2-9]{8}$/.test(code), `生成的码是 8 位合法字符集（${code}）`);
  ok(db.hasAiCode(uid) === true, 'AI 码已落库');
  const st = aiWrite.status(uid);
  ok(st.has === true && st.allowed === false, 'has=true / allowed=false');
  ok(st.canWrite === false, '★ canWrite 仍为 false —— 只有码没有开关不放行');
  ok(/^\S{2}•{4}\S{2}$/.test(st.mask), `掩码形如 AB••••XY（${st.mask}）`);

  const g = aiWrite.gate(sessionUid(), 'save_post', code);
  ok(g.ok === false && g.reason === 'switch-off', '★ 码正确但开关关着 → 仍拒（顺序上先报开关）');
}

section('3. 只开开关、没有码：拒（另一把锁）');
{
  /* 先模拟"开关打开但没有码"：把码清掉再开闸。
   * 这一步在真实界面里点不到（IPC 会拦），但闸本身必须自己兜住 ——
   * 因为 IPC 是前端入口，而 MCP 走的是另一条路，不经过它。 */
  db.clearAiCode(uid);
  db.setSettingSafe('api.allowAiCode', true, uid);
  ok(aiWrite.isAllowed() === true, '开关已开');
  ok(db.hasAiCode(uid) === false, '此时没有码');
  const g = aiWrite.gate(sessionUid(), 'save_post', code);
  ok(g.ok === false && g.reason === 'no-code', '★ 没有码时报 no-code（提示去设置，而不是"码错了"）');
}

section('4. 两把锁都开 + 码正确：允许写入，且真的落库');
let r_id;
{
  code = db.resetAiCode(uid, '');
  const g = aiWrite.gate(sessionUid(), 'save_post', code);
  ok(g.ok === true, '★ 三条件齐备 → 放行');

  const before = db.countPosts({});
  const tool = TOOL_MAP.get('save_post');
  const r = tool.run(
    {
      title: 'AI 写入的测试文档',
      body_markdown: '# 小标题\n\n正文第一段 **加粗**。\n\n- 甲\n- 乙',
      regionId: R,
      tags: ['AI生成'],
      code
    },
    sessionUid()
  );
  r_id = r.id;
  ok(!!r.id, `写入成功，返回 id=${r.id}`);
  ok(db.countPosts({}) === before + 1, '★ 文档数 +1（真的落了库，不是只返回一个假 id）');

  const p = db.getPost(r.id, { raw: true });
  ok(p.title === 'AI 写入的测试文档', '标题正确');
  ok(/<h1>小标题<\/h1>/.test(p.content_html), 'Markdown 标题转成了 <h1>');
  ok(/<strong>加粗<\/strong>/.test(p.content_html), 'Markdown 粗体转成了 <strong>');
  ok(/<ul><li>甲<\/li><li>乙<\/li><\/ul>/.test(p.content_html), 'Markdown 列表转成了 <ul><li>');
  ok(p.status === 'published', '状态为 published（不是草稿，否则用户在列表里看不到）');
  ok((p.tags || []).includes('AI生成'), '标签已套用（不存在的标签自动创建）');
}

section('5. 码错一位都不行（不能模糊匹配）');
{
  const wrong = code.slice(0, 7) + (code[7] === 'A' ? 'B' : 'A');
  const g = aiWrite.gate(sessionUid(), 'save_post', wrong);
  ok(g.ok === false && g.reason === 'wrong-code', '★ 错一个字符 → wrong-code');
  ok(aiWrite.gate(sessionUid(), 'save_post', '').ok === false, '空码被拒');
  ok(aiWrite.gate(sessionUid(), 'save_post', code.toLowerCase()).ok === true, '小写形态被接受（归一化，不是放宽强度）');
  ok(aiWrite.gate(sessionUid(), 'save_post', code.slice(0, 4) + '-' + code.slice(4)).ok === true, '带连字符被接受（用户手抄形态）');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 用户要求 MCP「全量权力，包括任何删改」，
 * 本节旧口径「删除类工具即使码正确也永远不放」已被推翻。
 * 新口径仍然是一条硬约束，只是换了落点：**删除类不放宽码**——
 *   ① 删除类工具全部登记在工具清单（AI 能调）；
 *   ② 但它们的每一次调用都必须携带正确的码，且全权调试模式同样不免码
 *      （否则用户亲手拆掉了自己设的那道闸）。 */
section('6. 删除类工具已开放，但凭码是唯一闸门（调试模式也不免码）');
{
  for (const t of ['delete_post', 'purge_post', 'delete_region', 'delete_category', 'delete_tag', 'delete_field', 'delete_note', 'delete_reminder']) {
    ok(TOOL_MAP.has(t), `工具清单含 ${t}（Beta.452 开放）`);
    ok(aiWrite.NEEDS_CODE.has(t), `${t} 登记在 NEEDS_CODE`);
    const g = aiWrite.gate(sessionUid(), t, code);
    ok(g.ok === true, `${t} 凭正确码可通过（码是唯二条件之一，另一条是开关）`);
    const bad = aiWrite.gate(sessionUid(), t, 'WRONG123');
    ok(bad.ok === false && bad.reason === 'wrong-code', `★ ${t} 码错则拒`);
  }
  /* Beta.471：全权不再是内存开关，改为「当前登录账户 kind==='ai-test'」判据。
   * 测试用注入账户上下文的方式切换全权身份（不再调用已删除的 enable/disable），
   * 这样契约与产品共用同一条判据链，避免「测试还在测开关、产品已改身份」的断链。 */
  const mcpDebug = require(path.join(root, 'electron/services/mcp-debug.js'));
  const setFullIdentity = on => {
    const cur = db.currentAccount();
    db.setAccountContext({ ...cur, kind: on ? 'ai-test' : 'human' });
  };
  setFullIdentity(true);
  try {
    ok(mcpDebug.isActive() === true, '★ 注入 AI 账户身份后全权判据生效');
    const gd = aiWrite.gate(sessionUid(), 'delete_post', '');
    ok(gd.ok === false, '★ AI 全权身份下 delete_post 仍要求码（不免码）');
    const gsafe = aiWrite.gate(sessionUid(), 'save_post', '');
    ok(gsafe.ok === true && gsafe.fullDebug === true, 'AI 全权身份下非删除类免码（调试摩擦降低）');
  } finally {
    setFullIdentity(false);
  }
}

section('7. 审计：每次凭码写入都能与人工操作区分');
{
  const rows = db.listAudit({ page: 1 }).rows;
  const hit = rows.filter(r => r.action === 'AI 凭码写入');
  ok(hit.length >= 1, `★ 审计里有「AI 凭码写入」记录（${hit.length} 条）`);
  if (hit.length) {
    const d = String(hit[0].detail || '');
    ok(/source=mcp-direct/.test(d), '★ detail 标 source=mcp-direct（可跨语言 grep）');
    ok(/tool=save_post/.test(d), 'detail 带工具名');
    ok(hit[0].entity === 'post', 'entity 指向 post（能追到具体文档）');
    ok(String(hit[0].entity_id) === String(r_id), 'entity_id 是那篇文档的 id');
  }
}

section('8. 换码后旧码立即失效（泄露后的撤销手段）');
{
  const oldCode = code;
  code = db.resetAiCode(uid, '');
  ok(code !== oldCode, '重置生成了不同的码');
  ok(aiWrite.gate(sessionUid(), 'save_post', oldCode).ok === false, '★ 旧码立即失效（这是"泄露了就重置"能成立的前提）');
  ok(aiWrite.gate(sessionUid(), 'save_post', code).ok === true, '新码可用');
}

section('9. 撤销：清空后无法写入，但开关状态保留');
{
  db.clearAiCode(uid);
  ok(db.hasAiCode(uid) === false, '码已清空');
  ok(aiWrite.isAllowed() === true, '开关仍是开着的（撤销码不改开关，避免用户以为是自己关了开关）');
  const g = aiWrite.gate(sessionUid(), 'save_post', code);
  ok(g.ok === false && g.reason === 'no-code', '★ 撤销后写入被拒');
}

section('10. AI 码与人工操作码互不影响（两把钥匙必须分开）');
{
  /* 设人工操作码；重置 AI 码不该动它，反之亦然 */
  const humanCode = db.setOpCode(uid, 'HUMAN234');
  ok(db.hasOpCode(uid) === true, '人工操作码已设');
  const aiCode2 = db.resetAiCode(uid, '');
  ok(db.verifyCurrentOpCode(humanCode).ok === true, '★ 设 AI 码不影响人工码');
  ok(db.verifyAiCode(uid, aiCode2).ok === true, 'AI 码可用');
  ok(db.verifyAiCode(uid, humanCode).ok === false, '★ 人工码不能当 AI 码用');
  ok(db.verifyCurrentOpCode(aiCode2).ok === false, '★ AI 码不能当人工码用（否则一枚泄露等于两枚都丢）');

  const reset = db.setOpCode(uid, 'HUMAN567');
  ok(db.verifyAiCode(uid, aiCode2).ok === true, `换人工码不影响 AI 码（当前人工码 ${reset}）`);
}

section('11. 库锁着时开关读不到 → 当作关闭（读不到 ≠ 放行）');
{
  /* isAllowed 内部 catch 掉异常并返回 false。这里用"清掉 settings 行"模拟读不到：
   * 真实场景是加密库未解锁，getSetting 抛错。两种情况的判据必须一致。 */
  db.setSetting('api.allowAiCode', '');
  const v = db.getSetting('api.allowAiCode');
  ok(v === '' || v === null || v === undefined, '开关键被清成空值');
  ok(aiWrite.isAllowed() === false, '★ 空值视为关闭（不能因为"看起来像真值"就放行）');
}

/* 先等 debounce 的 persist 定时器自己跑完，再删目录。
 * 目录先被删掉时那个定时器会打到不存在的路径并往 stderr 喷一条 ENOENT ——
 * 那是本测试自己的时序问题，不是被测代码的缺陷，不该混进结果里。
 * 500ms 是 core.persist 的 debounce 间隔。 */
await new Promise(r => setTimeout(r, 650));
db.persistNow();
fs.rmSync(TMP, { recursive: true, force: true });
fs.rmSync(acct.root, { recursive: true, force: true });
done();
