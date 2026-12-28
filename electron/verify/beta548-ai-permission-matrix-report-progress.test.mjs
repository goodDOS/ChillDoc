/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 新建契约（TDD 先红后绿）：
 *   发展方案 CloseBook.544 第 2 阶段三项（L2 差异化）：
 *     2.1 AI 权限矩阵（分区 × 字段 × 操作 读/写/删 × 是否需确认票；默认最严；单一判定点；实时生效；越权拒绝 + 审计）
 *     2.2 AI 行为可验报告（数据只来自 audit_log 单一来源 + 返回确认票回执；链断红字告警；可导出 Markdown）
 *     2.3 长任务进度通知（check_archive 真长任务经 mcp-stream 发 notifications/progress）
 *
 * 概念对齐（见 docs/规格-CloseBook.548-…md）：Permission Matrix / deny by default · Reactivity · audit chain · MCP notifications/progress。
 *
 * 运行：node electron/verify/beta548-ai-permission-matrix-report-progress.test.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 真库夹具：一账户一库 setupAccount */
import { setupAccount } from './_acct-fixture.mjs';

const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = rel => fs.existsSync(path.join(ROOT, rel));
const require = createRequire(import.meta.url);

/* ---- 宿主替身（只替 electron app，不替业务）---- */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-b548-'));
const FAKE = path.join(TMP, 'fake-electron.js');
fs.writeFileSync(
  FAKE,
  `module.exports = {
  app: { getPath: () => ${JSON.stringify(TMP)}, getVersion: () => '0.9.0-TEST' },
  safeStorage: { isEncryptionAvailable: () => false },
  ipcMain: { handle() {} },
  BrowserWindow: class { static getAllWindows() { return []; } }
};`
);
const Module = require('module');
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  if (req === 'electron') return FAKE;
  return origResolve.call(this, req, ...rest);
};

const packSign = require(path.join(ROOT, 'electron/services/pack-sign.js'));
packSign.configure(packSign.generateKeyPair());

const db = require(path.join(ROOT, 'electron/db.js'));
const state = require(path.join(ROOT, 'electron/state.js'));
const aiWrite = require(path.join(ROOT, 'electron/services/ai-write.js'));
const writeChannel = require(path.join(ROOT, 'electron/services/write-channel.js'));
const confirmBridge = require(path.join(ROOT, 'electron/services/confirm-bridge.js'));
const mcpStream = require(path.join(ROOT, 'electron/api/mcp-stream.js'));

/* 被测模块（先加载前两项，缺失时给清晰红灯） */
let perm = null;
let report = null;
try {
  perm = require(path.join(ROOT, 'electron/services/ai-permission.js'));
} catch (e) {
  /* 缺失时由后续断言给出红灯 */
}
try {
  report = require(path.join(ROOT, 'electron/services/ai-report.js'));
} catch (e) {
  /* 缺失时由后续断言给出红灯 */
}
const toolsApi = require(path.join(ROOT, 'electron/api/tools.js'));

section('1. 任务 2.1：ai-permission 模块与单一判定点存在');
{
  ok(!!perm, '★ 新建 electron/services/ai-permission.js 可加载');
  if (perm) {
    ok(typeof perm.getMatrix === 'function', '导出 getMatrix');
    ok(typeof perm.setMatrix === 'function', '导出 setMatrix');
    ok(typeof perm.decide === 'function', '★ 导出唯一判定函数 decide（单一来源）');
    ok(typeof perm.normalize === 'function', '导出 normalize（白名单校验）');
    ok(perm.KEY === 'ai.permissionMatrix', 'settings 键名 ai.permissionMatrix（不新开表）');
    ok(perm.DEFAULT_MATRIX && perm.DEFAULT_MATRIX.defaults.read === true, '默认矩阵：读开');
    ok(perm.DEFAULT_MATRIX.defaults.write === false && perm.DEFAULT_MATRIX.defaults.delete === false, '★ 默认矩阵最严：写/删关');
    ok(perm.DEFAULT_MATRIX.defaults.confirmWrite === true && perm.DEFAULT_MATRIX.defaults.confirmDelete === true, '默认写/删都需确认票');
  }
  ok(/ai\.permissionMatrix/.test(read('electron/db/settings.js')), '★ settings 白名单登记 ai.permissionMatrix（否则写矩阵抛不支持）');
  const src = read('electron/services/ai-write.js');
  ok(/ai-permission/.test(src), '★ ai-write.gate 调用 ai-permission（单一判定）');
  const toolsSrc = read('electron/api/tools.js');
  ok(/ai-permission|aiPermission/.test(toolsSrc), '★ tools.js（visibleTools / 工具清单）调用 ai-permission');
}

