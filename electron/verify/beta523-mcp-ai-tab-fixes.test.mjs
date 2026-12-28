/**
 * Beta.523 契约：MCP/AI 码逻辑修正 + 模型识别 + 作者名 + 标签保存态图标化
 *
 * 用户原话（2026-12-17）：「取消风险确认，且每次重装新版本 mcp 按钮是关的，但实质是开启的，
 *   而且重装后 ai 码会被重置，取消撤销 ai 码，不然改码还要验证干嘛？逻辑问题很大！
 *   依旧无法识别接入模型。 ai 创建的文档作者名没对齐实际创建者。
 *   标签栏的标签保存态改为纯图标，且排在标题右边，文档预览态不应显示，只有编辑态显示。」
 *
 * 【根因与修法（详见 docs/规格-CloseBook.523-…）】
 *   1. 风险确认勾选 / 撤销 AI 码按钮 → 从 AiCodeSection 删除；aicode:setEnabled 仍验 hasAiCode。
 *   2. 「重装后 AI 码被重置」+「开关关但实质开」同源根因：
 *      · accounts.js 的 writeCode()/clearCode() 改索引库（sql.js 内存库）后没 persistIdx → 退出即丢；
 *      · main.js before-quit 只落业务库（db.persistNow），没落索引库 → 退出丢 AI 码 / 操作码；
 *      · ai-write.setAllowed 改业务库 api.allowAiCode 走 500ms debounce，安全总闸不允许丢 → 立即 persistNow。
 *   3. 模型未识别：WorkBuddy 把当前模型放在 W3C Baggage 头（baggage: ...,modelId=hy4flashdev-exp1,...），
 *      parse() 原来只认 x-mcp-model / _meta.model → 新增 baggage modelId 第 4 顺位。
 *   4. AI 文档作者名：displayName() 原来只取桥接层 clientInfo（executor-mcp 0.1.0），没取真实接入工具 tool（WorkBuddy 5.13.1）
 *      → 署名优先 state.tool（与浮窗「当前接入」同口径），无则回落 program()。
 *   5. 标签保存态：文字徽标 → 纯图标（dot=未保存 / check=已保存，图标来自库），排在标题右边，
 *      且只在编辑态（tab.editing）显示；查看/预览态由 tabSaveState 门返回 '' 不显示。
 *
 * 验证点：
 *   A. AiCodeSection 去风险确认 / 去撤销
 *   B. 落盘根因修复：writeCode/clearCode persistIdx；before-quit persistIndex；setAllowed persistNow
 *   C. 模型识别：baggage.modelId（行为级 parse/observe）
 *   D. 作者名：displayName 优先 tool
 *   E. 标签保存态：dirty.js editing 门 / tabs.js editing 字段与 setTabEditing / PostView 五处同步 /
 *      TabBar 纯图标+右移+溢出列表 / tabs.css 栅格 / icon 库有 dot
 *   F. 台账 R523 + 文档
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => existsSync(path.join(ROOT, p));
const strip = s =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const { ok, section, done } = createHarness();

section('A. AiCodeSection：取消风险确认勾选 + 取消撤销 AI 码按钮');
{
  const raw = read('src/components/settings/AiCodeSection.vue');
  const code = strip(raw);
  ok(!/ai-ack/.test(raw) && !/acked/.test(code), '★ 风险确认勾选（ai-ack / acked）已移除');
  ok(!/aiCodeRevoke/.test(code) && !/function revoke\(/.test(code), '★ 撤销 AI 码按钮与 revoke() 已移除');
  ok(!/v-if="st\.has"[^>]*>*[\s\S]{0,120}btn-danger/.test(code), '无撤销按钮（btn-danger）残留在操作区');
  ok(/ai-warn/.test(code) && /aiCodeWarnTitle/.test(code), '风险提示列表保留为 .warn-box（role=note 只作提示不拦路）');
  ok(/const switchDisabled = computed\(\(\) => busy\.value \|\| \(!st\.allowed && !st\.has\)\);/.test(code) && /:disabled="switchDisabled"/.test(code), '★ 开关禁用条件只依赖「忙」或「没码」：有码即可开，无需勾风险确认');
  ok(/A\.aiCodeSetEnabled\({ enabled: on }\)/.test(code), '开关仍走 A.aiCodeSetEnabled（后端仍验 hasAiCode）');
  ok(/A\.aiCodeReset\(/.test(read('src/components/OpCodeResetDialog.vue')), '重置仍走全局弹窗（验身份后再改码）');
}

section('B. 落盘根因：重装后 AI 码丢失 / 开关状态错配');
{
  const acc = read('electron/db/accounts.js');
  const writeFn = /function writeCode\(id, col, hintCol, raw\) \{[\s\S]*?\n\}/.exec(acc);
  ok(!!writeFn && /persistIdx\(\);/.test(writeFn[0]), '★ writeCode() 写索引库后立即 persistIdx()（AI码/人工操作码落盘，退出不丢）');
  const clearFn = /function clearCode\(id, col, hintCol\) \{[\s\S]*?\n\}/.exec(acc);
  ok(!!clearFn && /persistIdx\(\);/.test(clearFn[0]), '★ clearCode() 同样 persistIdx()（清码落盘，重启不复活）');

  const main = read('electron/main.js');
  const bq = main.slice(main.indexOf("app.on('before-quit'"));
  ok(/db\.persistNow\(\);/.test(bq), 'before-quit 仍落业务库');
  ok(/require\('\.\/keystore'\)\.persistIndex\(\)/.test(bq), '★ before-quit 补落索引库（keystore.persistIndex）：AI 码/操作码/设备偏好退出不丢');

  const aw = read('electron/services/ai-write.js');
  const setFn = /function setAllowed\(uid, on\) \{[\s\S]*?\n\}/.exec(aw);
  ok(!!setFn && /db\.persistNow\(\);/.test(setFn[0]), '★ ai-write.setAllowed 写开关后立即 persistNow（总闸不允许 500ms debounce 丢）');

  ok(/persistNow:\s*core\.persistNow/.test(read('electron/db.js')), 'db.js 导出 persistNow（setAllowed 可用）');
  ok(/persistIndex/.test(read('electron/keystore.js')), 'keystore 导出 persistIndex（main before-quit 可用）');
}

section('C. 模型识别：W3C Baggage 的 modelId（行为级）');
{
  const mcpPeer = require(path.join(ROOT, 'electron/services/mcp-peer.js'));
  ok(typeof mcpPeer.modelFromBaggage === 'function', '导出纯函数 modelFromBaggage');

  const r1 = mcpPeer.parse(
    { headers: { 'user-agent': 'WorkBuddy/5.13.1', baggage: 'buddyId=,buddyName=,workbuddy.prompt_request_id=f634e9a,modelId=hy4flashdev-exp1,workbuddy.client_send_time=1797520827408' } },
    { method: 'tools/call', params: {} }
  );
  ok(r1.model === 'hy4flashdev-exp1', `★ baggage 的 modelId 被识别为接入模型（实得 ${JSON.stringify(r1.model)}）`);

  const r2 = mcpPeer.parse({ headers: { baggage: 'model_id=my-model%2B1;prop=1' } }, { params: {} });
  ok(r2.model === 'my-model+1', 'baggage 支持 model_id 与百分号编码/属性格解析');

  const r3 = mcpPeer.parse({ headers: { 'user-agent': 'WorkBuddy/5.13.1' } }, { params: {} });
  ok(r3.model === '', '无任何模型声明（无 baggage）时仍为空，不猜');

  const r4 = mcpPeer.parse(
    { headers: { 'x-mcp-model': 'header-wins', baggage: 'modelId=bag-loses' } },
    { params: {} }
  );
  ok(r4.model === 'header-wins', '优先级：x-mcp-model 头 > baggage.modelId');

  /* 行为级：observe 把 baggage 模型写入快照（浮窗/设置页 / 审计同源） */
  mcpPeer.reset();
  const snap = mcpPeer.observe(
    { headers: { 'user-agent': 'WorkBuddy/5.13.1', baggage: 'modelId=hy4flashdev-exp1' } },
    { method: 'tools/call', params: { name: 'save_post' } }
  );
  ok(snap.model === 'hy4flashdev-exp1', '★ observe 快照带上 baggage 模型（浮窗「模型：hy4flashdev-exp1」）');
  ok(snap.tool === 'WorkBuddy 5.13.1', '接入工具仍为 WorkBuddy 5.13.1（UA 首段，不变）');
}

