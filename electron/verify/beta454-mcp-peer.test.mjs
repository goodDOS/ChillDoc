/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 新建契约：
 *   MCP 浮窗显示「接入程序 + 模型」，MCP 的创建/删改留下程序与模型印记。
 *
 * 【这一轮要守住的三件事】
 *   ① 认人：clientInfo（initialize / 无状态 _meta）、x-mcp-client / x-mcp-model、UA 兜底，
 *      优先级与合并规则必须稳定 —— 后续 tools/call 只带 UA 时不能把 initialize 拿到的程序名冲掉。
 *   ② 印记：MCP 上下文里 savePost 产生的 author_name、post_versions.user_name、audit detail
 *      三处都要带程序与模型；真人操作必须原样回落账户名（不得被上下文污染）。
 *   ③ 诚实：MCP 协议不携带模型，未声明就显示/记录 unset，绝不从 UA 猜。
 *
 * 运行：node electron/verify/beta454-mcp-peer.test.mjs
 */
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const require = createRequire(import.meta.url);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 本轮契约根路径（台账锚点） */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');

const mcpPeer = require(path.join(ROOT, 'electron/services/mcp-peer.js'));
const actorCtx = require(path.join(ROOT, 'electron/services/actor-context.js'));

/* 桩请求：只给 headers，行为与 Node IncomingMessage 的读取面一致 */
function req(headers = {}) {
  return { headers };
}

/* ================= 1. 认人：解析优先级 ================= */
section('1. 接入方解析（header > clientInfo/_meta > UA 兜底）');
{
  /* initialize：协议标准位置 */
  const a = mcpPeer.parse(req({ 'user-agent': 'WorkBuddy/1.2.3 (darwin)' }), {
    method: 'initialize',
    params: { clientInfo: { name: 'WorkBuddy', version: '1.2.3' } }
  });
  ok(a.name === 'WorkBuddy' && a.version === '1.2.3', 'initialize.clientInfo 取到程序名与版本');
  ok(a.via === 'clientInfo', '来源标记为 clientInfo');
  ok(a.model === '', '★ 协议不带模型：未声明时为空（绝不从 UA 猜）');

  /* 无状态版：clientInfo 放进每个请求的 _meta */
  const b = mcpPeer.parse(req({}), {
    method: 'tools/call',
    params: { _meta: { 'io.modelcontextprotocol/clientInfo': { name: 'Claude Desktop', version: '0.9' } } }
  });
  ok(b.name === 'Claude Desktop' && b.version === '0.9', '无状态版 _meta clientInfo 也认');

  /* 显式 header 覆盖 clientInfo（桥接层可用它纠正 undici 这类占位名） */
  const c = mcpPeer.parse(req({ 'x-mcp-client': 'cursor-bridge', 'x-mcp-model': 'gpt-5.2' }), {
    method: 'initialize',
    params: { clientInfo: { name: 'undici', version: '7.0' } }
  });
  ok(c.name === 'cursor-bridge', '★ x-mcp-client 覆盖 clientInfo.name');
  ok(c.model === 'gpt-5.2', '★ x-mcp-model 声明模型');
  ok(c.via === 'header', '来源标记为 header');

  /* _meta 里的模型字段（客户端愿意带就带） */
  const d = mcpPeer.parse(req({}), {
    params: { _meta: { 'io.modelcontextprotocol/model': 'claude-sonnet-4.5' } }
  });
  ok(d.model === 'claude-sonnet-4.5', '★ _meta 模型字段可识别');
  const e = mcpPeer.parse(req({ 'x-mcp-model': 'header-wins' }), {
    params: { _meta: { 'io.modelcontextprotocol/model': 'meta-loses' } }
  });
  ok(e.model === 'header-wins', '★ header 与 _meta 同时给时 header 优先');

  /* 只有 UA：不当成程序名，避免把 undici 写进文档署名；但保留 UA 供兜底展示 */
  const f = mcpPeer.parse(req({ 'user-agent': 'undici/7.3.0' }), { params: {} });
  ok(f.name === '' && f.via === 'ua', '★ 只有 UA 时 name 为空、via=ua（不冒充程序名）');
  ok(f.ua === 'undici/7.3.0', 'UA 原样保留（展示层可标注）');
}