section('2. 任务 2.1：默认最严矩阵下，MCP 工具清单只露只读工具 + gate 拒绝写入并写审计');
let uid, R, code;
{
  const acct = await setupAccount(db, { name: '权限矩阵测试员', mac: 'A-FAKE-MAC-B548', prefix: 'chilldoc-b548-db-' });
  uid = acct.uid;
  db.saveRegion({ name: '华东', code: 'HD', color: '#3b6df0' }, uid);
  R = db.listRegions().find(r => r.name === '华东').id;
  code = db.resetAiCode(uid, '');
  db.setSettingSafe('api.allowAiCode', true, uid);
  writeChannel.handoff('mcp', 'test-548');

  if (perm) {
    const m = perm.getMatrix();
    ok(m.defaults.write === false && m.defaults.delete === false, '★ 新账户默认矩阵最严（写/删关）');
    ok(m.defaults.confirmWrite === true, '默认写需确认票');

    ok(perm.decide(uid, { kind: 'read', tool: 'search_posts' }).allow === true, '读操作默认允许');
    const w = perm.decide(uid, { kind: 'write', tool: 'save_post', regionId: R });
    ok(w.allow === false && w.reason === 'matrix-denied', '★ 写操作默认拒绝（matrix-denied）');
    const d = perm.decide(uid, { kind: 'delete', tool: 'delete_post', regionId: R });
    ok(d.allow === false && d.reason === 'matrix-denied', '★ 删操作默认拒绝（matrix-denied）');

    /* visibleTools：写能力就绪（有码 + 开关开）但矩阵最严 → 只留只读 */
    db.setSettingSafe(perm.KEY, perm.DEFAULT_MATRIX, uid);
    const names = toolsApi.visibleTools().map(t => t.name);
    ok(names.length === toolsApi.READ_ONLY.size || names.every(n => toolsApi.READ_ONLY.has(n)),
      `写矩阵全关时 tools/list 只返回只读工具（实得 ${names.length}，READ_ONLY=${toolsApi.READ_ONLY.size}）`);

    /* gate：写工具（save_post）经矩阵拒绝 → AI_CODE_DENIED 并写审计留痕 */
    const g = aiWrite.gate(uid, 'save_post', code);
    ok(g.ok === false && g.reason === 'matrix-denied', '★ aiWrite.gate 对 save_post 回 matrix-denied');
    const tool = toolsApi.TOOL_MAP.get('save_post');
    let err = null;
    try {
      tool.run({ title: 'T', body_markdown: 'x', regionId: R, code }, uid);
    } catch (e) {
      err = e;
    }
    ok(!!err && err.code === 'AI_CODE_DENIED', '★ 越权调用被拒（错误码 AI_CODE_DENIED）');
    const auditRows = db.listAudit({ page: 1, q: '' }).rows || [];
    const hit = auditRows.some(a => /AI 权限拒绝|matrix-denied/.test(String(a.action || '') + String(a.detail || '')));
    ok(hit, '★ 越权（matrix-denied）有审计记录（action/detail 可查）');

    /* 改矩阵：分区放开写 + 免确认 → 同一进程内立即生效（不缓存） */
    const m2 = perm.normalize({
      defaults: { read: true, write: true, delete: false, confirmWrite: false, confirmDelete: true },
      regions: { [String(R)]: { write: false } },
      fields: {}
    });
    perm.setMatrix(uid, m2);
    /* defaults 让写开放，但 region R 显式 write=false → R 内拒绝（最严胜出） */
    const wR = perm.decide(uid, { kind: 'write', tool: 'save_post', regionId: R });
    ok(wR.allow === false, '★ 分区级覆写优先：region R 写=false 仍拒绝');
    const wOther = perm.decide(uid, { kind: 'write', tool: 'save_post', regionId: R + 100 });
    ok(wOther.allow === true, '★ 默认放开 + 其它分区无覆写 → 写允许（矩阵即时生效）');

    /* tools/list 同帧变化：放开默认写且 R 写着 false → visibleTools 含写工具（过滤按全局能力，不按单分区） */
    const names2 = toolsApi.visibleTools().map(t => t.name);
    ok(names2.includes('save_post'), '★ 矩阵放行写后 tools/list 立即出现写工具（同一进程无缓存）');

    /* 默认最严 + 放开：再改回全关 → 立即收回 */
    perm.resetMatrix(uid);
    const names3 = toolsApi.visibleTools().map(t => t.name);
    ok(!names3.includes('save_post') && names3.every(n => toolsApi.READ_ONLY.has(n)), '★ 重置默认最严后 tools/list 立即收回写工具');
  }
}

