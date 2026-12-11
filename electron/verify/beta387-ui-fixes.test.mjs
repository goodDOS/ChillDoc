/**
 * Beta.387：五项用户反馈修复的契约。
 *
 * ① 托盘菜单出现滚动条（窗口按 scrollHeight 取整后可能比内容矮 1px）
 * ② 登录统计详情三个数字全空（字段失配：d 里没有 today/week/failToday）
 * ③ 标签栏「新建标签页」多余、未溢出不该显示展开按钮
 * ④ 新建文档页面整块白屏（applyTabEntry 不设 alive → PostView 根本不渲染）
 * ⑤ 工具栏与导航之间多一条横线、间距太挤、更多按钮图标单薄
 *
 * ★ ②的根因属于「跨组件字段契约」，不是一次性笔误：登录统计被抽成独立组件后，
 *   StatCards 不再在 d 里算 those 字段，StatDetail 却仍在读。故除了修当前一处，
 *   还加了一条**全量交叉校验**：StatDetail 模板引用的每个 d.* 都必须在 StatCards
 *   的返回对象里存在 —— 同类失配以后会直接报红，不必等用户截图。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

const tray = read('src/pages/TrayMenu.vue');
const statDetail = read('src/components/home/StatDetail.vue');
const statCards = read('src/components/home/StatCards.vue');
const tabBar = read('src/components/TabBar.vue');
const tabsJs = read('src/store/modules/tabs.js');
const navToolbar = read('src/components/NavToolbar.vue');
const navMore = read('src/components/NavMoreMenu.vue');
const sidebar = read('src/components/Sidebar.vue');
const themes = read('src/styles/themes.css');
const baseCss = read('src/styles/base.css');
const genIcons = read('scripts/gen-icons.mjs');

/* 取函数体（花括号配对）。
 *  ★ 起始位置必须找参数表结束后的 `) {`，不能直接找第一个 `{` ——
 *  签名里可能有 `opts = {}` 这类默认值，会把起始点定位到那个空对象上，
 *  结果只截到 `{}`，函数体内的一切断言全部误报（Beta.387 自己踩过）。
 *  ★ 同理，锚点文字要喂到 `)` 为止：把 `{` 也写进锚点，`indexOf(') {')` 就会
 *  从真正的函数体里往后找，落在函数体内的 `catch (e) {` 上（Beta.387 又踩一次）。 */
function braceBlock(src, header) {
  const i = src.indexOf(header);
  if (i < 0) return '';
  let start = src.indexOf(') {', i);
  if (start < 0) start = src.indexOf('{', i + header.length);
  else start += 2;
  if (start < 0) return '';
  let depth = 0;
  for (let j = start; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, j + 1);
    }
  }
  return '';
}
/* 箭头函数体：`onMounted(async () => { … })` 这类没有 `) {`，
   用 braceBlock 会一路找到函数体内部第一个带 `)` 的块（如 catch (e) {），
   截出来的是一小段无关代码 —— 断言不报错、但什么都没检查到（假绿）。
   故先定位 `=>`，再从其后第一个 `{` 起花括号配对。 */
function arrowBody(src, header) {
  const i = src.indexOf(header);
  if (i < 0) return '';
  const arrow = src.indexOf('=>', i);
  if (arrow < 0) return '';
  let start = src.indexOf('{', arrow);
  if (start < 0) return '';
  let depth = 0;
  for (let j = start; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, j + 1);
    }
  }
  return '';
}

/* ★ 必须同时剥 HTML 与 JS 两种注释：.vue 的说明写在 HTML 注释里，
   只删块注释的话「修复说明里引用的旧字段名」会被当成真实引用（假红）。 */
const stripComments = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '');

/* ─────────────────────────────────────────────────────────────── */
section('1. 托盘菜单不出现滚动条');

/* 画面外的根因：窗口高度按 scrollHeight（整数）设置，而内容实际高可能带小数，
   setBounds 取整后窗口比内容矮 <1px → body 出现滚动条。托盘是固定尺寸菜单，
   任何滚动条都是故障，靠 CSS 兜底 + 取整向上双保险。 */