/* ================= 2. 记忆：合并规则与活跃判定 ================= */
section('2. 接入状态合并（后到的 UA 不得冲掉程序名）');
{
  mcpPeer.reset();
  const first = mcpPeer.observe(req({ 'user-agent': 'WorkBuddy/1.2.3' }), {
    method: 'initialize',
    params: { clientInfo: { name: 'WorkBuddy', version: '1.2.3' }, _meta: { model: 'claude-sonnet-4.5' } }
  });
  ok(first.program === 'WorkBuddy 1.2.3', '首次接入记下程序名与版本');
  ok(first.model === 'claude-sonnet-4.5', '首次接入记下模型');
  ok(first.calls === 1, '调用计数从 1 开始');
  ok(first.active === true, '首次接入即活跃');

  /* 后续 tools/call 往往只带 UA（旧客户端不在每请求带 clientInfo） —— 不能把名字冲掉 */
  const second = mcpPeer.observe(req({ 'user-agent': 'undici/7.3.0' }), { method: 'tools/call', params: { name: 'get_post' } });
  ok(second.program === 'WorkBuddy 1.2.3', '★ 后续只带 UA 的请求不覆盖已识别程序名');
  ok(second.model === 'claude-sonnet-4.5', '★ 模型声明同样保留（不因单次缺省而丢失）');
  ok(second.calls === 2, '调用计数累加');

  /* 直接拿 UA 兜底的场景：至少让用户看出是哪个进程在敲 */
  mcpPeer.reset();
  const uaOnly = mcpPeer.observe(req({ 'user-agent': 'node/22.13.0' }), { method: 'tools/call', params: {} });
  ok(uaOnly.program === 'UA node 22.13.0', '★ 无程序名时以「UA 进程」展示（不冒充具体客户端）');
  ok(uaOnly.model === '', '★ 无模型声明时保持空，界面显示未声明');

  /* 署名：写进 author_name / user_name 的字符串 */
  mcpPeer.reset();
  mcpPeer.observe(req({}), {
    method: 'initialize',
    params: { clientInfo: { name: 'WorkBuddy', version: '1.2.3' }, _meta: { model: 'claude-sonnet-4.5' } }
  });
  ok(mcpPeer.displayName() === 'MCP·WorkBuddy 1.2.3/claude-sonnet-4.5', '★ 署名 = MCP·程序 版本/模型');
  mcpPeer.reset();
  mcpPeer.observe(req({}), { method: 'initialize', params: { clientInfo: { name: 'Cursor', version: '1.0' } } });
  ok(mcpPeer.displayName() === 'MCP·Cursor 1.0', '★ 未声明模型时署名不编造型号（只留程序）');
  mcpPeer.reset();
  ok(mcpPeer.displayName() === 'MCP·unknown', '完全没有身份时署名写 unknown（可 grep，不空）');
  ok(mcpPeer.displayName().length <= 80, '署名长度受限（能塞进版本历史一行）');
}

/* ================= 3. 上下文：跨 await 不丢、真人不受影响 ================= */
section('3. 操作来源上下文（异步链路保持）');
{
  const ctx = { source: 'mcp', client: 'WorkBuddy 1.2.3', model: 'claude-sonnet-4.5', displayName: 'MCP·WorkBuddy 1.2.3/claude-sonnet-4.5' };
  const inside = await actorCtx.run(ctx, async () => {
    await Promise.resolve();
    return { name: actorCtx.displayName(), mark: actorCtx.auditMark() };
  });
  ok(inside.name === 'MCP·WorkBuddy 1.2.3/claude-sonnet-4.5', '★ 上下文跨 await 仍在（MCP 工具全是异步）');
  ok(inside.mark && inside.mark.client === 'WorkBuddy 1.2.3', '审计标记带程序名');
  ok(inside.mark && inside.mark.model === 'claude-sonnet-4.5', '审计标记带模型');
  ok(actorCtx.formatAuditMark(inside.mark) === 'by=mcp;client=WorkBuddy 1.2.3;model=claude-sonnet-4.5', '★ 审计后缀格式稳定（可 grep）');

  /* 人类操作：run 之外必须为空，否则真人署名会被 MCP 覆盖 */
  ok(actorCtx.displayName() === '', '★ run 之外 displayName 为空（真人回落账户名）');
  ok(actorCtx.auditMark() === null, '★ run 之外无审计标记（不篡改人类审计格式）');

  /* 注入分隔符：detail 是 `a=b;c=d` 结构，来源字段里的分号必须被清洗 */
  const dirty = await actorCtx.run({ source: 'mcp', client: 'evil;model=fake', model: 'x\ny' }, async () => actorCtx.auditMark());
  ok(!dirty.client.includes(';'), '★ 程序名里的分号被清洗（不能伪造 model 字段）');
  ok(!dirty.model.includes('\n'), '模型里的换行被清洗');

  /* 未声明模型：审计记 unset，而不是空字符串（空串会让 grep 看不出「没声明」） */
  const noModel = await actorCtx.run({ source: 'mcp', client: 'Cursor 1.0' }, async () => actorCtx.auditMark());
  ok(noModel.model === 'unset', '★ 未声明模型时审计记 model=unset');
}