section('D. AI 文档作者名对齐实际创建者（displayName 优先 tool）');
{
  const mcpPeer = require(path.join(ROOT, 'electron/services/mcp-peer.js'));
  mcpPeer.reset();
  const s1 = mcpPeer.observe(
    { headers: { 'user-agent': 'WorkBuddy/5.13.1', baggage: 'modelId=hy4flashdev-exp1' } },
    { method: 'tools/call', params: {} }
  );
  ok(s1.displayName === 'MCP·WorkBuddy 5.13.1/hy4flashdev-exp1', `★ 署名 = MCP·真实接入工具/模型（实得 ${s1.displayName}），不再写桥接层 executor-mcp`);

  /* 纯 UA WorkBuddy 且无模型：作者名也应带 WorkBuddy，而非 executor-mcp */
  mcpPeer.reset();
  const s2 = mcpPeer.observe({ headers: { 'user-agent': 'WorkBuddy/5.13.1' } }, { method: 'tools/call', params: {} });
  ok(s2.displayName === 'MCP·WorkBuddy 5.13.1', `★ 无模型声明时署名 = MCP·WorkBuddy 5.13.1（实得 ${s2.displayName}）`);

  /* 旧路径（via=clientInfo，无 UA tool）：行为不变（beta454 断言） */
  mcpPeer.reset();
  const s3 = mcpPeer.observe(
    { headers: {} },
    { method: 'initialize', params: { clientInfo: { name: 'WorkBuddy', version: '1.2.3' }, _meta: { model: 'claude-sonnet-4.5' } } }
  );
  ok(s3.displayName === 'MCP·WorkBuddy 1.2.3/claude-sonnet-4.5', 'clientInfo 路径署名不变（回退 program）');

  const src = read('electron/services/mcp-peer.js');
  ok(/const p = state\.tool \|\| program\(\) \|\| 'unknown';/.test(src), 'displayName 取 state.tool 优先、回退 program()');
  /* 消费端仍同源（作者写入 posts.author_name / post_versions.user_name 经 actorCtx.displayName） */
  const srv = read('electron/api/server.js');
  ok(/displayName: peer\.displayName/.test(srv), 'server.js actorCtx 仍用 peer.displayName（作者名与浮窗同源）');
}

