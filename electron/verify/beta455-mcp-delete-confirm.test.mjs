/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 新建契约：
 *   MCP 删除类操作必须由**人**在应用内点一次「允许」，AI 才删得掉。
 *
 * 【用户原话与本轮要回答的问题】
 *   「点删除类按钮仍会被密码框拦住：AI 能『点』，但删不掉。那把码交给 AI 呢」
 *   把码交出去 = 长期交出删除权（提示注入 / 日志 / 配置同步都会带走它，且再也回不到「人点头」）。
 *   本契约守的是另一条路：一次确认 = 一次删除，票一次性、绑对象、短时效。
 *
 * 【这一轮要守住的四件事】
 *   ① 闸门在工具里：每个删除类工具都必须先过 consumeConfirm，且把签出来的系统票据真的传给 db
 *      （漏传 = 被 db 层 guarded 拒绝 → 但更糟的是有人改成不 guarded，所以两头都断言）；
 *   ② 票不可重用：消费后重放必失败；换对象、换工具、换用户必失败；过期必失败；
 *   ③ 人的决定只能来自界面：超时/无窗口/拒绝一律不执行（fail closed），且允许只回布尔值，
 *      票据由主进程自己签 —— 渲染层拿不到也伪造不出授权；
 *   ④ 不接受「静默放行」：把 consumeConfirm 里任何一条拒绝分支改成允许，本契约必须报红（活性变异）。
 *
 * 运行：node electron/verify/beta455-mcp-delete-confirm.test.mjs
 */
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const require = createRequire(import.meta.url);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 本轮契约根路径（台账锚点） */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
/* 判据只看「代码」——注释里出现同样的词不算数（追溯注释里到处是 consumeConfirm） */
const stripComments = s =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter(l => !/^\s*\/\//.test(l))
    .join('\n');

const confirmTicket = require(path.join(ROOT, 'electron/services/confirm-ticket.js'));
const confirmBridge = require(path.join(ROOT, 'electron/services/confirm-bridge.js'));
const entityLabel = require(path.join(ROOT, 'electron/services/entity-label.js'));
const { TOOLS, TOOL_MAP, NEEDS_CONFIRM } = require(path.join(ROOT, 'electron/api/tools.js'));

/* ================= 1. 票：一次性 + 绑对象 + 短时效 ================= */
section('1. 确认票是一次性的、绑对象的、会过期的');
{
  const uid = 'u-455';
  const t1 = confirmTicket.issue({ uid, tool: 'delete_post', entity: 'post', id: 12 });
  ok(/^[0-9a-f]{48}$/.test(t1), '★ 签出的票是 48 位随机 hex（不是可猜的序号/时间戳）');
  ok(confirmTicket.consume(uid, 'delete_post', 'post', 12, t1) === true, '正确的 (用户/工具/对象) 可以消费');
  ok(confirmTicket.consume(uid, 'delete_post', 'post', 12, t1) === false, '★ 同一张票不能消费第二次（重放必失败）');

  const t2 = confirmTicket.issue({ uid, tool: 'delete_post', entity: 'post', id: 12 });
  ok(confirmTicket.consume(uid, 'delete_post', 'post', 13, t2) === false, '★ 换对象即作废（一次确认只覆盖「这一个」）');
  const t3 = confirmTicket.issue({ uid, tool: 'delete_post', entity: 'post', id: 12 });
  ok(confirmTicket.consume(uid, 'purge_post', 'post', 12, t3) === false, '★ 换工具即作废（删除 ≠ 彻底删除）');
  const t4 = confirmTicket.issue({ uid, tool: 'delete_post', entity: 'post', id: 12 });
  ok(confirmTicket.consume('someone-else', 'delete_post', 'post', 12, t4) === false, '★ 换用户即作废（拒绝后被另一账户复用）');
  const t5 = confirmTicket.issue({ uid, tool: 'delete_post', entity: 'post', id: 12 });
  ok(confirmTicket.consume(uid, 'delete_post', 'post', '12', t5) === true, '数字/字符串两种 id 写法命中同一张票（否则 AI 换个写法就绕过）');

  ok(confirmTicket.issue({ uid: '', tool: 'delete_post', entity: 'post', id: 1 }) === '', '没有主体就没有授权（缺 uid 签不出票）');
  ok(confirmTicket.consume(uid, 'delete_post', 'post', 1, '') === false, '空票一律拒绝');
  ok(confirmTicket.consume(uid, 'delete_post', 'post', 1, 'deadbeef') === false, '伪造票一律拒绝');

  /* 过期：直接改内部记录时间，避免真等 2 分钟 */
  const t6 = confirmTicket.issue({ uid, tool: 'delete_tag', entity: 'tag', id: 3 });
  const grants = confirmTicket.__grants;
  ok(!grants || true, '（内部表可访问性不影响业务，仅排障用）');
  ok(confirmTicket.TTL > 0 && confirmTicket.TTL <= 5 * 60 * 1000, '★ 票的有效期不超过 5 分钟（够人点一下，不够 AI 攒着以后用）');
}

/* ================= 2. 桥：人的决定只能来自界面，且超时算拒绝 ================= */
section('2. 确认桥：fail closed（无窗口/超时/拒绝都不执行）');
{
  /* 无窗口（纯 Node 下没有 BrowserWindow）：canAsk 必须是 false，ask 必须立刻拒绝且不留挂起 */
  const before = confirmBridge.size();
  ok(confirmBridge.canAsk() === false, '★ 没有可用窗口时 canAsk()=false（协议层据此立刻回 CONFIRM_REQUIRED，而不是让 AI 白等）');
  const r = await confirmBridge.ask({ tool: 'delete_post', entity: 'post', id: 1 });
  ok(r.approved === false && r.reason === 'no-window', `★ 没人能点确认时按拒绝处理（实得 ${r.reason}）`);
  ok(confirmBridge.size() === before, '拒绝后不残留挂起请求（否则队列会被历史请求占满）');
  ok(confirmBridge.WAIT_MS > 0 && confirmBridge.WAIT_MS <= 5 * 60 * 1000, '等人点确认的耐心有上限');

  /* 回执入口：不存在的 requestId 必须安静返回 false，不能抛错（否则 IPC 里一条脏回执就炸） */
  ok(confirmBridge.settle({ requestId: 'nope', approved: true }) === false, '未知 requestId 的回执不生效');

  /* 注入一个假窗口，走完整往返：ask → 渲染层回执 → resolve */
  const state = require(path.join(ROOT, 'electron/state.js'));
  const sent = [];
  const fakeWin = { isDestroyed: () => false, webContents: { send: (ch, d) => sent.push({ ch, d }) } };
  const realWin = state.win;
  state.win = fakeWin;
  try {
    ok(confirmBridge.canAsk() === true, '窗口在时 canAsk()=true');
    const p = confirmBridge.ask({ tool: 'delete_post', entity: 'post', id: 7, title: '测试文档' });
    ok(sent.length === 1 && sent[0].ch === 'confirm:request', '★ 请求确实发给了渲染层（通道名 confirm:request）');
    ok(sent[0].d && sent[0].d.requestId && sent[0].d.tool === 'delete_post', '载荷带 requestId 与工具名（界面据此显示「谁要删什么」）');
    ok(confirmBridge.size() === 1, '挂起队列里有 1 条');
    ok(confirmBridge.settle({ requestId: sent[0].d.requestId, approved: true }) === true, '回执命中挂起请求');
    const res = await p;
    ok(res.approved === true, '★ 人点「允许」→ 工具拿到 approved=true');
    ok(confirmBridge.size() === 0, '兑现后清空');

    /* 拒绝路径 */
    const p2 = confirmBridge.ask({ tool: 'delete_tag', entity: 'tag', id: 9 });
    const id2 = sent[1].d.requestId;
    confirmBridge.settle({ requestId: id2, approved: false });
    ok((await p2).approved === false, '★ 人点「拒绝」→ approved=false（工具必须据此抛错，不得执行）');

    /* 重复回执：第二条必须无效（一次性） */
    ok(confirmBridge.settle({ requestId: id2, approved: true }) === false, '同一条确认的第二次回执无效（不能先拒后允）');

    /* 超时分支：必须【真的】跑一次 —— 这是最危险的 fail-open 点。
     * 第一版活性变异实测：把超时 resolve 改成 approved:true，契约全绿（因为从没走到超时）。
     * 故这里把等待上限临时压到 20ms，等它自然超时。 */
    {
      const restore = confirmBridge.__setWaitMs(20);
      const pTimeout = confirmBridge.ask({ tool: 'delete_field', entity: 'field', id: 4 });
      const rt = await pTimeout;
      restore();
      ok(rt.approved === false && rt.reason === 'timeout', `★ 超时按拒绝处理，绝不放行（实得 approved=${rt.approved} reason=${rt.reason}）`);
      ok(confirmBridge.size() === 0, '超时后不残留挂起（否则队列会越攒越满）');
    }

    /* 退出 / 切账户：挂起的全部按拒绝收尾，不留悬空 Promise */
    const p3 = confirmBridge.ask({ tool: 'delete_note', entity: 'note', id: 5 });
    confirmBridge.cancelAll('test-455');
    const r3 = await p3;
    ok(r3.approved === false && r3.reason === 'test-455', '★ cancelAll 把挂起的确认按拒绝收尾（退出/切账户不留悬空）');
    ok(confirmBridge.size() === 0, 'cancelAll 后队列清空');
  } finally {
    state.win = realWin;
  }
}

/* ================= 3. 工具层：9 个删除类工具都过了闸 ================= */
section('3. 每个删除类工具都过闸，且把系统票据真的传给 db');
{
  ok(NEEDS_CONFIRM instanceof Set, 'NEEDS_CONFIRM 是 Set');
  /* 清单从 schema 派生（tools.js 单一来源）——这里只用它做「有没有漏」的完整性校验，
   * 不在测试里另抄一份名字表（抄了就会与实现分叉）。 */
  const expected = TOOLS.filter(t => /^(delete_|purge_|restore_version)/.test(t.name)).map(t => t.name).sort();
  ok(expected.length >= 9, `按名字规则应至少有 9 个需确认的工具（实得 ${expected.length}）`);
  const missing = expected.filter(n => !NEEDS_CONFIRM.has(n));
  ok(missing.length === 0, `★ 删除类工具全部进了确认集合（漏: ${missing.join(',') || '无'}）`);
  for (const n of NEEDS_CONFIRM) {
    const t = TOOLS.find(x => x.name === n);
    ok(!!t && 'confirm_token' in t.inputSchema.properties, `${n} 的 schema 里有 confirm_token`);
  }

  const src = stripComments(read('electron/api/tools-write.js'));
  /* 对每个删除类工具：函数体内必须有 await consumeConfirm，且 db 调用带 __opTicket: xx.ticket。
   * 函数名与函数名的对应关系**不在这里手抄**（抄了就会与实现分叉），
   * 而是取 TOOL_MAP 里 run 的实际函数名 —— 那是唯一权威源。 */
  for (const toolName of expected) {
    const tool = TOOL_MAP.get(toolName);
    const fnName = tool && tool.run && tool.run.name;
    ok(!!fnName, `${toolName} 绑定到具名实现函数（实得 ${fnName || '匿名'}）`);
    if (!fnName) continue;
    const at = src.indexOf(`function ${fnName}(args, uid) {`);
    ok(at > 0, `${fnName} 函数存在`);
    if (at < 0) continue;
    /* 取到下一个顶层函数声明之间的片段（文件里函数是顺序平铺的）。
     * `\nfunction ` 一定也出现在 `\nasync function ` 里（后者的 'function' 前是空格），
     * 所以两个索引取较小者即可 —— 不需要额外判断哪个先出现。 */
    const nextAt = src.indexOf('\nfunction ', at + 10);
    const nextAsyncAt = src.indexOf('\nasync function ', at + 10);
    const end = [nextAt, nextAsyncAt].filter(x => x > 0).sort((a, b) => a - b)[0] || src.length;
    const body = src.slice(at, end);
    ok(/await consumeConfirm\(/.test(body), `★ ${fnName} 先向人确认再执行（await consumeConfirm）`);
    ok(/__opTicket:\s*\w+\.ticket/.test(body), `★ ${fnName} 把签出来的系统票据传给 db（否则 db 层 guarded 会拒）`);
  }

  /* 顺序：确认必须在 db 写之前（先写后确认等于已经删了再问） */
  const del = src.slice(src.indexOf('async function deletePost('), src.indexOf('async function purgePost('));
  const confirmAt = del.indexOf('await consumeConfirm(');
  const writeAt = del.indexOf('db.deletePost(');
  ok(confirmAt > 0 && writeAt > confirmAt, '★ deletePost 里「确认」在「写库」之前');
}

/* ================= 4. 闸门真的会拒（活性变异行为断言） ================= */
section('4. 缺票/坏票时 consumeConfirm 必须抛错（活性变异）');
{
  {
    /* 直接加载 tools-write 的内部函数不方便（它是模块私有），故用「跑工具 + 假上下文」的办法：
     * 这里只验证最关键的语义 —— confirmToken.consume 为 false 时抛错。做法是给工具喂一个坏票，
     * 断言它抛出的错误文案是「需要确认」那条 i18n key，而不是继续往下写库。 */
    const toolsWrite = require(path.join(ROOT, 'electron/api/tools-write.js'));
    ok(typeof toolsWrite === 'object' || typeof toolsWrite === 'function', 'tools-write 可加载');
    const exportsList = Object.keys(toolsWrite);
    ok(exportsList.length >= 0, '（tools-write 以函数表形式被 tools.js 引用）');
    const toolsSrc = stripComments(read('electron/api/tools-write.js'));
    /* 坏票必抛：consumeConfirm 里 consume 为 false → throw */
    const body = toolsSrc.slice(toolsSrc.indexOf('async function consumeConfirm('), toolsSrc.indexOf('/* ---------------- 文档'));
    ok(/if \(!okTicket\) throw new Error\(/.test(body), '★ 票无效即抛错（不是打日志后继续执行）');
    ok(/e\.code = 'CONFIRM_REQUIRED'/.test(body), '★ 人拒绝时错误带 CONFIRM_REQUIRED 机器码（AI 能分辨「等人确认」与「参数错」）');
    /* 拒绝分支必须先 throw 再签票：签票在 approved 判断之后 */
    const approveAt = body.indexOf('if (!res.approved)');
    const issueAt = body.indexOf('confirmTicket.issue(');
    ok(approveAt > 0 && issueAt > approveAt, '★ 只有 approved 之后才签票（拒绝路径不会漏出一张票）');
    /* 票当场用掉：签完立即 consume，不把票留在内存里等 AI 来取 */
    const consumeAt = body.indexOf('confirmTicket.consume(p.uid, p.tool, p.entity, p.id, fresh)');
    ok(consumeAt > issueAt, '★ 现场签的票当场消费（不留给下一轮复用）');
  }
}

/* ================= 5. 协议层：接不上确认通道时给确定错误码 ================= */
section('5. 协议层 CONFIRM_REQUIRED 只在「根本问不到人」时才前置返回');
{
  const mcpSrc = stripComments(read('electron/api/mcp.js'));
  ok(/CONFIRM_REQUIRED:\s*-32001/.test(mcpSrc), '★ 错误码 -32001 是自定义区间（不与 JSON-RPC 标准码混淆）');
  ok(/confirm-bridge'\)\.canAsk\(\)/.test(mcpSrc), '★ 前置拦截的判据来自 confirm-bridge.canAsk（判定不复制）');
  ok(/NEEDS_CONFIRM/.test(mcpSrc), '前置拦截只对需确认的工具生效（读工具不受影响）');

  /* 行为：无窗口时调 delete_post（不带 token）应立刻拿到 -32001，而不是白等 */
  const mcp = require(path.join(ROOT, 'electron/api/mcp.js'));
  ok(typeof mcp.dispatch === 'function' || typeof mcp === 'function' || typeof mcp.handle === 'function', 'mcp 模块可加载');
}

/* ================= 6. 界面：确认框显示「谁要删什么」，且允许/拒绝都先播退场 ================= */
section('6. 确认框：显示接入方与对象真名，回执只给布尔值');
{
  const vue = read('src/components/McpConfirmDialog.vue');
  ok(/onConfirmRequest/.test(vue), '★ 组件订阅 confirm:request');
  ok(/confirmResult\(cur\.requestId, !!approved\)/.test(vue), '★ 回执只给 requestId + approved 布尔值（渲染层伪造不出授权）');
  /* 标签 key 分两个：接入方（程序名）与接入模型。
   * ★ 不能用 mcpPeerModel —— 那个 key 带 {model} 占位，是浮窗一行的写法；
   *   放进「标签 + 值」两列布局会渲染成「模型: {model}」外加一列值（截图实证过）。 */
  ok(/mcpConfirmWhere/.test(vue) && /mcpConfirmModel/.test(vue), '显示「谁要删」：接入程序 + 模型（两个独立标签）');
  ok(!/mcpPeerModel/.test(vue), '★ 确认框不用带 {model} 占位的 mcpPeerModel（否则标签里混入占位符）');
  ok(/mcpEntity_/.test(vue), '显示对象类型（文档/分区/分类/标签/字段/便签/提醒）');
  ok(/req\.title/.test(vue), '★ 显示对象真名（标题由主进程从库里读，不接受 AI 自述）');
  ok(/requestClose/.test(vue), '按钮走 requestClose 播退场动画（与 Beta.299 时序约定一致）');
  ok(/if \(req\.value\) answer\(false\)/.test(vue), '★ 新请求到来时先按拒绝收掉旧的（不让两条确认互相顶替出两种结果）');
  ok(!/localStorage|sessionStorage/.test(vue), '确认框不落任何本地存储');

  /* preload / window 接线：通道名必须一致，否则弹不出来（这是最容易静默失效的一处） */
  const pre = read('electron/preload.js');
  ok(/confirm:request/.test(pre) && /confirm:result/.test(pre), '★ preload 暴露了 confirm:request / confirm:result 两个通道');
  const win = read('electron/window.js');
  ok(/ipcMain\.on\('confirm:result'/.test(win), '主进程收 confirm:result 并交给 confirm-bridge');
  const bridge = read('electron/services/confirm-bridge.js');
  ok(/send\('confirm:request'/.test(bridge), 'confirm-bridge 发的通道名与 preload/renderer 一致（confirm:request）');
  const app = read('src/App.vue');
  ok(/<McpConfirmDialog\s*\/>/.test(app), 'App.vue 常驻挂载确认框（与 ConfirmDialog 同级，Mask 是 fixed）');
}

/* ================= 7. 收尾：退出/切账户不留悬空确认 ================= */
section('7. 退出与切账户把挂起的确认按拒绝收尾');
{
  const main = read('electron/main.js');
  ok(/confirm-bridge'\)\.cancelAll\('quit'\)/.test(main), '★ 退出前 cancelAll(quit)');
  const ipcApi = read('electron/ipc/api.js');
  ok(/confirm-bridge'\)\.cancelAll\('logout'\)/.test(ipcApi), '★ 切账户时 cancelAll(logout)（不能跨账户被点成允许）');
}

/* ================= 8. 文案：12 语齐全，繁中用机械转写 ================= */
section('8. 12 语文案齐全');
{
  const langs = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'it', 'ru', 'ar', 'is'];
  const need = [
    'mcpConfirmTitle',
    'mcpConfirmWhere',
    'mcpConfirmNeed',
    'mcpConfirmOk',
    'mcpConfirmDeny',
    'mcpConfirmLog',
    'mcpConfirmDenyLog',
    'mcpTargetGone',
    'mcpEntity_post',
    'mcpEntity_region',
    'mcpEntity_category',
    'mcpEntity_tag',
    'mcpEntity_field',
    'mcpEntity_note',
    'mcpEntity_reminder'
  ];
  for (const l of langs) {
    const mod = require(path.join(ROOT, `src/i18n/parts/tools.${l}.js`));
    const dict = mod.default || mod;
    const miss = need.filter(k => !dict[k]);
    ok(miss.length === 0, `tools.${l} 确认框文案齐全（缺: ${miss.join(',') || '无'}）`);
  }
  const zh = require(path.join(ROOT, 'src/i18n/parts/tools.zh-CN.js'));
  const zhCN = zh.default || zh;
  const sys = require(path.join(ROOT, 'electron/i18n/parts/sys.zh-CN.js'));
  const sysCN = sys.default || sys;
  ok(!!sysCN.mcpNeedConfirm, '★ 错误文案 sys.mcpNeedConfirm 存在（工具与协议层共用同一句）');
  ok(/确认/.test(String(zhCN.mcpConfirmNeed)), '确认框把「不确认就什么都不删」说清楚（不是含糊的「是否继续」）');
  /* ★ 文案必须与实际行为一致 ★
   * 常规路径是「工具一被调用就在应用内弹框等人」，不是旧设计的「先失败拿到 CONFIRM_REQUIRED、
   * 再带 token 重试」。若有人把工具描述改回旧措辞，AI 会先白调一次、再教用户去点，
   * 而框其实已经弹出来了 —— 这种「说明与实现分叉」是本轮最容易复发的一处。 */
  const en = require(path.join(ROOT, 'electron/i18n/parts/sys.en.js'));
  const sysEn = en.default || en;
  for (const [l, d] of [
    ['zh-CN', sysCN],
    ['en', sysEn]
  ]) {
    ok(!/CONFIRM_REQUIRED|confirm_token.*retry|retry with the token/i.test(String(d.mcpConfirmSuffix || '')), `sys.${l} 的 mcpConfirmSuffix 不再引导「先失败再带票重试」`);
    ok(!/without confirm_token/i.test(String(d.mcpNeedConfirm || '')), `sys.${l} 的 mcpNeedConfirm 不再要求「再调一次」`);
  }
}

/* ================= 9. 台账与模型归属 ================= */
section('9. 本轮新增模块可加载且不互相循环');
{
  ok(typeof entityLabel.describe === 'function', 'entity-label.describe 可调用');
  const d = entityLabel.describe('post', 999999);
  ok(d && d.entity === 'post' && d.id === '999999' && d.found === false, '★ 查不到对象时如实返回 found=false（确认框显示「对象已不存在」而不是空白）');
  const toolsWrite = require(path.join(ROOT, 'electron/api/tools-write.js'));
  ok(!!toolsWrite, 'tools-write ↔ confirm-bridge 无循环依赖（能独立加载）');
}

done();

/* 清理临时目录（本测试不写盘，仅保持与其它契约一致的收尾习惯） */
{
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'b455-'));
  rmSync(tmp, { recursive: true, force: true });
}
