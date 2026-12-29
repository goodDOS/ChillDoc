/**
 * Beta.358 全局搜索窗「真正重新设计」+ 窗口按钮复用主窗口 契约测试
 * （先红后绿，需经活性变异验证）
 *
 * 【用户需求（原话）】
 *   「全局搜索页面你没重新设计啊，窗口按钮复用主窗口」
 *   —— ① 指 Beta.356/357 只做了收窄/按钮重排/关流光/加放大，内容区仍是主窗页面裸搬运；
 *      ② 要求搜索窗的窗口控制按钮复用主窗口，不要另写一套。
 *
 * 【规格拍板（AskUserQuestion，不得自行改动）】
 *   q-0 复用口径 = 「抽成可配置组件」：WindowControls.vue 改为 props 注入通道 + 可选置顶，
 *       主窗 / 门禁页 / 搜索窗三处共用同一份按钮代码（物理单一来源）。
 *   q-1 置顶按钮 = 「保留为可选扩展」：仅搜索窗通过 props 开启，顺序仍 置顶→最小化→放大→关闭。
 *   q-2 设计范围 = 「标题栏＋内容区整体重设计」：页头/筛选/结果/历史词/间距/视觉主线
 *       统一到主窗口设计语言。
 *
 * 【源码级根因（已核实，不是猜测）】
 *   ① 主窗口窗口按钮 = WindowControls.vue，被 TitleBar.vue / GateTitleBar.vue 复用（一份）；
 *      搜索窗四枚按钮 = SearchWindow.vue 第 24–57 行另写的一套 <button>。两套的样式
 *      （.win-btn 44×44 vs .btn.btn-icon 32×32）、图标（内联 svg vs 库 Icon）、
 *      文案（ui.win* vs search.*）、IPC（win:* vs search:*）全不同。
 *   ② 致命约束：搜索窗是独立 BrowserWindow，直接挂主窗口的 WindowControls 会让按钮
 *      去操控主窗口。⇒ 动作集必须 props/组合式注入，组件内零通道硬编码。
 *   ③ 既有技术债：WindowControls.vue 用内联 <svg>，违反 AGENTS.md §4.5「图标只用图标库」；
 *      主窗三枚 .win-btn 只有 :title 没有 :aria-label，违反 ui-theme-rules §8 双线索。
 *   ④ 内容区「没重新设计」的证据：SearchPage.vue 是主窗页面裸搬运 —— 标题栏已有
 *      「全局搜索」，内容区又放 <h1>全局搜索</h1>（层级冗余）；.sw-main 用私有
 *      --sw-pad:16px，与主窗 .main 的 padding:20px 24px 40px + --card-gap:16px 不同源；
 *      三个带长文字导出按钮在 760px 窄窗挤成一排；结果区无分区标题、空态是纯文字。
 *      SearchPage 只被 SearchWindow 引用（主窗 goto('search') 已转发开独立窗口），
 *      故重做内容区不会误伤主窗口。
 *
 * 【正解】
 *   · 新建 src/composables/useWindowControls.js：按 mode 分派 main(win:*) / search(search:*)
 *     的动作集、文案 key、两态订阅，成为窗口控制的单一来源。
 *   · WindowControls.vue 改 defineProps({ mode, showPin })，图标全部换 <Icon> 库图标，
 *     每枚 .win-btn 补 :aria-label + :title；主窗两处仍 <WindowControls /> 默认 main。
 *   · SearchWindow.vue 删掉四枚自写按钮与本地态/订阅，改挂
 *     <WindowControls mode="search" show-pin />；标题栏保留 .titlebar-skin。
 *   · SearchPage.vue 去掉重复 h1、导出组收敛 .btn.btn-sm、结果区加分区标题；
 *     .sw-main 去掉私有 --sw-pad，复用主窗 padding 与 --card-gap 同源刻度。
 *   · 图标走 gen-icons 登记键；Beta.360 起窗口两态为 win-maximize / win-restore
 *     （方框语义，取代误用的全屏符号 maximize / minimize-2）；
 *     i18n 复用 ui.win* 与 search.* 两域既有 12 语，零新增。
 *
 * 【断言活性】负向锁一律跑在剥注释文本上；通道隔离锁「组件内零 win 类 / searchWindow 类
 *   底层 API 硬编码」，防止「看起来复用了、实际仍各自调底层 API」的假绿。
 *
 * 运行：node electron/verify/beta358-search-window-redesign.test.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => {
  try {
    return readFileSync(path.join(ROOT, p), 'utf8');
  } catch (e) {
    return '';
  }
};

/** 剥 CSS/JS 块注释 + HTML 注释 + // 行注释（负向断言必须跑在剥注释文本上） */
const strip = s =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const tplOf = src => {
  const m = /<template>([\s\S]*)<\/template>/.exec(src);
  return m ? strip(m[1]) : '';
};
const scriptOf = src => {
  const m = /<script setup>([\s\S]*?)<\/script>/.exec(src);
  return m ? strip(m[1]) : '';
};
const styleOf = src => {
  const blocks = [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]);
  return strip(blocks.join('\n'));
};

