/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 日程卡「点行弹编辑框改时间/删除」契约
 *
 * 用户原话：「可在日程卡片里改时间和删除」。用户拍板入口=点行弹编辑框（不是跳转到文档）。
 *
 * 【为什么点行不跳转了】
 *   旧行为 @open → Home.onOpenReminder → 直接 goto('post')。用户要的是「就地改这条提醒」，
 *   跳转只解决「去哪看文档」，不解决「改时间/删除」。现在点行弹 ReminderDialog：
 *   它就是改时间 + 验码删除的单一来源组件（PostView/NotesBoard 已用），日程卡复用，
 *   不另写一份编辑逻辑（单一来源铁律）。
 *
 * 【打开来源不能丢】
 *   旧「点行跳转」其实承载了「去文档」的意图。新版在编辑弹窗内保留一个「打开来源」
 *   入口，点它才 goto —— 意图从「点行=跳」变成「点行=编辑，弹窗里显式跳」，不丢能力。
 *
 * 【刷新仍走单一来源】
 *   保存/删除后必须 reloadReminders（useReminders.reload），而不是自写重拉或 bus.emit 了事。
 *   删除仍需 requireOpCode（ReminderDialog 内建，验证顺序在 reminderDelete 之前）。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');

const home = read('src/pages/Home.vue');
const dlg = read('src/components/ReminderDialog.vue');
const card = read('src/components/home/ScheduleCard.vue');

section('1. 日程卡点行仍是 emit(open) 携带整条提醒（组件层不改，Home 换个接法）');
{
  ok(/@click="\$emit\('open', r\)"/.test(card), '★ 卡片行点击 emit(open, r) 保持不变');
  ok(/const emit = defineEmits\(\['open', 'retry'\]\)/.test(card), 'ScheduleCard emits 仍是 open/retry（不新增 edit，避免重复入口）');
}

section('2. Home 接 open → 打开编辑弹窗（持有 remindEditTarget），不再直接 goto');
{
  ok(/remindEditTarget/.test(home), '★ Home 持有 remindEditTarget 编辑目标');
  const fn = (/function onOpenReminder\(r\)\s*\{([\s\S]*?)\n\}/.exec(home) || [])[1] || '';
  ok(/remindEditTarget\.value\s*=\s*r/.test(fn), '★ onOpenReminder 改为设置编辑目标（不再是纯跳转）');
  ok(!/goto\('post'/.test(fn), '★ onOpenReminder 内不再直接 goto（跳转移到「打开来源」显式入口）');
  ok(/<ReminderDialog/.test(home), '★ Home 挂载 ReminderDialog');
  ok(/:initial="remindEditTarget"/.test(home), '把整条提醒作为 initial 传给弹窗（预填 + 决定删除按钮）');
  ok(/:entity-type="remindEditTarget\.entity_type"/.test(home), 'entity-type 由提醒自带，不在 Home 硬编码');
  ok(/:entity-id="remindEditTarget\.entity_id"/.test(home), 'entity-id 由提醒自带');
  ok(/@close="remindEditTarget = null"/.test(home), '关闭弹窗清空目标');
}

section('3. 保存/删除后走 useReminders.reload 单一来源刷新');
{
  const fn = (/function onRemindSaved\([\s\S]*?\)\s*\{([\s\S]*?)\n\}/.exec(home) || [])[1] || '';
  ok(/reloadReminders\(\)/.test(fn), '★ onRemindSaved 调 reloadReminders（不是自写重拉）');
  ok(/remindEditTarget\.value\s*=\s*null/.test(fn), '保存/删除成功后关弹窗');
  ok(/bus\.emit\('refresh'\)/.test(fn), '广播 refresh 让便签/统计等联动（与 NotesBoard 同口径）');
}

section('4. 弹窗内保留「打开来源」入口（旧跳转能力不丢）');
{
  ok(/@open-source=/.test(home), '★ Home 接 ReminderDialog 的 open-source 事件');
  const fn = (/function openRemindSource\([\s\S]*?\)\s*\{([\s\S]*?)\n\}/.exec(home) || [])[1] || '';
  ok(/goto\('post'/.test(fn), '★ 打开来源：文档仍 goto post');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.415 · 历史契约如实改写：
   * 便签来源不再只 refresh，改为发 OPEN_NOTE_SOURCE 让 NotesBoard 打开放大浮窗。 */
  ok(/bus\.emit\(\s*OPEN_NOTE_SOURCE/.test(fn), '便签来源发 OPEN_NOTE_SOURCE 事件（NotesBoard 打开放大浮窗）');
  ok(/open-source/.test(dlg) && /\$emit\('open-source'\)/.test(dlg), '★ ReminderDialog 暴露 open-source emit');
  ok(/showOpen/.test(dlg), 'ReminderDialog 用 showOpen prop 控制「打开来源」按钮显隐（PostView/便签页不显示）');
}

section('5. 删除仍先验操作码（ReminderDialog 内建，验证顺序不被破坏）');
{
  const clearFn = (/async function onClear[\s\S]*?\n\}/.exec(dlg) || [])[0] || '';
  const vPos = clearFn.indexOf('requireOpCode');
  const dPos = clearFn.indexOf('A.reminderDelete');
  ok(vPos >= 0 && dPos >= 0 && vPos < dPos, '★ 删除：requireOpCode 在 A.reminderDelete 之前（验码顺序铁律）');
}

section('6. 元断言：新契约已注册');
{
  const runner = read('scripts/run-tests.mjs');
  ok(/beta412-schedule-edit\.test\.mjs/.test(runner), '★ 本契约已注册进 run-tests.mjs');
}

done();
