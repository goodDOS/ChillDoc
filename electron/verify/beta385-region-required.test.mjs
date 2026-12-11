/**
 * Beta.385 契约：分区为 0 时不得进入文档编辑页
 *
 * 【需求原话】
 *   「分区为0时，新建文档必须先新建分区方能进入文档编辑页」
 *
 * 【为什么单独立一场】
 *   这条规则本身只有一行判断，但它的**位置**才是全部难点。改前有 5 个「新建文档」入口
 *   各自 `goto('post', { editing: true })`：首页按钮 / 分区页按钮 / post:new 命令 /
 *   托盘「新建文档」/ 托盘 IPC。逐个入口加判断 = 5 份同样的 if，将来加第 6 个入口
 *   （快捷键、右键菜单、命令面板）必然漏掉一条，表现为「有时能进、有时不能进」——
 *   这类 bug 极难复现，也极难被用户描述清楚。
 *
 * 【这一场怎么锁】
 *   · 收敛锁：editing:true 只允许出现在 useNewPost.js 一处；
 *   · 入口锁：三个页面级入口必须调 requestNewPost()，不得自己 goto；
 *   · 行为锁：无分区时**先 toast 再弹分区弹窗**，且**不得**调 goto；
 *   · 续体锁：分区保存后接着进编辑页；取消弹窗则意图作废（否则下次莫名跳转）；
 *   · 反向锁：主进程不得再有「自己取第一个分区」的第二份默认值逻辑。
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();

const read = rel => (existsSync(path.join(root, rel)) ? readFileSync(path.join(root, rel), 'utf8') : '');
const exists = rel => existsSync(path.join(root, rel));

function stripJs(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}
function between(src, startMark, endMark) {
  const i = src.indexOf(startMark);
  if (i < 0) return '';
  const j = src.indexOf(endMark, i + startMark.length);
  return j < 0 ? src.slice(i) : src.slice(i, j);
}

/**
 * 从 startIdx 起取出「配对花括号」内的整块源码（含 if 条件与两层花括号）。
 *
 * ★ 为什么必须有它：本场最初用 `reqBody.slice(guardAt, reqBody.indexOf('goto('))`
 *   来取「拦下分支」，变异实验（在拦下分支里补一行 goto）证明那样会**假绿** ——
 *   一旦分支里真出现 goto，indexOf 找到的就是它，切片随之变短，断言照样通过。
 *   拿同一个标记既当切片边界又当被检对象，是自指错误。块级切片没有这个问题。
 */
function braceBlock(src, startIdx) {
  const open = src.indexOf('{', startIdx);
  if (open < 0) return '';
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(startIdx, i + 1);
    }
  }
  return src.slice(startIdx);
}

const NEWPOST = 'src/composables/useNewPost.js';
const newPostSrc = stripJs(read(NEWPOST));
const homeSrc = stripJs(read('src/pages/Home.vue'));
const regionSrc = stripJs(read('src/pages/RegionView.vue'));
const appSrc = stripJs(read('src/App.vue'));
const traySrc = stripJs(read('electron/ipc/tray.js'));

// ─────────────────────────────────────────────────────────────
section('1. 统一入口存在且职责单一');

