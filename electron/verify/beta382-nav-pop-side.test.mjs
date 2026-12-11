/**
 * Beta.382 契约：「更多」浮层改为**侧向**展开 + 侧向进出场动画
 * （用户 2026-11-12 原话：「NavMoreMenu应当展开在旁边 且加上动画」）
 *
 * 【这一场锁什么】
 *   ① 调用方 `NavMoreMenu` 声明 `placement="right"`，不再朝上；
 *   ② 定位算法支持 `prefer: 'right'`：面板贴按钮右缘外侧（间距 6px）、
 *      垂直与按钮顶边对齐；右侧放不下翻到左侧；垂直越界上移但不上下翻转；
 *      **默认（bottom）行为保持不变** —— 右键菜单 / 用户菜单 / 各类下拉共用同一函数；
 *   ③ 侧向进出场动画：入场从左侧滑入（translateX 负向），退场反向滑出，
 *      `from` 与 `to` 的变换必须不同（相同等于没动画）；变换原点跟随展开方向；
 *      减弱动效（prefers-reduced-motion）下必须一并关掉；
 *   ④ 打开时**先算坐标再挂载**：早前是 `await nextTick()` 之后才 place，
 *      元素会先以无定位状态挂在 body 末尾，入场动画就从错的位置起飞；
 *   ⑤ 本契约已注册进 scripts/run-tests.mjs。
 *
 * 【为什么删掉 prefer:'top'】
 *   Beta.380 引入 `prefer:'top'` 的唯一调用方就是「更多」浮层。本场改为侧向之后，
 *   该分支不再有任何调用者 —— 留着就是死代码（见 no-duplicate-code 规矩）。
 *   故连分支一起删掉，beta380 的对应断言同步改向 beta382 的新规格，
 *   而不是留一份「写着但不生效」的旧断言。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = rel => readFileSync(path.join(root, rel), 'utf8');

const strip = s =>
  s
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const tpl = s => (/<template>([\s\S]*)<\/template>/.exec(s) || ['', ''])[1];
const scriptOf = s => (/<script setup>([\s\S]*)<\/script>/.exec(s) || ['', ''])[1];
const styleOf = s => [...s.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');

const MENU = 'src/components/NavMoreMenu.vue';
const POPUP = 'src/components/NavPopupMenu.vue';
const POS = 'src/utils/positionPopup.js';
const CTX = 'src/components/ContextMenu.vue';

/* ── 关键帧提取工具 ──
 * 不能用「贪婪匹配到最后一个 }」：一个文件里有多个 @keyframes，会跨帧误匹配，
 * 于是「from 里有没有 translateX」这种断言可能被隔壁帧的 translateX 满足 ——
 * 断言看着绿，实际动画早被删了。改用花括号配对，只取目标帧的块体。 */
function keyframesBody(css, name) {
  const start = css.indexOf('@keyframes ' + name);
  if (start < 0) return '';
  const open = css.indexOf('{', start);
  if (open < 0) return '';
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  return '';
}
function frameOf(body, key) {
  const m = new RegExp('(?:^|\\n)\\s*' + key + '\\s*\\{([^}]*)\\}').exec(body);
  return m ? m[1].trim() : '';
}

/* ══════════ 1. 声明侧向展开：调用方与底座的契约 ══════════ */

section('1. 侧向展开：调用方声明 right，底座映射 prefer');

{
  const menuTpl = strip(tpl(read(MENU)));
  ok(/placement="right"/.test(menuTpl), '★ NavMoreMenu 声明 placement="right"（展开在按钮旁边）');
  ok(!/placement="top"/.test(menuTpl), '★ 不再声明 placement="top"（朝上展开已废弃，留着会与新规格打架）');

  const popupSrc = read(POPUP);
  const popupTpl = strip(tpl(popupSrc));
  const popupScript = strip(scriptOf(popupSrc));

  ok(
    /props\.placement === 'right'\s*\?\s*'right'\s*:\s*'bottom'/.test(popupScript),
    '★ 底座把 placement="right" 映射成 prefer: right（侧向与朝下共用同一套定位算法）'
  );
  ok(
    /'nav-pop-right':\s*side === 'right'/.test(popupTpl) && /'nav-pop-left':\s*side === 'left'/.test(popupTpl),
    '★ 模板按实际展开方向挂 nav-pop-right / nav-pop-left（翻边时动画方向跟着换）'
  );
  ok(!/nav-pop-up/.test(popupTpl) && !/nav-pop-up/.test(styleOf(popupSrc)), '★ 移除 nav-pop-up（朝上专用的类，已无使用场景）');
  ok(
    /placement:\s*\{[^}]*default:\s*'bottom'/.test(popupScript),
    'placement prop 仍保留默认 bottom（右键/用户菜单侧不传也正常）'
  );
}

