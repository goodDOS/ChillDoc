/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 契约：MCP「当前接入」数据修正（自检探针不记入接身份 + 旧数据净化 + 切程序清旧模型 + 面板实时同步）+ 连接概况版面重做（单列 kv 行）+ 删步骤编号字标
 *   §1 自检不污染接入身份  §2 旧持久化数据净化  §3 换程序清旧模型  §4 ApiSection 实时同步  §5 连接概况版面与删字标  §6 台账/注册/文档 */
import { readFileSync, existsSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Module from 'node:module';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = f => readFileSync(path.join(ROOT, f), 'utf8');
const stripComments = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const require = createRequire(import.meta.url);
const { ok, section, done } = createHarness();

const peerSrc = read('electron/services/mcp-peer.js');
const selfSrc = read('electron/services/mcp-selfcheck.js');
const apiRaw = read('src/components/settings/ApiSection.vue');
const apiTpl = stripComments(apiRaw.slice(apiRaw.indexOf('<template>'), apiRaw.lastIndexOf('</template>')));
const apiCode = stripComments(apiRaw.slice(apiRaw.indexOf('<script setup>'), apiRaw.indexOf('</script>')));
const apiCss = stripComments(apiRaw.slice(apiRaw.indexOf('<style scoped>'), apiRaw.indexOf('</style>')));

section('1. 自检探针不记入接入身份（红框：当前接入变成 chilldoc-selfcheck 1）');
{
  const mcpPeer = require(ROOT + '/electron/services/mcp-peer.js');
  ok(typeof mcpPeer.isSelfCheck === 'function', '导出 isSelfCheck 纯判据');
  ok(mcpPeer.SELFCHECK_HEADER === 'x-chilldoc-selfcheck' && mcpPeer.SELFCHECK_CLIENT === 'chilldoc-selfcheck', '自检头/自检名单一来源常量');
  ok(mcpPeer.isSelfCheck({ headers: { 'x-chilldoc-selfcheck': '1' } }, {}) === true, '通行头=1 → 判为自检');
  ok(mcpPeer.isSelfCheck({}, { params: { clientInfo: { name: 'chilldoc-selfcheck', version: '1' } } }) === true, 'clientInfo.name=自检名 → 也判为自检（双保险）');
  ok(mcpPeer.isSelfCheck({ headers: { 'user-agent': 'WorkBuddy/5.13.2' } }, { method: 'tools/list', params: {} }) === false, '真实接入 → 非自检');

  mcpPeer.reset();
  const real = mcpPeer.observe(
    { headers: { 'user-agent': 'WorkBuddy/5.13.2', baggage: 'modelId=hy4flashdev-exp1' } },
    { method: 'tools/list', params: {} }
  );
  ok(real.tool === 'WorkBuddy 5.13.2' && real.model === 'hy4flashdev-exp1' && real.calls === 1, '真实请求记入身份（tool/model/calls）');
  /* 自检 initialize：带头 + 内部 clientInfo 名 */
  const afterHeader = mcpPeer.observe(
    { headers: { 'x-chilldoc-selfcheck': '1' } },
    { method: 'initialize', params: { capabilities: {}, clientInfo: { name: 'chilldoc-selfcheck', version: '1' } } }
  );
  ok(JSON.stringify(afterHeader) === JSON.stringify(real), '★ 自检请求后快照逐字节不变（不改 name/program/tool/model/declared/calls）');
  /* 仅靠 clientInfo 名（旧探针）也不记录 */
  const afterName = mcpPeer.observe(
    { headers: {} },
    { method: 'initialize', params: { clientInfo: { name: 'chilldoc-selfcheck', version: '1' } } }
  );
  ok(JSON.stringify(afterName) === JSON.stringify(real), '★ 仅 clientInfo 自检名也不污染快照');
  ok(!/chilldoc-selfcheck/.test(`${afterHeader.program} ${afterHeader.tool} ${afterHeader.label}`), '当前接入文案不含 chilldoc-selfcheck');

  ok(/function isSelfCheck\(req, msg\)/.test(peerSrc), 'mcp-peer 定义 isSelfCheck 纯函数');
  ok(/if \(isSelfCheck\(req, msg\)\) return snapshot\(\);/.test(peerSrc), 'observe 首行短路：自检直接返回快照');
  ok(/const \{ SELFCHECK_HEADER, SELFCHECK_CLIENT \} = require\('\.\/mcp-peer'\);/.test(selfSrc), 'mcp-selfcheck 从 mcp-peer 取常量（不写第二份字面量）');
  ok(!/['"]chilldoc-selfcheck['"]/.test(selfSrc), 'mcp-selfcheck 不再手写自检名字面量（单一来源）');
  ok(/\[SELFCHECK_HEADER\]: '1'/.test(selfSrc), '★ httpProbe 带自检通行头');
  ok(/clientInfo: \{ name: SELFCHECK_CLIENT, version: '1' \}/.test(selfSrc), '自检 clientInfo 用同一常量');
}

section('2. 旧持久化数据净化（升级后不再显示自检名）');
{
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'peer531-'));
  const writeStore = obj => writeFileSync(path.join(tmp, 'mcp-peer.json'), JSON.stringify(obj));
  const originLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'electron') return { app: { getPath: () => tmp } };
    return originLoad.apply(this, arguments);
  };
  const file = require.resolve(ROOT + '/electron/services/mcp-peer.js');
  const freshRequire = () => {
    delete require.cache[file];
    return require(ROOT + '/electron/services/mcp-peer.js');
  };
  try {
    writeStore({ name: 'chilldoc-selfcheck', version: '1', model: 'stale-model', ua: 'WorkBuddy/5.13.2', tool: '', declared: true, firstSeen: 1 });
    const snap = freshRequire().snapshot();
    ok(snap.name === '' && snap.program === 'UA WorkBuddy 5.13.2', '★ 旧数据里的自检名被清空，程序回落到 UA 兜底（实得 ' + snap.program + '）');
    ok(snap.tool === 'WorkBuddy 5.13.2', '★ 空 tool 按已存 UA 回推真实接入工具 WorkBuddy 5.13.2（实得 ' + snap.tool + '）');
    ok(snap.declared === false, '★ 自检造成的 declared=true 被清掉（模型显示未声明，不冒充已声明）');
    ok(snap.bridge === '', 'bridge 不自造假桥接身份');
    ok(!/chilldoc-selfcheck/.test(`${snap.program} ${snap.tool} ${snap.label} ${snap.displayName}`), '快照全部展示字段不含自检名');
  } finally {
    Module._load = originLoad;
    delete require.cache[file];
    rmSync(tmp, { recursive: true, force: true });
  }
}

