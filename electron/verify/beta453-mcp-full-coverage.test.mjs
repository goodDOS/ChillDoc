/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 新建契约：
 *   MCP「全量全量全量」补全 —— 点击面可枚举 + 删改前能看见 ID
 *
 * 【为什么这轮还要补】
 *   Beta.452 已把写工具从 2 个扩到 23 个，但「全量」仍有两处名实不符：
 *     ① 点击面是 3 个手写名字（new-post / open-tools / mcp-toggle-pause），
 *        用户说的是「任何…点击」—— 界面上绝大多数按钮 AI 根本点不到；
 *        而且这份名单与模板里的 data-mcp-id 是两份声明，新增按钮必然漏改一处。
 *     ② delete_note / delete_reminder / restore_version 都要求 ID，
 *        却没有 list_notes / list_reminders / list_versions 工具 ——
 *        工具在，输入拿不到，等于不可用（restore_version 的文案还写着「见版本列表」，而列表不存在）。
 *
 * 【本轮定下的模型（不是补丁）】
 *   - 可点性只有一个声明处：模板上的 data-mcp-id。删掉 JS 里的第二份名单。
 *   - 全权调试再放开一档：ui_controls 枚举当前界面所有可见可用按钮，按 ref 点击。
 *     ref = DOM 序号 + 标签哈希；点击前重算比对，界面变了就 STALE，绝不点到别的按钮。
 *   - 普通模式仍只认 data-mcp-id：显式勾选，能力面小；两档边界在主进程与渲染层各挡一次。
 *
 * 运行：node electron/verify/beta453-mcp-full-coverage.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const require = createRequire(import.meta.url);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 本轮契约根路径（台账锚点） */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');

const aiWrite = require(path.join(ROOT, 'electron/services/ai-write.js'));
const mcpDebug = require(path.join(ROOT, 'electron/services/mcp-debug.js'));
const db = require(path.join(ROOT, 'electron/db.js'));
const uiBridge = require(path.join(ROOT, 'electron/services/ui-bridge.js'));
const { TOOLS, TOOL_MAP, READ_ONLY } = require(path.join(ROOT, 'electron/api/tools.js'));
const W = require(path.join(ROOT, 'electron/api/tools-write.js'));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · 全权判据从内存开关改为「当前登录账户 kind==='ai-test'」。
 * 契约不再调用已删除的 enable/disable，改为注入账户上下文切换身份 —— 与产品共用同一条判据链，避免测试与产品断链。 */
const setFullIdentity = on => {
  const cur = db.currentAccount();
  db.setAccountContext({ ...cur, kind: on ? 'ai-test' : 'human' });
};

/* ================= 1. 工具面：四张列表 + ui_controls ================= */
section('1. 工具面补全：删改前能看见 ID，点击前能枚举按钮');
{
  const expected = ['list_trash', 'list_versions', 'list_notes', 'list_reminders', 'ui_controls'];
  for (const n of expected) ok(TOOL_MAP.has(n), `${n} 已登记`);
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 新增 get_theme_tokens（只读），工具 35 → 36。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 删除 export_site 与 get_theme_tokens，工具 36 → 34 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 新增只读长任务 check_archive，工具总数 34 → 35（13 读 + 22 写） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · 新增只读长任务 export_library，工具总数 35 → 36（14 读 + 22 写） */
  ok(TOOLS.length === 36, `工具总数 36（实得 ${TOOLS.length}）`);

  /* 只读工具不得进 ALLOWED（否则会被要求凭码，且语义上变成「写」） */
  for (const n of ['list_trash', 'list_versions', 'list_notes', 'list_reminders', 'ui_controls']) {
    ok(READ_ONLY.has(n), `${n} 归入只读分类`);
    ok(!aiWrite.ALLOWED.includes(n), `只读工具 ${n} 不在写白名单`);
  }
  /* 每个工具必须有且只有一种归属：要么凭码写，要么只读；两边都不在 = 漏登记 */
  for (const t of TOOLS) {
    const read = READ_ONLY.has(t.name);
    ok(read ? !aiWrite.ALLOWED.includes(t.name) : aiWrite.ALLOWED.includes(t.name), `${t.name} 归属唯一（${read ? '只读' : '写'}）`);
  }

  /* ui_click 必须能收 ref，且不再把 name 写死为必填（全权调试只给 ref） */
  const click = TOOL_MAP.get('ui_click');
  ok(!!click.inputSchema.properties.ref, 'ui_click 有 ref 参数');
  ok(!!click.inputSchema.properties.name, 'ui_click 保留 name 参数');
  ok(!Array.isArray(click.inputSchema.required) || !click.inputSchema.required.includes('name'), 'name 不再是唯一必填（ref 路径可用）');

  /* 描述里不得再抄一份按钮名单：那是第二处真相，新增按钮必然漏改 */
  const desc = String(click.description);
  ok(!/new-post\s*\/\s*open-tools/.test(desc), '★ 工具描述不再硬编码按钮名单');
}