/* ══════════ 2. 定位：贴右缘、翻边、垂直夹紧（真跑坐标） ══════════ */

section('2. 定位：贴按钮右侧 / 右侧放不下翻左 / 垂直不越界');

{
  /* 行为断言，不 grep 源码。上一场（beta380）就因为只 grep `prefer === 'top'`，
     把 `if (false && preferTop)` 这种「分支写着但永不生效」的变异放过去了。 */
  const { computeFixedPosition } = await import(pathToFileURL(path.join(root, POS)).href);
  const vp = { vw: 1200, vh: 800 };
  const anchor = { top: 200, bottom: 230, left: 10, right: 236, width: 226 };
  const base = { width: 200, height: 38, margin: 6 };

  const r = computeFixedPosition(anchor, { ...base, prefer: 'right' }, vp);
  ok(r.left === 242, `★ 贴按钮右缘外侧：left = right(236) + margin(6) = 242（实际 ${r.left}）`);
  ok(r.top === 200, `★ 垂直与按钮顶边对齐：top = 200（实际 ${r.top}）`);
  ok(r.side === 'right', `★ 报告实际展开方向 side='right'（实际 ${r.side}）`);

  // 右侧放不下 → 翻到左侧
  const narrow = { top: 200, bottom: 230, left: 300, right: 526, width: 226 };
  const l = computeFixedPosition(narrow, { ...base, prefer: 'right' }, { vw: 700, vh: 800 });
  ok(l.left === 94, `★ 右侧放不下翻到左侧：left = left(300) − 200 − 6 = 94（实际 ${l.left}）`);
  ok(l.side === 'left', `★ 翻边后 side='left'（实际 ${l.side}）`);
  ok(l.left + base.width <= 300 - 6, '★ 翻到左侧后面板右缘不压住按钮（留出 margin）');

  // 垂直越界 → 上移贴底，不上下翻转
  const low = { top: 760, bottom: 790, left: 10, right: 236, width: 226 };
  const d = computeFixedPosition(low, { ...base, prefer: 'right' }, vp);
  ok(
    d.top + base.height <= vp.vh - 8 + 0.01,
    `★ 底部越界时上移：top=${d.top}, 底=${d.top + base.height} ≤ ${vp.vh - 8}`
  );
  ok(d.top >= 8, `★ 上移后仍不越过顶边（top=${d.top} ≥ 8）`);

  /* 回归：默认方向必须一字不变。右键菜单 / 用户菜单 / DatePicker / ColorPicker / Dropdown
     全走这个函数，改侧向不能把它们带歪。 */
  const down = computeFixedPosition(anchor, { width: 200, height: 120, margin: 6 }, vp);
  ok(down.top === 236 && down.left === 10, `★ 默认仍朝下、左对齐（top=${down.top}, left=${down.left}）`);

  // 朝上分支已无调用者，随本场删除（死代码）
  ok(
    !/prefer === 'top'/.test(strip(read(POS))),
    '★ prefer:\'top\' 分支已删除（唯一调用方改侧向后它就是死代码）'
  );
}

/* ══════════ 3. 侧向进出场动画 ══════════ */

section('3. 侧向进出场动画：方向一致、起止不同、可降级');