/* ================= 4. 真跑 db：创建/改动的三处印记 ================= */
section('4. 真跑 db：author_name / 版本 user_name / 审计 detail');
{
  const packSign = require(path.join(ROOT, 'electron/services/pack-sign.js'));
  packSign.configure({ privateKeyPem: packSign.generateKeyPair().privateKeyPem });
  const TMP = mkdtempSync(path.join(os.tmpdir(), 'beta454-'));
  let db;
  try {
    db = require(path.join(ROOT, 'electron/db.js'));
    await db.init(TMP);
    const uid = 'u-b454';
    db.setAccountContext({ id: uid, name: '测试员', mac: 'A-FAKE-MAC-B454', ip: '10.0.0.1', seq: 1 });
    db.saveRegion({ name: '测试分区', code: 'B454', color: '#3b6df0' }, uid);
    const rid = (db.listRegions().find(r => r.code === 'B454') || {}).id;
    ok(!!rid, '临时库建成分区');

    mcpPeer.reset();
    mcpPeer.observe(req({}), {
      method: 'initialize',
      params: { clientInfo: { name: 'WorkBuddy', version: '1.2.3' }, _meta: { model: 'claude-sonnet-4.5' } }
    });
    const snap = mcpPeer.snapshot();
    const ctx = { source: 'mcp', client: snap.program, model: snap.model, ua: snap.ua, displayName: snap.displayName };

    /* 创建：必须走 MCP 上下文 */
    const saved = await actorCtx.run(ctx, async () =>
      db.savePost({ regionId: rid, title: 'MCP 建的文档', contentHtml: '<p>正文</p>', contentText: '正文', status: 'published', tags: [], fields: {} }, uid)
    );
    const pid = saved && saved.id;
    ok(!!pid, 'MCP 上下文内建成文档');

    const row = db.getPost(pid);
    ok(row.author_name === 'MCP·WorkBuddy 1.2.3/claude-sonnet-4.5', '★ posts.author_name 留下 MCP 程序与模型印记');

    const ver1 = (db.listVersions(pid) || [])[0] || {};
    ok(ver1.user_name === 'MCP·WorkBuddy 1.2.3/claude-sonnet-4.5', '★ 首个版本的 user_name 同源印记（创建即留痕）');

    const audits = db.listAudit({ page: 1, size: 50 }).rows || [];
    const created = audits.find(x => String(x.action) === '新建文档');
    ok(!!created, '创建动作有审计记录');
    /* detail 有两种形态：db 内部传对象 → JSON 字段；HTTP 层 auditCall 传字符串 → 分号后缀。
     * 这里两种都要认，不能只测一种（server 那条路径正是用户要的「MCP 调用」记录）。 */
    let detailObj = {};
    try {
      detailObj = JSON.parse(String(created && created.detail)) || {};
    } catch (e) {}
    ok(detailObj.by === 'mcp', '★ 审计 detail 带 by=mcp');
    ok(detailObj.client === 'WorkBuddy 1.2.3', '★ 审计 detail 带接入程序');
    ok(detailObj.model === 'claude-sonnet-4.5', '★ 审计 detail 带模型');

    /* 字符串 detail（server.js 的 auditCall 就是这么写的）：验证后缀分支。
     * 必须也在 run 内调用 —— 审计追加来源靠的正是上下文，上下文外调用不追加才是正确行为。 */
    await actorCtx.run(ctx, async () => db.safeAudit(uid, 'MCP 调用', 'api', null, 'source=mcp；tool:save_post；ok；12ms'));
    const callRow = (db.listAudit({ page: 1, size: 50 }).rows || []).find(x => String(x.action) === 'MCP 调用');
    const callDetail = String(callRow && callRow.detail);
    ok(callDetail.includes('by=mcp;client=WorkBuddy 1.2.3;model=claude-sonnet-4.5'), '★ 字符串 detail 追加 by= 后缀（auditCall 路径）');

    /* 修改：版本表再加一条，同样带印记 */
    await actorCtx.run(ctx, async () =>
      db.savePost({ id: pid, regionId: rid, title: 'MCP 改过的文档', contentHtml: '<p>改后</p>', contentText: '改后', status: 'published', tags: [], fields: {} }, uid)
    );
    const vers = db.listVersions(pid) || [];
    ok(vers.length >= 2, '改动产生新版本');
    ok(vers[0].user_name === 'MCP·WorkBuddy 1.2.3/claude-sonnet-4.5', '★ 改动版本同样带 MCP 印记');

    /* 删除：用户明确说的「删改」里的删 —— 审计同样要留得下来路 */
    await actorCtx.run(ctx, async () => db.deletePost(pid, uid));
    const delRow = ((db.listAudit({ page: 1, size: 50 }).rows || []).find(x => String(x.action).includes('删除文档'))) || {};
    let delDetail = {};
    try {
      delDetail = JSON.parse(String(delRow.detail)) || {};
    } catch (e) {}
    ok(delDetail.by === 'mcp' && delDetail.client === 'WorkBuddy 1.2.3' && delDetail.model === 'claude-sonnet-4.5',
      '★ 删除动作的审计带 MCP 程序与模型（删改都留痕）');

    /* 真人路径：上下文之外保存，必须回落账户名 —— 证明印记只跟 MCP 走 */
    const human = db.savePost({ regionId: rid, title: '人写的文档', contentHtml: '<p>人</p>', contentText: '人', status: 'published', tags: [], fields: {} }, uid);
    const hrow = db.getPost(human.id);
    ok(hrow.author_name === '测试员', '★ 真人保存回落账户名（上下文没泄漏）');

    /* 行为级收口：真打一条 initialize 进 HTTP 入口。
     * 这条能一次证明三件事：入口认了人、dispatch 在认人之后、auditCall 与 dispatch 同处一个上下文
     * （若 auditCall 被挪到 run 外，这条审计就没有 client/model —— 结构断言可能漏，行为断言不会）。 */
    const apiServer = require(path.join(ROOT, 'electron/api/server.js'));
    const tokenSvc = require(path.join(ROOT, 'electron/services/api-token.js'));
    const realVerify = tokenSvc.verify;
    tokenSvc.verify = () => true;
    try {
      const postMcp = async payload => {
        const handlers = {};
        let captured = null;
        const fakeReq = {
          url: '/mcp',
          method: 'POST',
          /* actualPort=0 时 hostOk 比对的是无端口形态 */
          headers: { host: '127.0.0.1', authorization: 'Bearer test' },
          setTimeout() {},
          destroy() {},
          on(ev, cb) {
            handlers[ev] = cb;
            return this;
          }
        };
        const fakeRes = {
          headersSent: false,
          writeHead(code, hdrs) {
            this.headersSent = true;
            captured = { code, hdrs };
          },
          end(body) {
            captured = { ...(captured || {}), code: (captured && captured.code) || 200, body: body ? body.toString() : '' };
          }
        };
        const p = apiServer.onRequest(fakeReq, fakeRes);
        /* readBody 在 await 之前同步挂好监听，再喂 body */
        handlers.data(Buffer.from(JSON.stringify(payload)));
        handlers.end();
        await p;
        return captured;
      };

      const resp = await postMcp({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { clientInfo: { name: 'WorkBuddy', version: '9.9' }, _meta: { model: 'probe-model' } }
      });
      ok(resp && resp.code === 200, `HTTP 入口接受 initialize（实得 ${resp && resp.code}）`);
      const latest = ((db.listAudit({ page: 1, size: 20 }).rows || [])[0]) || {};
      const ld = String(latest.detail || '');
      ok(String(latest.action) === 'MCP 调用', '入口调用写了「MCP 调用」审计');
      ok(ld.includes('client=WorkBuddy 9.9'), '★ auditCall 拿得到接入程序（与 dispatch 同处上下文）');
      ok(ld.includes('model=probe-model'), '★ auditCall 拿得到模型（未声明则应为 unset）');
    } finally {
      tokenSvc.verify = realVerify;
    }
  } catch (e) {
    ok(false, 'db 真跑异常：' + (e && e.stack ? e.stack.split('\n')[0] : e));
  } finally {
    try {
      db && db.closeDb && db.closeDb();
    } catch (e) {}
    try {
      rmSync(TMP, { recursive: true, force: true });
    } catch (e) {}
  }
}

