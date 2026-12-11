/**
 * Beta.354 原生 title 气泡偷跑封堵（先红后绿）。
 *
 * 用户反馈：「原生 tips 有时会偷跑出来」。自绘层设计是 show 时摘 title、
 * hide 时归还，但三个时机没有封死，原生气泡仍会弹出：
 *
 *  A. 5 秒自动消失（HIDE_DELAY 到点）走 hide() → restoreTitle 无条件写回 title，
 *     而鼠标此刻仍悬停在元素上 —— Chromium 检测到 title 恢复，约 1 秒后原生气泡弹出。
 *     滚动收起 / Esc 收起 / focusout 同理（鼠标可能仍悬停）。这是必现主因。
 *  B. 悬停会话中 Vue patch 把动态 :title 写回（busy / 置顶 / 禁用态等响应式变化），
 *     stripTitle 摘除后没有任何机制拦截写回，title 回来即偷跑。
 *  C. 刷新 / 翻页 / 抽屉开合把带 title 的元素移到鼠标正下方，用户静止不动 →
 *     不产生 mouseover → title 未摘 → 偷跑。
 *
 * 修复三件套（全部收在 useTooltip.js，业务组件零改动）：
 *  1. 归还门控：restoreTitle 前查 el.matches(':hover')，仍悬停则记入 pendingRestore，
 *     由巡检 tick 在鼠标真正离开后归还；延迟归还期间 data-app-tip-stash 兜底 tipTextOf。
 *  2. 写回拦截：stripTitle 挂 MutationObserver(attributeFilter:['title'])，会话中
 *     发现写回 → 更新 stripped 为最新文案并再摘（会话结束归还最新文案）；hide 时 disconnect。
 *  3. 重排巡检：mousemove 记坐标 + 400ms 巡检表；tick 用 elementFromPoint 探测
 *     鼠标下带 title/data-tip 的元素，走与 onOver 同款的 arm 流程；unbind 清表并强制归还。
 *
 * 【断言活性】静态契约跑在剥注释源码上；行为段用打桩 window/document + 假时钟
 *   （含假 setInterval）驱动真实 show/hide/tick，不只 grep 关键字。
 *
 * 运行：node electron/verify/beta354-native-tip-leak.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');

const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');
const stripJs = s => strip(s).replace(/^\s*\/\/.*$/gm, '');
/** 配对大括号取函数体：比 indexOf 切片稳，不受同名片段干扰 */
const jsFn = (src, name) => {
  const m = new RegExp(`function\\s+${name}\\s*\\([^)]*\\)\\s*\\{`).exec(src);
  if (!m) return '';
  let i = m.index + m[0].length, depth = 1, out = '';
  while (i < src.length && depth > 0) {
    const c = src[i];
    if (c === '{') depth++;
    else if (c === '}') depth--;
    if (depth > 0) out += c;
    i++;
  }
  return out;
};

const src = stripJs(read('src/composables/useTooltip.js'));

/* ============ 1. 归还门控：悬停中不得把 title 写回 ============ */
section('1. 归还门控（杀时机 A：自动消失/滚动/Esc 时鼠标仍悬停）');

const restoreBody = jsFn(src, 'restoreTitle');
ok(/matches\('\s*:hover'\s*\)|matches\("\s*:hover"\s*\)/.test(restoreBody),
  '★ restoreTitle 归还前先查 el.matches(\':hover\')（悬停中写回 = 原生气泡计时开始）');
ok(/pendingRestore/.test(src), '★ 存在 pendingRestore 延迟归还集合（悬停中暂不归还）');
ok(/pendingRestore\s*\.\s*add/.test(restoreBody),
  '★ 仍悬停时 title 进 pendingRestore 而非立即写回');
ok(/pendingRestore/.test(jsFn(src, 'onWatchTick')),
  '★ 巡检 tick 负责延迟归还（鼠标真正离开后才放回 title）');
ok(/pendingRestore/.test(jsFn(src, 'unbind')),
  '★ unbind 强制清空 pendingRestore（组件卸载不遗留被摘走的 title）');

/* ============ 2. stash 兜底：延迟归还期间重新悬停不丢提示文本 ============ */
section('2. data-app-tip-stash 兜底（延迟归还期间 tips 文本不失联）');

const stripBody = jsFn(src, 'stripTitle');
ok(/data-app-tip-stash/.test(stripBody),
  '★ stripTitle 摘 title 时同步写 data-app-tip-stash（内存兜底）');
ok(/data-app-tip-stash/.test(jsFn(src, 'tipTextOf')),
  '★ tipTextOf 读取 data-app-tip-stash（title 已摘时提示文本不断供）');
ok(/data-app-tip-stash/.test(jsFn(src, 'doRestore') || restoreBody),
  '★ 归还时清掉 data-app-tip-stash（不残留脏属性）');