section('3. 换接入程序时清掉旧客户端模型（不缝合成假身份）');
{
  const mcpPeer = require(ROOT + '/electron/services/mcp-peer.js');
  mcpPeer.reset();
  const a = mcpPeer.observe({ headers: {} }, { method: 'initialize', params: { clientInfo: { name: 'ClientA', version: '1' }, _meta: { model: 'model-a' } } });
  ok(a.model === 'model-a' && a.declared === true, 'ClientA 声明模型 model-a');
  const b = mcpPeer.observe({ headers: {} }, { method: 'initialize', params: { clientInfo: { name: 'ClientB', version: '2' } } });
  ok(b.program === 'ClientB 2' && b.model === '' && !(b.declared && b.model), '★ 换 ClientB（未带模型）→ 旧 model-a 被清空，界面显示未声明（实得 ' + JSON.stringify(b.model) + '）');
  const same = mcpPeer.observe({ headers: {} }, { method: 'tools/call', params: {} });
  ok(same.model === '' && same.program === 'ClientB 2', '同程序后续调用不会把旧模型带回来');
  /* 同程序再声明模型仍生效 */
  const b2 = mcpPeer.observe({ headers: {} }, { method: 'tools/call', params: {} });
  ok(b2.model === '', '纯凭旧状态无模型可显示');
}

