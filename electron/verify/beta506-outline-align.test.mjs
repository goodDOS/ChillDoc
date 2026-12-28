/**
 * Beta.506 契约：编辑态大纲与查看态对齐（统一为 OutlineMenu 悬浮卡）。
 * 按 Superpowers TDD：本契约先于实现写，RED 后 GREEN。
 *
 * 覆盖：① 编辑态页头用 OutlineMenu（:items=outline，@pick 调 jumpToHeading(item.pos)）
 *      ② 旧开关 showOutline 与侧栏 <aside class="outline-side"> 已删除（不再两套交互）
 *      ③ 编辑态大纲仍实时（readOutline 于 onUpdate/onCreate），点击仍 setTextSelection(pos)
 *      ④ 查看态不变（viewOutline computed + jumpToViewHeading）
 *      ⑤ OutlineMenu 补齐 APG Menu Button 无障碍（aria-controls / role=none / 弹层 id）
 *      ⑥ base.css 废弃侧栏样式清理；台账/编排注册
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

const PV = 'src/pages/PostView.vue';
const OM = 'src/components/post/OutlineMenu.vue';
const CSS = 'src/styles/base.css';
const LEDGER = 'electron/verify/attribution-ledger.mjs';
const RUNNER = 'scripts/run-tests.mjs';

section('1. 编辑态页头使用 OutlineMenu（与查看态同一组件）');
{
  const pv = read(PV);
  // 编辑态分支（v-else 编辑 template）里存在 OutlineMenu 绑定 outline（不是 viewOutline）
  /* 注意：@pick="item => jumpToHeading(item.pos)" 的属性值里含 '>'，不能用 [^>]* 切标签，按 <OutlineMenu 到 /> 取段 */
  const editMenus = [...pv.matchAll(/<OutlineMenu\b[\s\S]*?\/>/g)].map(m => m[0]);
  ok(editMenus.length >= 2, `★★ 页面有 ≥2 个 OutlineMenu（查看态 + 编辑态），实际 ${editMenus.length}`);
  ok(editMenus.some(t => /:items="outline"/.test(t)), '★★ 编辑态 OutlineMenu 绑定 :items="outline"');
  ok(editMenus.some(t => /@pick="[^"]*jumpToHeading\s*\(\s*item\.pos\s*\)/.test(t)), '★★ 编辑态 OutlineMenu @pick 调 jumpToHeading(item.pos)');
  ok(editMenus.some(t => /:items="viewOutline"/.test(t)) && editMenus.some(t => /@pick="jumpToViewHeading"/.test(t)), '★ 查看态 OutlineMenu 绑定未变');
}

section('2. 旧开关与侧栏已删除（不再两套交互）');
{
  const pv = read(PV);
  /* 只看代码，不看注释：Beta.506 的追溯注释里会提到「删除 showOutline」字样 */
  const pvCode = pv.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  ok(!/showOutline/.test(pvCode), '★★ 删除 showOutline 开关状态（不再有「按压式开关」）');
  ok(!/<aside[^>]*class="[^"]*outline-side/.test(pv), '★★ 删除 <aside class="outline-side"> 侧栏');
  ok(!/outline-head/.test(pv), '★ 删除侧栏头部标记');
  ok(!/:aria-pressed="showOutline/.test(pv), '★ 不再用 aria-pressed 表示大纲开关（改为 aria-expanded）');
}

section('3. 编辑态大纲仍实时且跳转正确');
{
  const pv = read(PV);
  const upd = /onUpdate:\s*\(\)\s*=>\s*\{([\s\S]*?)\n {2}\},/.exec(pv);
  ok(!!upd && /outline\.value\s*=\s*readOutline\(editor\.value\)/.test(upd[1]), '★★ onUpdate 仍刷新 outline = readOutline(editor.value)');
  const create = /onCreate:\s*\(\)\s*=>\s*\{([\s\S]*?)\n {2}\}/.exec(pv);
  ok(!!create && /outline\.value\s*=\s*readOutline\(editor\.value\)/.test(create[1]), '★ onCreate 仍刷新 outline');
  ok(/function jumpToHeading\(pos\)\s*\{[\s\S]*?setTextSelection\(pos\)/.test(pv), '★★ jumpToHeading(pos) 仍用 setTextSelection(pos) 跳转');
  ok(/const outline = ref\(\[\]\);/.test(pv), '★ outline ref 仍存在');
}

section('4. OutlineMenu 补齐 APG Menu Button 无障碍与两态数据兼容');
{
  const om = read(OM);
  ok(/aria-haspopup="menu"/.test(om), '★★ aria-haspopup="menu"');
  ok(/:aria-expanded="open"/.test(om), '★★ aria-expanded 绑定 open');
  ok(/:aria-controls="popupId"/.test(om), '★★ 触发器 aria-controls 指向弹层（APG 可选推荐项）');
  ok(/\bid="popupId"/.test(om) || /:id="popupId"/.test(om), '★★ 弹层带 id="popupId"');
  ok(/role="menu"/.test(om), '★ 弹层 role="menu"');
  ok(/role="none"/.test(om), '★ li 加 role="none"（menuitem 在 button 上时去列表语义）');
  ok(/role="menuitem"/.test(om), '★ 项 role="menuitem"');
  // key 兼容编辑态（pos）与查看态（index）
  ok(/:key="[^"]*item\.index\s*\?\?\s*item\.pos[^"]*"/.test(om), '★★ v-for key 兼容 item.index ?? item.pos（编辑态无 index）');
  // 既有：hover 开合 / 皮肤 / 动效不丢
  ok(/useHoverPopup/.test(om) && /ctx-menu/.test(om) && /Teleport/.test(om) && /name="pop"/.test(om), '★ hover/ctx-menu/Teleport/pop 仍齐备');
}

section('5. 废弃侧栏样式清理');
{
  const css = read(CSS);
  ok(!/^\.outline-side\s*\{/m.test(css), '★★ base.css 删除 .outline-side 规则');
  ok(!/^\.outline-head\s*\{/m.test(css), '★★ base.css 删除 .outline-head 规则');
  ok(!/^\.outline-list\b/m.test(css), '★ base.css 删除 .outline-list 系列规则（OutlineMenu 自带 scoped 样式）');
}

section('6. 台账与编排');
{
  const ledger = read(LEDGER);
  ok(/\b506:\s*'/.test(ledger), '★★ ROUND_MODEL 登记 506 型号');
  ok(/const R506\b/.test(ledger), '★★ 台账存在 R506 段');
  ok(/\.\.\.R505,\s*\.\.\.R506/.test(ledger), '★★ R506 并入 LEDGER');
  const runner = read(RUNNER);
  ok(/beta506-outline-align\.test\.mjs/.test(runner), '★★ 契约注册进 run-tests.mjs');
}

done();
