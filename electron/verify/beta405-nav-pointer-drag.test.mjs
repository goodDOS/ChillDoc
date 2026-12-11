/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 自定义导航改用 pointer 事件 + setPointerCapture 拖拽，根治「松手后顺序不变」
 *
 * 【用户报障（连续两轮）】「自定义导航依旧无法拖拽，可参考 workbuddy 的做法」；本轮明确是
 *   问题2：「能拖起、有半透明，但松手后顺序不变」。
 *
 * 【排查结论（实测，非猜测）】
 *   · moveToSlot 排序逻辑用 new Function 抽出来跑 7 种拖动场景，全部产生正确变化 → 排序函数无罪；
 *   · 标准 Chromium 真实事件：drop 在 dragend 之前派发、DROP 时 dragId 仍在 → 事件顺序无罪；
 *   · 故「松手不变」出在 HTML5 DnD 的 drop 没能可靠到达 handler（Electron webview 的 DnD 兼容老毛病，
 *     或 DOM 行下标与响应式 items 错位导致落点判到自己而提前 return）——静态契约抓不到，故已修两轮仍复发。
 *
 * 【正解：WorkBuddy 式 pointer 拖拽】
 *   pointerdown 在行上起手 → setPointerCapture 捕获指针 → pointermove 算落点 → pointerup
 *   由**自己的代码**提交（moveToSlot + commit），不依赖浏览器的 DnD drop 派发，根除不确定性。
 *   落点算法抽成纯函数 slotFromPoint(clientY, rows)，可独立喂坐标做行为测试。
 *
 * 【守护意图】谁把 pointer 三件套改回 HTML5 DnD、去掉 setPointerCapture、或让 pointerup 不提交 → 报红。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');

const raw = read('src/components/CustomNavModal.vue');
const src = stripComments(raw);
const tpl = (/<template[\s\S]*<\/template>/.exec(src) || [''])[0];
const script = (/<script setup>([\s\S]*)<\/script>/.exec(src) || ['', ''])[1];