const WC_PATH = 'src/components/WindowControls.vue';
const wcRaw = read(WC_PATH);
const wcTpl = tplOf(wcRaw);
const wcScript = scriptOf(wcRaw);
const wcAll = strip(wcRaw);

const COMPOSABLE_PATH = 'src/composables/useWindowControls.js';
const ctlSrc = strip(read(COMPOSABLE_PATH));

const tbRaw = read('src/components/TitleBar.vue');
const gtbRaw = read('src/components/GateTitleBar.vue');
const swRaw = read('src/pages/SearchWindow.vue');
const swTpl = tplOf(swRaw);
const swScript = scriptOf(swRaw);
const swStyle = styleOf(swRaw);
const spRaw = read('src/pages/SearchPage.vue');
const spTpl = tplOf(spRaw);
const baseCss = strip(read('src/styles/base.css'));
const genIcons = strip(read('scripts/gen-icons.mjs'));
const iconSrc = read('src/components/icon-antd.js');
const runTests = read('scripts/run-tests.mjs');

// 6 份将被本轮如实改写的既有契约（元断言用原文，不剥注释——要匹配断言字面上是否还在）
const b348 = read('electron/verify/beta348-search-window-appearance.test.mjs');
const b352 = read('electron/verify/beta352-search-window.test.mjs');
const b353 = read('electron/verify/beta353-ui-polish.test.mjs');
const b356 = read('electron/verify/beta356-search-window-ui.test.mjs');
const b357 = read('electron/verify/beta357-window-restore-maximize.test.mjs');

