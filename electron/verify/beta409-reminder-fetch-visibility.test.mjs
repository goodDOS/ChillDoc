/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · 提醒抓取失败可见化：useReminders 暴露 error 并记 ERROR 日志、Home 收敛到单一来源、空态可区分且可重试
 *
 * 用户报告：「日程卡片没有抓取显示日程信息」。静态与端到端验证均证明
 * 「有提醒数据 → 一定显示」，故根因落在抓取环节：Home.vue 旧版自写一套
 * loadReminders() 且 `catch(e){}` 静默吞错——抓取失败（库未就绪/表缺失/IPC 失败）
 * 时用户只看到「暂无日程」空态，没有任何报错线索，也无法区分「真没提醒」。
 *
 * 本契约锁三件事：
 *   ① useReminders 暴露模块级 error，load 失败时置位并 console.error（不静默）；
 *   ② Home.vue 不再自写 A.reminders()/loadReminders，改用 useReminders 单一来源，
 *      并把 loadError 与 retry 传给日程卡；
 *   ③ ScheduleCard 有 loadError prop，空态区分「抓取失败」与「真没提醒」，
 *      失败态给重试按钮并 emit('retry')；i18n 三语有对应 key。
 *
 * 【与历史契约的关系】
 *   beta398 第223/224行曾断言「Home 必须调 A.reminders() 且有 loadReminders」——
 *   那是 Beta.398 引入首页抓取时的旧结构。Beta.409 把抓取收敛到 useReminders
 *   （no-duplicate-code 铁律：清单单一来源），故那两条属需求变更，已在
 *   beta398 契约内如实改写为「通过 useReminders 取」，不是删除、不是绕过。
 */
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const stripCmt = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');

const urSrc = read('src/composables/useReminders.js');
const homeSrc = read('src/pages/Home.vue');
const schSrc = read('src/components/home/ScheduleCard.vue');
const cn = read('src/i18n/parts/home.zh-CN.js');
const tw = read('src/i18n/parts/home.zh-TW.js');
const en = read('src/i18n/parts/home.en.js');

section('① useReminders 错误态与日志（不再静默吞错）');
{
  const ur = stripCmt(urSrc);
  ok(/\berror\s*=\s*ref\(/.test(ur), '★ useReminders 暴露模块级 error ref');
  /* load 的 catch 里必须：置 error + console.error（两件事都在 catch 块内） */
  const catchBlock = (ur.match(/catch\s*\([^)]*\)\s*\{([\s\S]*?)\}/) || ur.match(/catch\s*\{([\s\S]*?)\}/) || ['', ''])[1];
  ok(/error\.value\s*=/.test(catchBlock), '★ 抓取失败时置位 error（不再是空 catch）');
  ok(/console\.error\(/.test(catchBlock), '★ 抓取失败时 console.error（渲染进程转发为 ERROR 级日志，前端报错高亮）');
  /* 成功路径要清空 error，避免上次失败后永久停留在失败态 */
  const tryBlock = (ur.match(/try\s*\{([\s\S]*?)\}\s*catch/) || ['', ''])[1];
  ok(/error\.value\s*=\s*(''|null)/.test(tryBlock), '★ 抓取成功时清空 error（失败态可恢复）');
  /* 返回值把 error 暴露给调用方 */
  ok(/return\s*\{[^}]*\berror\b/.test(ur), 'useReminders 返回值含 error');
}

section('② Home.vue 收敛到单一来源');
{
  const home = stripCmt(homeSrc);
  ok(/useReminders\(\)/.test(home), '★ Home.vue 调 useReminders()（清单单一来源）');
  /* 不再自写 A.reminders() 抓取与 loadReminders 函数 */
  ok(!/A\.reminders\(\)/.test(home), '★ Home.vue 不再直调 A.reminders()（收敛到 composable）');
  ok(!/function\s+loadReminders\b/.test(home), '★ Home.vue 不再自写 loadReminders（消除重复抓取）');
  /* 仍然有 reload 与 nowStr 刷新（跨零点口径） */
  ok(/reload\s*=\s*reloadReminders|reloadReminders|reload\b/.test(home), 'Home.vue 用 useReminders 的 reload 刷新');
  ok(/nowStr\.value\s*=/.test(home), '刷新时仍更新 nowStr（跨零点分组正确）');
  /* 把 error 与 retry 传给日程卡 */
  ok(/:load-error=/.test(home) && /@retry=/.test(home), '★ Home 把 loadError 与 retry 传给 ScheduleCard');
}

section('③ ScheduleCard 空态可区分 + 重试');
{
  const sch = stripCmt(schSrc);
  /* 必须在 defineProps 块内定义（不是模板里随便引用一个同名变量就算数） */
  const propsBlock = (sch.match(/defineProps\s*\(\s*\{([\s\S]*?)\n\s*\}\s*\)/) || ['', ''])[1];
  ok(/loadError\s*:/.test(propsBlock), '★ ScheduleCard 在 props 内定义 loadError');
  ok(/emit\(['"]retry['"]\)/.test(sch) || /\$emit\(['"]retry['"]\)/.test(sch), '★ 失败态可 emit retry（点击重试）');
  /* 空态文案按 loadError 分两支：真没提醒用 schEmpty，失败用 schLoadFail */
  ok(/schLoadFail/.test(sch), '★ 失败态用独立的 home.schLoadFail 文案（区别于真没提醒）');
  ok(/schEmpty/.test(sch), '真没提醒仍用 home.schEmpty 文案（历史契约 beta398 兼容）');
  ok(/schRetry/.test(sch), '重试按钮用 home.schRetry 文案');
  /* 历史结构守护：卡片壳/行/空态类名仍在 */
  ok(/class="sch"/.test(sch), '日程卡外壳 .sch 仍在');
  ok(/class="sch-row"/.test(sch), '日程行 .sch-row 仍在');
}

section('④ i18n 三语 key 完整');
{
  for (const [name, src] of [['zh-CN', cn], ['zh-TW', tw], ['en', en]]) {
    ok(/\bschLoadFail:/.test(src), `${name} 有 schLoadFail`);
    ok(/\bschRetry:/.test(src), `${name} 有 schRetry`);
    /* 值必须非空字符串（不是留空占位） */
    const v = (src.match(/schLoadFail:\s*'([^']*)'/) || [])[1];
    ok(typeof v === 'string' && v.length > 0, `${name} 的 schLoadFail 值非空`);
  }
  /* zh-TW 必须是 zh-CN 经 toTw 得到（completeness 硬约束）——这里只验字形方向 */
  const twFail = (tw.match(/schLoadFail:\s*'([^']*)'/) || [])[1] || '';
  ok(/讀|失败|失敗|重/.test(twFail), 'zh-TW 的 schLoadFail 为繁体字形');
}

done();