section('1. pointer 拖拽三件套 + 指针捕获（WorkBuddy 做法）');
ok(/@pointerdown=/.test(tpl), '★ 行上用 @pointerdown 起手');
ok(/@pointermove=/.test(tpl) || /window\.addEventListener\('pointermove'/.test(script), '★ pointermove 监听落点（行上或全局捕获）');
ok(/@pointerup=/.test(tpl) || /window\.addEventListener\('pointerup'/.test(script), '★ pointerup 提交（自己的代码处理，不靠浏览器 drop）');
ok(/setPointerCapture/.test(script), '★ 用 setPointerCapture 捕获指针（move/up 事件不丢，webview 可靠）');
ok(/releasePointerCapture/.test(script), '拖完释放指针捕获');
ok(/document\.elementFromPoint/.test(script), '★ 落点组用 elementFromPoint 按坐标命中（setPointerCapture 后 event.target 恒为起始行，用它判组跨组拖动会失效）');

section('2. 根除 HTML5 DnD：不再有 draggable / dragstart / drop 派发依赖');
ok(!/:draggable=/.test(tpl) && !/\bdraggable="true"/.test(tpl), '★ 不再用 HTML5 draggable');
ok(!/@dragstart/.test(tpl) && !/@dragover/.test(tpl) && !/@drop/.test(tpl), '★ 不再依赖 dragstart/dragover/drop（webview 里 drop 不可靠）');

section('3. 落点算法抽成纯函数，可喂坐标做行为测试');
const pick = (name) => {
  let i = script.indexOf('function ' + name + '(');
  if (i < 0) return '';
  const pre = script.lastIndexOf('\n', i) + 1;
  let d = 0, k = pre, seen = false;
  for (; k < script.length; k++) {
    const c = script[k];
    if (c === '{') { d++; seen = true; }
    else if (c === '}') { d--; if (seen && d === 0) { k++; break; } }
  }
  return script.slice(pre, k).replace('export ', '');
};
const dropInfoFn = pick('dropInfoFromPoint');
ok(dropInfoFn !== '' && /\bslot\s*:/.test(dropInfoFn) && /\bafter\s*:/.test(dropInfoFn), '★ 存在纯函数 dropInfoFromPoint(clientY, rows) 返回 {slot,after}（落点算法可独立验证）');

section('4. 提交链路：pointerup 仍走 moveToSlot + commit + home/more 不变量');
ok(/moveToSlot\(/.test(script), '落点提交仍走 moveToSlot（复用既有排序单一来源）');
ok(/commit\(/.test(script), '提交统一走 commit（写内存 + 落库 + 收口）');
/* 精确锁 onPointerUp 函数体：不能只在别处调 commit（否则 pointerup 不提交也假绿） */
const onPointerUpBody = (() => {
  const i = script.indexOf('function onPointerUp(');
  if (i < 0) return '';
  const s = script.indexOf('{', i);
  let d = 0;
  for (let k = s; k < script.length; k++) {
    if (script[k] === '{') d++;
    else if (script[k] === '}' && --d === 0) return script.slice(s, k + 1);
  }
  return '';
})();
ok(/commit\(resolveDrop\(/.test(onPointerUpBody), '★ onPointerUp 函数体内确实 commit(resolveDrop(...))（松手必提交，非假绿）');
ok(/@keydown\.down\.alt/.test(tpl) && /@keydown\.up\.alt/.test(tpl), '★ 键盘 Alt+↑↓ 通道保留（无障碍：不能只有鼠标能排）');
ok(/name="lock"/.test(tpl), '首页锁图标保留（拖不动仍有可见理由）');

/* ── 行为测试：喂真实坐标，验证「松手后顺序真的变了」── */
section('5. 行为测试：落点坐标 → 排序变化（端到端，非静态 grep）');
const prefsSrc = stripComments(read('src/store/modules/navPrefs.js'));
const fnOf = (name) => {
  let i = prefsSrc.indexOf('function ' + name + '(');
  if (i < 0) return '';
  const pre = prefsSrc.lastIndexOf('\n', i) + 1;
  let d = 0, k = pre, seen = false;
  for (; k < prefsSrc.length; k++) {
    const c = prefsSrc[k];
    if (c === '{') { d++; seen = true; }
    else if (c === '}') { d--; if (seen && d === 0) { k++; break; } }
  }
  return prefsSrc.slice(pre, k).replace('export ', '');
};
const constOf = (name) => {
  const m = new RegExp(`(?:export )?const ${name}\\s*=\\s*([^;]+);`).exec(prefsSrc);
  return m ? m[1].trim() : '';
};
try {
  const consts = ['KEY_NAV_LAYOUT', 'LOCKED_FIRST', 'MORE_ID', 'NAV_IDS', 'DEFAULT_GROUP'];
  const parts = [
    ...consts.map((n) => `const ${n} = ${constOf(n)};`),
    fnOf('defaultLayout'), fnOf('normalizeLayout'), fnOf('moveToSlot')
  ];
  const move = new Function(parts.join('\n') + '\nreturn { defaultLayout, moveToSlot };')();
  const dropInfo = new Function([dropInfoFn].join('\n') + '\nreturn dropInfoFromPoint;')();
  const slot = (y, rows) => dropInfo(y, rows).slot;

  // 4 行：home(0) taxonomy(1) posts(2) lanshare(3)，每行高 36、top 依次 100/136/172/208
  const rows = [100, 136, 172, 208].map((top) => ({ top, bottom: top + 36, height: 36 }));
  // 指针落在 posts 行下半（top 172 + 27 = 199）→ 应插到 posts 之后 = slot 3
  const s = slot(199, rows);
  ok(s === 3, `★ 落在 posts(下标2) 下半得到 slot=3（实得 ${s}）—— 落点算错就会「松手不变」`);
  let L = move.defaultLayout();
  const next = move.moveToSlot(L, 'taxonomy', 'primary', s);
  ok(next.primary.join(',') !== L.primary.join(','), `★ 用该落点提交后顺序真的变了：${L.primary.join(',')} → ${next.primary.join(',')}`);
} catch (e) {
  ok(false, '行为测试执行失败（抽取 dropInfoFromPoint / moveToSlot 出错）：' + e.message);
}

done();