/* ═════════════ 1. 单一来源：可配置的 WindowControls ═════════════ */
section('1. 窗口按钮物理单一来源：可配置 WindowControls + 组合式动作集');
{
  // 先锁「被读文件确实非空」：read() 对缺失文件返回 ''，缺了这层正向锁，
  // 所有反向锁（!/.../）都会因空串而恒真（独立只读评审 Minor，已补强）。
  ok(wcRaw.length > 0, '（依据）WindowControls.vue 存在且非空（反向锁不因文件缺失而恒真）');
  ok(swRaw.length > 0, '（依据）SearchWindow.vue 存在且非空');
  ok(spRaw.length > 0, '（依据）SearchPage.vue 存在且非空');
  ok(baseCss.length > 0, '（依据）base.css 存在且非空');
  ok(runTests.length > 0, '（依据）run-tests.mjs 存在且非空');
  ok(ctlSrc.length > 0, `★ 新建 ${COMPOSABLE_PATH}（窗口控制动作集/文案/态订阅的单一来源）`);
  ok(/defineProps\s*\(/.test(wcScript), '★ WindowControls.vue 用 defineProps 声明可配置 props');
  ok(/\bmode\s*:/.test(wcScript), '★ props 含 mode（main | search，决定通道）');
  ok(/\bshowPin\s*:/.test(wcScript), '★ props 含 showPin（置顶作为可选扩展，仅搜索窗开启）');
  ok(
    /mode\s*:\s*\{\s*type:\s*String\s*,\s*default:\s*['"]main['"]\s*\}/.test(wcScript),
    '★ mode 默认 main（主窗口零行为变化：TitleBar/GateTitleBar 不传即等价现状）'
  );
  ok(
    /showPin\s*:\s*\{\s*type:\s*Boolean\s*,\s*default:\s*false\s*\}/.test(wcScript),
    '★ showPin 默认 false（主窗口/门禁页不出现置顶按钮）'
  );
  ok(/useWindowControls/.test(wcScript), '★ WindowControls.vue 调用 useWindowControls（动作集不内联）');

  // 三处物理复用同一组件
  ok(/<WindowControls\s*\/>/.test(tplOf(tbRaw)), '★ TitleBar.vue 复用 <WindowControls />（主界面）');
  ok(/<WindowControls\s*\/>/.test(tplOf(gtbRaw)), '★ GateTitleBar.vue 复用 <WindowControls />（门禁页）');
  ok(/import WindowControls from ['"]\.\/WindowControls\.vue['"]/.test(strip(tbRaw)), '★ TitleBar import 指向同一组件');
  ok(
    /import WindowControls from ['"]\.\/WindowControls\.vue['"]/.test(strip(gtbRaw)),
    '★ GateTitleBar import 指向同一组件'
  );
  ok(
    !/mode=/.test(tplOf(tbRaw)) && !/mode=/.test(tplOf(gtbRaw)),
    '★ 主窗两处不传 mode（沿用默认 main，win:* 通道不变）'
  );
}

/* ═════════════ 2. 通道隔离：组件内零硬编码，分派在组合式 ═════════════ */
section('2. 通道隔离：搜索窗按钮绝不误控主窗口');
{
  // 反向锁：组件内不得出现任何底层窗口 API（否则就是「假复用」）
  ok(
    !/A\.(winMin|winMax|winClose|winIsMax|onWinState)/.test(wcAll),
    '★ WindowControls.vue 内零 A.win* 硬编码（通道已上移到组合式）'
  );
  ok(
    !/A\.(searchWindowMinimize|searchWindowMaximize|searchWindowClose|searchWindowPin)/.test(wcAll),
    '★ WindowControls.vue 内零 A.searchWindow* 硬编码（通道已上移到组合式）'
  );

  ok(/mode\s*===\s*['"]search['"]/.test(ctlSrc), '★ 组合式用 mode === "search" 明确分派（不是靠调用方猜）');
  const mainApis = ['winMin', 'winMax', 'winClose', 'winIsMax', 'onWinState'];
  for (const a of mainApis) {
    ok(new RegExp(`A\\.${a}\\b`).test(ctlSrc), `★ main 分支保留 A.${a}（主窗口原行为）`);
  }
  const searchApis = [
    'searchWindowMinimize',
    'searchWindowMaximize',
    'searchWindowClose',
    'searchWindowPin',
    'onSearchMaximized',
    'onSearchPinned'
  ];
  for (const a of searchApis) {
    ok(new RegExp(`A\\.${a}\\b`).test(ctlSrc), `★ search 分支提供 A.${a}（控制搜索窗自己）`);
  }
  ok(
    /ui\.win(Min|Max|Restore|Close)/.test(ctlSrc) && /search\.(minimize|maximize|restore)/.test(ctlSrc),
    '★ 文案 key 随 mode 分派：主窗 ui.win* / 搜索窗 search.*（两域 12 语均已齐全，零新增）'
  );
  // 反向锁：SearchWindow 不再自己订阅/调用窗口 API（全部委托组件）
  ok(
    !/A\.searchWindow(Minimize|Maximize|Close|Pin)/.test(swScript),
    '★ SearchWindow.vue 不再直接调 A.searchWindow*（委托 <WindowControls>）'
  );
  ok(
    !/A\.onSearch(Maximized|Pinned)/.test(swScript),
    '★ SearchWindow.vue 不再自己订阅两态回推（委托 <WindowControls>）'
  );
}

/* ═════════════ 3. 图标合规：内联 SVG 换成库图标 ═════════════ */
section('3. 图标合规：AGENTS.md §4.5 图标只用图标库');
{
  ok(!/<svg\b/i.test(wcTpl), '★ WindowControls.vue 模板零内联 <svg>（既有技术债已清）');
  ok(/<Icon\b/.test(wcTpl), '★ WindowControls.vue 改用 <Icon> 库图标');
  const need = ['minus', 'x', 'win-maximize', 'win-restore', 'pin', 'pin-off'];
  for (const n of need) {
    ok(new RegExp(`['"]${n.replace('-', '\\-')}['"]`).test(wcTpl), `★ 组件引用既有图标 ${n}`);
  }
  // 反向锁：每个图标键都必须在 gen-icons.mjs 有登记（单一来源，不允许组件凭空引用）
  // Beta.360：窗口两态改为 win-maximize / win-restore 后，登记与产物同步全锁。
  for (const n of ['minus', 'x', 'win-maximize', 'win-restore', 'pin', 'pin-off']) {
    ok(
      new RegExp(`['"]?${n.replace('-', '\\-')}['"]?\\s*:`).test(genIcons),
      `★ gen-icons.mjs 已登记 ${n}（复用既有，未新增图标）`
    );
  }
  // 产物侧同样 6 键全锁：只锁一个 win-restore 时，其余 5 键被误删仍全绿，
  // 而 Icon.vue 对未登记图标会静默渲染空图（独立只读评审 Minor，已补强）。
  // 用「行首 + 键 + 冒号 + {」精确匹配顶层键，避免被 x:'3' 这类图元属性骗绿。
  for (const n of ['minus', 'x', 'win-maximize', 'win-restore', 'pin', 'pin-off']) {
    ok(
      new RegExp(`(^|\\n)\\s*['"]?${n.replace('-', '\\-')}['"]?\\s*:\\s*\\{`, 'm').test(iconSrc),
      `★ 产物 icon-antd.js 含 ${n}（6 键全在产物里，避免 Icon.vue 静默渲染空图）`
    );
  }
}

/* ═════════════ 4. 无障碍 + 顺序：每枚 .win-btn 双线索 ═════════════ */
section('4. 纯图标窗口按钮：aria-label + title 双线索 + 四枚顺序');
{
  const btns = wcTpl.match(/<button[\s\S]*?<\/button>/g) || [];
  ok(btns.length === 4, `★ 组件共 4 枚按钮定义（置顶可选 + 最小化 + 放大 + 关闭；实得 ${btns.length}）`);
  ok(
    btns.every(b => /class="win-btn/.test(b)),
    '★ 四枚都复用主窗口 .win-btn（同类控件不各写一套）'
  );
  ok(
    btns.every(b => /:aria-label=/.test(b) && /:title=/.test(b)),
    '★ 每枚 .win-btn 同时带 :aria-label + :title（ui-theme-rules §8，主窗缺口一并补）'
  );
  ok(/v-if="showPin"/.test(wcTpl), '★ 置顶按钮由 v-if="showPin" 控制（仅搜索窗出现）');
  ok(
    /:class="\{[^}]*pinned[^}]*\}"/.test(wcTpl) || /pinned\s*\?/.test(wcTpl),
    '★ 置顶两态有当前状态反馈（图标/文案/强调色随 pinned 切换）'
  );
  // 用「图标语义」定位而非 i18n key 字面量：文案 key 由组合式按 mode 返回，
  // 模板里只出现标签对象引用，绑定 key 字面量会让 GREEN 恒红（契约与实现解耦）。
  const iPin = wcTpl.search(/v-if="showPin"/);
  const iMin = wcTpl.search(/name="minus"/);
  const iMax = wcTpl.search(/win-maximize/);
  const iClose = wcTpl.search(/class="win-btn close"/);
  ok(
    iPin >= 0 && iMin >= 0 && iMax >= 0 && iClose >= 0 && iPin < iMin && iMin < iMax && iMax < iClose,
    '★ 顺序 置顶 → 最小化 → 放大/还原 → 关闭（置顶排最左，放大紧邻关闭左侧）'
  );
  ok(
    /maximized\s*\?\s*['"]win-restore['"]\s*:\s*['"]win-maximize['"]/.test(wcTpl),
    '★ 放大按钮两态图标 win-maximize（□）↔ win-restore（❐）（与置顶两态同款）'
  );
}

/* ═════════════ 5. SearchWindow 改用同一组件 ═════════════ */
section('5. SearchWindow 标题栏：不再另写一套按钮');
{
  ok(
    /<WindowControls[^>]*mode="search"[^>]*show-pin/.test(swTpl) ||
      /<WindowControls[^>]*show-pin[^>]*mode="search"/.test(swTpl),
    '★ SearchWindow 挂 <WindowControls mode="search" show-pin />（复用而非重写）'
  );
  ok(/import WindowControls/.test(strip(swRaw)), '★ SearchWindow import 同一组件');
  const headerM = /<header[^>]*>([\s\S]*?)<\/header>/.exec(swTpl);
  const bar = headerM ? headerM[1] : '';
  ok(!/<button\b/.test(bar), '★ 反向锁：标题栏内零自写 <button>（四枚旧按钮已整块删除）');
  ok(
    !/\bpin-on\b|\bmax-on\b|sw-close/.test(swStyle),
    '★ 反向锁：.pin-on/.max-on/.sw-close 私有按钮样式已删（状态反馈由组件统一）'
  );
  ok(
    !/const pinned\s*=\s*ref|const maximized\s*=\s*ref|function toggleMaximize|function closeWin/.test(swScript),
    '★ 反向锁：本地两态 ref / toggleMaximize / closeWin 已上移到组合式'
  );
  // 既有成果不得回退
  ok(/titlebar-skin/.test(swTpl), '★ 标题栏仍挂 .titlebar-skin（与主窗同源外观）');
  ok(/<AppTooltip\s*\/>/.test(swTpl), '★ 保留 AppTooltip 自绘 tips（Beta.353）');
  ok(/<ToastHost\s*\/>/.test(swTpl), '★ 保留 ToastHost（Beta.353）');
  ok(!/<SkinPopup/.test(swTpl), '★ 反向锁：搜索窗仍无皮肤按钮（Beta.355 澄清）');
  ok(/installAppearanceSync\(\)/.test(swScript), '★ 保留皮肤跟随（Beta.348 既有广播链路）');
}

/* ═════════════ 6. 内容区真正重设计 ═════════════ */
section('6. 内容区重设计：去重复标题 / 统一主窗刻度 / 结果分区');
{
  // 去重复标题：标题栏已有「全局搜索」，内容区不再放同一 h1
  ok(
    !/<h1[^>]*>\s*\{\{\s*t\('search\.title'\)\s*\}\}\s*<\/h1>/.test(spTpl),
    '★ SearchPage 去掉与标题栏重复的 <h1>全局搜索</h1>（消除信息层级冗余）'
  );
  // 导出组收敛：三个长文字按钮 → 紧凑 btn-sm →（Beta.370）合并为文档页/共享页共用的单个下拉。
  // 事实变化 → 判据如实改写（同本契约 §8 对 6 份旧契约「过时断言换依据」的先例），不是删断言放松规格：
  //   · 旧「数三个 @click=export* 按钮」已整块删除（反向锁）；
  //   · 三项导出功能改由具名事件证明「功能不删」（正向锁），不再靠数按钮；
  //   · 单下拉比三按钮更省横向空间，760px 窄窗不挤成一排的初衷更强。
  const expBtns = spTpl.match(/<button[^>]*@click="export\w+"[^>]*>/g) || [];
  ok(expBtns.length === 0, `★ 反向锁：三个并列导出按钮已收进下拉（实得 ${expBtns.length}）`);
  ok(/<ShareMenu[^>]*size="sm"/.test(spTpl), '★ 导出组改用三处共用的 ShareMenu 下拉（size="sm" 紧凑形态）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 旧 md 导出已删除，Markdown 导出改由 @export-stdmd（标准 Markdown）承担；三项导出证明换依据 */
  ok(
    /@export-pack=/.test(spTpl) && /@export-stdmd=/.test(spTpl) && /@export-pdf=/.test(spTpl),
    '★ 文档包 / 标准 Markdown / PDF 三项导出功能全部保留（具名事件，760px 窄窗不再挤成一排）'
  );
  // 结果分区标题
  ok(/sw-results-head/.test(spTpl), '★ 结果区新增 .sw-results-head 分区标题（结果网格有清晰分区）');
  ok(/search\.results/.test(spTpl), '★ 结果分区标题仍走 i18n（不硬编码中文）');
  // 主窗同源刻度
  ok(!/--sw-pad/.test(swStyle), '★ 反向锁：私有 --sw-pad 刻度已删（不再与主窗 .main 分叉）');
  ok(
    /padding:\s*20px 24px 40px/.test(swStyle),
    '★ .sw-main 复用主窗 .main 的 padding:20px 24px 40px（风格统一，不另写一套）'
  );
  ok(/--card-gap:\s*16px/.test(swStyle), '★ 搜索窗引入 --card-gap:16px，与主窗同源单一刻度');
  ok(/padding:\s*20px 24px 40px/.test(baseCss), '（依据）主窗 .main 的 padding 仍是 20px 24px 40px');
  ok(/--card-gap:\s*16px/.test(baseCss), '（依据）主窗 --card-gap 仍是 16px');
}

/* ═════════════ 7. 主窗零回归护栏 + i18n ═════════════ */
section('7. 主窗口零回归 + 12 语 i18n 零新增');
{
  ok(/\.win-btn\s*\{/.test(baseCss), '★ 全局 .win-btn 规则未删（主窗按钮外观不变）');
  ok(/\.titlebar-skin \.win-btn\s*\{\s*height:\s*43px/.test(baseCss), '★ .titlebar-skin .win-btn 43px 规则未动');
  // 行首锚定，确保取到的是全局 .win-btn 本体而非 .titlebar-skin .win-btn 派生规则
  const winBtnRule = (baseCss.match(/(?:^|\n)\.win-btn\s*\{[^}]*\}/) || [''])[0];
  for (const [decl, label] of [
    ['width:\\s*44px', 'width:44px'],
    ['height:\\s*44px', 'height:44px'],
    ['display:\\s*grid', 'display:grid'],
    ['place-items:\\s*center', 'place-items:center']
  ]) {
    ok(new RegExp(decl).test(winBtnRule), `★ .win-btn 规则体仍含 ${label}（主窗按钮外观零回归）`);
  }
  ok(/\.window-controls\s*\{/.test(styleOf(wcRaw)), '★ .window-controls 容器仍在（no-drag 单点定义）');
  ok(
    /-webkit-app-region:\s*no-drag/.test(styleOf(wcRaw)),
    '★ .window-controls 仍统一挂 no-drag（标题栏 drag 区不吞点击）'
  );

  const langs = readdirSync(path.join(ROOT, 'src/i18n/parts'))
    .filter(f => /^ui\..+\.js$/.test(f))
    .map(f => f.replace(/^ui\.|\.js$/g, ''));
  ok(langs.length === 12, `（依据）ui 域共 ${langs.length} 语字典`);
  const missUi = [];
  for (const l of langs) {
    const s = strip(read(`src/i18n/parts/ui.${l}.js`));
    for (const k of ['winMin', 'winMax', 'winRestore', 'winClose']) {
      if (!new RegExp(`\\b${k}\\s*:`).test(s)) missUi.push(`${l}.${k}`);
    }
  }
  ok(missUi.length === 0, `★ ui.win* 四键 × 12 语齐全${missUi.length ? ' → 缺失：' + missUi.join('、') : ''}`);

  const missSearch = [];
  for (const l of langs) {
    const s = strip(read(`src/i18n/parts/search.${l}.js`));
    for (const k of ['minimize', 'pin', 'unpin', 'maximize', 'restore']) {
      if (!new RegExp(`\\b${k}\\s*:`).test(s)) missSearch.push(`${l}.${k}`);
    }
  }
  ok(
    missSearch.length === 0,
    `★ search.* 五键 × 12 语齐全（零新增 i18n）${missSearch.length ? ' → 缺失：' + missSearch.join('、') : ''}`
  );
  const missClose = [];
  for (const l of langs) {
    const s = strip(read(`src/i18n/parts/common.${l}.js`));
    if (!/\bclose\s*:/.test(s)) missClose.push(l);
  }
  ok(
    missClose.length === 0,
    `★ common.close × 12 语齐全（搜索窗关闭按钮文案）${missClose.length ? ' → 缺失：' + missClose.join('、') : ''}`
  );
}

/* ═════════════ 8. 元断言：注册 + 6 份既有契约如实改写 ═════════════ */
section('8. 元断言：注册 + 过时断言已如实改写（事实变化 → 依据更新）');
{
  ok(
    /beta358-search-window-redesign\.test\.mjs/.test(runTests),
    '★ scripts/run-tests.mjs 已注册本契约测试（否则 npm test 不会跑它）'
  );
  // 反向锁：6 份既有契约不得再残留「搜 SearchWindow 标题栏里 btn-icon 按钮」的过时判据
  ok(!/closeBtn\s*=\s*\/<button/.test(b348), '★ beta348 §4 不再用「标题栏 btn-icon 关闭按钮」旧判据（改查组件复用）');
  ok(
    !/bar\.match\(\/btn btn-icon\/g/.test(b352),
    '★ beta352 §4 不再数 SearchWindow 标题栏的 btn-icon（改查组件单一来源）'
  );
  ok(
    !/bar\.match\(\/no-drag\/g/.test(b353),
    '★ beta353 §1 不再数 SearchWindow 标题栏的 no-drag（改查 .window-controls）'
  );
  ok(!/btns\.length === 4/.test(b356), '★ beta356 §2 不再断言 SearchWindow 标题栏四枚按钮（顺序改查 WindowControls）');
  ok(!/const btns = bar\.match/.test(b357), '★ beta357 §4 不再从 SearchWindow 模板抠四枚按钮（改查组件单一来源）');
  ok(
    !/onSearchMaximized\/\.test\(swCode\)/.test(b357),
    '★ beta357 §5 不再要求 onSearchMaximized 落在 SearchWindow.vue（订阅已上移组合式）'
  );
  ok(
    !/function toggleMaximize\/\.test\(swCode\)/.test(b357),
    '★ beta357 §5 不再要求 toggleMaximize 落在 SearchWindow.vue（动作已上移组合式）'
  );
  // 正向锁：改写不只是「删掉旧串」，必须真的读组件源码当判据；
  // 跑在剥注释文本上，防止注释里提一嘴 WindowControls.vue 就骗绿（独立只读评审 Minor）。
  const ctlReadRe = /read\(['"]src\/components\/WindowControls\.vue['"]\)/;
  ok(
    [b348, b352, b353, b356, b357].every(x => ctlReadRe.test(strip(x))),
    '★ 5 份既有契约的新判据都真读了 WindowControls.vue 源码（不是只删旧串，也不是注释里提一嘴）'
  );
}

done();