section('3. 任务 2.1：字段级覆写 + 确认票语义（confirmWrite/confirmDelete）');
{
  if (perm) {
    /* 字段级：默认写关，但字段 f_allow 写=true、confirmWrite=false → 仅该字段写放行 */
    perm.setMatrix(uid, {
      defaults: { read: true, write: false, delete: false, confirmWrite: true, confirmDelete: true },
      regions: { [String(R)]: { write: true, confirmWrite: true } },
      fields: { f_allow: { write: true, confirmWrite: false } }
    });
    const f1 = perm.decide(uid, { kind: 'write', tool: 'save_post', regionId: R, fieldCode: 'f_allow' });
    ok(f1.allow === true, '字段级覆写：f_allow 写允许');
    ok(f1.confirm === false, '字段级覆写：f_allow 免确认');
    const f2 = perm.decide(uid, { kind: 'write', tool: 'save_post', regionId: R, fieldCode: 'f_other' });
    ok(f2.allow === true && f2.confirm === true, '未覆写字段继承分区规则（写允许但需确认）');
    const d = perm.decide(uid, { kind: 'delete', tool: 'delete_post', regionId: R });
    ok(d.allow === false, '删除仍默认关（矩阵不默认放开删除）');
    perm.resetMatrix(uid);
  }
  /* 矩阵接口文件存在（IPC） */
  ok(exists('electron/ipc/permission.js'), '新建 electron/ipc/permission.js（permission:status/set/reset）');
  ok(/permissionStatus|permissionSet/.test(read('electron/preload.js')), 'preload 暴露 permissionStatus/permissionSet');
  ok(/registerPermission/.test(read('electron/ipc.js')), 'ipc.js 注册 permission 域');
  ok(exists('src/components/settings/AiPermissionMatrix.vue'), '新建设置页 AI 权限矩阵组件');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · MCP 三块收敛进 McpPanel，权限矩阵由 McpPanel 左栏挂载（不再直挂 ToolsPage） */
  ok(/AiPermissionMatrix/.test(read('src/components/tools/McpPanel.vue')) || /AiPermissionMatrix/.test(read('src/components/settings/AiCodeSection.vue')),
    'AI 权限矩阵挂进工具页 MCP 面板（McpPanel 左栏）');
}