{
  const css = styleOf(read(POPUP));
  /* ★ Beta.383：侧向关键帧收进 src/styles/animations.css（交互动画单一来源）。
   *   本节改为「组件侧锁引用 + 模块侧取帧验数值」，方向/起止不同等不变量一条不减。 */
  const anim = read('src/styles/animations.css');

  const inBody = keyframesBody(anim, 'ax-slide-right-in');
  const outBody = keyframesBody(anim, 'ax-slide-right-out');
  ok(!!inBody, '★ 动画模块定义入场帧 ax-slide-right-in');
  ok(!!outBody, '★ 动画模块定义退场帧 ax-slide-right-out');

  const inFrom = frameOf(inBody, 'from');
  const inTo = frameOf(inBody, 'to');
  ok(/translateX\(\s*-/.test(inFrom), `★ 入场从左侧滑入（from 含负向 translateX：${inFrom}）`);
  ok(/transform:\s*none/.test(inTo), `★ 入场终点回到原位（to: ${inTo}）`);
  ok(inFrom !== inTo && inFrom !== '', '★ from 与 to 不同（写成相同值等于没动画）');

  const outFrom = frameOf(outBody, 'from');
  const outTo = frameOf(outBody, 'to');
  ok(/transform:\s*none/.test(outFrom), `★ 退场从原位开始（from: ${outFrom}）`);
  ok(/translateX\(\s*-/.test(outTo), `★ 退场向左侧滑出（to 含负向 translateX：${outTo}）`);
  ok(outFrom !== outTo && outTo !== '', '★ 退场 from/to 不同（否则等于瞬时消失）');

  // 规则必须真的挂在侧向类上，而不是只定义了关键帧没人用
  ok(
    /\.ctx-menu\.nav-pop\.nav-pop-right\.ctx-enter-active\s*\{[^}]*animation:\s*ax-slide-right-in/.test(css),
    '★ 右侧展开时入场动画真的被引用（关键帧定义了却没人用 = 没动画）'
  );
  ok(
    /\.ctx-menu\.nav-pop\.nav-pop-right\.ctx-leave-active\s*\{[^}]*animation:\s*ax-slide-right-out/.test(css),
    '★ 右侧展开时退场动画真的被引用'
  );
  ok(
    /\.ctx-menu\.nav-pop\.nav-pop-left\.ctx-enter-active\s*\{[^}]*animation:\s*ax-slide-left-in/.test(css) &&
      /\.ctx-menu\.nav-pop\.nav-pop-left\.ctx-leave-active\s*\{[^}]*animation:\s*ax-slide-left-out/.test(css),
    '★ 翻到左侧时有独立的反向动画（否则从右往左滑入，与位置相反）'
  );

  // 变换原点跟随展开方向
  ok(
    /\.ctx-menu\.nav-pop\.nav-pop-right\s*\{[^}]*transform-origin:\s*left center/.test(css),
    '★ 右侧展开的变换原点在左缘（从按钮那一侧长出来）'
  );
  ok(
    /\.ctx-menu\.nav-pop\.nav-pop-left\s*\{[^}]*transform-origin:\s*right center/.test(css),
    '★ 左侧展开的变换原点在右缘'
  );

  // 减弱动效：必须覆盖侧向规则（特异性不能低于上面的四条）
  const reduce = /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/.exec(css);
  ok(!!reduce, '找到 prefers-reduced-motion 降级块');
  if (reduce) {
    ok(/nav-pop-right/.test(reduce[1]), '★ 减弱动效时右侧动画被关掉（选择器需含 .nav-pop-right）');
    ok(/nav-pop-left/.test(reduce[1]), '★ 减弱动效时左侧动画同样被关掉');
    ok(/animation:\s*none/.test(reduce[1]), '降级手段是 animation: none');
  }

  // 公共 ctx 动画不能被本场改动带走：右键菜单仍用 translateY 版
  const ctxCss = styleOf(read(CTX));
  ok(
    /animation:\s*ax-pop-in/.test(ctxCss),
    '★ 公共 ctx 动画引用模块 ax-pop-in（纵向位移，右键菜单/用户菜单不受本场影响）'
  );
  ok(
    /translateY/.test(keyframesBody(anim, 'ax-pop-in')),
    '★ ax-pop-in 仍是纵向位移（侧向与纵向互不串味）'
  );
}

/* ══════════ 4. 打开时先算坐标再挂载 ══════════ */

section('4. 先定位后挂载：入场动画从正确位置起飞');

{
  const popupScript = strip(scriptOf(read(POPUP)));
  ok(
    /place\(\);\s*\n\s*await nextTick\(\);/.test(popupScript),
    '★ watch 里先 place() 再 await nextTick()（否则元素先以无定位状态挂在 body 末尾）'
  );
  const iFirstPlace = popupScript.indexOf('place();');
  const iAwait = popupScript.indexOf('await nextTick()');
  ok(iFirstPlace >= 0 && iAwait >= 0 && iFirstPlace < iAwait, '★ place() 在 nextTick 之前调用');
  ok(
    (popupScript.match(/place\(\)/g) || []).length >= 2,
    '★ 挂载后再按实测高度校正一次（estimateHeight 与真实 offsetHeight 可能差几像素）'
  );
}

/* ══════════ 5. 旧契约同步 + 本契约注册 ══════════ */

section('5. 旧契约同步（不留互相打架的两份规格）与注册');

{
  const b380 = read('electron/verify/beta380-nav-toolbar-more-hover.test.mjs');
  ok(
    !/placement="top"/.test(strip(b380)),
    '★ beta380 不再要求 placement="top"（旧断言已改成侧向规格，两份契约不许互相矛盾）'
  );

  const runTests = read('scripts/run-tests.mjs');
  ok(/beta382-nav-pop-side\.test\.mjs/.test(runTests), '★ 本契约已注册进 scripts/run-tests.mjs（手写清单，不注册等于没跑）');
}

done();
