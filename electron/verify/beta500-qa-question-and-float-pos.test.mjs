/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.500 · 安全问答「缺少问题」+ 运行浮窗位置记忆
 *
 * 【用户报障（附截图）】
 *   1. 「问答缺少问题」——重置操作码弹窗选「安全问答」后，只有「第 1/2/3 个答案」输入框，
 *      本应显示的问题文字（如「你的宠物叫什么？」）全为空白。
 *   2. 「运行浮窗每次开启都要把位置重置到画面中间」——拖到别处后，关掉再开/重启又被拉回默认停靠点。
 *
 * 【根因（源码已核实，非推测）】
 *   问题一（数据结构契约漂移）：后端 electron/db/accounts.js 的 securityQuestions() 返回 .map(x => x.q)，
 *     即字符串数组 ['q1','q2','q3']；electron/ipc/auth.js / preload.js 原样透传。
 *     但 useSecurityQuestions 的文档与四个消费端全部按 [{ q }] 对象数组读取：
 *       · OpCodeResetDialog.vue  {{ q.q }}
 *       · RecoverForm.vue        {{ q.q }}
 *       · RebindMacModal.vue     {{ q.q }}
 *       · settings/QaDialog.vue  qs[i].q
 *     字符串没有 .q 属性 → 渲染 undefined → 问题文字空白。四个消费端同根因（举一反三全覆盖）。
 *   问题二（能力断链）：FloatShell 的尺寸 size 有 localStorage 持久化（sizeKey → float-size:*），
 *     但位置 pos={x,y} 无任何持久化；浮窗随 visible 卸载/重挂，pos 复位 null → 落回 defaultRight/Bottom。
 *
 * 【联网对齐（concept-web-align）】
 *   · 浮窗位置记忆 = 拖拽结束写 localStorage、挂载读回、关闭不清除、视口变化 clamp 到屏内。
 *     参考 AKS1st/dock 的 float-geometry 双层持久化（几何记忆键关闭时不清除，下次开落回上次位置）；
 *     StackOverflow「save drag position to localStorage」通用做法（mouseup 存 JSON，load 读回）。
 *     本项目已有 sizeKey 单一命名空间，位置复用同一 key 前缀、另开 float-pos:* 键，与尺寸双层持久化同构。
 *
 * 【守护意图】谁把归一化删掉、或让浮窗位置不再持久化 → 报红。
 *
 * 运行：node electron/verify/beta500-qa-question-and-float-pos.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');

section('1. 问题一根因：后端确实返回字符串数组（本节是依据，不是待修项）');
{
  const acc = strip(read('electron/db/accounts.js'));
  const fn = /function securityQuestions\(id\)\s*\{([\s\S]*?)\n\}/.exec(acc);
  ok(!!fn, '★ securityQuestions() 定义存在');
  ok(/\.map\(x\s*=>\s*x\.q\)/.test(fn ? fn[1] : ''), '★ 后端返回 .map(x => x.q) —— 字符串数组（四消费端空白的根因）');
}

section('2. 问题一修复：composable 单一入口把字符串数组归一化为 [{q}]');
{
  const src = read('src/composables/useSecurityQuestions.js');
  const code = strip(src);
  ok(/\.map\(/.test(code), '★★ load() 里对 getSecurity 的返回值做了 map 归一化（不再原样透传）');
  /* 归一化判据：能同时吃字符串项（后端当前契约）与对象项（防御旧数据/未来改动），统一产出 { q: string }。 */
  const typeofStr = /typeof\s+\w+\s*===\s*['"]string['"]/.test(code);
  ok(typeofStr, '★★ 归一化识别字符串项（typeof x === "string"）—— 后端返回的字符串数组能变成 q 对象数组');
  ok(/\{\s*q\s*:/.test(code), '★★ 产出对象带 q 字段（四个消费端 q.q / qs[i].q 立即可读）');
  /* 文档与实现一致：注释不再谎称「返回 [{q}]」而代码却透传字符串 */
  ok(!/仅问题，无答案哈希/.test(src) || /字符串|归一化|string/.test(src), '★ 文档口径已更新（说明后端返回字符串、此处归一化），不再误导');
}

section('3. 问题一联动：四个消费端全部仍读 q.q（composable 修一处，四端零改动）');
{
  const four = [
    ['src/components/OpCodeResetDialog.vue', /\{\{\s*q\.q\s*\}\}/],
    ['src/components/RecoverForm.vue', /\{\{\s*q\.q\s*\}\}/],
    ['src/components/RebindMacModal.vue', /\{\{\s*q\.q\s*\}\}/],
    ['src/components/settings/QaDialog.vue', /qs\[i\]\.q/]
  ];
  for (const [file, re] of four) {
    const t = strip(read(file));
    ok(re.test(t), `★ ${file} 仍按对象 .q 读取（归一化后自动拿到问题文字）`);
  }
}

section('4. 问题二修复：FloatShell 位置持久化（与尺寸同构的双层记忆）');
{
  const src = read('src/components/FloatShell.vue');
  const code = strip(src);
  /* 位置键：复用 sizeKey 命名空间，另开 float-pos:*（与 float-size:* 并列） */
  ok(/float-pos:/.test(code), '★★ 有 float-pos: 位置持久化键（与 float-size: 尺寸键并列，复用同一 sizeKey）');
  ok(/JSON\.parse\(localStorage\.getItem/.test(code), '★ 挂载时从 localStorage 读回位置');
  ok(/localStorage\.setItem/.test(code), '★ 拖拽结束时写回位置');
  /* 保存时机：拖拽结束（endDrag）必须存；不应只在 resize 存 */
  const endDrag = /function endDrag\(\)\s*\{([\s\S]*?)\n\}/.exec(code);
  ok(!!endDrag, '★ endDrag() 存在');
  ok(endDrag && /savePos\(\)/.test(endDrag[1]), '★★ 拖拽结束调用 savePos()（位置被记住，不再是「每次开启重置」）');
  /* 读回时机：onMounted 里 loadPos（与 loadSize 并列） */
  const mounted = /onMounted\(\(\)\s*=>\s*\{([\s\S]*?)\n\}\)/.exec(code);
  ok(!!mounted, '★ onMounted 存在');
  ok(mounted && /loadPos\(\)/.test(mounted[1]), '★★ onMounted 调 loadPos()（重启/重挂后恢复上次位置）');
  /* 读回位置要过视口 clamp，防止窗口变小后浮窗卡在屏外（联网对齐 dock 的每视图几何校验） */
  ok(/function clampPos\(/.test(code), '★ 有 clampPos()（读回/视口变化时把位置钳在视口内）');
}

section('5. 台账与编排');
{
  const ledger = strip(read('electron/verify/attribution-ledger.mjs'));
  ok(/const R500 = \[/.test(ledger), 'R500 段清单存在');
  ok(/\.\.\.R499,\s*\.\.\.R500/.test(ledger), 'R500 并入 LEDGER');
  ok(/beta500-qa-question-and-float-pos\.test\.mjs/.test(read('scripts/run-tests.mjs')), '本契约注册进 run-tests.mjs');
}

done();
