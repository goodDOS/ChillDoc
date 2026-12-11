/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.492 · 新建契约：MCP 浮窗「刷新按钮 / 自动到最新」真正生效（Beta.480 装配缺陷修复）
 *
 * 【用户复核（本轮消息）】
 *   「mcp运行浮窗缺少刷新按钮、自动刷新到最新，应移植运行日志功能做了吗」
 *   —— Beta.480 的代码写了 refresh()/follow 逻辑，但三处装配错误让功能在真机上「看起来没做」：
 *
 * 【Beta.480 的三个缺陷（本契约逐个锁住）】
 *   1. 刷新按钮被放进 FloatShell 的**默认插槽**：FloatShell 只渲染 title/actions/body/foot 四个具名插槽，
 *      默认插槽内的按钮根本不会渲染 → 标题栏没有刷新按钮（只剩文件夹按钮）。
 *   2. 外壳没接 ref：`const shell = ref(null)` 声明了却从未 `<FloatShell ref="shell">` 绑定，
 *      刷新后滚到底、贴底判据 atBottom()、follow 跟随全部拿不到 DOM → 自动到最新形同虚设。
 *   3. 挂载时序：refresh() 写在 setup 顶层（早于挂载），此时 shell 为 null、滚不到底；
 *      onMounted 里也是先 state 后 refresh —— 应走运行浮窗同款顺序：先拉历史、再订阅推送。
 *
 * 【本契约守什么（与 beta480 互补，不重复它的语义断言）】
 *   1. 刷新按钮必须在 `#actions` 具名插槽内（有壳可渲染），且与文件夹按钮同组。
 *   2. 外壳必须接 ref="shell"，且已有 atBottom/scrollIfFollow 能经它拿到 DOM（能力不断链）。
 *   3. 历史重读在 onMounted 内先于订阅（运行浮窗顺序），setup 顶层不得调用 refresh()。
 *   4. 刷新后「恢复跟随」且把重读动作写进日志（用户对得上自己点的那一下）。
 *
 * 运行：node electron/verify/beta492-mcp-float-refresh-mount.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const strip = s =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/<!--[\s\S]*?-->/g, '');

const mcpRaw = read('src/components/McpWorkFloat.vue');
const mcp = strip(mcpRaw);
const shellRaw = read('src/components/FloatShell.vue');
const run = strip(read('src/components/FloatLog.vue'));

/** 取 <template> 到 <script 之间的模板段（已剥注释） */
function templateOf(code) {
  const s = code.indexOf('<template>');
  const e = code.indexOf('<script');
  return s >= 0 && e > s ? code.slice(s, e) : '';
}
const tpl = templateOf(mcp);
const runTpl = templateOf(run);

/** 取指定具名插槽块内容：<template #name ...> ... </template> */
function slotOf(t, name) {
  const re = new RegExp(`<template\\s+#${name}[^>]*>`);
  const m = re.exec(t);
  if (!m) return null;
  return t.slice(m.index);
}

section('1. 刷新按钮必须落在 #actions 具名插槽（外壳才会渲染）');
{
  const acts = slotOf(tpl, 'actions');
  ok(Boolean(acts), '★ MCP 模板存在 #actions 插槽');
  const actsBlock = acts ? acts.slice(0, acts.indexOf('</template>')) : '';
  ok(/@click="refresh"/.test(actsBlock), '★ 刷新按钮在 #actions 内（Beta.480 误放默认插槽导致不渲染）');
  ok(/name="refresh"/.test(actsBlock), '刷新图标 refresh 在 #actions 内');
  ok(/t\('settings\.refreshNow'\)/.test(actsBlock), '刷新按钮 title 仍在 #actions 内');
  ok(/openLogDir/.test(actsBlock), '文件夹按钮与刷新按钮同组（#actions 内）');

  // 外壳与内容侧插槽口径：默认插槽不渲染 = 误放必消失
  ok(/<slot name="actions" \/>/.test(shellRaw), '外壳只渲染具名 #actions（默认插槽不渲染，这就是 Beta.480 按钮失踪的原因）');
  ok(!/<slot\s*\/>/.test(shellRaw), '外壳没有默认插槽（内容侧不能把按钮写在 shell 直属位置）');

  // 正面对照：运行浮窗的刷新按钮同样在 #actions（两处同口径）
  const runActs = slotOf(runTpl, 'actions');
  ok(Boolean(runActs) && /@click="refresh"/.test(runActs.slice(0, runActs.indexOf('</template>'))), '运行浮窗刷新按钮也在 #actions（口径一致）');
}