/* ============ 3. 写回拦截：悬停会话中动态 :title 不得回魂 ============ */
section('3. MutationObserver 写回拦截（杀时机 B：Vue patch 动态 title）');

ok(/new\s+MutationObserver/.test(src), '★ stripTitle 挂 MutationObserver 监听 title 属性');
ok(/attributeFilter[\s\S]{0,40}'title'/.test(src),
  '★ observer 只监听 title（attributeFilter 含 title，最小开销）');
ok(/stripped\s*\.\s*set/.test(jsFn(src, 'onTitleMutated')),
  '★ 拦截写回时更新 stripped 为最新文案（会话结束归还的是运行期新文案，语义与「运行期更新的文案优先」一致）');
ok(/disconnect\(\)/.test(jsFn(src, 'unwatchTitle') || jsFn(src, 'hide')),
  '★ 会话结束（hide）断开 observer（不留常驻监听）');

/* ============ 4. 重排巡检：无 mouseover 的「移到鼠标下」也被摘 title ============ */
section('4. 重排巡检（杀时机 C：刷新/翻页把带 title 的元素移到鼠标下）');

ok(/addEventListener\(\s*'mousemove'/.test(jsFn(src, 'bind')),
  '★ bind 挂 mousemove（passive 只记坐标，供巡检定位鼠标）');
ok(/setInterval/.test(jsFn(src, 'bind')),
  '★ bind 起常驻巡检表（低频 tick，兜住无事件重排场景）');
ok(/elementFromPoint/.test(jsFn(src, 'onWatchTick')),
  '★ tick 用 document.elementFromPoint 探测鼠标下元素');
ok(/clearInterval/.test(jsFn(src, 'unbind')),
  '★ unbind 清巡检表（不留野表）');

/* ============ 5. 行为：假时钟驱动真实 show/hide/tick ============ */
section('5. 行为测试（假时钟 + 桩驱动 useTooltip 真实路径）');

let now = 0;
let seq = 0;
const timers = new Map();
const intervals = new Map();
const cleared = [];
const clearedIntervals = [];
const listeners = {};
const rafQueue = [];
const moInstances = [];
const fakeSetTimeout = (fn, ms) => {
  const id = ++seq;
  timers.set(id, { at: now + (Number(ms) || 0), fn });
  return id;
};
const fakeClearTimeout = id => { cleared.push(id); timers.delete(id); };
const fakeSetInterval = (fn, ms) => {
  const id = ++seq;
  intervals.set(id, { at: now + (Number(ms) || 0), ms: Number(ms) || 0, fn });
  return id;
};
const fakeClearInterval = id => { clearedIntervals.push(id); intervals.delete(id); };
const advance = ms => {
  now += ms;
  for (const [id, t] of [...timers]) {
    if (t.at <= now) {
      timers.delete(id);
      t.fn();
    }
  }
  for (const [, iv] of [...intervals]) {
    // 假时钟里 interval 只在整周期点触发：补齐错过的次数，但每次调用后以最新状态重判
    while (iv.at <= now && intervals.has(id0(iv))) {
      iv.at += iv.ms;
      iv.fn();
    }
  }
  function id0(iv) {
    for (const [k, v] of intervals) if (v === iv) return k;
    return -1;
  }
};
const fire = (type, el, extra = {}) =>
  (listeners[type] || []).forEach(fn => fn({ target: el, ...extra }));
/** 触发最近创建的 MutationObserver 回调（模拟 Vue patch 写回 attribute） */
const fireMutation = () => {
  const mo = moInstances[moInstances.length - 1];
  if (mo) mo._cb([], mo);
};
const flushRaf = () => rafQueue.splice(0).forEach(fn => fn());

const makeEl = (text = '演示提示') => {
  const attrs = { title: text };
  const el = {
    nodeType: 1,
    hovered: false,
    isConnected: true,
    closest: sel => (String(sel).includes('off') ? null : ('title' in attrs || 'data-tip' in attrs ? el : null)),
    getAttribute: k => (k in attrs ? attrs[k] : null),
    setAttribute: (k, v) => { attrs[k] = v; },
    removeAttribute: k => { delete attrs[k]; },
    hasAttribute: k => k in attrs,
    contains: () => false,
    matches: sel => (sel === ':hover' ? el.hovered : false),
    getBoundingClientRect: () => ({ top: 100, bottom: 120, left: 50, right: 90, width: 40, height: 20 })
  };
  return el;
};

const fakeWindow = {
  innerWidth: 1280,
  innerHeight: 800,
  setTimeout: fakeSetTimeout,
  clearTimeout: fakeClearTimeout,
  setInterval: fakeSetInterval,
  clearInterval: fakeClearInterval,
  addEventListener: () => {},
  removeEventListener: () => {}
};
let fromPointResult = null;
const fakeDoc = {
  addEventListener: (t, fn) => { (listeners[t] ||= []).push(fn); },
  removeEventListener: () => {},
  getElementById: () => ({ offsetWidth: 120, offsetHeight: 40 }),
  elementFromPoint: () => fromPointResult
};

/* ★ 打桩在 import 之后（vue 加载期不碰 DOM，与 beta348 同口径） */
const origWarn = console.warn;
console.warn = () => {};
const { useTooltip } = await import('../../src/composables/useTooltip.js');

globalThis.window = fakeWindow;
globalThis.document = fakeDoc;
globalThis.setTimeout = fakeSetTimeout;
globalThis.clearTimeout = fakeClearTimeout;
globalThis.setInterval = fakeSetInterval;
globalThis.clearInterval = fakeClearInterval;
globalThis.requestAnimationFrame = fn => { rafQueue.push(fn); return rafQueue.length; };
/* Node 无 DOM MutationObserver：桩收集实例，测试手动触发回调模拟写回 */
globalThis.MutationObserver = class {
  constructor(cb) { this._cb = cb; moInstances.push(this); }
  observe() {}
  disconnect() { this._disc = true; }
};

const tip = useTooltip();
tip.bind();
console.warn = origWarn;

/* ---- b1 自动消失后：悬停中 title 不得归还，移开后由巡检放回 ---- */
const el1 = makeEl();
el1.hovered = true; // 模拟真实悬停：自动消失的设计场景就是「鼠标一直停在按钮上」
fire('mouseover', el1);
advance(380);
ok(tip.visible.value === true && tip.text.value === '演示提示', '前置：悬停 380ms 后自绘 tips 出现');
ok(el1.getAttribute('title') === null, '前置：show 已摘走 title（既有行为）');
advance(5000);
ok(tip.visible.value === false, '前置：5 秒自动消失（既有行为）');
ok(el1.getAttribute('title') === null,
  '★ 5 秒自动消失后鼠标仍悬停：title 不得立即归还（归还 = 原生气泡计时开始，本轮偷跑主因）');
el1.hovered = false; // 用户真正移开
advance(400); // 巡检 tick
ok(el1.getAttribute('title') === '演示提示', '★ 鼠标真正离开后，巡检把 title 原样放回（无障碍语义不丢）');

/* ---- b2 写回拦截：悬停会话中动态 :title 被摘下，会话结束归还最新文案 ---- */
const el2 = makeEl('旧文案');
fire('mouseover', el2);
advance(380);
ok(tip.visible.value === true, '前置：el2 的 tips 显示中');
el2.setAttribute('title', '新文案'); // 模拟 Vue patch 写回（busy/置顶态等）
fireMutation();
ok(el2.getAttribute('title') === null, '★ 悬停会话中 Vue 写回 title 被拦截（再次摘除，不给原生气泡机会）');
el2.hovered = false;
fire('mouseout', el2, { relatedTarget: null });
ok(el2.getAttribute('title') === '新文案', '★ 会话结束后归还的是拦截到的最新文案（不是摘除时的旧文案）');

/* ---- b3 重排巡检：带 title 的元素被移到鼠标下方（无 mouseover）也能出 tips ---- */
const el3 = makeEl('重排出现的按钮');
fromPointResult = el3;
fire('mousemove', el3, { clientX: 300, clientY: 300 }); // 巡检定位依赖的坐标
advance(400); // 巡检 tick 探测
ok(tip.visible.value === false || tip.text.value === '重排出现的按钮', '巡检已把重排元素纳入会话');
advance(380);
ok(tip.visible.value === true && tip.text.value === '重排出现的按钮',
  '★ 重排到鼠标下的元素（无 mouseover 事件）经巡检照样出 tips 且摘走 title');
ok(el3.getAttribute('title') === null, '★ 巡检会话同样摘 title（防原生气泡抢跑口径一致）');
fire('mouseout', el3, { relatedTarget: null });

/* ---- b4 unbind 兜底：悬停中卸载组件，被摘的 title 强制归还 ---- */
const el4 = makeEl('卸载前提示');
el4.hovered = true; // 悬停中卸载：hide 只能记账 pending，靠 unbind 的 flush 强制归还
fire('mouseover', el4);
advance(380);
ok(el4.getAttribute('title') === null, '前置：el4 会话中 title 已摘');
tip.unbind();
ok(el4.getAttribute('title') === '卸载前提示',
  '★ unbind 强制归还悬停中未归还的 title（组件卸载不遗留语义损失）');
ok(clearedIntervals.length >= 1, '★ unbind 清掉了巡检 interval（不留野表）');

/* ============ 6. 元断言 ============ */
section('6. 本契约测试已注册进 npm test');
ok(read('scripts/run-tests.mjs').includes('beta354-native-tip-leak.test.mjs'),
  '★ 本测试已注册进 scripts/run-tests.mjs（npm test 会执行它）');

done();