ok(exists(NEWPOST), `${NEWPOST} 存在（新建文档的唯一判定点）`);
ok(/export\s+async\s+function\s+requestNewPost\s*\(\s*params/.test(newPostSrc), '导出 async requestNewPost(params)');
// 「列表为空先兜底刷一次」：不加这条，刚登录、列表还在路上时会被误判成没有分区
ok(
  /if\s*\(\s*!store\.regions\.length\s*\)\s*\{[\s\S]{0,200}?await\s+refreshRegions\(\)/.test(newPostSrc),
  '★ 列表为空时先 await refreshRegions()（避免把「还在加载」误判成「没有分区」）'
);
ok(/export\s+function\s+resumePendingNewPost\s*\(/.test(newPostSrc), '导出 resumePendingNewPost()（分区建完后接着进）');
ok(/export\s+function\s+cancelPendingNewPost\s*\(/.test(newPostSrc), '导出 cancelPendingNewPost()（取消弹窗则意图作废）');

// ─────────────────────────────────────────────────────────────
section('2. 核心规则：无分区时拦在 goto 之前');

const reqBody = between(newPostSrc, 'export async function requestNewPost', 'export function resumePendingNewPost');
ok(reqBody.length > 0, '（依据）能切出 requestNewPost 函数体');
ok(/!store\.regions\.length/.test(reqBody), '★ 判据是「分区列表为空」');
const guardAt = reqBody.search(/!store\.regions\.length/);
const gotoAt = reqBody.indexOf('goto(');
ok(guardAt >= 0 && gotoAt > guardAt, '★ 判断在 goto 之前（顺序反了等于先进编辑页再提示）');
ok(
  /toastWarn\(/.test(reqBody.slice(guardAt, gotoAt < 0 ? undefined : gotoAt)),
  '无分区时先给可见反馈（toastWarn），不是点了没反应'
);
ok(
  /bus\.emit\(\s*'region-modal:open'/.test(reqBody),
  '★ 无分区时直接弹出新建分区弹窗（用户本意是要文档，不能只打发他自己找入口）'
);
ok(/return\s+false/.test(reqBody), '拦下时返回 false（调用方/测试可判断未进入）');
ok(/return\s+true/.test(reqBody), '放行时返回 true');
/* 函数里有**两个** `if (!store.regions.length)`：
     ① 兜底刷新（刚登录、列表还在路上）—— 只 await refreshRegions()，不 return；
     ② 真正拦截 —— 记意图 + toast + 弹窗 + return false。
   故按最后一次出现定位 ②；若按 indexOf 会拿到 ①，断言就锁错了对象。
   ★ 切片用 braceBlock（花括号配对），不用 indexOf('goto(') 当边界 —— 见其注释（那会自指假绿）。 */
/* 定位必须限定在 requestNewPost 函数体内：resumePendingNewPost 里也有
   `if (!store.regions.length) return false;`（单行、无花括号），
   在全文里 lastIndexOf 会命中它，braceBlock 随之切到下面 goto 的 `{ ... }` 上，
   断言就锁错了对象（变异实验里就是这么假绿的）。 */
const guardIdx = reqBody.lastIndexOf('if (!store.regions.length)');
const refreshBlock = braceBlock(reqBody, reqBody.indexOf('if (!store.regions.length)'));
const blockedBranch = braceBlock(reqBody, guardIdx);
ok(refreshBlock.length > 0 && blockedBranch.length > 0, '（依据）能切出两个「无分区」分支的完整花括号块');
ok(refreshBlock !== blockedBranch, '兜底刷新与真正拦截是两个独立分支（不是同一个块）');
ok(!/return\s+false/.test(refreshBlock), '兜底刷新分支只刷新，不在这里就下结论');
ok(!/goto\(/.test(blockedBranch), '★ 无分区分支内不调用 goto（不得进编辑页）');
ok(/return\s+false/.test(blockedBranch), '★ 无分区分支必须 return false（不能落到下面的 goto）');

// ─────────────────────────────────────────────────────────────
section('3. 意图续体：建完自动继续、取消必须作废');

ok(/let\s+pending\s*=\s*null/.test(newPostSrc), '待续意图是模块级变量（不参与渲染、不持久化）');
ok(/pending\s*=\s*\{\s*\.\.\.params\s*\}/.test(newPostSrc), '★ 拦下时记下本次意图（建完分区才能接着完成）');

const resumeBody = between(newPostSrc, 'export function resumePendingNewPost', 'export function cancelPendingNewPost');
ok(/if\s*\(!pending\)\s*return\s+false/.test(resumeBody), '没有待续意图时直接返回（不打扰普通建分区流程）');
ok(/pending\s*=\s*null/.test(resumeBody), '★ 续体取用后立即清空（否则会重复触发）');
ok(/goto\(/.test(resumeBody), '续体最终进入编辑页');
ok(
  /regionId/.test(resumeBody) && /store\.regions\[0\]/.test(resumeBody),
  '★ 续体带上刚建的分区 id（用户不必在下拉里再选一遍）'
);
// 反向锁：先清 pending 再 goto ——若 goto 抛错也不会卡在「pending 已消费但没进去」以外的问题
const clearAt = resumeBody.indexOf('pending = null');
const resumeGotoAt = resumeBody.indexOf('goto(');
ok(clearAt >= 0 && resumeGotoAt > clearAt, '先清 pending 再 goto（避免重入时二次导航）');

const cancelBody = between(newPostSrc, 'export function cancelPendingNewPost', 'export function hasPendingNewPost');
ok(/pending\s*=\s*null/.test(cancelBody), '★ 取消后意图作废');
ok(!/goto\(/.test(cancelBody), '取消分支不做任何导航');

// ─────────────────────────────────────────────────────────────
section('4. 入口全部收敛（3 个页面入口 + 1 个主进程）');

ok(/requestNewPost\(/.test(homeSrc), '首页「新建文档」走统一入口');
ok(/requestNewPost\(/.test(regionSrc), '分区页「新建文档」走统一入口');
ok(/requestNewPost\(/.test(appSrc), 'post:new 命令 / 托盘导航走统一入口');

// 反向锁：页面自己写 editing:true 就是绕过前置检查
const selfGoto = [
  ['src/pages/Home.vue', homeSrc],
  ['src/pages/RegionView.vue', regionSrc],
  ['src/App.vue', appSrc]
].filter(([, s]) => /editing:\s*true/.test(s));
ok(
  selfGoto.length === 0,
  `★ 没有页面自己写 editing:true（绕过分区前置检查）${selfGoto.length ? ' → ' + selfGoto.map(x => x[0]).join(' | ') : ''}`
);
/* 主进程发「要新建文档」这个意图是合法的（它只是把用户的托盘点击转给渲染端）；
   要禁的是它**自己决定 regionId** —— 那是「默认分区」的第二份真相，
   与渲染端 useNewPost 里的选择必然漂移（主进程看不到用户当前看到的列表）。 */
ok(
  !/sendTrayNavigate\([^)]*regionId/.test(traySrc),
  '★ 主进程不自己决定 regionId（默认分区只在渲染端一处）'
);

// ─────────────────────────────────────────────────────────────
section('5. App.vue 的两个联动点');

ok(/resumePendingNewPost\(\)/.test(appSrc), '★ 分区保存成功 → 续上那次新建文档');
ok(/cancelPendingNewPost\(\)/.test(appSrc), '★ 分区弹窗关闭 → 意图作废');
const savedBody = between(appSrc, 'function onRegionSaved', 'function onRegionModalOpen');
const closeBody = between(appSrc, 'function onRegionModalClose', 'function onRegionSaved');
ok(/resumePendingNewPost\(\)/.test(savedBody), 'resume 落在 onRegionSaved（保存成功才算数）');
ok(/cancelPendingNewPost\(\)/.test(closeBody), 'cancel 落在 onRegionModalClose');
ok(
  !/cancelPendingNewPost\(\)/.test(savedBody),
  '★ 保存分支不得 cancel（先 cancel 再 resume 会永远续不上）'
);
// 既有行为不能被破坏：保存后仍广播 closed 让各页刷新
ok(/bus\.emit\(\s*'region-modal:closed'/.test(savedBody), '保存后仍广播 region-modal:closed（原刷新链路不变）');

/* ★ 续体能工作的前提：RegionModal 必须**先 await refreshRegions() 再 emit('saved')**。
   顺序反了的话，App.onRegionSaved 里 resume 时 store.regions 还是空的，
   resume 会静默 return false —— 表现为「建完分区什么都没发生」，
   而且不报错、不留日志，是最难查的一类。 */
const modalSrc = stripJs(read('src/components/RegionModal.vue'));
const refreshAt = modalSrc.indexOf('await refreshRegions()');
const savedEmitAt = modalSrc.indexOf("emit('saved'");
ok(refreshAt >= 0 && savedEmitAt > refreshAt, '★ RegionModal 先刷新分区列表、再 emit(saved)（否则续体读到旧列表）');

// ─────────────────────────────────────────────────────────────
section('6. 主进程默认分区逻辑已收敛（不留第二份真相）');

ok(
  !/listRegions\(\)/.test(traySrc),
  '★ 托盘不再自己 listRegions() 取第一个分区（默认值与判定统一在渲染端）'
);
ok(
  /sendTrayNavigate\(\{\s*page:\s*'post',\s*editing:\s*true\s*\}\)/.test(traySrc),
  '托盘只发「要新建文档」的意图，不带 regionId'
);

// ─────────────────────────────────────────────────────────────
section('7. 既有兜底不撤：已进编辑页但分区被删光');

const postSrc = stripJs(read('src/pages/PostView.vue'));
ok(
  /no-region-guide/.test(postSrc) && /!store\.regions\.length/.test(postSrc),
  'PostView 保留「无分区引导」（编辑中被删光分区时仍要能看懂为什么存不下）'
);

// ─────────────────────────────────────────────────────────────
section('8. 文案复用，不新造 key');

ok(/t\(\s*'post\.noRegionGuide'\s*\)/.test(newPostSrc), "★ 复用既有的 post.noRegionGuide（12 语言早已有）");
const langs = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'es', 'it', 'ar', 'is'];
const missingLangs = langs.filter(l => !/noRegionGuide\s*:/.test(read(`src/i18n/parts/post.${l}.js`)));
ok(missingLangs.length === 0, `post.noRegionGuide 在 12 语言里都存在（缺：${missingLangs.join(', ') || '无'}）`);

done();