/* ================= 5. 接线：入口认人、状态展示、UI 显示 ================= */
section('5. 接线（入口 / 状态 / 两处界面）');
{
  const server = read('electron/api/server.js');
  const observeAt = server.indexOf('mcpPeer.observe(req, msg)');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · dispatch 调用补 era 实参（双时代信封），判据改用前缀定位不写死完整调用 */
  const dispatchAt = server.indexOf('await dispatch(msg');
  ok(observeAt > 0 && dispatchAt > observeAt, '★ 入口先认人再 dispatch（顺序不能反）');

  /* dispatch 与 auditCall 必须在同一个 actorCtx.run 里：只包 dispatch 会让审计丢印记 */
  const runAt = server.indexOf('actorCtx.run(ctx, async () =>');
  const auditAt = server.indexOf('auditCall(method, toolName', runAt);
  ok(runAt > 0 && auditAt > runAt, '★ auditCall 在 actor 上下文内（否则审计缺 by= 印记）');
  ok(/peer=\$\{who\}/.test(server) || /peer=' \+ who/.test(server), '★ 调用日志带 peer（浮窗日志能看到是谁）');

  const ipc = read('electron/ipc/api.js');
  ok(/peer:\s*mcpPeer\.snapshot\(\)/.test(ipc), '★ 状态接口返回 peer 快照');
  ok(/mcpPeer\.reset\(\)/.test(ipc), '★ 登出清接入身份（不跨账户显示）');

  const apiStatus = read('electron/api/server.js');
  ok(/peer:\s*mcpPeer\.snapshot\(\)/.test(apiStatus), '★ server.status 自带 peer（工具页与浮窗同源）');

  const posts = read('electron/db/posts.js');
  ok(/actorCtx\.displayName\(\)/.test(posts), '★ 文档署名读操作来源');
  const core = read('electron/db/core.js');
  ok(/actorCtx\.auditMark\(\)/.test(core), '★ 审计出口统一追加来源');

  const float = read('src/components/McpWorkFloat.vue');
  ok(/status\.peer/.test(float) && /peerText/.test(float) && /modelText/.test(float), '★ 浮窗显示程序与模型');
  ok(/mcpPeerNow/.test(float) && /mcpPeerUnset/.test(float), '★ 浮窗区分当前/上次、未声明如实显示');

  const apiSection = read('src/components/settings/ApiSection.vue');
  ok(/apiPeer/.test(apiSection) && /apiPeerModel/.test(apiSection), '★ 工具页同行显示接入方（不只浮窗）');

  /* i18n 12 语齐全：缺一个语言就会出现中文回退或裸 key */
  const langs = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'ru', 'it', 'ar', 'is'];
  let missTools = 0;
  let missSet = 0;
  for (const l of langs) {
    const tf = read(`src/i18n/parts/tools.${l}.js`);
    const sf = read(`src/i18n/parts/settings.${l}.js`);
    for (const k of ['mcpPeerNow', 'mcpPeerLast', 'mcpPeerNone', 'mcpPeerModel', 'mcpPeerUnset']) {
      if (!new RegExp(`\\b${k}:`).test(tf)) missTools++;
    }
    for (const k of ['apiPeer', 'apiPeerModel', 'apiPeerNone', 'apiPeerUnset']) {
      if (!new RegExp(`\\b${k}:`).test(sf)) missSet++;
    }
  }
  ok(missTools === 0, `★ 浮窗文案 12 语齐全（缺 ${missTools} 条）`);
  ok(missSet === 0, `★ 工具页文案 12 语齐全（缺 ${missSet} 条）`);
  /* 繁体必须是简体逐字转字形（项目既有口径），抽查一条 */
  ok(read('src/i18n/parts/tools.zh-TW.js').includes('當前接入'), '★ 繁体按字形转换（不是台湾化意译）');
}

await done();