/* ================= 2. 渲染层：可点面枚举（行为级，假 DOM） ================= */
section('2. 可点面枚举与 ref 点击（假 DOM 行为断言）');
{
  /* useUiAct.js 是 ESM、且不依赖任何 import，用 data: 方式加载，避免 Node 把 .js 当 CJS */
  const src = read('src/composables/useUiAct.js');
  ok(!/import\s/.test(src), 'useUiAct 无外部依赖（可独立加载）');
  const mod = await import('data:text/javascript;base64,' + Buffer.from(src, 'utf8').toString('base64'));
  ok(typeof mod.collectControls === 'function', '导出 collectControls');
  ok(typeof mod.clickControl === 'function', '导出 clickControl');

  class FakeBtn {
    constructor(o = {}) {
      this.attrs = Object.assign({}, o.attrs);
      this.classes = new Set(o.classes || []);
      this.label = o.text || '';
      this.disabled = !!o.disabled;
      this.hidden = !!o.hidden;
      this.visible = o.visible !== false;
      this.clicks = 0;
      this.classList = { contains: c => this.classes.has(c) };
    }
    getAttribute(n) {
      return Object.prototype.hasOwnProperty.call(this.attrs, n) ? this.attrs[n] : null;
    }
    get textContent() {
      return this.label;
    }
    getClientRects() {
      return this.visible ? [{}] : [];
    }
    closest(sel) {
      return sel === 'button' ? this : null;
    }
    click() {
      this.clicks++;
    }
  }
  const root = btns => ({ querySelectorAll: () => btns });

  const tagged = new FakeBtn({ attrs: { 'data-mcp-id': 'save' }, text: ' 保存 ' });
  const plain = new FakeBtn({ text: '导出' });
  const danger = new FakeBtn({ text: '彻底删除', classes: ['btn-danger'] });
  const flagged = new FakeBtn({ text: '清空', attrs: { 'data-mcp-danger': '1' } });
  const disabled = new FakeBtn({ text: '禁用', disabled: true, attrs: { 'data-mcp-id': 'dis' } });
  const gone = new FakeBtn({ text: '隐藏', visible: false, attrs: { 'data-mcp-id': 'gone' } });

  const safe = mod.collectControls(root([tagged, plain, danger, disabled, gone]), { any: false });
  ok(safe.mode === 'safe', '普通模式标记为 safe');
  ok(safe.count === 1, `普通模式只列显式标注（实得 ${safe.count}）`);
  ok(safe.controls[0].id === 'save', '普通模式返回 data-mcp-id');
  ok(safe.controls[0].label === '保存', '标签压空白');

  const full = mod.collectControls(root([tagged, plain, danger, flagged, disabled, gone]), { any: true });
  ok(full.mode === 'full', '全权模式标记为 full');
  ok(full.count === 4, `全权模式列全部可见可用按钮（实得 ${full.count}）`);
  ok(full.controls.some(c => c.label === '导出' && !c.danger), '普通按钮被列出且非破坏性');
  ok(full.controls.some(c => c.label === '彻底删除' && c.danger), 'btn-danger 被判为破坏性');
  ok(full.controls.some(c => c.label === '清空' && c.danger), 'data-mcp-danger=1 被判为破坏性');

  /* ref 必须稳定：同一界面两次枚举一致；标签变了 ref 必须变（否则会点到隔壁） */
  const a1 = mod.collectControls(root([tagged, plain]), { any: true }).controls.map(c => c.ref);
  const a2 = mod.collectControls(root([tagged, plain]), { any: true }).controls.map(c => c.ref);
  ok(JSON.stringify(a1) === JSON.stringify(a2), '★ 同一界面重复枚举 ref 稳定');
  plain.label = '导出为 PDF';
  const a3 = mod.collectControls(root([tagged, plain]), { any: true }).controls.map(c => c.ref);
  ok(a3[1] !== a1[1], '★ 标签变化 → ref 变化（防「序号对得上但按钮换了」）');
  plain.label = '导出';

  /* 点击：命中即点；旧 ref 拒绝；普通模式不得用 ref */
  const ref1 = mod.collectControls(root([tagged]), { any: true }).controls[0].ref;
  const hit = mod.clickControl(root([tagged]), ref1, { any: true });
  ok(hit.ok === true && tagged.clicks === 1, '★ 全权模式按 ref 点中目标');
  const stale = mod.clickControl(root([new FakeBtn({ text: '别的按钮' })]), ref1, { any: true });
  ok(stale.ok === false && stale.error === 'STALE', '★ 界面变了 → STALE，不乱点');
  const plainRef = mod.collectControls(root([plain]), { any: true }).controls[0].ref;
  const notAny = mod.clickControl(root([plain]), plainRef, { any: false });
  ok(notAny.ok === false && notAny.error === 'STALE', '★ 普通模式不认未标注按钮的 ref');
}