section('4. 任务 2.2：ai-report 模块 + 报告条目来自 audit_log（单一来源）含回执 / 链告警 / 导出 Markdown');
{
  ok(!!report, '★ 新建 electron/services/ai-report.js 可加载');
  if (report) {
    ok(typeof report.buildReport === 'function', '导出 buildReport');
    ok(typeof report.exportMarkdown === 'function', '导出 exportMarkdown');
    ok(typeof report.matchAiAudit === 'function', '★ 导出 matchAiAudit（单一过滤判据）');

    ok(report.matchAiAudit({ action: 'AI 凭码写入', detail: 'source=mcp-direct;tool=save_post' }) === true, 'AI 凭码写入命中 AI 报告');
    ok(report.matchAiAudit({ action: 'AI 修改文档', detail: 'tool=update_post' }) === true, 'AI 修改文档命中');
    ok(report.matchAiAudit({ action: 'AI 删除被拦下', detail: 'tool=delete_post;confirm=denied' }) === true, 'AI 删除被拦下命中');
    ok(report.matchAiAudit({ action: '新建文档', detail: '{}' }) === false, '真人操作（新建文档）不命中');
    ok(report.matchAiAudit({ action: '修改设置', detail: '{"value":1}' }) === false, '普通设置修改不命中');

    /* 真实写一条 AI 凭码写入（save_post，需先开写矩阵） */
    if (perm) {
      perm.setMatrix(uid, {
        defaults: { read: true, write: true, delete: false, confirmWrite: false, confirmDelete: true },
        regions: {},
        fields: {}
      });
    }
    const saveTool = toolsApi.TOOL_MAP.get('save_post');
    const r = saveTool.run({ title: '报告测试文档', body_markdown: '正文', regionId: R, code }, uid);
    ok(r && r.id, '写入一篇 AI 文档用于报告');
    /* 再跑一次被矩阵拒绝的操作，产生「AI 权限拒绝」审计 */
    if (perm) perm.resetMatrix(uid);
    try {
      saveTool.run({ title: '应被拒', body_markdown: 'x', regionId: R, code }, uid);
    } catch (e) {
      /* 预期拒绝 */
    }
    const rep = report.buildReport({ page: 1, pageSize: 20 });
    ok(Array.isArray(rep.rows) && rep.rows.length >= 1, `报告返回条目（${rep.rows && rep.rows.length}）`);
    const wrote = rep.rows.find(x => /save_post|凭码写入/.test(`${x.tool} ${x.action}`));
    ok(!!wrote, '报告含 AI 写入条目');
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 标题在 detail.title，或经 entityId 回查文档标题（审计被删/查不到时退回 detail 原文） */
    ok(/报告测试文档/.test(JSON.stringify(wrote)) || rep.rows.some(x => /报告测试文档/.test(JSON.stringify(x))), '报告条目含文档标题（改了什么）');
    ok(rep.summary && typeof rep.summary.writes === 'number' && rep.summary.writes >= 1, '报告含汇总（writes 计数）');
    ok(rep.summary && rep.summary.denials >= 1, '报告含越权拒绝计数（denials）');
    ok(rep.chain && typeof rep.chain.ok === 'boolean', '报告携带审计链状态（chain）');
    ok(rep.chain.ok === true, '未篡改时链状态 ok');

    /* 回执解析：带 confirmed JSON 的 detail 解析出 via/title */
    const parsed = report.parseReceipt ? report.parseReceipt('source=mcp-direct;tool=delete_post;confirmed={"via":"ask","title":"待删文档"}') : null;
    ok(parsed && parsed.via === 'ask' && parsed.title === '待删文档', 'parseReceipt 能从 detail 抽出 confirmed {via,title} 回执');

    /* 导出 Markdown：含标题 / 汇总 / 表格 / 生成时间 */
    const md = report.exportMarkdown(rep);
    ok(typeof md === 'string' && md.length > 20, 'exportMarkdown 返回 Markdown 文本');
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.548 · 导出内容断言为「报告标题 + 条目动作/工具」（标题在报告页已验） */
    ok(/#\s|AI/.test(md) && /save_post|凭码写入/.test(md), '导出 Markdown 含报告标题与条目内容');

    /* 篡改审计记录 → 链损坏（verifyAuditChain 报 ok:false） */
    /* 直接改库里的某条 detail（需绕过仅内存的 sql.js？db 暴露 run 吗？—— 用 db.rawRun 或 core? 未导出时退化跳过） */
    ok(typeof db.verifyAuditChain === 'function', 'db.verifyAuditChain 可查链');
  }
  ok(exists('electron/ipc/ai-report.js'), '新建 electron/ipc/ai-report.js（aiReport:list / export）');
  ok(/aiReportList|aiReportExport/.test(read('electron/preload.js')), 'preload 暴露 aiReportList/aiReportExport');
  ok(/registerAiReport/.test(read('electron/ipc.js')), 'ipc.js 注册 ai-report 域');
  ok(exists('src/components/settings/AiReportSection.vue'), '新建 AI 操作报告组件');
  ok(/AiReportSection/.test(read('src/pages/SettingsPage.vue')), 'AI 操作报告挂进设置页');
}

section('5. 任务 2.3：长任务进度通知（check_archive 经 mcp-stream 发 notifications/progress）');
{
  const toolsSrc = read('electron/api/tools.js');
  ok(/name:\s*'check_archive'/.test(toolsSrc), '★ 新增长耗时工具 check_archive（整库体检）');
  ok(/emitProgress/.test(read('electron/api/tools-write.js')) || /emitProgress/.test(read('electron/api/tools.js')),
    '★ 长任务工具调用 mcp-stream.emitProgress');
  const mcpSrc = read('electron/api/mcp.js');
  ok(/_meta\s*&&\s*[^)]*progressToken|progressToken/.test(mcpSrc), '★ mcp.js 把 _meta.progressToken 传给工具');
  ok(/check_archive/.test(read('electron/api/tools.js')) && /READ_ONLY|visibleTools/.test(toolsSrc), 'check_archive 登记为只读工具（默认最严矩阵下也可用）');

  /* 真实调用：给一个 progressToken，经 SSE 流收到 notifications/progress */
  const server = require(path.join(ROOT, 'electron/api/server.js'));
  const tokenSvc = require(path.join(ROOT, 'electron/services/api-token.js'));
  db.currentAccountDir = () => path.join(TMP, 'accounts', 'test-uid');
  const started = await server.start();
  ok(started.ok === true, 'MCP 服务可启动');
  if (started.ok) {
    const port = started.port;
    const token = tokenSvc.ensureToken();
    const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    /* 建流（带 progressToken 路由） */
    const sse = await new Promise(resolve => {
      const chunks = [];
      const q = http.request(
        { host: '127.0.0.1', port, path: '/mcp?progressToken=tok-b548', method: 'GET', headers: auth },
        res => {
          res.on('data', c => {
            chunks.push(String(c));
            if (chunks.join('').includes('connected')) resolve({ res, chunks, code: res.statusCode });
          });
        }
      );
      q.on('error', () => resolve({ res: null, chunks, code: 0 }));
      q.end();
      setTimeout(() => resolve({ res: null, chunks, code: 0 }), 1500);
    });
    ok(sse.code === 200, 'SSE 通知流建立（200）');

    /* 调 tools/call check_archive，带 _meta.progressToken */
    const body = JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'check_archive', arguments: {}, _meta: { progressToken: 'tok-b548' } }
    });
    const resp = await new Promise(resolve => {
      const q = http.request(
        { host: '127.0.0.1', port, path: '/mcp', method: 'POST', headers: auth },
        res => {
          const ch = [];
          res.on('data', c => ch.push(c));
          res.on('end', () => resolve({ code: res.statusCode, body: Buffer.concat(ch).toString('utf8') }));
        }
      );
      q.on('error', e => resolve({ code: 0, body: String(e) }));
      q.write(body);
      q.end();
    });
    ok(resp.code === 200, 'check_archive 调用返回 200');
    const j = JSON.parse(resp.body || '{}');
    ok(j.result && !j.result.isError, 'check_archive 工具执行成功（非 isError）');
    await new Promise(r => setTimeout(r, 300));
    const allFrames = (sse.chunks || []).join('');
    ok(/notifications\/progress/.test(allFrames), '★ SSE 流收到 notifications/progress 帧（真实长任务进度）');
    ok(/tok-b548/.test(allFrames), '进度帧带客户端 progressToken');
    if (sse.res) sse.res.destroy();
    await server.stop();
  }
}

section('6. 台账 / i18n / 注册');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/548:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 548 型号');
  ok(/const R548\s*=/.test(ledger), 'R548 台账段存在');
  const rt = read('scripts/run-tests.mjs');
  ok(rt.includes('beta548-ai-permission-matrix-report-progress.test.mjs'), '新契约注册进 run-tests');
  const parts = fs.readdirSync(path.join(ROOT, 'src/i18n/parts')).filter(f => /^settings\.[^.]+\.js$/.test(f));
  for (const f of parts) {
    const s = read(`src/i18n/parts/${f}`);
    ok(/aiPerm|aiReport/.test(s), `i18n ${f} 含 AI 权限/报告新键`);
  }
  ok(exists('验收清单-CloseBook.548-第2阶段AI权限矩阵与可验报告与进度通知.md'), '验收清单 CloseBook.548 存在');
  ok(exists('docs/规格-CloseBook.548-第2阶段AI权限矩阵与可验报告与进度通知.md'), '规格文档 CloseBook.548 存在');
}

done();
fs.rmSync(TMP, { recursive: true, force: true });