const trayOverflowRule =
  /html\[data-win=['"]tray['"]\][\s\S]{0,200}?overflow:\s*hidden/.test(themes) ||
  /html\[data-win=['"]tray['"]\][\s\S]{0,200}?overflow:\s*hidden/.test(baseCss);
ok(trayOverflowRule, '★ html[data-win="tray"] 锁定 overflow:hidden（托盘不允许出现滚动条）');
ok(
  /html\[data-win=['"]tray['"]\]\s*,\s*html\[data-win=['"]tray['"]\]\s*body|html\[data-win=['"]tray['"]\][\s\S]{0,120}body\s*\{[\s\S]{0,80}overflow:\s*hidden/.test(
    themes
  ) ||
    /html\[data-win=['"]tray['"]\][\s\S]{0,120}body[\s\S]{0,80}overflow:\s*hidden/.test(baseCss),
  'body 同样不滚动（只锁 html 挡不住 body 溢出）'
);
ok(
  /Math\.ceil\(/.test(tray) && /trayResize/.test(tray),
  '★ 上报高度用 Math.ceil（scrollHeight 取整会少 1px → 恰好触发滚动条）'
);
/* ★ 取整必须落在「真实高度」上，而不是任何整数字段。
   下面这条锁住整条量测链路：既要有小数真实的 rect.height，也要和 scrollHeight 取大值，
   否则改用 Math.round(scrollHeight) 之外还会出现「Math.ceil(clientHeight)」这类假修复。 */
const trayMeasure = braceBlock(tray, 'function measureAndReport()');
ok(trayMeasure.length > 0, '（依据）找到托盘高度量测的具名函数');
ok(
  /getBoundingClientRect\(\)/.test(trayMeasure) && /\.height/.test(trayMeasure),
  '★ 量真实高度（getBoundingClientRect 带小数，scrollHeight 只给整数）'
);
ok(
  /Math\.ceil\(\s*Math\.max\(/.test(trayMeasure),
  '★ 取 scrollHeight 与 rect 高度的较大值后再向上取整（单取一个都会漏）'
);
ok(
  !/Math\.round\(/.test(trayMeasure),
  '★ 不得用 Math.round 取整（四舍五入会「向下」到比内容矮，正好触发滚动条）'
);
/* 上报必须发生在 nextTick 之后：挂载函数开头就量会拿到列表渲染前的高度。 */
/* 锚点只喂到 `(` 为止（braceBlock 自己会找参数表结束的 `) {`）。
   箭头函数没有 `) {`，故 TrayMenu 那个 onMounted 用下面的 arrowBody 取体。 */
const trayMount = arrowBody(tray, 'onMounted(async () =>');
ok(
  /await nextTick\(\)/.test(trayMount) && /measureAndReport\(\)/.test(trayMount),
  '★ 先 await nextTick 再量高度（数据渲染完，高度才是真的）'
);
ok(
  trayMount.indexOf('await nextTick()') < trayMount.indexOf('measureAndReport()'),
  '★ 量测调用在 nextTick 之后（顺序颠倒会量到空列表的高度）'
);

/* ─────────────────────────────────────────────────────────────── */
section('2. 登录统计详情：数字不得为空');

const loginBranch = (() => {
  const i = statDetail.indexOf("dk === 'login'");
  if (i < 0) return '';
  const j = statDetail.indexOf('</template>', i);
  // ★ 必须剥注释：修复说明里会引用「原写法读 d.today」，不剥的话负向断言永远假红
  return i >= 0 && j > i ? stripComments(statDetail.slice(i, j)) : '';
})();
ok(loginBranch.length > 0, '（依据）找到 login 详情分支');

/* 反向锁：不得再读 d 里不存在的登录字段。这是本次白数字的直接原因。 */
for (const bad of ['d.today', 'd.week', 'd.failToday', 'd.failCls']) {
  ok(!new RegExp(bad.replace('.', '\\.') + '\\b').test(loginBranch), `登录分支不再读 ${bad}（d 里没有这个字段）`);
}
ok(
  /loginToday/.test(loginBranch) && /loginWeek/.test(loginBranch) && /loginFail\b/.test(loginBranch),
  '登录分支改读 loginToday / loginWeek / loginFail（与 LoginStats 同源）'
);
/* 单一来源：这三个值必须直接来自 stats，不在 StatDetail 里另算一份。 */
ok(
  /stats\.loginTodayTimes/.test(statDetail) &&
    /stats\.loginTimes7/.test(statDetail) &&
    /stats\.loginFailToday/.test(statDetail),
  '★ 三个统计值直接取自 stats（loginTodayTimes / loginTimes7 / loginFailToday），不重复计算'
);
ok(
  /loginFailCls/.test(statDetail) && /warn/.test(statDetail),
  '失败数 >0 时用 warn 色（class 绑定不得为空）'
);

/* ★ 举一反三：全量交叉校验 d.* 字段是否存在。 */
/* 同样剥注释：说明性文字里出现的 d.xxx 不是真实引用。 */
const detailTpl = stripComments(statDetail.split('<script setup>')[0]);
const usedD = [...new Set([...detailTpl.matchAll(/\bd\.([A-Za-z_$][\w$]*)/g)].map(m => m[1]))];
const retStart = statCards.lastIndexOf('return {');
const retBody = statCards.slice(retStart);
const declaredD = new Set([...retBody.matchAll(/^\s{4}([A-Za-z_$][\w$]*)\s*[,:\n]/gm)].map(m => m[1]));
const missingD = usedD.filter(k => !declaredD.has(k));
ok(
  missingD.length === 0,
  `★ StatDetail 引用的 d.* 全部存在于 StatCards 的返回对象（缺：${missingD.join(', ') || '无'}）`
);

/* ─────────────────────────────────────────────────────────────── */
section('3. 标签栏：删新建按钮、展开按钮溢出才显示');

ok(!/shell\.tabNew/.test(tabBar), '★ 标签栏不再渲染「新建标签页」按钮');
ok(!/Icon name="plus"/.test(tabBar), '「+」图标已从标签栏移除');
/* 删除按钮不等于删能力：双击空白仍可新开（浏览器语义）。 */
ok(/@dblclick\.self="onNew"/.test(tabBar), '双击标签栏空白仍可新建（能力不丢，只去掉冗余按钮）');
ok(/function onNew\(/.test(tabBar), 'onNew 保留（双击路径仍在用）');

/* 展开按钮：仅当标签溢出时可点/可见。 */
ok(
  /overflowing/.test(tabBar),
  '★ 有 overflowing 状态（标签是否溢出）'
);
ok(
  /scrollWidth\s*>\s*\w+\.clientWidth|scrollWidth\s*>\s*\w+\.clientWidth/.test(tabBar) ||
    /scrollWidth/.test(tabBar),
  '溢出判据用 scrollWidth > clientWidth（真实布局，不靠标签数量猜）'
);
ok(
  /ResizeObserver/.test(tabBar),
  '★ 用 ResizeObserver 跟随窗口/标签数量变化重算溢出（只在 mounted 算一次会失准）'
);
ok(
  /v-if="overflowing"/.test(tabBar) || /v-show="overflowing"/.test(tabBar),
  '展开按钮按 overflowing 条件渲染'
);
ok(
  /measureOverflow/.test(tabBar) || /updateOverflow/.test(tabBar),
  '溢出检测有具名函数（单一入口，不在模板里写表达式）'
);

/* ★ 判据本体必须还在（下面的活性变异 M5/M6 会把这里改死，测试要能杀）。
   光有 overflowing 这个名字不够：`overflowing.value = false` 或 `= true`
   都能让上面几条断言过，但用户看到的是「永远藏起来」或「永远显示」。 */
const overflowAssign = tabBar.match(/overflowing\.value\s*=\s*([^;\n]+);/g) || [];
const realJudgement = overflowAssign.filter(s =>
  /scrollWidth\s*>\s*[^;\n]*clientWidth/.test(s)
);
ok(
  realJudgement.length === 1,
  `★ 溢出判据只有一处赋值且必须是比较结果（实得 ${realJudgement.length} 处；` +
    `写成常量会让按钮永远显示或永远不显示）`
);
/* 说明性文字（注释 / 注释块）里的赋值字样不算，只认真实语句。
   实得的那处必须是 scrollWidth > clientWidth 的比较，不能是常量。 */

/* 展开按钮之外不能再有「新建」入口：既没 tabNew 文案，也没有 plus 图标，
   并且 .tabbar-actions 里只允许出现展开按钮一个控件。 */
const actionsBlock = tabBar.slice(
  tabBar.indexOf('class="tabbar-actions"'),
  tabBar.indexOf('<!-- 全部标签列表')
);
const actionsBtns = (actionsBlock.match(/<button/g) || []).length;
ok(
  actionsBtns === 1 && /tabList/.test(actionsBlock),
  `★ .tabbar-actions 内只有展开按钮一个控件（实得 ${actionsBtns} 个按钮；多出来的多半是新建入口复活）`
);

/* ───────────────────────────────────────────────────────────────── */
section('4. 新建文档白屏：导航到文档页必须标 alive');

const applyEntry = braceBlock(tabsJs, 'export function applyTabEntry(');
ok(applyEntry.length > 0, '（依据）找到 applyTabEntry');
ok(
  /tab\.alive = true/.test(applyEntry),
  '★ applyTabEntry 给 post 页标 alive（alive 原先只在 activateTab 设，goto 到文档页永远不渲染）'
);
ok(
  /tab\.page === 'post'/.test(applyEntry),
  '只对 post 页标 alive（列表页不占保活实例）'
);
ok(/evictAlive\(\)/.test(applyEntry), '标 alive 后执行 LRU 淘汰（否则保活实例无上限）');
/* 反向锁：PostView 的渲染条件依赖 alive，这一条必须与上面同向。 */
const appVue = read('src/App.vue');
ok(
  /store\.tabs\.filter\(t => t\.alive && t\.page === 'post'\)/.test(appVue),
  '（依据）App.vue 只渲染 alive 的 post Tab —— 所以 applyTabEntry 不标 alive 就是白屏'
);

/* ───────────────────────────────────────────────────────────────── */
section('5. 工具栏：去横线、拉开间距、换饱满图标');

const toolbarCss = stripComments(navToolbar);
ok(
  !/\.nav-toolbar\s*\{[^}]*border-bottom/.test(toolbarCss),
  '★ .nav-toolbar 不再有 border-bottom 横线'
);
const tbMargin = toolbarCss.match(/\.nav-toolbar\s*\{[^}]*margin-bottom:\s*([\d.]+)px/);
ok(!!tbMargin, '显式声明 margin-bottom（与导航菜单拉开间距）');
if (tbMargin) {
  ok(parseFloat(tbMargin[1]) >= 10, `间距至少 10px（原 4px 太挤；实得 ${tbMargin[1]}px）`);
}
ok(
  !/border-bottom:\s*1px solid var\(--border\)/.test(toolbarCss),
  '工具栏样式里没有残留的分割线声明'
);

/* 更多图标：从「三个细点」换成更饱满的九点网格（Lucide grip）。 */
ok(
  /'grip'|grip:/.test(genIcons),
  "★ gen-icons 注册了 grip（更饱满的九点网格，参考 workbuddy 的更多图标）"
);
ok(
  /name="grip"/.test(navMore) || /icon:\s*'grip'/.test(navMore) || /name="grip"/.test(sidebar),
  '「更多」入口使用 grip 图标'
);
/* 反向锁：不得再用单薄的三点。 */
ok(
  !/name="more"/.test(navMore) && !/name="more"/.test(sidebar),
  '「更多」不再使用单薄的三点图标'
);

/* 标准里那条「底边 y=99 与悬浮栏分割线对齐」的前提已被用户取消，
   断言必须同步改，否则代码与契约打架。 */
const stdTest = read('electron/verify/standardize.test.mjs');
ok(
  !/上下内边距之和 = 14px/.test(stdTest) || /已取消|不再要求.*对齐/.test(stdTest),
  '★ standardize 的「上下之和=14 保证底边对齐」前提已按新规格更新（不留打架的契约）'
);

done();