section('2. 外壳必须接 ref：自动到最新的 DOM 通路不能断');
{
  ok(/<FloatShell[\s\S]{0,400}?ref="shell"/.test(mcp), '★ <FloatShell ref="shell">（Beta.480 只声明 ref(null) 未绑定 → 滚不到底）');
  ok(/const shell = ref\(null\)/.test(mcp), 'shell ref 声明仍在');
  ok(/shell\.value\.bodyEl\(\)/.test(mcp), 'atBottom 经 shell.bodyEl() 拿滚动容器');
  ok(/shell\.value\.scrollToBottom\(\)/.test(mcp), 'scrollIfFollow 经 shell.scrollToBottom() 到底');
  const bodyIdx = mcp.indexOf('function refresh()');
  const refreshBody = bodyIdx >= 0 ? mcp.slice(bodyIdx, bodyIdx + 1400) : '';
  ok(/shell\.value/.test(refreshBody), '★ 刷新成功后同样经 shell 滚到底（不是只 nextTick 了事）');
  ok(/follow\.value = true/.test(refreshBody), '刷新后恢复跟随态（下一次推送继续自动到最新）');
  ok(/mcpReloadedLog/.test(refreshBody), '刷新动作写入一条工作记录（用户对得上「我点的那一下」）');
}

section('3. 挂载时序：先拉历史、再订阅推送（与运行浮窗同序）');
{
  ok(!/^\s*refresh\(\);/m.test(mcp), '★ setup 顶层不再调用 refresh()（此时未挂载，滚不到底）');
  const mounted = /onMounted\(async \(\) => \{([\s\S]*?)\n\}\);/.exec(mcp);
  ok(Boolean(mounted), 'onMounted 为 async 回调');
  const body = mounted ? mounted[1] : '';
  const iRefresh = body.indexOf('refresh()');
  const iSub = body.indexOf('onLogLine');
  ok(iRefresh >= 0, '★ onMounted 内主动拉一次历史');
  ok(iSub >= 0, 'onMounted 内订阅实时推送');
  ok(iRefresh >= 0 && iSub >= 0 && iRefresh < iSub, '★ 拉历史先于订阅（运行浮窗同序，避免推送与重读互相覆盖）');
  ok(/await refresh\(\)/.test(body), '拉历史 await 后再往下走（时序确定）');

  // 正面对照：运行浮窗 initLive 也是先 refresh 再订阅
  const runInit = /async function initLive\(\)[\s\S]{0,400}/.exec(run);
  ok(Boolean(runInit) && runInit[0].indexOf('await refresh()') >= 0, '运行浮窗同样先 refresh 再订阅（两处同口径）');
}

section('4. 追溯与本契约登记');
{
  const n = (mcpRaw.match(/改动追溯/g) || []).length;
  ok(n >= 51, `MCP 浮窗追溯行未减少（当前 ${n} 行，历史标注保留不覆盖）`);
  ok(/Beta\.492/.test(mcpRaw), '★ 本组件留有 Beta.492 就近追溯标注');
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/const R492 = \[/.test(ledger), '★ 台账新增 R492');
  ok(/\.\.\.R492/.test(ledger), 'R492 并入 LEDGER');
  ok(/492:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 492 轮型号');
  const rt = read('scripts/run-tests.mjs');
  ok(/'electron\/verify\/beta492-mcp-float-refresh-mount\.test\.mjs'/.test(rt), '★ run-tests 注册本契约');
}

done();
