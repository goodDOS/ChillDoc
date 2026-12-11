/**
 * 主题切换视图过渡 + 毛玻璃材质层边界契约（Beta.337 起，Beta.344 重写材质节）。
 *
 * 【为什么要有这一场】
 *   两件事都靠「改一处 CSS / 一处 JS 就能让效果悄悄失效」实现，必须静态锁死：
 *
 *   ① 主题切换整页交叉淡入（View Transitions API）。换肤在「逐属性 transition
 *      不可行」（CSS 变量不过渡、渐变不插值、backdrop-filter 过渡闪）的前提下，
 *      靠 document.startViewTransition 对整页快照做交叉淡入。锁：
 *        · theme.js 导出 applyThemeAnimated 且引用 startViewTransition；
 *        · 唯一的用户主动切换入口 setTheme 改用 applyThemeAnimated；
 *        · 启动/托盘弹窗初始化（boot.js / TrayMenu.vue）保持裸 applyTheme；
 *        · base.css 给出 ::view-transition-old/new(root) 的 0.28s ease-out，
 *          且在 prefers-reduced-motion 下 animation: none 兜底。
 *
 *   ② 毛玻璃材质层边界（Beta.344）。玻璃是「与配色正交的 data-glass 开关」，
 *      但真正的约束是**哪些层允许挂 backdrop-filter**。本轮自检发现 .app-shell
 *      是固定三槽网格，标题栏/侧栏背后没有内容滚过，给它们挂模糊是「材质挂错层」；
 *      故只允许「覆盖内容的浮层」挂玻璃，框架层 / 门禁三屏 / 托盘一条 glass
 *      规则都不写。锁：
 *        · 框架层与门禁三屏的反向断言（不许回魂）；
 *        · 所有挂 blur 的规则选择器必须落在浮层白名单内（行为型，不锁数值）；
 *        · 降级路径闭合：退化值 = 各浮层普通模式原值；
 *        · 遮罩色 / 模糊 / 动画单一来源 = base.css。
 *
 * 【断言风格】Beta.344 起材质节改为行为型断言：不锁 blur(16px) / opacity:.5 /
 *   96% / 9% 这类字面量，只锁「层边界」「集合闭合」「令牌无硬编码颜色」等不变量，
 *   避免每次调参都要连测试一起重写（Beta.343 每次重写材质都要重写测试的教训）。
 *
 * 【截图管线认知纠正 Beta.348，本段是本文件的总纲】
 *   webContents.capturePage() 出图**不渲染 / 不合成 backdrop-filter**：--shot 截图里
 *   浮层背后「清清楚楚」是截图管线没有合成模糊，**不是实机没有 blur**。用户实机确认有 blur。
 *   此前几轮拿 --shot 像素差分反推「糊过头 / 前景太厚 / 被渐变色挡住」的因果，
 *   全部建立在截图伪影之上，已作废。本文件下方 E 节的数值断言（blur ≤12px、
 *   saturate ≤140%、填充 ≤30%、不叠染色渐变、IACVT 双层纯色）锁的是
 *   **确认后的设计参数**，只防止有人把配方调回过厚/过糊的旧值；
 *   失败原因一律按「设计参数」口径表述，**不再把截图像素当作判据，也不作为
 *   「浮层没虚化」的根因**。判断虚化只看实机；截图只能验布局、文字、颜色、结构。
 *
 * 运行：node electron/verify/theme-transition.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();

const read = rel => readFileSync(path.join(root, rel), 'utf8');
const themes = read('src/styles/themes.css');
const baseCss = read('src/styles/base.css');
const settingsNavVue = read('src/components/settings/SettingsNav.vue');
const themeJs = read('src/store/modules/theme.js');
const bootJs = read('src/store/modules/boot.js');
const trayVue = read('src/pages/TrayMenu.vue');
const accountsJs = read('electron/db/accounts.js');

/* 结构性断言一律基于「剥掉注释的纯 CSS」：注释里的示例选择器不该被当成规则，
 * 也不该让反向断言因为注释里写了示例而漏判。 */
