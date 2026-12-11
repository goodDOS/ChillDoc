/**
 * Beta.397 建 / Beta.399 改：悬停浮层「hover 开着的就别能点」+「更多」菜单里的
 * 「自定义导航」入口 + 两分组布局。
 *
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 拖拽从 HTML5 DnD 改为 pointer 事件，下方 3 条旧 DnD 断言已按新口径改写（新契约 beta405-nav-pointer-drag）。
 *
 * ══════════ ① 悬停浮层：hover 打开时点击不生效 ══════════
 * 用户原话：「悬浮菜单按钮 hover 启用时，应当停用点击，就像 workbuddy，
 *   hover 按钮无点击反应」。
 * 目标是：**hover 已经把它打开的情况下，按钮不响应点击**（点击不会再收起，也不会闪一下）。
 *
 * 判定必须落在「打开来源」上，不能用「此刻是否 open」——
 *   触摸设备与无 hover 环境里，open 只能是点击开的，那时点击必须仍是「关」。
 *   composable 的 openedByPointer 用来区分来源，对外给 shouldIgnoreClick()：
 *     shouldIgnoreClick() === true  ⇔  当前是 hover 打开的
 *   两处触发按钮（侧栏「更多」、页面「导出」）都走这一个判定，不各写一份 if。
 *
 * ══════════ ② 「更多」菜单末尾的「自定义导航」══════════
 * 用户原话：「自定义菜单更名为自定义导航」+「把发现同步改为更多」。
 * 本场守住三件事：
 *   · 入口存在、置底、单独一段、文案改叫「自定义导航」；
 *   · 弹窗按**两分组**渲染（一级导航 / 更多），可跨组拖动；
 *   · 布局落 settings 白名单 `nav.layout`，且 Sidebar / NavMoreMenu **真的消费它**
 *     —— 这正是 Beta.397「拖了没反应」的根因：旧实现存了顺序却没人读。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

function stripComments(src) {
  return src.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

const LANGS = ['zh-CN', 'zh-TW', 'en', 'de', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru', 'ar'];

/* ══════════════ ① 悬停浮层：hover 开时停用点击 ══════════════ */
section('① 悬停浮层：hover 打开时按钮不响应点击');

const hoverSrc = stripComments(read('src/composables/useHoverPopup.js'));