section('4. ApiSection 当前接入实时同步（面板与浮窗同源同速）');
{
  ok(/import \{ usePolling \} from '\.\.\/\.\.\/composables\/usePolling';/.test(apiCode), '引入 usePolling（卸载自动收尾单一来源）');
  ok(/const PEER_POLL_MS = 1500;/.test(apiCode), '轮询周期具名常量 PEER_POLL_MS=1500（与 MCP 浮窗同节奏）');
  ok(/const \{ start: startPeerPoll \} = usePolling\(refreshPeer, PEER_POLL_MS\);/.test(apiCode), '★ 走 usePolling(refreshPeer, PEER_POLL_MS)');
  ok(/async function refreshPeer\(\) \{[\s\S]{0,220}await A\.apiStatus\(\)/.test(apiCode), 'refreshPeer 调 A.apiStatus 取最新状态');
  ok(/if \(s && !samePeer\(s\.peer, st\.peer\)\) st\.peer = s\.peer;/.test(apiCode), '★ 仅合并 peer（变化才写）且不整页重读（不覆盖端口草稿）');
  ok(/onMounted\(\(\) => \{[\s\S]{0,60}load\(\);[\s\S]{0,60}startPeerPoll\(\);/.test(apiCode), '挂载先 load 再启动 peer 轮询');
  ok(!/onMounted\(load\);/.test(apiCode), '旧 onMounted(load) 已替换');
  const float = read('src/components/McpWorkFloat.vue');
  ok(/p && \(p\.tool \|\| p\.program\)/.test(float), '浮窗当前接入仍取 tool 优先（与面板同口径）');
  ok(/const name = \(st\.peer && \(st\.peer\.tool \|\| st\.peer\.program\)\)/.test(apiTpl) || /\(st\.peer && \(st\.peer\.tool \|\| st\.peer\.program\)\)/.test(apiTpl), '面板当前接入取 tool 优先（与浮窗同口径）');
}

section('5. 连接概况版面重做 + 删除「1」字标（绿框版面 / 多余字标）');
{
  ok(!/api-step-num/.test(apiRaw), '★ 代码与样式里不再有 api-step-num（1 字标删除）');
  ok(/<div class="api-step-head">\s*<span class="field-label">\{\{ t\('settings\.apiClientLabel'\) \}\}<\/span>\s*<\/div>/.test(apiTpl), '步骤头只留「目标客户端」标签');
  ok(/<div class="kv api-overview api-stats" role="list">/.test(apiTpl), '连接概况容器仍为 kv api-overview api-stats（锚点保留）');
  ok(!/grid-template-columns/.test(apiCss) && !/display:\s*grid/.test(apiCss), '★ 删除 auto-fit 两列网格');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 用户「MCP 工具面板向静态站源看齐（细线、无框）」：.api-stats 由「只留底色」改为「无边框无底色透明」，断言随口径更新 */
  ok(/\.api-stats \{\s*margin: 0;\s*border: none;\s*border-radius: 0;\s*background: transparent;\s*\}/.test(apiCss), '★ .api-stats 去框（Beta.540：边框/圆角/底色全移除，只剩行间细线）');
  ok(/\.api-stats \.kv-row \{\s*align-items:\s*center;/.test(apiCss), '★ 行内垂直居中（控件与标签同中线）');
  ok(/\.api-stats \.api-val \{/.test(apiCss) && /\.api-stats \.kv-row > code\.api-val \{\s*text-align:\s*left;/.test(apiCss), '★ 值统一左对齐（不再右对齐锯齿）');
  ok(!/text-align:\s*right/.test(apiCss), 'ApiSection 样式不再有右对齐值');
  const i = k => apiTpl.indexOf(k);
  const order = ["settings.apiEndpoint'", "settings.apiScope'", "settings.apiPort'", "settings.apiWriteChannel'", "settings.apiPeer'", "settings.apiPeerModel'"];
  ok(order.every((k, n) => i(k) >= 0 && (n === 0 || i(k) > i(order[n - 1]))), '★ 项序：服务地址 → 访问范围 → 端口 → 写入通道 → 当前接入 → 接入模型');
  ok(/class="api-val"/.test(apiTpl), '值单元格带 api-val 类统一排版');
  const ovStart = apiTpl.indexOf('<div class="kv api-overview api-stats"');
  const ovBlock = ovStart >= 0 ? apiTpl.slice(ovStart, apiTpl.indexOf('<div class="api-step">', ovStart)) : '';
  ok(/role="list"/.test(ovBlock) && (ovBlock.match(/role="listitem"/g) || []).length === 6, '6 行概况均保留 list/listitem 语义（实得 ' + (ovBlock.match(/role="listitem"/g) || []).length + '）');
}

section('6. 台账 / 注册 / 文档');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/531:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 531 型号');
  ok(/const R531 = \[/.test(ledger) && /\.\.\.R531\b/.test(ledger), 'R531 台账段并入 LEDGER');
  const tests = read('scripts/run-tests.mjs');
  ok(tests.includes('beta531-mcp-identity-and-overview-layout.test.mjs'), 'run-tests 注册本契约');
  ok(existsSync(path.join(ROOT, 'docs/规格-CloseBook.531-MCP接入数据与概况版面.md')), '规格文档存在');
  ok(existsSync(path.join(ROOT, '验收清单-CloseBook.531-MCP接入数据与概况版面.md')), '验收清单存在');
}

done();