const cssNoComments = themes.replace(/\/\*[\s\S]*?\*\//g, '');

section('1. 材质层边界（一）：旧实现清除 + 线框排除 + 背景纯色');

/* 旧的 0.97 不透明兜底必须彻底移除：登录门透、启动/错误屏不透的割裂观感就是它造成的。 */
ok(!themes.includes('0.97)'), '★ 旧的 0.97 不透明兜底（启动/错误屏）已从 themes.css 移除');

/* Beta.340：glass / glass-dark 两套主题被移除，玻璃改为与配色正交的 data-glass 开关。 */
ok(!themes.includes("data-theme='glass'"), '★ 已移除 data-theme=glass / glass-dark 主题选择器');
ok(!themes.includes('--tray-surface'), '★ 已移除玻璃主题专用的 --tray-surface token');
ok(!themes.includes('--tp-glass-card') && !themes.includes('--tp-glassdark-card'), '★ 已移除玻璃主题的预览卡变量');

/* ★ Beta.345 推翻了 Beta.344 的「内容层不碰」★
 *
 * 用户原话：「毛玻璃模式下所有组件背景进行毛玻璃改造」——明确要求全组件玻璃化，
 * 上一轮「卡片/面板/按钮不得有 glass 规则」的反向锁已失效，此处改为本轮契约。
 *
 * 但「全组件」不等于「无差别」：仍有几类**必须保持零 glass 规则**，
 * 理由是它们挂 blur 会与遮罩目的冲突、或本身是极小装饰元素（见 themes.css 第六节）：
 *   · modal-mask / iv-mask / sp-mask —— 遮罩的任务是压暗背景，
 *     再加玻璃会让背后内容「透回来」，与遮罩目的相反；
 *   · 进度条填充 pg-fill / cat-fill / h-fill —— 4~8px 细条，挂 blur 只会糊掉边界；
 *   · 滑块实体 ball / slider::before —— 实体小球玻璃化会失去实体感。
 * 这几条是「不该玻璃化」的白名单，改动时若误加会在此报红。 */
const neverGlass = ['modal-mask', 'iv-mask', 'sp-mask', 'pg-fill', 'cat-fill', 'h-fill', 'ball'];
for (const cls of neverGlass) {
  const re = new RegExp("html\\[data-glass='on'\\] \\." + cls + '(\\s|,|\\{|\\.|:)');
  ok(!re.test(cssNoComments), `★ .${cls} 不得有 glass 规则（遮罩/极小装饰元素，挂 blur 无益或有害）`);
}

/* 反向：内容层**必须**玻璃化。这是本轮核心要求，逐类正向锁，防止重写时漏层。
 * 只锁「有没有 background + backdrop-filter」，不锁具体数值。 */
/* Beta.350：输入框属于「控件类」，与按钮一样不做玻璃 —— 从本清单移除。
 * 用户反馈「只有毛玻璃主题下输入框边框线没与底色边对齐」，根因是半透明
 * 填充透出背后流光、1px 实线 border 不透明，圆角处两者错开。正解是把
 * .input/.select/textarea.input 从 html[data-glass=on] 玻璃组摘出，回到
 * base.css 的实色 var(--surface)，开/关毛玻璃逐像素一致。
 *
 * ★ Beta.388：.tab 从本清单移除，改锁 .tabbar（处理方式与上面的 .input 同款：
 *   从玻璃组摘出，而不是叠一层更高特指度的补丁）。实测（Playwright，dist 产物）：
 *   `html[data-glass='on'] .tab { background: --glass-fill-2 }` 特指度 0-2-1，
 *   压过 `.tab.active`（0-2-0），把已选与未选涂成**同一块**半透明底 ——
 *   用户报的「标签卡片已选和未选的背景颜色要区分」在玻璃档下就是这么来的。
 *   而且每个 .tab 各自带 backdrop-filter ⇒ 每个标签都是一层 Backdrop Root，
 *   与其后的 .tabbar-pop（溢出列表/右键菜单）抢层级。
 *   ⇒ 材质只在 .tabbar 的 ::before 垫层算一次；.tab 只负责状态色。
 *   「标签栏这块是玻璃的」这个要求由下面新增的 tabbar 一条继续锁住。
 *
 * ★ CloseBook.402：.seg-btn 同样从本清单移除 —— 用户原话「深色模式下文字配色错误」，
 *   拍板方案「毛玻璃模式下不修改按钮配色，所有按钮都不改」。
 *   根因与 .tab 同款：`html[data-glass='on'] .seg-btn` 只覆盖 background 不改 color，
 *   accent-text（亮底配的近黑字）压在深玻璃上导致选中态看不清。
 *   处理方式照抄 .input/.tab：整类从材质组摘出，归入「取消玻璃」组（只清 backdrop-filter）。
 *   seg-btn 已不在 mustGlass，反向由 beta402 契约锁「按钮不得出现在改色材质规则里」。 */
const mustGlass = [
  'card',
  'panel',
  'ls-rail',
  'tabbar',
  'badge',
  'chip',
  'fstat',
  'sp-switch',
  'sp-visitors',
  'toast',
  'titlebar-skin',
  'sidebar'
];
for (const cls of mustGlass) {
  const re = new RegExp("html\\[data-glass='on'\\][^{]*\\." + cls + '(?:[\\s,{.:][^{]*)?\\{[^}]*backdrop-filter');
  ok(re.test(cssNoComments), `★ 内容层/框架层 .${cls} 已玻璃化（全组件改造要求）`);
}
// 反向锁：控件类不做玻璃 —— 任何 data-glass=on 规则都不得再命中 .input/.select。
ok(
  ![...cssNoComments.matchAll(/html\[data-glass='on'\][^{]*\{/g)].some(m =>
    /\.(?:input|select)\b|textarea\.input\b/.test(m[0])
  ),
  '★ Beta.350：控件类（输入框 / 下拉）不做玻璃，已摘出全部 data-glass=on 规则'
);

{
  /* 线框主题不做毛玻璃版本（用户明确要求）：JS 层让 data-glass 恒为 off，
   * 而不是在 CSS 里为 wire 再写一套玻璃例外（wire 永不带 on，写了也是死代码）。 */
  ok(
    /function glassEffective\(\)\s*\{\s*return store\.glassMode && store\.theme !== 'wire';/.test(themeJs),
    '★ 线框主题不进入毛玻璃分支（glassEffective 排除 wire）'
  );
  ok(
    /export function applyTheme\(\) \{[\s\S]*?applyGlassMode\(\);/.test(themeJs),
    '★ 切主题时同步重算 data-glass（切到 / 切离 wire 要立即生效）'
  );
  ok(
    !/html\[data-glass='on'\]\[data-theme='wire'\]/.test(cssNoComments),
    '★ 不得再写 wire × glass 的 CSS 例外（wire 永远不会带 data-glass=on）'
  );
}

/* 提示层：全主题收敛为唯一一种 blur 模式 —— 规则在 base.css，且不再按主题分叉 */
ok(
  /\.app-tip\s*\{[\s\S]{0,600}?backdrop-filter:\s*blur\(14px\)/.test(baseCss),
  '★ .app-tip 在 base.css 中统一挂 blur(14px)（单一模式）'
);
ok(!/\[data-theme=[^\]]+\]\s*\.app-tip/.test(themes), '★ themes.css 中不再按主题给 .app-tip 分别定义规则');

section('2. 主题切换整页交叉淡入（View Transitions API）');

ok(themeJs.includes('export function applyThemeAnimated'), '★ theme.js 导出 applyThemeAnimated');
ok(themeJs.includes('startViewTransition'), '★ applyThemeAnimated 引用 document.startViewTransition');

/* 唯一的用户主动切换入口 setTheme 必须改用 applyThemeAnimated（而非裸 applyTheme） */
ok(
  themeJs.includes('store.theme = t;\n  applyThemeAnimated();'),
  '★ setTheme 在 store.theme = t 之后调用 applyThemeAnimated（用户主动切换走过渡）'
);

/* 守卫之一：prefers-reduced-motion 下退化为瞬时切换，不启动过渡 */
ok(
  themeJs.includes('(prefers-reduced-motion: reduce)') && themeJs.includes('matchMedia'),
  '★ applyThemeAnimated 检测 prefers-reduced-motion 并退化为瞬时切换'
);

/* 守卫之二：进行中不重复触发 —— 已有过渡进行时直接落新主题，不叠加快照 */
ok(themeJs.includes('viewTransitioning'), '★ applyThemeAnimated 用 viewTransitioning 守卫「进行中不重复触发」');

section('3. 启动/托盘初始化保持裸 applyTheme（避免淡入闪屏）');

/* boot.js 三处（error / account-gate / app 分支）都是首帧落地，绝不能参与过渡，否则启动闪。 */
ok(!bootJs.includes('applyThemeAnimated'), '★ boot.js 不使用 applyThemeAnimated（启动/错误/登录门首帧不淡入）');
ok(
  (bootJs.match(/applyTheme\(\)/g) || []).length === 3,
  `★ boot.js 仍保留 3 处裸 applyTheme()（实际 ${(bootJs.match(/applyTheme\(\)/g) || []).length}）`
);

/* TrayMenu 是弹窗打开时的首帧落地，同样不做过渡（否则弹窗打开整页淡入闪）。 */
ok(!trayVue.includes('applyThemeAnimated'), '★ TrayMenu.vue 不使用 applyThemeAnimated（托盘弹窗打开不淡入）');
ok(
  /import \{[^}]*applyTheme[^}]*\} from '\.\.\/store\/modules\/theme'/.test(trayVue),
  '★ TrayMenu.vue 仍引用裸 applyTheme'
);

section('4. 视图过渡 CSS（时长/缓动 + 降低动效兜底）');

ok(
  baseCss.includes('::view-transition-old(root)') && baseCss.includes('::view-transition-new(root)'),
  '★ base.css 定义 ::view-transition-old/new(root) 过渡伪元素'
);
ok(
  baseCss.includes('animation-duration: 0.28s') && baseCss.includes('animation-timing-function: ease-out'),
  '★ 视图过渡设为 0.28s ease-out'
);

/* prefers-reduced-motion 媒体块内必须把过渡关掉（与 JS 层守卫双保险） */
const rmBlock = baseCss.match(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\n\}/);
ok(!!rmBlock, '存在 @media (prefers-reduced-motion: reduce) 块');
ok(
  !!rmBlock && /::view-transition-old\(root\)/.test(rmBlock[0]) && /animation:\s*none/.test(rmBlock[0]),
  '★ reduced-motion 块内把 ::view-transition 设为 animation: none（降级为瞬时切换）'
);

section('5. 毛玻璃为设备级偏好（登录门 / 启动屏 / 托盘同样生效）');

const bootIpc = read('electron/ipc/boot.js');
const trayIpc = read('electron/ipc/tray.js');
const settingsIpc = read('electron/ipc/settings.js');
const accountsDb = read('electron/db/accounts.js');
const preload = read('electron/preload.js');

ok(
  (bootIpc.match(/glassMode:\s*db\.accounts\.getGlassMode\(\)/g) || []).length === 3,
  '★ boot 三种模式（error / account-gate / app）都返回设备级 glassMode'
);
ok(/glassMode:\s*db\.accounts\.getGlassMode\(\)/.test(trayIpc), '★ tray:data（含锁定态）返回 glassMode');
ok(
  /function getGlassMode\(\)/.test(accountsDb) && /function setGlassMode\(v\)/.test(accountsDb),
  '★ 设备级毛玻璃读写收敛在 db/accounts.js（索引库 meta，单一来源）'
);
ok(/settings:setGlassMode/.test(settingsIpc), '★ 存在 settings:setGlassMode 设备级写入通道');
ok(/setGlassMode:\s*p => call\('settings:setGlassMode'/.test(preload), '★ preload 暴露 setGlassMode');
ok(/A\.setGlassMode\(/.test(themeJs), '★ 前端 setGlassMode 写设备级通道');
ok(
  !/A\.setSetting\(\{\s*k:\s*'glassMode'/.test(themeJs),
  '★ 前端不再把 glassMode 写进账户级 settings（取消账户级设计）'
);
/* Beta.344：设备级偏好仍然覆盖登录门 / 启动屏 / 托盘（三者照样读同一个 glassMode、
 * 照样走 applyGlassMode），但「生效」的含义变了 —— 玻璃只给覆盖内容的浮层，
 * 这三类层回归主题实色。这里锁「偏好链路仍在」，材质层面的反向断言见第 6 节。 */
ok(/applyGlassMode\(\)/.test(trayVue), '★ 托盘弹窗仍按设备级偏好落地 data-glass（链路未断）');

/* ── Beta.345：毛玻璃第五次整块重写（全组件玻璃化 + 非毛玻璃背景纯色） ──
 * 用户原话：「非毛玻璃模式下背景应当纯色，毛玻璃模式下所有组件背景进行毛玻璃改造」。
 * 用户拍板：全组件玻璃化（推翻 Beta.344 的「玻璃只给浮层」）/ 纯色按可读性理论来。
 *
 * 本轮自检 P0~P6 与闭合方式见 themes.css 材质段顶部注释。这一节锁的是**行为不变量**：
 *   背景是否纯色、哪些层必须玻璃化、哪些层不许玻璃化、退化是否闭合。
 * 不锁任何 px / 百分比 / 透明度数值 —— 调参不该导致测试重写。 */
section('6. Beta.345：全组件玻璃化 + 非毛玻璃背景纯色（行为型契约）');

const appVue = read('src/App.vue');
/* .vue 的 <style> 里也有大段注释，注释中出现的 "both" / "app-fade-in" 会误命中
 * 结构性正则，故同样基于剥注释后的文本判。 */
const appVueCss = appVue.replace(/\/\*[\s\S]*?\*\//g, '');

/* ── A. 非毛玻璃模式：背景必须是纯色 ──
 * 用户明确要求「非毛玻璃模式下背景应当纯色」。
 * 判据：:root 的 --bg-gradient 必须等于 var(--bg)，不得是 radial/linear 渐变。 */
{
  const rootBlock = /:root\s*\{\s*\/\*[\s\S]*?\*\/\s*--bg-gradient:\s*([^;]+);/.exec(themes);
  ok(!!rootBlock, '★ :root 定义 --bg-gradient（body 背景的单一来源）');
  ok(!!rootBlock && /^var\(--bg\)$/.test(rootBlock[1].trim()), '★ 非毛玻璃模式背景为纯色 var(--bg)（不得是渐变）');
  ok(
    !/--bg-gradient:[\s\S]{0,80}?radial-gradient/.test(themes.split("data-glass='on'")[0] || ''),
    '★ 非毛玻璃分支里不得出现 radial-gradient 背景（纯色就是纯色）'
  );
}

/* ── B. 毛玻璃模式：背景必须有可采的层次 ──
 * 若毛玻璃模式背景也是纯色，backdrop-filter 模糊到的仍是一片同色，
 * 玻璃等于半透明色块（P0）。故毛玻璃模式必须有流光层 + 底色微起伏。 */
{
  /* ★ Beta.347 改口径：光晕不再进 body 的 background，改由 --bg-glass-radial + body::after。
   *
   *   原因（实测 bug）：**body 一旦有 background-image 就成为 Backdrop Root**，
   *   其内部所有后代的 backdrop-filter 一律失效 —— 全站玻璃一起中招。
   *   最刺眼的是浮层：wire 主题的皮肤浮层底是玻璃档，模糊被禁后只剩半透明，
   *   背后正文原样穿透（截图可见「登录统计」「7 标签」浮在浮层里）。
   *   故 body 背景回归纯色，光晕改由 position:fixed 的 body::after 绘制 ——
   *   伪元素无子元素，成为 Backdrop Root 也不影响任何组件。
   *
   *   ★ 权威口径：`--bg-gradient` 在毛玻璃模式下**必须是纯色**，
   *     并且 CSS 里**不得出现** `--bg-glass-gradient`（旧变量已被取代，防复活）。
   *     光晕的存在性改由 --bg-glass-radial + body::after 两条断言承担。 */
  const glassOnBlock = /html\[data-glass='on'\]\s*\{([\s\S]{0,2000}?)--bg-gradient:\s*var\(--bg\)/.exec(cssNoComments);
  ok(!!glassOnBlock, '★ 毛玻璃模式下 --bg-gradient 收回到主题纯色（body 不得有 background-image）');
  ok(
    !/--bg-glass-gradient/.test(cssNoComments),
    '★ 不残留 --bg-glass-gradient（旧做法把光晕写进 body 背景，会让全站 backdrop-filter 失效）'
  );
  ok(
    /--bg-glass-radial:[\s\S]{0,500}?radial-gradient/.test(cssNoComments),
    '★ 毛玻璃模式有独立光晕变量 --bg-glass-radial（含 radial-gradient，给 blur 可采的明度起伏）'
  );
  ok(
    /--bg-glass-radial:[\s\S]{0,400}?color-mix\(in srgb, var\(--accent-weak\)/.test(cssNoComments),
    '★ 光晕取自主题 --accent-weak（不硬编码颜色）'
  );
  ok(
    /html\[data-glass='on'\] body::after\s*\{[^}]*background:\s*var\(--bg-glass-radial\)/.test(cssNoComments),
    '★ 光晕由 body::after 绘制（伪元素做 Backdrop Root 不阻断组件自身的 blur）'
  );
  ok(
    /html\[data-glass='on'\] body::after\s*\{[^}]*position:\s*fixed/.test(cssNoComments),
    '★ 光晕层 position: fixed（等价于原 background-attachment: fixed，不随滚动移动）'
  );
}

/* ── C. 全组件玻璃化：必须挂 blur 的层（正向锁，防重写漏层） ──
 * 用户要求「所有组件背景进行毛玻璃改造」。这里逐类锁「该层确实有 backdrop-filter」。
 * 只判有无，不判数值。 */
const glassRules = cssNoComments.split('}').filter(b => /backdrop-filter:\s*var\(--glass-blur/.test(b));
const glassed = new Set();
for (const rule of glassRules) {
  const sel = rule.slice(0, rule.indexOf('{'));
  for (const m of sel.matchAll(/\.([a-z][\w-]*)/g)) glassed.add(m[1]);
}
ok(glassRules.length >= 6, `★ 玻璃规则分组齐全（框架/阅读/浮层/控件，实际 ${glassRules.length} 组）`);
/* ★ Beta.346：按钮明确取消玻璃（用户反馈「按钮取消毛玻璃，可读性问题」）★
 *
 * 实测按钮文字对比度其实安全（68% 填充下最差 5.91:1），所以问题不在「字看不清」，
 * 而在 blur(10px) 相对 32px 高的按钮尺度过大 —— 背景纹理渗进文字/图标的像素邻域，
 * 表现为字边发虚、图标糊边；且按钮作为「可按实体」半透明后融入背景、边界不确定。
 *
 * 故按钮不仅要「不在玻璃分组里」，还要**显式写 backdrop-filter: none**
 * 反向覆盖，防止某条通用规则或按钮变体再次带上模糊。这里两条都锁。 */
{
  // ① 按钮不得出现在任何挂 blur 的规则里
  ok(!glassed.has('btn'), '★ .btn 不得出现在挂 blur 的玻璃规则中（按钮取消玻璃）');
  ok(!glassed.has('btn-primary'), '★ .btn-primary 不得挂 blur');
  ok(!glassed.has('btn-ghost'), '★ .btn-ghost 不得挂 blur');
  ok(!glassed.has('btn-sm'), '★ .btn-sm 不得挂 blur');

  // ② 必须显式写 none（反向覆盖），而不是靠「没写规则」碰运气
  const btnReset = /html\[data-glass='on'\] \.btn,[\s\S]{0,700}?backdrop-filter:\s*none/.exec(cssNoComments);
  ok(!!btnReset, '★ 存在「按钮取消玻璃」的显式反向覆盖规则');

  // ③ 覆盖要够全：主/次/图标/工具栏/窗口按钮都须在内，避免「主按钮取消了、次按钮还糊着」
  const resetBlock = /html\[data-glass='on'\] \.btn,[\s\S]*?\}/.exec(cssNoComments);
  const resetBody = resetBlock ? resetBlock[0] : '';
  for (const cls of ['btn', 'btn-primary', 'btn-ghost', 'btn-sm', 'btn-icon', 'tb-btn', 'win-btn', 'modal-close']) {
    ok(resetBody.includes('.' + cls), `★ 按钮取消玻璃的覆盖包含 .${cls}（避免漏掉变体）`);
  }
  ok(
    /-webkit-backdrop-filter:\s*none/.test(resetBody),
    '★ 按钮的反向覆盖同时写 -webkit- 前缀（否则 Chromium 老路径仍模糊）'
  );

  /* ④ 层叠结果锁：按钮不得同时出现在「会挂 blur」的规则里。
   * 这是上面 ① 的加强版 —— ① 只看它是否在挂 blur 的规则中，
   * 这里按**出现顺序**模拟层叠，确认最终生效的是 none。
   * 起因：若有人把 .fb-btn / .tb-btn 之类加进装饰组，两条规则特指度相同，
   * 后写者胜，反向覆盖会被悄悄盖掉，① 却仍能通过（因为它只看集合成员）。
   * 后接 (\s|,|{|.|:) 而非 \b，避免 .btn 误吃 .btn-sm。 */
  const allRules = [];
  for (const m of cssNoComments.matchAll(/((?:html\[data-glass='on'\][^{]*?)\{)([^}]*)\}/g)) {
    if (!/backdrop-filter/.test(m[2])) continue;
    allRules.push({
      cls: [...m[1].matchAll(/\.([a-z][\w-]*)/g)].map(x => x[1]),
      isNone: /backdrop-filter:\s*none/.test(m[2])
    });
  }
  for (const cls of ['btn', 'btn-primary', 'btn-ghost', 'btn-sm', 'tb-btn', 'fb-btn', 'fl-btn', 'modal-close']) {
    const hits = allRules.filter(r => r.cls.includes(cls));
    const final = hits.length ? hits[hits.length - 1].isNone : true;
    ok(final, `★ .${cls} 的层叠最终结果是「无模糊」（后写规则不得把它盖回玻璃）`);
  }
}

const mustGlassInSec6 = [
  // 框架层
  'titlebar-skin',
  'sidebar',
  // 阅读层
  'card',
  'panel',
  'editor-area',
  'modal',
  'pv-sheet',
  // 浮层
  'find-bar',
  'dd-popup',
  'ctx-menu',
  'sp-drawer',
  // Beta.349：float-log 改为「全主题单一模式」，blur 唯一来源移到 FloatLog.vue 组件内，
  // themes.css 不再按 data-glass 给它分叉，故不再属于「毛玻璃档必须玻璃化」清单。
  // 组件内的正向断言见 beta349-ui-polish.test.mjs；本循环之后另有一条反向锁。
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 摘出 'share-popup'：导出面板改挂 .ctx-menu，themes.css 不再为它单独成档；它的玻璃化由本清单里的 'ctx-menu' 代表（另见 beta435 / beta392）
  'emoji-popup',
  'cp-popup',
  'dp-popup',
  // 控件层（Beta.350：输入框/下拉；★ CloseBook.402：seg-btn 亦整类摘出玻璃组 ——
  //   用户拍板「毛玻璃不改按钮配色」，见上方 mustGlass 段说明；均不再列入本清单）
  // ★ Beta.388：'tab' → 'tabbar'。用户要求「标签栏要有 blur」—— 锁的对象是**标签栏**
  //   这一层，不是每个标签卡。.tab 摘出玻璃组的理由见上方 mustGlass 段（特指度 0-2-1
  //   压过 .tab.active → 两卡同色；且每个标签各成 Backdrop Root）。
  //   玻璃确实还在，只是统一在 .tabbar 的 ::before 垫层上算一次。
  'tabbar',
  'toast'
];
for (const c of mustGlassInSec6) {
  ok(glassed.has(c), `★ .${c} 已玻璃化（全组件改造要求，防重写漏层）`);
}
/* Beta.349：FloatLog 全主题 blur 后，themes.css 里不得再出现 .float-log 的玻璃分叉。
   这是反向锁 —— 防「为了兼容旧主题把 .float-log 加回某条玻璃规则」，那会与组件内的
   单一模式形成两套配方。组件内的正向断言在 beta349-ui-polish.test.mjs，两处不重复实现。 */
ok(!glassed.has('float-log'), '★ Beta.349：.float-log 已收敛为全主题单一模式，themes.css 不再挂它的 blur 分叉');
ok(
  glassRules.every(r => /-webkit-backdrop-filter:\s*var\(--glass-blur/.test(r)),
  '★ 每条玻璃规则都带 -webkit- 前缀（Electron/Chromium 老路径）'
);

/* ── D. 三级 surface 必须分别派生玻璃色 ──
 * 只用一档会让表格行/代码块/徽标塌成一片同色（P1）。 */
for (const tok of ['--glass-fill-1', '--glass-fill-2', '--glass-fill-3']) {
  ok(
    new RegExp(tok + ':\\s*color-mix\\(in srgb, var\\(--surface').test(cssNoComments),
    `★ ${tok} 从对应主题 surface 派生（三级表面不塌成一片）`
  );
}
ok(
  /--glass-fill-1:\s*color-mix\(in srgb, var\(--surface\)/.test(cssNoComments) &&
    /--glass-fill-2:\s*color-mix\(in srgb, var\(--surface-2\)/.test(cssNoComments) &&
    /--glass-fill-3:\s*color-mix\(in srgb, var\(--surface-3\)/.test(cssNoComments),
  '★ 三档填充分别对应 --surface / --surface-2 / --surface-3（层级一一对应）'
);

/* ── E. 材质令牌只从主题派生，无硬编码色 / 无 brightness ── */
{
  const tokenBlock = /html\[data-glass='on'\]\s*\{([\s\S]*?)\n\}/.exec(cssNoComments);
  ok(!!tokenBlock, '★ 存在唯一的材质令牌块');
  ok(
    !!tokenBlock && !/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(tokenBlock[1]),
    '★ 材质令牌块不含任何硬编码色值（颜色全部来自主题变量）'
  );
  ok(
    !/--glass-blur(?:-thick|-soft)?:[^;]*brightness\(/.test(cssNoComments),
    '★ 材质 blur 令牌不含 brightness()（亮色主题会被整体刷白）'
  );
  // 基础三档：saturate ≤130%（旧值 150%~190% 让 cs16 / halflife 蓝灰底整屏泛紫）。
  ok(
    !/--glass-blur(?:-thick|-soft)?:[^;]*saturate\(1[4-9]0%\)|--glass-blur(?:-thick|-soft)?:[^;]*saturate\(2\d0%\)/.test(
      cssNoComments
    ),
    '★ 基础三档 blur saturate 不超过 130%（旧值 150%~190% 让蓝灰主题泛紫）'
  );
  /* ★ 浮层档：半径与饱和都要收敛（Beta.348 确认后的设计参数）★
   * 这两条锁的是「配方不要被调回过糊 / 过艳的旧值」：半径过大（旧值 28px）会把
   * 背后浅色小字抹成一片平色；saturate 过高只会读作染色透镜。与截图无关——
   * capturePage 不渲染 backdrop-filter，虚化是否生效一律看实机（见本文件头总纲）。
   * 故锁半径 ≤12px、saturate ≤140%，纯属设计参数约束，不把截图像素当作判据。 */
  const blurFloat = cssNoComments.match(/--glass-blur-float:[^;]*blur\((\d+)px\)/);
  ok(
    !!blurFloat && Number(blurFloat[1]) <= 12,
    '★ 浮层档 blur 半径 ≤12px（确认后的设计参数：旧值 28px 会把背后浅色小字抹成一片平色，不得回退）'
  );
  ok(
    !/--glass-blur-float:[^;]*saturate\(1[5-9]0%\)|--glass-blur-float:[^;]*saturate\(2\d\d%\)/.test(cssNoComments),
    '★ 浮层档 blur-float saturate ≤140%（过高饱和只会读作「渐变色透镜」，用户点名不要）'
  );

  /* ★ 浮层玻璃背景守护（Beta.348 确认后的设计参数 + 长期有效的 IACVT 教训）★
   *
   * 【认知纠正】此前四次「浮层没毛玻璃」的追查把 --shot 截图与 numpy 像素差分
   * 当作实机证据，又用「前景太厚 / 被渐变色挡住」解释差异。方向错了：
   * capturePage 截图不渲染 backdrop-filter，截图里「没有虚化」是管线伪影，
   * 实机有 blur。那些「差 0.9%」「50% 白压死背景」的因果一律作废，
   * 不再作为调参依据（见本文件头总纲）。
   *
   * 本段现在只锁三件与配方有关、能静态证明的事，失败原因一律按「设计参数」口径：
   *   ① 不得写「两个纯颜色直接逗号分层」—— IACVT 会让整条 background 退化成
   *      transparent。这条是 CSS 语法教训，与截图 / blur 无关，长期有效，保留；
   *   ② 填充不透明度 ≤ 30% —— 确认后的设计参数，防止有人把 22% 调回 50% 的
   *      过厚旧值（那会让浮层读作一块白板，与虚化无关）；
   *   ③ 不得再叠任何染色渐变层 —— 确认后的设计参数，均匀铺色只会读作一层有色板。 */
  ok(
    !/background:\s*var\(--glass-tint-float\)\s*,\s*var\(--glass-fill-float\)/.test(cssNoComments),
    '★ 浮层背景不得写成「两个纯颜色直接逗号分层」（第一层纯颜色会整条失效 IACVT → 背景透明）'
  );
  const fillFloat = cssNoComments.match(/--glass-fill-float:[^;]*?(\d+)%\s*,\s*transparent/);
  ok(
    !!fillFloat && Number(fillFloat[1]) <= 30,
    '★ 浮层填充不透明度 ≤ 30%（确认后的设计参数：旧值 50% 会让浮层读作一块白板，不得回退）'
  );
  ok(
    !/linear-gradient\(var\(--glass-tint-float\)/.test(cssNoComments),
    '★ 浮层不得再叠 5% accent 染色渐变层（确认后的设计参数：均匀铺色只会读作一块有色板）'
  );
}

/* ── F. 材质规则只做底色 + 模糊，绝不碰结构 / 边框 / 阴影 ──
 * 用户历次锁死：不动结构、不动圆角尺寸、不改颜色、不加白边、不加厚阴影。 */
/* ★ Beta.347：本条的判定对象排除「伪元素垫层」——`.sidebar::before` 这类规则
 *   必须写 position/inset（它要自己铺满宿主），那是在定义**垫层自身**的几何，
 *   不是在改宿主的结构。原判定把两者混为一谈，一旦采用伪元素方案就必然误报。
 *   规则本身不变：**宿主元素**上的玻璃规则仍然只许写 background + backdrop-filter。 */
ok(
  glassRules
    .filter(r => !/::(before|after)\s*\{/.test(r))
    .every(r => {
      const body = r.slice(r.indexOf('{') + 1);
      return !/\b(box-shadow|border-radius|padding|margin|position\s*:|top\s*:|width\s*:|height\s*:|inset\s*:|brightness\()/.test(
        body
      );
    }),
  '★ 玻璃规则只写底色与模糊，不写结构 / 圆角 / 阴影 / 亮度'
);
ok(!/inset 0 1px 0 rgba\(255, 255, 255/.test(cssNoComments), '★ 不得再出现 inset 白高光');
ok(!/0 24px 56px|0 16px 48px/.test(cssNoComments), '★ 不得残留 24/56px、16/48px 一类厚阴影');

/* ── G. 遮罩单一来源 = base.css（不参与玻璃化） ── */
ok(
  !/html\[data-glass='on'\] \.modal-mask\b|html\[data-glass='on'\] \.iv-mask\b|html\[data-glass='on'\] \.sp-mask\b/.test(
    cssNoComments
  ),
  '★ 遮罩在 glass 下无覆盖规则（压暗背景是它的职责，玻璃会让背后透回来）'
);
ok(
  /background-color:\s*rgba\(15, 20, 30, 0\.45\)/.test(baseCss) &&
    /backdrop-filter:\s*blur\(var\(--mask-blur\)\)/.test(baseCss),
  '★ 遮罩色与模糊仍由 base.css 单一定义'
);

/* ── H. 门禁三屏：不挂 blur，但底色掺透明让流光透出 ── */
ok(
  !/html\[data-glass='on'\] \.(gate|boot-screen|db-error-screen)\b[^{]*\{[^}]*backdrop-filter/.test(cssNoComments),
  '★ 门禁三屏不挂 blur（整屏铺满、背后是自己的底，且 .gate 有 opacity 动画）'
);
ok(
  /html\[data-glass='on'\] \.gate,[\s\S]{0,120}?background:\s*color-mix\(in srgb, var\(--bg\)/.test(cssNoComments),
  '★ 门禁三屏底色掺透明，与主界面观感连贯'
);

/* ── I. 祖先合成上下文：毛玻璃模式下关掉 .app-shell 入场动画 ── */
ok(
  /html\[data-glass='on'\] \.app-shell \{\s*animation:\s*none/.test(cssNoComments),
  '★ 主界面入场 opacity 动画关闭（全组件玻璃需要干净的祖先合成上下文）'
);
ok(
  !/animation:[^;]*\bboth\b/.test(appVueCss),
  '★ .boot-screen 去掉 fill-mode: both（base.css 已注明它破坏 backdrop-filter 采样）'
);
/* ★ Beta.347：这条原先锁的是 `animation: app-fade-in 0.36s ease-out;`（无 fill-mode）。
 *   用户 2026-11-05「恢复开屏动画」后排查发现：无 fill-mode 会让首帧以 opacity:1 绘制、
 *   动画起播才跳回 0，观感是「闪一下」而不是淡入 —— 动画名义上在，实际看不出来。
 *   正解是 backwards：起播前应用 from（看得到淡入），结束后不留合成状态（不污染玻璃采样）。
 *   ⇒ 断言改为「保留动画 + fill-mode 必须是 backwards 且不得是 both」，
 *     既守住「动画不能被顺手删掉」，也守住「不能再退回无 fill-mode 的假动画」。 */
ok(
  /animation:\s*app-fade-in 0\.36s ease-out backwards;/.test(appVueCss),
  '★ boot 屏保留入场动画，且 fill-mode = backwards（无 fill-mode 会首帧闪一下，both 会破坏玻璃采样）'
);

/* ── J. 降级路径闭合：三级 surface 分别恢复 + 全量关 blur ── */
{
  const rtBlock = /@media \(prefers-reduced-transparency: reduce\)\s*\{([\s\S]*?)\n\}\n/.exec(cssNoComments);
  ok(!!rtBlock, '★ 存在 prefers-reduced-transparency 降级块');
  const rtBody = rtBlock ? rtBlock[1] : '';
  ok(
    /background:\s*var\(--surface\);/.test(rtBody) &&
      /background:\s*var\(--surface-2\);/.test(rtBody) &&
      /background:\s*var\(--surface-3\);/.test(rtBody),
    '★ 降级时三级 surface 分别恢复（不混用，退化后与关闭毛玻璃一致）'
  );
  ok(/--bg-gradient:\s*var\(--bg\)/.test(rtBody), '★ 降级时背景回到纯色（与「关闭毛玻璃」零差异）');
  ok(/html\[data-glass='on'\] body::before \{\s*display:\s*none/.test(rtBody), '★ 降级时隐藏流光层');
  ok(
    /backdrop-filter:\s*none !important/.test(rtBody) && /-webkit-backdrop-filter:\s*none !important/.test(rtBody),
    '★ 降级时一次性关掉所有 blur（用 * 兜底，避免逐层漏列）'
  );
  ok(
    rtBody.includes('.titlebar-skin') && rtBody.includes('.sidebar'),
    '★ 降级块覆盖框架层（标题栏 / 侧栏也要退回实色）'
  );
  ok(!/--glass-tint|--glass-mask/.test(rtBody), '★ 降级块不得引用已废弃令牌');
}

/* ── K. 背景流光：只在毛玻璃模式存在 / 固定 / 动态 / 主题色 / 可降级 ── */
const flow = /html\[data-glass='on'\] body::before \{([\s\S]*?)\n\}/.exec(cssNoComments);
ok(!!flow, '★ 毛玻璃模式有 body::before 流光层');
ok(!!flow && /position:\s*fixed/.test(flow[1]), '★ 流光层固定（不随滚动）');
ok(
  !!flow && /animation:\s*glass-flow/.test(flow[1]) && /@keyframes glass-flow/.test(cssNoComments),
  '★ 流光层有缓慢动画与对应关键帧（动态而非静态渐变）'
);
ok(!!flow && /color-mix\(in srgb, var\(--accent\)/.test(flow[1]), '★ 光斑颜色来自主题 --accent 等变量，不硬编码');
ok(!!flow && !/brightness\(/.test(flow[1]), '★ 流光不抬亮度');
ok(
  /html\[data-glass='on'\] #app \{\s*position:\s*relative;\s*z-index:\s*1/.test(cssNoComments),
  '★ #app 抬到流光层之上（否则流光盖住内容）'
);
ok(
  /html\[data-glass='on'\]:is\(\[data-theme='dark'\]/.test(cssNoComments),
  '★ 深色系有独立的压淡规则（选择器命中同一个 html 元素）'
);
/* ★ Beta.347：暗色档 opacity 必须低于亮色档 ★
 *
 *   起因（本轮实测踩到的）：光斑浓度从 22% 提到 40~52% 后，暗底上沿用
 *   `opacity: 0.72`（Beta.345 为「暗底不足、不压反提」而设）直接过曝 ——
 *   实机截图整片发灰、文字像被冲淡，accent 增量从 +6/+13/+33 涨到 +14/+31/+77。
 *
 *   所以这条不是锁某个具体数值，而是锁「暗底必须比亮底压得更狠」这一关系：
 *   稠浓度已经提高，若暗色档还停留在亮色档之上，一定会糊。
 *   调参时改数字没关系，改反了会在这里报红。 */
{
  const base = /html\[data-glass='on'\] body::before \{[\s\S]*?\n\s*opacity:\s*([\d.]+);/.exec(cssNoComments);
  const dark =
    /html\[data-glass='on'\]:is\(\[data-theme='dark'\], [\s\S]{0,200}?body::before \{\s*opacity:\s*([\d.]+);/.exec(
      cssNoComments
    );
  const cs16 = /html\[data-glass='on'\]\[data-theme='cs16'\] body::before \{\s*opacity:\s*([\d.]+);/.exec(
    cssNoComments
  );
  ok(!!base && !!dark, '★ 亮色档与暗色档各有明确的 opacity 值');
  ok(
    !!base && !!dark && +dark[1] < +base[1],
    `★ 暗色档 opacity 低于亮色档（实际 暗 ${dark && dark[1]} < 亮 ${base && base[1]}；相等或更高会让暗底整片发灰）`
  );
  ok(!!cs16, '★ cs16（军绿暗色）有单独一档');
  ok(
    !!cs16 && !!dark && +cs16[1] <= +dark[1],
    `★ cs16 档不高于其它暗色档（实际 ${cs16 && cs16[1]} ≤ ${dark && dark[1]}，军绿底最容易「脏」）`
  );
}
/* ★ Beta.347：口径从「有一层 body::before 被停掉」升级为「**两层**都停」。
 *   只停流光、光晕还在漂的话，「减弱动效」等于没减 —— 详见下方 K2 节第 ⑥ 条。 */
ok(
  /@media \(prefers-reduced-motion: reduce\)[\s\S]{0,300}?html\[data-glass='on'\] body::before,\s*html\[data-glass='on'\] body::after \{\s*animation:\s*none/.test(
    cssNoComments
  ),
  '★ reduced-motion 下停掉流光与光晕两层动画（不删层，背景不突变成平面）'
);
/* 流光只在毛玻璃分支：非毛玻璃模式不得生成 body::before 层，
 * 否则「非毛玻璃背景纯色」会被这层光斑破坏。
 * 注意选择器可能跨行（`html[data-glass='on']:is(...)\n  body::before {`），
 * 故先把所有「带 data-glass 的 body::before 规则」整段抹掉，再检查是否还有残留。 */
{
  const sansGlass = cssNoComments.replace(/html\[data-glass='on'\][^{}]*?body::before\s*\{[^}]*\}/g, '');
  ok(!/body::before\s*\{/.test(sansGlass), '★ 不得存在不带 data-glass 条件的 body::before 流光（非毛玻璃必须纯色）');
}

/* ── K2. 背景「真的会动」（Beta.347 用户反馈） ──
 *
 * 【为什么单列一节】
 *   上一节 K 只锁了「body::before 有 animation: glass-flow」——它一直是绿的，
 *   但用户看到的是静止画面。原因是**断言锁错了对象**：写了动画 ≠ 看得见在动。
 *
 * 实测定位到两个互相叠加的原因（都是量出来的，不是推测）：
 *   ① 时间曲线：原来是 `cubic-bezier(0.4, 0, 0.6, 1)` + `alternate`。
 *      缓动两端速度趋近 0，alternate 又让每个端点成为折返点 ——
 *      每个周期里一大半时间几乎不动（页面内 rAF 实测瞬时速度低至 1px/s）。
 *   ② 光晕层（body::after）当初写死 `transform: none`，是**真的**静止；
 *      它面积大（两枚 1100×620 / 900×500）又压在流光之上，把那点微弱动感盖掉了。
 *
 * 修法：两层都改**闭合路径（0% === 100%）+ linear**，周期不同（60s / 78s）、
 *   方向相反形成视差；光晕另加明度呼吸。改后实测：
 *     流光 min=7.2 max=7.8 avg=7.2px/s | 光晕 min=3.7 max=6.4 avg=4.2px/s
 *   min≈max 即证明全程无停顿段。
 *
 * 本节锁的是这份**根因**，不是数字：曲线类型、路径闭合、两层都有动画、
 * 降低动效时两层都停。调周期/幅度/关键帧位置都不该让这里报红。 */
{
  /* 取某个 @keyframes 的完整块（允许内部有嵌套大括号）。 */
  const keyframesOf = name => {
    const i = cssNoComments.indexOf(`@keyframes ${name}`);
    if (i < 0) return '';
    let d = 0;
    let started = false;
    for (let p = cssNoComments.indexOf('{', i); p < cssNoComments.length; p++) {
      const ch = cssNoComments[p];
      if (ch === '{') {
        d++;
        started = true;
      } else if (ch === '}') {
        d--;
        if (started && d === 0) return cssNoComments.slice(i, p + 1);
      }
    }
    return '';
  };
  /* 取某个关键帧百分比上的声明（如 0% / 100%），返回去掉空白后的字符串便于比对。
   * 一律 `([^{}]*)`，绝不用 `[^}]*` —— 后者遇到 `0% {` 这种空声明帧会跨帧吞到下一个 `}`，
   * 把相邻两帧当成一帧（实测 5 帧被数成 3 帧、2 个不同值被判成「帧数不足」）。
   * 用 `(?:^|[}\s])` 做前置，避免 `100%` 被 `0%` 的 `0` 前缀误吃。 */
  const frameAt = (block, pct) => {
    const m = new RegExp(`(?:^|[}\\s])${pct}\\s*\\{\\s*([^{}]*)\\}`, 'm').exec(block);
    return m ? m[1].replace(/\s+/g, ' ').trim() : '';
  };
  /* 某层规则体内是否出现指定关键帧名。 */
  const usesIn = (body, name) => new RegExp(`\\b${name}\\b`).test(body);

  const flowBody = flow ? flow[1] : '';
  const glow = /html\[data-glass='on'\] body::after \{([\s\S]*?)\n\}/.exec(cssNoComments);
  const glowBody = glow ? glow[1] : '';

  ok(!!glow, '★ 毛玻璃模式有 body::after 光晕层');

  /* ① 位置动画必须是 linear。
   *   这是「看着静止」的第一根因 —— 缓动 + alternate 会把每个周期的一大半
   *   时间浪费在端点附近，实测瞬时速度低到 1px/s，再被 blur(64px) 糊掉。 */
  ok(
    /animation:\s*glass-flow\s+[\d.]+m?s\s+linear\b/.test(flowBody),
    '★ 流光位移动画用 linear（缓动 + alternate 的端点折返是「看着静止」的根因）'
  );
  ok(!/glass-flow[^;\n]*\balternate\b/.test(flowBody), '★ 流光位移不得用 alternate（往返折返点会长时间停在端点附近）');
  ok(!/glass-flow[^;\n]*cubic-bezier/.test(flowBody), '★ 流光位移不得用 cubic-bezier（两端速度趋近 0，等同停顿）');

  /* ② 关键帧必须闭合：0% 与 100% 完全相同。
   *   linear 走一条不闭合的路径，会在每个周期末尾**跳变**回起点 ——
   *   那是比静止更糟的观感。闭合后首尾无缝衔接，循环不可见。 */
  {
    const kf = keyframesOf('glass-flow');
    ok(!!kf, '★ 存在 @keyframes glass-flow');
    const f0 = frameAt(kf, '0%');
    const f100 = frameAt(kf, '100%');
    ok(f0.length > 0 && f100.length > 0, '★ glass-flow 同时定义 0% 与 100%（闭合路径的两端）');
    ok(f0 === f100, '★ glass-flow 的 0% 与 100% 完全一致（闭合路径，linear 才不会在周期末尾跳变）');
    /* 路径要真的在动：所有关键帧不得是同一个 transform（写死一串相同值 = 静止） */
    const frames = [...kf.matchAll(/(\d+)%\s*\{\s*([^{}]*)\}/g)].map(m => m[2].replace(/\s+/g, ' ').trim());
    ok(new Set(frames).size >= 3, `★ glass-flow 至少有 3 个互不相同的关键帧（实际 ${new Set(frames).size}）`);
    /* 位移幅度不能退回到「肉眼不可见」的档位：峰值必须够大。
     * 旧版是 ±2%，实测 3 秒只移 5.9px —— 不锁具体数值，只锁「不得退回那一档」。 */
    const amp = frames.map(f => {
      const m = /translate3d\(\s*(-?[\d.]+)%\s*,\s*(-?[\d.]+)%/.exec(f);
      return m ? Math.max(Math.abs(+m[1]), Math.abs(+m[2])) : 0;
    });
    ok(Math.max(...amp) >= 4, `★ glass-flow 位移幅度峰值不小于 4%（旧版 ±2% 实测等同静止，实际 ${Math.max(...amp)}%）`);
  }

  /* ③ 光晕层也要动 —— 这是第二根因。
   *   它面积大、压在流光之上，写死 transform: none 会把下层的动感整体盖掉。 */
  ok(usesIn(glowBody, 'glass-drift'), '★ 光晕层带位置动画 glass-drift（写死 transform: none 会把下层流光的动感盖掉）');
  ok(
    usesIn(glowBody, 'glass-breathe'),
    '★ 光晕层带明度呼吸 glass-breathe（大面积柔光上纯位移不易感知，明度起伏才看得出来）'
  );
  ok(
    /glass-drift\s+[\d.]+m?s\s+linear\b/.test(glowBody) && !/glass-drift[^;\n]*\balternate\b/.test(glowBody),
    '★ 光晕位移动画同为 linear 且不用 alternate（与流光同一根因）'
  );
  {
    const kf = keyframesOf('glass-drift');
    ok(!!kf, '★ 存在 @keyframes glass-drift');
    ok(
      frameAt(kf, '0%') === frameAt(kf, '100%') && frameAt(kf, '0%').length > 0,
      '★ glass-drift 的 0% 与 100% 完全一致（闭合路径）'
    );
  }
  {
    const kf = keyframesOf('glass-breathe');
    ok(!!kf, '★ 存在 @keyframes glass-breathe');
    ok(/opacity/.test(kf), '★ glass-breathe 变的是 opacity（明度起伏，不改色相）');
    ok(!/color|filter|background/.test(kf), '★ glass-breathe 只动 opacity，不改颜色 / 滤波（不越界做装饰）');
  }

  /* ④ 两层周期必须不同 —— 同周期同相位的话，整体只是「一起平移」，观感更假。
   *   这里只锁「不相等」，不锁具体秒数。 */
  {
    const f = /glass-flow\s+([\d.]+)s/.exec(flowBody);
    const d = /glass-drift\s+([\d.]+)s/.exec(glowBody);
    ok(!!f && !!d, '★ 两层位移动画都有明确周期');
    ok(!!f && !!d && f[1] !== d[1], `★ 流光与光晕周期不同（实际 ${f && f[1]}s vs ${d && d[1]}s），否则只是整体平移`);
  }

  /* ⑤ 位移余量：光晕层 inset 必须是负值。
   *   inset: 0 + translate 会在视口四边露出底下的纯色，看到「光斑边缘」。
   *   （这一条是几何约束，不是样式偏好 —— 与「不改结构」不冲突，改的是伪元素自身。） */
  ok(/inset:\s*-[\d.]+%/.test(glowBody), '★ 光晕层 inset 为负（translate 时视口边缘不会露出底色，避免看到光斑边界）');

  /* ⑥ 降低动效：两层都要停。只停一层等于没减 —— 另一层还在漂。
   *   注意：层不能删（删了背景突变成平面），只置 animation: none。 */
  {
    const rm = /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/.exec(cssNoComments);
    ok(!!rm, '★ 存在 prefers-reduced-motion 块');
    const b = rm ? rm[1] : '';
    ok(
      /html\[data-glass='on'\] body::before,\s*html\[data-glass='on'\] body::after\s*\{\s*animation:\s*none/.test(b),
      '★ reduced-motion 下流光与光晕**两层**都停止动画（只停一层等于没减）'
    );
    ok(!/display:\s*none/.test(b), '★ reduced-motion 不得 display: none 掉背景层（画面会塌成纯色，观感突变）');
  }
}

/* ── L. 浮层内的交互补偿：不挂模糊，不属于材质层 ── */
ok(
  /html\[data-glass='on'\] \.dd-option:hover:not\(\.on\):not\(\.disabled\),[\s\S]{0,200}?color: var\(--text\)/.test(
    cssNoComments
  ),
  '★ 下拉鼠标 hover 与键盘高亮合并，且显式给文字色（防浅色文字「消失」）'
);
ok(
  /html\[data-glass='on'\] \.seg-btn\.on \{\s*border-left-color: transparent;/.test(cssNoComments),
  '★ 分段器选中段左分隔线置透明（原主题视觉瑕疵修正）'
);
ok(
  !/html\[data-glass='on'\] :is\(\.nav-item, \.sec-nav-item\)/.test(cssNoComments),
  '★ 导航 hover / 选中态不得有 glass 覆盖（不得擅自改选中色）'
);
ok(
  !/html\[data-glass='on'\] \.tab\.on\b/.test(cssNoComments),
  '★ 页签选中态不得有 glass 覆盖（避免与普通模式重复或改色）'
);

section('Beta.342：语义色取附件底部色卡');
ok(
  /\[data-theme='light'\][\s\S]*?--ok:\s*#34c759;[\s\S]*?--warn:\s*#ff9500;[\s\S]*?--danger:\s*#ff3b30;/.test(themes) ||
    (/--ok:\s*#34c759;/.test(themes) && /--warn:\s*#ff9500;/.test(themes) && /--danger:\s*#ff3b30;/.test(themes)),
  '★ 浅色上下文：成功 #34c759 / 提示 #ff9500 / 警告 #ff3b30'
);
ok(
  /--ok:\s*#30d158;/.test(themes) && /--warn:\s*#ff9f0a;/.test(themes) && /--danger:\s*#ff453a;/.test(themes),
  '★ 深色上下文：成功 #30d158 / 提示 #ff9f0a / 警告 #ff453a'
);
ok(
  /--c-green:\s*#34c759;/.test(themes) && /--c-orange:\s*#ff9500;/.test(themes),
  '★ 浅色共用多色层与语义色同值（--c-green = --ok，--c-orange = --warn）'
);

section('Beta.342：毛玻璃设置必须持久化（修「重启丢设置」）');
ok(
  /function setMeta\(k, v\) \{[\s\S]{0,600}?persistIdx\(\);/.test(accountsJs),
  '★ setMeta 内部立即 persistIdx 落盘（sql.js 是内存库，不落盘则重启回默认值）'
);
ok(
  /setGlassMode[\s\S]{0,200}?setMeta\('glassMode'/.test(accountsJs),
  '★ 毛玻璃写入走 setMeta（继承落盘，不另开一条绕过持久化的路径）'
);

done();