ok(
  /function shouldIgnoreClick/.test(hoverSrc),
  '★ composable 暴露 shouldIgnoreClick()（「点不点」的唯一判定，不在各调用方各写一份 if）'
);
ok(
  /shouldIgnoreClick[\s\S]{0,400}?return\s+open\.value\s*&&\s*openedByPointer/.test(hoverSrc),
  '★ 判定 = 打开着 且 是 hover 打开的（只看 open 会把触摸/键盘打开的也禁掉）'
);
ok(
  /return\s*\{[\s\S]*?shouldIgnoreClick/.test(hoverSrc),
  '★ shouldIgnoreClick 已随返回值导出（调用方拿得到）'
);
/* 触摸设备：没有 hover 能力时，任何 click 都必须是「真的点击」，不能被吞 */
const guardBody = (/function shouldIgnoreClick\(\)\s*\{[\s\S]*?\n {2}\}/.exec(hoverSrc) || [''])[0];
ok(/hasHover\(\)/.test(guardBody), '★ 判定内部先判设备是否有 hover（无 hover 设备上点击永不被吞）');

/* 两处调用方都必须接上，不能只改一处（举一反三） */
const sidebarSrc = stripComments(read('src/components/Sidebar.vue'));
const shareSrc = stripComments(read('src/components/post/ShareMenu.vue'));

for (const [name, src] of [
  ['Sidebar（更多）', sidebarSrc],
  ['ShareMenu（导出）', shareSrc]
]) {
  ok(/shouldIgnoreClick/.test(src), `★ ${name} 的触发按钮接入了 shouldIgnoreClick`);
  const fnName = name.startsWith('Sidebar') ? 'onMoreClick' : 'onTriggerClick';
  const fnHead = (new RegExp(`function ${fnName}\\(\\)\\s*\\{[\\s\\S]{0,160}`).exec(src) || [''])[0];
  ok(fnHead !== '', `${name} 里找到 ${fnName}（点击处理）`);
  /* 守卫在调用方可能被起别名（moreIgnoringClick / ignoringClick），从解构里取实际别名。 */
  const aliasMatch = /shouldIgnoreClick:\s*(\w+)/.exec(src);
  const guardFn = aliasMatch ? aliasMatch[1] : 'shouldIgnoreClick';
  const guardAt = fnHead.indexOf(`${guardFn}()`);
  const toggleAt = fnHead.search(/closeMore\(\)|openMore\(\)|closeByHover\(\)|openByHover\(\)|openPopup\(\)/);
  ok(guardAt >= 0, `★ ${fnName} 内有 hover 点击守卫（忽略本次点击）`);
  ok(guardAt >= 0 && toggleAt > guardAt, `★ 守卫排在开合动作之前（先挡后动，不是先收起再挡）`);
}

ok(
  !/function shouldIgnoreClick\(\)\s*\{\s*(?:if\s*\(!hasHover\(\)\)\s*return\s+false;\s*)?return\s+open\.value;/.test(hoverSrc),
  '★ shouldIgnoreClick 不是「只看 open」（那会让点开的菜单也点不掉）'
);

/* ══════════════ ①-b 点外面关闭必须放行触发按钮（Beta.399 修闪烁）══════════════
 * 用户原话：「hover 菜单点击时仍然会闪烁」。
 * 根因：NavPopupMenu 以**捕获阶段**监听 document 的 mousedown，点按钮时先 emit('close')
 * 把面板关掉（开始退场），随后 click 到达调方，发现 open===false 又 toggle 成 true。
 * 一关一开就是闪烁。旧代码注释里承诺了「触发按钮算内部」，实现里根本没写这条例外。
 *
 * 判定方式：读 NavPopupMenu 的 onDocMouseDown 函数体，确认在 emit('close') **之前**
 * 有一条针对 anchorEl 的放行 return。只断言「文件里出现 anchorEl」是不够的 ——
 * prop 声明里本来就有它。 */
section('①-b 「点外面关闭」放行触发按钮（闪烁根因）');

const popupSrc = stripComments(read('src/components/NavPopupMenu.vue'));
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 关窗处理搬进公共实现 usePopupMenu，本段从「查组件里手写的 onDocMouseDown」改为「查公共实现的判定顺序 + 组件把 anchorEl 作为 isInside 传进去」；覆盖面不降：闪烁根因仍是「锚点算内部，且判定必须排在关闭之前」 */
const popupMenuSrc = stripComments(read('src/composables/usePopupMenu.js'));
const docMouseBody = (/function onDocMouseDown\(e\)\s*\{[\s\S]*?\n\}/.exec(popupMenuSrc) || [''])[0];
ok(docMouseBody !== '', '找到 onDocMouseDown（公共实现 usePopupMenu 的 document 级关窗处理）');

const closeAt = docMouseBody.indexOf('onClose()');
const insideAt = docMouseBody.indexOf('isInside(');
ok(insideAt >= 0 && closeAt > insideAt, '★ 放行（isInside）排在 onClose 之前（否则面板先被关掉，click 到达又打开 —— 一关一开即闪烁）');
ok(
  /isInside:\s*\(t\)\s*=>[\s\S]{0,220}anchorEl/.test(popupSrc),
  '★ NavPopupMenu 把 anchorEl 作为 isInside 传给公共实现（触发按钮算内部）'
);
ok(
  /anchorEl:\s*\{\s*type:\s*Object/.test(popupSrc),
  'NavPopupMenu 声明了 anchorEl prop（放行判定的载体）'
);
/* 调用方必须真的把它传下去：prop 放着不传 = 放行分支永远 false */
ok(
  /<NavPopupMenu[\s\S]{0,400}?:anchor-el="anchorEl"/.test(stripComments(read('src/components/NavMoreMenu.vue'))),
  '★ NavMoreMenu 把 anchorEl 透传给 NavPopupMenu（不透传则放行分支恒为 false，闪烁照旧）'
);
ok(
  /:anchor-el="moreWrapRef"/.test(sidebarSrc),
  '★ Sidebar 把「更多」按钮容器传给 NavMoreMenu（源头在这一层）'
);

/* ══════════════ ② 更多菜单：自定义导航入口 ══════════════ */
section('② 「更多」菜单末尾的「自定义导航」');

const moreSrc = stripComments(read('src/components/NavMoreMenu.vue'));

ok(/customNav/.test(moreSrc), '★ 更多菜单的项集里出现 customNav（旧名 customMenu 已废止）');
ok(!/customMenu/.test(moreSrc), '★ 旧键名 customMenu 已彻底清掉（不留两套并存的入口）');

const onPickBody = (/(?:function onPick\(key\)|onPick\s*=\s*(?:async\s*)?\(?key\)?\s*=>)\s*\{[\s\S]*?\n\}/.exec(moreSrc) || [''])[0];
ok(onPickBody !== '', '找到 onPick（菜单项点击处理）');
ok(/=== 'customNav'|case 'customNav'/.test(onPickBody), '★ onPick 里有 customNav 分支');
ok(/customOpen\.value\s*=\s*true/.test(onPickBody), '★ 该分支把弹窗打开（customOpen = true）');
ok(/emit\('close'\)[\s\S]{0,120}customOpen\.value\s*=\s*true/.test(onPickBody), '★ 先收菜单再开弹窗（两个浮层不同屏）');
ok(/return/.test(onPickBody.split('customNav')[1] || ''), '★ 该分支打开弹窗后 return（不落到 goto 路由上）');
ok(/CustomNavModal/.test(moreSrc), '★ 引用了 CustomNavModal 组件');
ok(/<CustomNavModal/.test(moreSrc), '★ 模板里挂载了 CustomNavModal');

/* 项集末尾：自定义导航必须是**最后一条**（它是常驻项，不属于可拖布局）。
 * 判据：模板里 push 的两个 key 里 customNav 在后，且只有一个 key: 'customNav'。 */
const navKeyAt = moreSrc.indexOf("key: 'customNav'");
ok(navKeyAt > 0, '模板/项集里出现 key: \'customNav\'');
/* ★ CloseBook.401：本断言原先写死 `icon: 'settings'`，而用户随后明确要求
 *   「自定义导航的图标改为调节图标」——「必须带图标」这条约束不变，
 *   「必须是齿轮」这条已被推翻。改成两半：
 *     ① 入口有图标（同类项规格一致，纯图标列不空）；
 *     ② 它不是 settings（齿轮已被设置页占用，两者同形就是本轮要修的一图两义）。 */
const entryIconMatch = /icon:\s*'([a-z0-9-]+)'/.exec(moreSrc.slice(navKeyAt, navKeyAt + 200));
ok(entryIconMatch !== null, '入口带图标（与其它项同规格，纯图标列不空）');
ok(
  entryIconMatch && entryIconMatch[1] !== 'settings',
  `★ 入口图标不再是齿轮（与「设置」同形）—— 用户要求改成调节图标，实得 ${entryIconMatch ? entryIconMatch[1] : '无'}`
);
ok(
  /t\('ui\.customNavEntry'\)/.test(moreSrc.slice(navKeyAt, navKeyAt + 200)),
  '文案走 t(\'ui.customNavEntry\')（不在项集里写死中文）'
);
ok(/customSep/.test(moreSrc), '★ 自定义导航前有分隔线（与上面「去哪」的项分开一段）');

/* ── ②-b 布局必须被消费：这是「拖拽无效」的真正根因 ── */
section('②-b 布局被侧栏与浮层消费（拖拽才"有效"）');

/* 旧实现只把顺序写进 settings，Sidebar 与 NavMoreMenu **从不读取**它。
 * 故这一节不看「有没有保存」，只看「有没有读」——
 * 读的一侧缺一个，对应那一半的拖动就是死操作。 */
ok(/loadNavLayout/.test(sidebarSrc), '★ Sidebar 读布局（不读 → 拖完侧栏纹丝不动）');
ok(/KEY_NAV_LAYOUT/.test(sidebarSrc), '★ Sidebar 依赖 KEY_NAV_LAYOUT（依赖收集，弹窗保存后跟着重算）');
ok(/navBeforeMore/.test(sidebarSrc) && /navAfterMore/.test(sidebarSrc), '★ Sidebar 按「更多」入口切成前后两段渲染（入口位置可变）');
ok(/v-for="item in navBeforeMore"/.test(sidebarSrc), '★ 模板里按 navBeforeMore 循环渲染（不再是四个硬编码按钮）');

ok(/loadNavLayout/.test(moreSrc), '★ NavMoreMenu 读布局（不读 → 拖进 more 组的项不会出现在浮层里）');
ok(/\.more\b/.test(moreSrc), '★ NavMoreMenu 取 `.more` 分组（不是 primary）');

/* 硬不变量：home 恒第一、more 入口不可进 more 组 —— 读写两侧都夹 */
const prefsPath = 'src/store/modules/navPrefs.js';
ok(fs.existsSync(path.join(ROOT, prefsPath)), `★ 布局存取在 ${prefsPath}`);
const prefsSrc = fs.existsSync(path.join(ROOT, prefsPath)) ? stripComments(read(prefsPath)) : '';
ok(/KEY_NAV_LAYOUT\s*=\s*'nav\.layout'/.test(prefsSrc), '模块导出布局 key = nav.layout');
ok(/setSetting/.test(prefsSrc), '写入走 settings（file:// 下 localStorage 不可用，见 postList 的教训）');
ok(/function normalizeLayout/.test(prefsSrc), '★ 读回时有清洗函数（坏数据 / 新增项 / 已删除项都要能兜住）');
ok(/function moveItem/.test(prefsSrc), '★ 移动是纯函数 moveItem（不在这一个弹窗里各写一套）');

/* ══════════════ ②-c 纯函数真跑 ══════════════
 * 教训（Beta.397）：最早只 grep 函数名存在与否，活性变异把边界判断整行删掉，
 * 168 条断言全绿。故凡是逻辑出口都得真跑。
 * navPrefs 依赖 ./state 与 ../../api（要 store 与 IPC），不能在测试里 import，
 * 按源码文本取出函数体 + 替换掉两个 import 后求值（与 empty-tags-cleanup 同源手法）。 */
const pure = (() => {
  if (!prefsSrc) return null;
  const pick = name => {
    const i = prefsSrc.indexOf(`export function ${name}`);
    if (i < 0) return '';
    const start = prefsSrc.indexOf('{', i);
    let depth = 0;
    for (let k = start; k < prefsSrc.length; k++) {
      if (prefsSrc[k] === '{') depth++;
      else if (prefsSrc[k] === '}') {
        depth--;
        if (depth === 0) return prefsSrc.slice(i, k + 1).replace('export ', '');
      }
    }
    return '';
  };
  /* 常量也按源码取值，避免测试里手抄一份（抄的那份永远不会跟实现一起改）。
   * ★ 用 `(?:export )?`：DEFAULT_GROUP 是模块内私有常量（没有 export），
   *   写死 export 会让它取到空串 → new Function 抛错 → 整段纯函数断言
   *   静默降级成「提取失败」一条，等于没测。 */
  const constOf = name => {
    const m = new RegExp(`(?:export )?const ${name}\\s*=\\s*([^;]+);`).exec(prefsSrc);
    return m ? m[1].trim() : '';
  };
  const consts = ['KEY_NAV_LAYOUT', 'LOCKED_FIRST', 'MORE_ID', 'NAV_IDS', 'DEFAULT_GROUP', 'defaultLayout'];
  const decls = consts.map(n => (n === 'defaultLayout' ? pick('defaultLayout') : `const ${n} = ${constOf(n)};`));
  const missing = decls.filter(d => !d || /\bconst \w+ = ;$/.test(d));
  if (missing.length) return null;
  const body = [...decls, pick('normalizeLayout'), pick('moveItem')].join('\n');
  if (!body.trim()) return null;
  try {
    return new Function(`${body}\nreturn { normalizeLayout, moveItem, defaultLayout, LOCKED_FIRST, MORE_ID, NAV_IDS };`)();
  } catch (e) {
    return null;
  }
})();

ok(!!pure, 'normalizeLayout / moveItem 可从源码提取求值（提取失败说明被改名或裹进别的作用域）');
if (pure) {
  const { normalizeLayout, moveItem, defaultLayout, LOCKED_FIRST, MORE_ID } = pure;
  const J = v => JSON.stringify(v);

  /* 默认布局自洽：home 第一、more 入口在 primary、两组并集 = 全部项 */
  const def = normalizeLayout(defaultLayout());
  ok(def.primary[0] === LOCKED_FIRST, '★ 默认布局 home 在 primary[0]');
  ok(def.primary.includes(MORE_ID), '★ 默认布局 more 入口在 primary（否则浮层打不开）');
  ok(new Set([...def.primary, ...def.more]).size === def.primary.length + def.more.length, '★ 默认布局两组无重复（一项只能属于一边）');

  /* ── 脏数据归一：这四条对应「重启后布局莫名变了」的真实场景 ── */
  ok(
    J(normalizeLayout(null)) === J(normalizeLayout(def)),
    '★ null / 未存过 → 归一成默认布局（不抛错，首启可用）'
  );
  ok(
    J(normalizeLayout({ primary: ['home', 'posts'], more: [] }).primary.slice(0, 2)) ===
      J(['home', 'posts']),
    '已存顺序生效（不是每次读都重置）'
  );
  ok(
    normalizeLayout({ primary: ['home', 'ghost', 'posts'], more: [] }).primary.includes('ghost') === false,
    '★ 已下线的孤儿 id 丢弃（否则布局越来越脏、侧栏渲染出空项）'
  );
  ok(
    (() => {
      const r = normalizeLayout({ primary: ['home', 'posts', 'posts'], more: ['posts'] });
      const all = [...r.primary, ...r.more];
      return all.filter(x => x === 'posts').length === 1;
    })(),
    '★ 跨组重复只保留第一次（否则同一项在侧栏与浮层各出现一次）'
  );
  ok(
    J(normalizeLayout({ primary: ['posts', 'home'], more: [] }).primary.slice(0, 2)) === J(['home', 'posts']),
    '★ home 被写在第二也算回第一（读写两侧都夹，手改库也改不动）'
  );
  ok(
    normalizeLayout({ primary: ['home'], more: ['home', 'trash'] }).more.includes('home') === false,
    '★ home 出现在 more 组时被拽回 primary（不能藏在浮层里）'
  );
  ok(
    (() => {
      const r = normalizeLayout({ primary: ['home', MORE_ID], more: [MORE_ID, 'trash'] });
      return r.primary.includes(MORE_ID) && !r.more.includes(MORE_ID);
    })(),
    '★ more 入口出现在 more 组时拽回 primary（把抽屉把手锁进抽屉里，浮层将永远打不开）'
  );
  ok(
    (() => {
      /* 新增导航项（NAV_IDS 里加一个、老库里没有它）必须出现在某一边，不能「消失」 */
      const r = normalizeLayout({ primary: ['home', MORE_ID], more: [] });
      const all = [...r.primary, ...r.more];
      return pure.NAV_IDS.every(id => all.includes(id));
    })(),
    '★ 缺项的按默认归属补齐（新增导航项不会在界面上"消失"）'
  );

  /* ── moveItem：跨组移动才是本轮的核心能力 ── */
  const base = normalizeLayout(defaultLayout());

  ok(
    (() => {
      const r = moveItem(base, 'trash', 'primary', base.primary.length);
      return !r.more.includes('trash') && r.primary.includes('trash');
    })(),
    '★ 把 trash 从 more 组拖到 primary → 真的换了归属（旧实现只改数组顺序，故"拖了没反应"）'
  );
  ok(
    (() => {
      const r = moveItem(base, 'posts', 'more', 0);
      return !r.primary.includes('posts') && r.more[0] === 'posts';
    })(),
    '★ 把 posts 从 primary 拖到 more 组首位 → 落点准（不是追加到末尾）'
  );
  ok(
    J(moveItem(base, LOCKED_FIRST, 'more', 0)) === J(base) &&
      J(moveItem(base, LOCKED_FIRST, 'primary', 3)) === J(base),
    '★ home 完全不可移动（用户原话「除首页不可移动」；连落点都不变，不只是不能跨组）'
  );
  /* ★ 补漏（变异实测发现）：上面两条只覆盖「拖到 primary[3]」与「拖到 more 组」。
   *   把 moveItem 的 `if (id === LOCKED_FIRST) return cur;` 与 normalizeLayout 的
   *   「home 强制首位」**同时**删掉，home 会落到第二位而上面两条仍全绿 ——
   *   因为 3 号位插进去后 normalizeLayout 原本就把它夹回首位的路径被一起删了。
   *   故这里直接问「拖到第 2 位」这个最容易被当成合法操作的落点。 */
  ok(
    J(moveItem(base, LOCKED_FIRST, 'primary', 1)) === J(base),
    '★ home 拖到第 2 位也必须被拒（最容易被误当成合法的那一拖）'
  );
  ok(
    J(moveItem(base, MORE_ID, 'more', 0)) === J(base),
    '★ more 入口不能被拖进 more 组（浮层会把自己锁死）'
  );
  /* 同组向后移动的 off-by-one。
   * 约定：toIndex 是「摘除前」列表里的下标（═ 拖到的那一行，即 v-for 的 index）。
   *   · 拖到下一行 → 与它交换（不是越过它）；
   *   · 拖到第 4 行（原下标 3）→ 落在第 4 位（不是第 5 位）。
   * ★ 变异记录：删掉 moveItem 里的 `if (fromGroup === group && fromIndex < at) at -= 1;`，
   *   第二条会红（taxonomy 会落到 lanshare 之后）—— 不是等价变异。 */
  const p2 = normalizeLayout({ primary: ['home', 'taxonomy', 'posts', 'lanshare', MORE_ID], more: [] });
  ok(
    J(moveItem(p2, 'taxonomy', 'primary', 2).primary) === J(['home', 'posts', 'taxonomy', 'lanshare', MORE_ID]),
    '★ 同组向后拖动落点不偏一行（拖到下一行 = 与它交换，不是越过它）'
  );
  ok(
    J(moveItem(p2, 'taxonomy', 'primary', 3).primary) === J(['home', 'posts', 'lanshare', 'taxonomy', MORE_ID]),
    '★ 同组向后拖动到第 4 行（原下标 3）→ 落在第 4 位，不是第 5 位'
  );
  ok(
    J(moveItem(p2, 'taxonomy', 'primary', 1).primary) === J(p2.primary),
    '★ 拖回自己那一行 = 不动（off-by-one 修反的典型症状是「点一下自己就错一格」）'
  );
  ok(
    J(moveItem(p2, 'lanshare', 'primary', 1).primary) === J(['home', 'lanshare', 'taxonomy', 'posts', MORE_ID]),
    '同组向前拖动落点准确'
  );
  ok(
    moveItem(p2, 'taxonomy', 'primary', -5).primary[1] === 'taxonomy',
    '★ 落点负下标被夹住 —— 且不能插到 home 前面（夹取后仍要守住 home 首位）'
  );
  ok(
    moveItem(p2, 'posts', 'primary', 99).primary.includes('posts'),
    '落点超末位时夹到末尾（不抛错、不产生空洞）'
  );
  ok(J(moveItem(base, 'ghost', 'primary', 0)) === J(base), '未知 id 原样返回（不 mutate）');

  /* 不改写入参：调用方还要拿旧值做对比 */
  const snap = J(base);
  moveItem(base, 'posts', 'more', 0);
  normalizeLayout(base);
  ok(J(base) === snap, '两个纯函数都不改写入参数组');
}

/* ── ②-d 弹窗本体：结构、拖动、键盘、恢复默认 ── */
section('②-d 自定义导航弹窗');

const modalPath = 'src/components/CustomNavModal.vue';
ok(fs.existsSync(path.join(ROOT, modalPath)), `★ 存在 ${modalPath}`);
ok(!fs.existsSync(path.join(ROOT, 'src/components/CustomMenuModal.vue')), '★ 旧文件 CustomMenuModal.vue 已删除（不留两套）');
const modalSrc = fs.existsSync(path.join(ROOT, modalPath)) ? stripComments(read(modalPath)) : '';

const maskShell = stripComments(read('src/components/Mask.vue'));
ok(/<Mask\b/.test(modalSrc), '★ 复用 Mask 外壳（遮罩 + 退场动画时序走既有实现）');
ok(/role="dialog"/.test(modalSrc), '★ role="dialog"');
ok(/aria-modal="true"/.test(modalSrc), '★ aria-modal（读屏不跑到背后去）');
ok(/:aria-label="t\('ui\.customNavTitle'\)"/.test(modalSrc), '★ 对话框有可读名称（走 t()，12 语齐备）');
ok(/@keydown\.esc/.test(modalSrc), '★ Esc 可关闭（@keydown.esc 绑定在对话框上）');
ok(/@dblclick\.self/.test(maskShell), '（依据）点遮罩空白处关闭由 Mask 提供（@dblclick.self，单击不误关）');
ok(/mask-class="modal-mask"/.test(modalSrc), '（依据）用的是通用弹窗遮罩档');
ok(/class="title"/.test(modalSrc), '有可见标题（与 aria-label 同源）');

ok(/'primary'/.test(modalSrc) && /customNavGroupPrimary/.test(modalSrc), '★ 有「一级导航」分组（组 id + 文案）');
ok(/'more'/.test(modalSrc) && /customNavGroupMore/.test(modalSrc), '★ 有「更多」分组（用户：「把发现同步改为更多」）');
ok(!/customNavGroupDiscover/.test(modalSrc), '★ 旧名「发现」不再被引用');

/* 拖柄：★ Beta.405 拖拽已从 HTML5 DnD 改为 pointer 事件（WorkBuddy 做法）。
 *   用户两轮报「拖不动 / 松手顺序不变」，实测排序函数与事件顺序都无罪，根因是
 *   HTML5 DnD 的 drop 在 Electron webview 里不可靠。现用 pointerdown + setPointerCapture
 *   + pointerup 自己算落点并提交，松手一定触发。新口径由 beta405-nav-pointer-drag 守护。 */
ok(/<span\b[\s\S]{0,200}?class="cm-handle"/.test(modalSrc), '★ 拖柄是 span 不是 button（键盘 Alt+↑↓ 入口仍在）');
ok(!/<button[^>]*\bdraggable/.test(modalSrc), '★ 没有把 draggable 挂在 button 上');
ok(/@pointerdown="onPointerDown\([^)]*item\.fixed\)"/.test(modalSrc), '★ 整行 pointerdown 起手，且固定项（首页）传入 fixed 被拒拖');
ok(/setPointerCapture/.test(modalSrc) && /@pointerup=/.test(modalSrc), '★ pointer 捕获 + pointerup 提交（替代旧 drag 三件套）');
ok(/@keydown\.down\.alt/.test(modalSrc), '★ Alt+↓ 可下移（无障碍：不能只有鼠标能改顺序）');
ok(/@keydown\.up\.alt/.test(modalSrc), '★ Alt+↑ 可上移');
ok(/aria-label/.test(modalSrc), '拖柄带 aria-label（纯图标控件无障碍）');

/* 跨组拖动：★ Beta.405 组容器用 data-cm-group 供落点查询，pointerup 时用坐标算落点 */
ok(/data-cm-group/.test(modalSrc) && /dropInfoFromPoint/.test(modalSrc), '★ 组容器带 data-cm-group，pointerup 用 dropInfoFromPoint 算落点（含落到组末）');
ok(/min-height/.test(modalSrc), '★ 空组仍有落点高度（拖走最后一项后还能拖回来）');

/* 首页锁定要有可见理由：不给拖柄 + 一把锁 */
ok(/name="lock"/.test(modalSrc), '★ 首页行显示锁图标（「拖不动」需要可见理由，否则被当成 bug）');
ok(/customNavFixed/.test(modalSrc), '★ 锁图标带读屏说明（走 i18n）');

/* 恢复默认 */
ok(/function onReset/.test(modalSrc), '★ 提供「恢复默认顺序」');
ok(/t\('ui\.customNavReset'\)/.test(modalSrc), '恢复默认按钮的文案走 i18n');

/* ── ②-e settings 白名单：漏登记的后果是「当时有效、重启回到默认」── */
const settingsDb = stripComments(read('electron/db/settings.js'));
ok(/SETTING_KEYS = \[[\s\S]*?'nav\.layout'/.test(settingsDb), '★ settings 白名单登记 nav.layout（漏登记 → 写入抛「不支持的设置项」且被静默吞）');
ok(!/'nav\.menuOrder'/.test(settingsDb), '★ 旧 key nav.menuOrder 已从白名单移除（用户放弃旧数据兼容，不留死项）');

/* ══════════════ ③ i18n：12 语齐备 ══════════════ */
section('③ i18n：新文案 12 语齐备');

/* 键名与组件里的调用必须逐字一致（组件用 t('ui.customNavXxx')）。
 * ★ Beta.362：customNavHint 已从清单移除 —— 用户明确要求「去掉自定义导航浮窗的说明文」，
 *   12 语里的该文案同步删除，不再保留无人引用的孤立词条。 */
const NEED = [
  'customNavTitle',
  'customNavEntry',
  'customNavGroupPrimary',
  'customNavGroupMore',
  'customNavReset',
  'customNavMoveUp',
  'customNavMoveDown',
  'customNavDragHandle',
  'customNavFixed'
];
for (const l of LANGS) {
  const src = read(`src/i18n/parts/ui.${l}.js`);
  for (const k of NEED) {
    ok(new RegExp(`^\\s*${k}:\\s*'`, 'm').test(src), `ui.${l} 有 ${k}`);
  }
  ok(!/^\s*customMenu\w*:/m.test(src), `ui.${l} 里不再有旧键 customMenu*（避免两套文案并存）`);
  /* 说明文已删（Beta.362）：组件里已无 cm-hint 段落，
   * 文案若还留着就是「有词条没人用」的死代码，故反向断言。 */
  ok(!/^\s*customNavHint:/m.test(src), `ui.${l} 不再有 customNavHint（浮窗说明文已移除）`);
}
/* 组件实际用到的键必须都在上面清单里：防「写了文案但组件拼错键名」→ 界面显示键名原文 */
for (const k of [...modalSrc.matchAll(/t\('ui\.(customNav\w+)'\)/g)].map(m => m[1])) {
  ok(NEED.includes(k), `组件用到的 ui.${k} 在 12 语文案里的确有（不是拼错的键）`);
}
/* 外语不得照抄英文 —— 「改名」这类词在多数语言里与英文不同形。
 * 繁中必须是简中逐字转字形（不做台湾化意译），由 test:standardize 另行校验，
 * 这里只确认两条关键文案不是照抄简体。 */
const cn = read('src/i18n/parts/ui.zh-CN.js');
const tw = read('src/i18n/parts/ui.zh-TW.js');
ok(/自定义导航/.test(cn), '简中：自定义导航');
ok(/自定義導航/.test(tw), '★ 繁中：「自定义导航」→「自定義導航」（逐字转字形，不是照抄简体）');
ok(/customNavGroupMore: '更多'/.test(cn), '★ 简中第二组叫「更多」（用户：「把发现同步改为更多」）');

/* ══════════════ ④ 元断言 ══════════════ */
section('④ 本契约已注册');
ok(read('scripts/run-tests.mjs').includes('beta397-hover-click-custom-menu.test.mjs'), '★ 已注册进 scripts/run-tests.mjs');

done();