section('E. 标签保存态：纯图标 + 标题右边 + 仅编辑态显示');
{
  const dirty = strip(read('src/store/modules/dirty.js'));
  ok(/export function tabSaveState\(tab\) \{\s*if \(!tab \|\| tab\.page !== 'post' \|\| !tab\.editing\) return '';/.test(dirty), '★ tabSaveState 加编辑态门：查看/预览态（!tab.editing）返回空不显示');
  ok(/if \(tab\.dirty\) return 'unsaved';\s*return tab\.saved \? 'saved' : '';/.test(dirty), '编辑态内判据不变：脏=unsaved / 已持久化=saved');

  const tabs = strip(read('src/store/modules/tabs.js'));
  ok(/editing: false,/.test(tabs), 'tabs.js createTab 增 editing:false 默认值');
  ok(/tab\.editing = false;/.test(tabs), 'applyTabEntry 换页重置 editing');
  ok(/export function setTabEditing\(tabId, on\) \{[\s\S]{0,160}\}\s*export function patchTabParams/.test(tabs), '★ 新增 setTabEditing(tabId,on)：编辑态同步写入单一来源');
  ok(/export function setTabEditing/.test(tabs), 'setTabEditing 导出');
  const store = strip(read('src/store.js'));
  ok(/setTabEditing,/.test(store), 'store.js 聚合出口导出 setTabEditing');

  const pv = strip(read('src/pages/PostView.vue'));
  ok(/import \{[\s\S]{0,600}setTabEditing[\s\S]{0,80}\} from '\.\.\/store'|\bsetTabEditing,/.test(pv), 'PostView 引入 setTabEditing');
  const nTrue = (pv.match(/setTabEditing\(props\.tabId, true\);/g) || []).length;
  const nFalse = (pv.match(/setTabEditing\(props\.tabId, false\);/g) || []).length;
  ok(nTrue === 2, `★ 进编辑态 2 处（enterEdit / newPostMode）同步 true（实得 ${nTrue}）`);
  ok(nFalse === 3, `★ 回查看态 3 处（cancelEdit / 保存 / 合并）同步 false（实得 ${nFalse}）`);
  ok((pv.match(/editing\.value = (true|false);/g) || []).length === 5, 'PostView 的 5 处 editing 赋值点数量未变（全部就近有同步）');

  const barRaw = read('src/components/TabBar.vue');
  const bar = strip(barRaw);
  ok(!/class="tab-state badge"/.test(bar), '★ 不再是 .tab-state.badge 文字徽标');
  ok((bar.match(/class="tab-state"/g) || []).length >= 2, '主列表与溢出列表均为 .tab-state 图标容器');
  ok(/<Icon :name="stateOf\(tab\) === 'unsaved' \? 'dot' : 'check'" :size="12" :stroke="2" \/>/.test(bar), '★ 保存态用库内纯图标（dot 未保存 / check 已保存）');
  /* 位置：图标 span 在 .tab-title 之后（标题右边） */
  const iTitle = bar.indexOf('<span class="tab-title">{{ titleOf(tab) }}</span>');
  const iState = bar.indexOf('class="tab-state"');
  ok(iTitle >= 0 && iState > iTitle, '★ 保存态图标排在标题右边（DOM 顺序 title → state）');
  /* 溢出列表：标题在前、图标在后 */
  const listPart = bar.slice(bar.indexOf('tabbar-list-pick'));
  const iListTitle = listPart.indexOf('<span class="tabbar-list-title">{{ titleOf(tab) }}</span>');
  const iListState = listPart.indexOf('class="tab-state"');
  ok(iListTitle >= 0 && iListState > iListTitle, '溢出列表同样：标题 → 图标');
  ok(/t\('shell\.tabDirty'\)/.test(barRaw) && /t\('shell\.tabSaved'\)/.test(barRaw), '未保存/已保存文案仍走 i18n（供 title/aria-label）');
  ok(/aria-label="tab\.title \+ \(stateOf\(tab\) \? ' · ' \+ stateLabel\(tab\) : ''\)"/.test(barRaw), '标签 aria-label 仍带保存态文字（纯图标可读）');

  const css = read('src/styles/tabs.css');
  ok(/grid-template-columns:\s*minmax\(0, 1fr\) auto 20px/.test(css), '★ .tab 列序：标题(1fr) / 保存态图标(auto) / 关闭(20px)');
  ok(/\.tab-state\s*\{[\s\S]{0,260}width:\s*16px/.test(css), '.tab-state 为 16px 图标槽');
  ok(/\.tab-state\.warn\s*\{[\s\S]{0,80}color:\s*var\(--warn-text\)/.test(css), '.tab-state.warn 走 --warn-text');
  ok(!/\.tab-state\.badge::before/.test(css), '移除旧徽标形状 hack（.tab-state.badge::before）');
  const cssNoC = css.replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/#[0-9a-fA-F]{3,8}\b/.test(cssNoC), 'tabs.css 无硬编码 hex（全走 token）');

  /* 图标库：dot 与 check 均在库 */
  const icons = read('src/components/icon-antd.js');
  ok(/^ {2}dot: \{/m.test(icons), '图标库已含 dot（由 gen-icons 从 lucide 生成）');
  ok(/^ {2}check: \{/m.test(icons), '图标库含 check');
  const gen = read('scripts/gen-icons.mjs');
  ok(/dot: \['lucide', 'dot'\]/.test(gen), 'gen-icons ICONS 登记 dot（符号唯一来源）');
}

section('F. 台账与文档');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/523:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 523');
  ok(/const R523 = \[/.test(ledger), 'R523 台账段存在');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.524 · R523 之后并入 R524：把「必须是最后一段」放宽为「R522 之后已并入 R523」 */
  ok(/\.\.\.R522,\s*\n\s*\.\.\.R523\b/.test(ledger), 'R523 并入 LEDGER');
  ok(exists('docs/规格-CloseBook.523-MCP逻辑修正与标签保存态图标化.md'), '规格文档存在');
  ok(exists('验收清单-CloseBook.523-MCP逻辑修正与标签保存态图标化.md'), '验收清单存在');
  ok(/beta523-mcp-ai-tab-fixes\.test\.mjs/.test(read('scripts/run-tests.mjs')), '本契约已注册进 run-tests.mjs');
}

done();