/* ================= 3. 动作分发：两档边界 ================= */
section('3. runUiAct：普通模式只认 data-mcp-id，ref 仅全权');
{
  const src = read('src/composables/useUiAct.js');
  const mod = await import('data:text/javascript;base64,' + Buffer.from(src, 'utf8').toString('base64'));
  const realDoc = globalThis.document;
  const btn = {
    clicks: 0,
    getAttribute: n => (n === 'data-mcp-id' ? 'new-post' : null),
    closest: () => btn,
    getClientRects: () => [{}],
    disabled: false,
    click() {
      btn.clicks++;
    }
  };
  globalThis.document = { querySelector: () => btn, querySelectorAll: () => [btn] };
  try {
    const ctx = { goto: () => {}, requestNewPost: () => {}, pages: { home: 'home' } };
    const named = await mod.runUiAct({ act: 'click', name: 'new-post' }, ctx);
    ok(named.ok === true && btn.clicks === 1, 'name 路径：按 data-mcp-id 点中');
    const byRef = await mod.runUiAct({ act: 'click', ref: '0-x', any: false }, ctx);
    ok(byRef.ok === false && byRef.error === 'FULL_ONLY', '★ 普通模式 ref → FULL_ONLY');
    const ctl = await mod.runUiAct({ act: 'controls', any: true }, ctx);
    ok(ctl.ok === true && ctl.mode === 'full', 'controls 动作返回 full 列表');
  } finally {
    globalThis.document = realDoc;
  }
}

/* ================= 4. 主进程：全权开关决定 any；错误映射可读 ================= */
section('4. 主进程：AI 全权身份 → any=true；ref 在普通模式被挡');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 权限矩阵默认最严（写关）：
   *   本段验的是全权身份下的 any=true / ref 点击，临时放开矩阵写（矩阵默认最严由 beta548 契约单独验） */
  const ap453 = require(path.join(ROOT, 'electron/services/ai-permission.js'));
  const origDecide453 = ap453.decide;
  ap453.decide = () => ({ allow: true, confirm: false, reason: 'ok', kind: 'write' });
  const realSend = uiBridge.send;
  const realAudit = db.safeAudit;
  const seen = [];
  uiBridge.send = async payload => {
    seen.push(payload);
    if (payload.act === 'controls') return { ok: true, mode: payload.any ? 'full' : 'safe', count: 2, controls: [] };
    return { ok: true, ref: payload.ref, label: '按钮', danger: false };
  };
  db.safeAudit = () => {};
  try {
    setFullIdentity(true);
    ok(mcpDebug.isActive() === true, '★ 注入 AI 账户身份后全权判据生效');
    const full = await W.uiControls({}, 1);
    ok(full.mode === 'full', '★ AI 全权身份下 ui_controls 走 full');
    ok(seen[seen.length - 1].any === true, '★ 主进程把 any=true 传给渲染层');

    const clicked = await W.uiClick({ ref: '3-abc' }, 1);
    ok(clicked.ok !== false && clicked.clicked === '按钮', '★ AI 全权身份下 ref 点击可用（免码）');
    ok(seen[seen.length - 1].any === true, '点击也带 any=true');

    setFullIdentity(false);
    ok(mcpDebug.isActive() === false, '★ 切回真人账户后全权判据失效');
    await W.uiControls({}, 1);
    ok(seen[seen.length - 1].any === false, '★ 切回后 ui_controls 回到 safe');

    const sentBefore = seen.length;
    let msg = '';
    try {
      await W.uiClick({ ref: '3-abc' }, 1);
    } catch (e) {
      msg = String(e.message || '');
    }
    ok(/全权/.test(msg), '★ 普通模式 ref 点击给出可读拒绝（含「全权」）');
    ok(seen.length === sentBefore, '★ 被挡在发往渲染层之前（渲染层根本没收到这条）');
  } finally {
    ap453.decide = origDecide453;
    uiBridge.send = realSend;
    db.safeAudit = realAudit;
    setFullIdentity(false);
  }
}

/* ================= 5. 模板侧：标注仍在，且不再依赖 JS 名单 ================= */
section('5. 模板侧声明');
{
  ok(/data-mcp-id="new-post"/.test(read('src/pages/Home.vue')), '新建按钮仍显式标注');
  ok(/data-mcp-id="mcp-toggle-pause"/.test(read('src/components/McpWorkFloat.vue')), '浮窗暂停按钮仍显式标注');
  ok(!/CLICKABLE/.test(read('src/composables/useUiAct.js')), '★ 渲染层不再维护第二份名字名单');
  /* 全权调试的「任意点击」只在标注之外放开，普通模式不会因为漏标而静默扩权 */
  ok(/if \(!any && !c\.id\) continue/.test(read('src/composables/useUiAct.js')), '★ 普通模式仍只认 data-mcp-id（未标注一律跳过）');
}

done();
