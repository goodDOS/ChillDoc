/**
 * Beta.349 四项 UI 契约（先红后绿，经活性变异 + 独立只读评审补强）
 *
 *  ① 操作码 UI 结构重排（OpCodeSection.vue）
 *     - 掩码从小 badge 升为等宽大字状态展示（.op-mask）
 *     - 更换/重置两个按钮归入同一操作组（.op-actions）
 *     - 原生 checkbox 换成全站唯一 .switch（复用 components.css，不新写规格）
 *     - 注意框保留、说明文字降级为次要信息
 *
 *  ② 运行实况窗 FloatLog 全主题 blur
 *     - 不论主题、不论是否开毛玻璃都带 blur，复用 --glass-blur-float
 *     - --glass-blur-float / --glass-fill-float 提升到 :root
 *       （否则非毛玻璃下变量无值，blur 与半透明底一起静默失效）
 *     - 与 .app-tip「收敛为 blur 单一模式」同口径：组件内唯一来源，themes.css 不再按
 *       data-glass 给 .float-log / .fl-body 分叉；reduced-transparency 无障碍降级
 *       必须改为**不带 data-glass 前缀**的全主题规则，且带 !important 压过 scoped
 *     - Backdrop Root：.float-log 是唯一挂 backdrop-filter 的层，其内部 .fl-body 不得再挂
 *
 *  ③ 左下角用户菜单按钮补图标
 *     - 四项各带 Icon，图标全部来自图标库（AntD/Lucide），不手搓
 *     - 新增键在 scripts/gen-icons.mjs 的 ICONS 清单登记并重新生成 icon-antd.js
 *     - 语义匹配：消息 / 设置 / 关于 / 退出；同库同风格（antd Outlined 填充形）
 *
 *  ④ tips 卡片在用户菜单之下 —— 容器层级根因
 *     - 根因：毛玻璃模式 html[data-glass='on'] #app{z-index:1} 造永久层叠上下文，
 *       把 #app 内 .app-tip(z=6000) 关在 z=1 门里；UserMenu Teleport 到 body 是 z=5000
 *       → 5000 > 1，菜单盖住 tips。与 z-index 数值无关，调数值永远修不好。
 *     - 正解：AppTooltip 与 toast-wrap 也 Teleport 到 body，回到同一根层叠上下文，
 *       让全局刻度 --z-toast(6000) > --z-dropdown(5000) 真正生效。
 *     - 不动 #app 的 z-index:1（它要压住流光层），不乱改 z 刻度。
 *
 * 【断言活性】负向断言一律跑在剥注释文本上；CSS 规则选择器必须精确匹配「独立成条」
 *   的那一条，不吃前缀命中、不吃 html[...] 分叉；跨文件分叉（.fl-body 在 themes.css、
 *   不在组件 scoped）必须查对文件；@media 块用花括号配平取整块，不用固定字符数切片；
 *   数据类断言直接 import icon-antd.js 比对；层级断言解析 z 刻度数值比大小。
 *
 * 运行：node electron/verify/beta349-ui-polish.test.mjs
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
const tpl = src => {
  const m = /<template>([\s\S]*)<\/template>/.exec(src);
  return m ? strip(m[1]) : '';
};
const styleOf = src => {
  const m = /<style[^>]*>([\s\S]*?)<\/style>/.exec(src);
  return m ? strip(m[1]) : '';
};
/**
 * 取「独立类选择器」规则体（剥注释后）。
 * ★ 不能用 `.cls\b[^{]*\{` 那种宽松正则 ★
 *   .app-tip 会被 .app-tip-enter-active 命中（\b 在 p 与 - 之间是词边界），
 *   .fl-head 会被 .float-log.dragging .fl-head 命中 —— 两者都会取错规则体，
 *   让负向断言假绿、正向断言假红。这里强制「行首空白 + .cls + 可选空白 + {」，
 *   只认真正独立成条的那一条规则，不认前缀命中，也不认 html[...] 开头的分叉规则。
 */
const ownRule = (css, cls) => {
  const esc = cls.replace(/[-]/g, '\\-');
  const m = new RegExp('(?:^|\\n)[ \\t]*\\.' + esc + '[ \\t]*\\{([^}]*)\\}', 'm').exec(css);
  return m ? m[1] : '';
};
/** 取整个 @media 块（花括号配平），不用固定字符数切片 —— 块尾的声明会被截掉 */
const mediaBlock = (css, head) => {
  const start = css.indexOf(head);
  if (start < 0) return '';
  const open = css.indexOf('{', start);
  if (open < 0) return '';
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(start, i + 1);
  }
  return '';
};

/* ==================== 1. 操作码 UI 结构重排 ==================== */
section('1. 操作码 UI 结构重排');
{
  const src = read('src/components/settings/OpCodeSection.vue');
  const T = tpl(src);
  const S = styleOf(src);

  // 掩码：等宽大字展示，不再是小 badge
  ok(/op-mask/.test(T), '★ 掩码由 .op-mask 承载（等宽大字状态展示，不再是小 badge）');
  const maskRule = ownRule(S, 'op-mask');
  ok(/var\(--font-mono\)|font-family:\s*mono/.test(maskRule), '★ .op-mask 走等宽字体（8 位定长码逐字符核对）');
  ok(/font-size/.test(maskRule), '★ .op-mask 有显式字号（区别于正文，形成视觉层级）');
  ok(
    !/:\s*class="st\.has \? 'ok' : 'warn'"/.test(T),
    '★ 掩码不再由 .badge ok/warn 承载（那个 badge 已删，改由 .op-mask 呈现）'
  );

  // 按钮组
  ok(/op-actions/.test(T), '★ 更换/重置按钮归入统一操作组 .op-actions');
  const actionsRule = ownRule(S, 'op-actions');
  ok(/display:\s*flex/.test(actionsRule), '★ .op-actions 为 flex 容器（同组控件对齐）');

  // 开关：复用全站唯一 .switch，禁止裸原生 checkbox
  ok(/class="switch"/.test(T) && /class="ball"/.test(T), '★ 删除验证开关改用全站唯一 .switch + .ball');
  // ★ 不能写成「不存在 type=checkbox v-model=delSkipAuth」★
  //   换 .switch 后这个 input 仍在（只是被 .switch 包住、由 components.css 隐藏），
  //   那样写实现后永远红。活性判据是「唯一的 checkbox 落在 .switch 内部」。
  const inputs = [...T.matchAll(/<input\b[^>]*>/g)].map(m => m[0]);
  const checks = inputs.filter(s => /type="checkbox"/.test(s));
  ok(
    checks.length === 1 && /class="switch"[\s\S]{0,200}?type="checkbox"[\s\S]{0,120}?class="ball"/.test(T),
    '★ 全模板唯一的 checkbox 被包在 .switch 内且后跟 .ball（不是裸原生控件）'
  );
  ok(!/\.switch\s*\{/.test(S), '★ 组件内不得重定义 .switch 规格（scoped 特指度更高会压过全局单一来源，历史四次踩过）');

  // 注意框与说明保留
  ok(/op-note/.test(T), '★ 加密口令 ≠ 操作码的注意框 .op-note 保留');
  ok(/opMaskTip/.test(T), '★ 掩码说明文案保留（降级为次要信息，但不能删）');

  // 反向边界：功能逻辑不动
  // ★ Beta.352 事实更新 ★ buildIssuePayload / doIssue 已随内嵌面板整体迁入
  // OpCodeResetDialog.vue（设置页与验证弹窗共用同一弹窗，单一来源），
  // OpCodeSection 只保留 load / saveDelSkip，不再自己组 payload。
  const dialogSrc = stripJs(
    (/<script setup>([\s\S]*)<\/script>/.exec(read('src/components/OpCodeResetDialog.vue')) || [])[1] || ''
  );
  const script = stripJs((/<script setup>([\s\S]*)<\/script>/.exec(src) || [])[1] || '');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · 历史契约反转：delSkipAuth 由 saveDelSkip 函数改为
   * 可写 computed setter（读写与 store.settings 同步逻辑移入 setter，行为不变）；load 函数不变。 */
  ok(/delSkipAuth\s*=\s*computed|\bsaveDelSkip\b/.test(script),
    '★ 反向边界：删除验证开关读写逻辑保留（Beta.498 可为 computed setter，本轮只重排 UI，不动行为）');
  ok(/\bload\b/.test(script), '★ 反向边界：load 逻辑保留（本轮只重排 UI，不动行为）');
  ok(!/\bdoIssue\b/.test(script) && /buildIssuePayload/.test(dialogSrc), '★ buildIssuePayload / doIssue 已迁入 OpCodeResetDialog（Beta.352 合并为统一重置弹窗，单一来源）');
}

/* ==================== 2. FloatLog 全主题 blur ==================== */
section('2. 运行实况窗全主题 blur');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 浮窗皮肤已收敛到 FloatShell.vue
   * （FloatLog 与 McpWorkFloat 共用一份结构与样式），.float-log 规则只在那里。 */
  const src = read('src/components/FloatShell.vue');
  const S = styleOf(src);
  const themes = strip(read('src/styles/themes.css'));

  // 变量提升到 :root：非毛玻璃模式下 blur 与半透明底都有值
  const rootBlocks = [...themes.matchAll(/:root\s*\{([^}]*)\}/g)].map(m => m[1]).join('\n');
  ok(/--glass-blur-float\s*:/.test(rootBlocks), '★ --glass-blur-float 提升到 :root（全主题可用，非毛玻璃下不失效）');
  ok(
    /--glass-fill-float\s*:/.test(rootBlocks),
    '★ --glass-fill-float 同步提升到 :root（半透明底也必须有值，否则 background 整条声明失效）'
  );
  ok(
    !/html\[data-glass='on'\]\s*\{[^}]*--glass-blur-float/.test(themes),
    '★ --glass-blur-float 不再只定义在 html[data-glass=on] 内（否则全主题是空值）'
  );
  ok(
    !/html\[data-glass='on'\]\s*\{[^}]*--glass-fill-float/.test(themes),
    '★ --glass-fill-float 也不再只定义在 html[data-glass=on] 内'
  );

  // 组件内唯一来源：无条件 backdrop-filter
  const flRule = ownRule(S, 'float-log');
  ok(
    // ★ 必须排除 -webkit- 前缀行：裸 /backdrop-filter:/ 会命中 -webkit-backdrop-filter
    //   的子串，只删掉非前缀那条时本断言仍会假绿（活性变异 ②-2 抓到）。
    /(?<!-webkit-)backdrop-filter:\s*var\(--glass-blur-float\)/.test(flRule),
    '★ .float-log 无条件挂 backdrop-filter: var(--glass-blur-float)（全主题单一模式）'
  );
  ok(
    /-webkit-backdrop-filter:\s*var\(--glass-blur-float\)/.test(flRule),
    '★ .float-log 带 -webkit- 前缀（Electron/Chromium 老路径）'
  );
  ok(
    /color-mix\([^}]*?transparent\s*\)|var\(--glass-fill/.test(flRule),
    '★ .float-log 底为半透明（实色底会把 blur 挡死，等于没加）'
  );

  // themes.css 不再按 data-glass 给 float-log 分叉（否则毛玻璃档用 thick 覆盖成第二套配方）
  // 有限跨度 [^{]{0,400}：只在同一条规则的选择器区内找，不吃到后面无关规则造成假红。
  ok(
    !/(?:^|\n)[ \t]*html\[data-glass='on'\][^{]{0,400}\.float-log[^{]{0,400}\{[^}]*backdrop-filter/m.test(themes),
    '★ themes.css 不再有 html[data-glass=on] .float-log 的 blur 分叉（单一模式，不留两套配方）'
  );

  // Backdrop Root：父级挂 blur 后，后代不得再挂（一律失效，留着是死规则）
  // ★ 这条分叉不在 FloatLog.vue scoped，而在 themes.css 的 html[data-glass='on'] 组里；
  //   只查组件 scoped 会恒真假绿（历史踩过），必须查 themes.css。
  ok(
    !/(?:^|\n)[ \t]*html\[data-glass='on'\][^{]{0,400}\.fl-body[^{]{0,400}\{[^}]*backdrop-filter/m.test(themes),
    '★ themes.css 的 html[data-glass=on] .fl-body 分叉不再挂 backdrop-filter（父级 .float-log 已是 Backdrop Root）'
  );
  const bodyRule = ownRule(S, 'fl-body');
  ok(!/backdrop-filter/.test(bodyRule), '★ 组件内 .fl-body 也不挂 backdrop-filter');
  ok(
    /color-mix\([^}]*?transparent\s*\)|var\(--glass-fill/.test(bodyRule),
    '★ .fl-body 底半透明（让父级 blur 透出来，而不是实色盖住）'
  );
  const headRule = ownRule(S, 'fl-head');
  ok(
    !/background:\s*var\(--titlebar-bg\)/.test(headRule),
    '★ .fl-head 不再是实色 --titlebar-bg（实色标题栏会挡住容器 blur）'
  );

  // 无障碍降级：全主题关闭 blur。原规则带 html[data-glass='on'] 前缀，
  // 全主题 blur 后非毛玻璃模式会漏掉，故必须新增不带前缀的独立 .float-log 规则。
  const rtBlock = mediaBlock(themes, '@media (prefers-reduced-transparency: reduce)');
  ok(rtBlock.length > 0, '★ reduced-transparency 降级块存在（花括号配取整块）');
  ok(/\.float-log/.test(rtBlock), '★ 降级块含 .float-log');
  const rtOwn = /(?:^|\n)[ \t]*\.float-log[ \t]*\{([^}]*)\}/m.exec(rtBlock);
  // 同上：这两条也排除 -webkit- 前缀行，否则「只删标准属性、留前缀」会假绿 ——
  // 现代 Chromium 走无前缀属性，只留前缀等于没关 blur。
  ok(
    !!rtOwn && /(?<!-webkit-)backdrop-filter:\s*none/.test(rtOwn[1]),
    '★ .float-log 有不带 data-glass 前缀的全主题降级（非毛玻璃下也关 blur）'
  );
  ok(
    !!rtOwn && /(?<!-webkit-)backdrop-filter:\s*none\s*!important/.test(rtOwn[1]),
    '★ 全主题降级带 !important（组件 scoped 特指度更高，不带会压不住）'
  );

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 结构与订阅现在分处两文件：
   * 外壳（FloatShell）提供 fl-head/fl-body/fl-foot，FloatLog 负责内容与实时订阅（LogView 在这里）。 */
  const shellTpl = tpl(read('src/components/FloatShell.vue'));
  for (const seg of ['fl-head', 'fl-body', 'fl-foot']) {
    ok(new RegExp(seg).test(shellTpl), `★ 反向边界：${seg} 仍在外壳里（本轮只加材质，不拆窗口结构）`);
  }
  const floatLogSrc = read('src/components/FloatLog.vue');
  const T = tpl(floatLogSrc);
  ok(/LogView/.test(T), '★ 反向边界：LogView 仍在（内容槽保留）');
  const script = stripJs((/<script setup>([\s\S]*)<\/script>/.exec(floatLogSrc) || [])[1] || '');
  ok(/onLogLine|pushLine/.test(script), '★ 反向边界：实时推送订阅保留');
}

/* ==================== 3. 用户菜单按钮图标 ==================== */
section('3. 左下角用户菜单按钮补图标');
{
  const src = read('src/components/UserMenu.vue');
  const T = tpl(src);
  const script = stripJs((/<script setup>([\s\S]*)<\/script>/.exec(src) || [])[1] || '');
  const gen = stripJs(read('scripts/gen-icons.mjs'));
  const ICONS = (await import(path.join(ROOT, 'src/components/icon-antd.js'))).ICONS;

  // 图标库：新增键登记 + 实际生成 + 语义互不相同
  const newKeys = ['message', 'logout'];
  for (const k of newKeys) {
    // 兼容裸键 / 带引号两种写法：prettier quoteProps=as-needed 会去掉无必要的引号，
    // 与既有 settings / info 的裸键风格一致。仍要求「键 → [来源, 库内名]」映射真实存在。
    ok(new RegExp(`['"]?${k}['"]?\\s*:\\s*\\[`).test(gen), `★ gen-icons.mjs 的 ICONS 登记了新键 '${k}'`);
    ok(!!ICONS[k], `★ icon-antd.js 已生成 '${k}' 图标数据（不是只改了脚本没重跑生成）`);
  }
  ok(!!ICONS.settings && !!ICONS.info, '★ 设置/关于复用已有 settings/info 图标（不重复登记同义形）');
  ok(
    JSON.stringify(ICONS.message) !== JSON.stringify(ICONS.logout),
    '★ 消息与退出图形不同（语义匹配，不是同一图标的别名）'
  );
  // 不手搓：CUSTOM 表不得含这两个键
  const customBlock = (/const CUSTOM = \{([\s\S]*?)\n\};/.exec(gen) || [])[1] || '';
  ok(
    !new RegExp(`'(${newKeys.join('|')})'\\s*:`).test(customBlock),
    '★ 新增图标不在 CUSTOM 手绘表（图标只用库、不手搓）'
  );

  // 菜单组件：每项带 icon + 渲染 Icon
  ok(/import Icon from/.test(script), '★ UserMenu 引入全站唯一 Icon 组件');
  ok(
    /<Icon\b/.test(T) && /:name="item\.icon"/.test(T),
    '★ 菜单项渲染 <Icon :name="item.icon">（数据驱动，不硬编码四处）'
  );
  for (const k of ['message', 'settings', 'about', 'logout']) {
    ok(new RegExp(`key:\\s*'${k}'[^}]*icon:`).test(script), `★ 「${k}」项带 icon 字段`);
  }
  // ★ 独立评审 Major 2：只查「有 icon 字段」不够 —— 值若写成库里没有的键
  //   （如 about 项回写成 icon:'about'），<Icon> 会渲染空白，而上面四条仍全绿。
  //   故逐项解析 icon 值，与真实图标数据交叉校验；并要求四个值互不相同（语义匹配）。
  const iconVals = [...script.matchAll(/icon:\s*'([^']+)'/g)].map(m => m[1]);
  ok(iconVals.length === 4, `★ 四项菜单各带一个库图标名（实测 ${iconVals.length} 项）`);
  ok(
    iconVals.length === 4 && iconVals.every(v => !!ICONS[v]),
    '★ 四个 icon 值都真实存在于 icon-antd.js（不是只填了字段、渲染空白）'
  );
  ok(new Set(iconVals).size === 4, '★ 四项图标互不相同（语义匹配，不是全指向同一图形）');
  // 过时注释必须改：原来写「图标库没有 bell/log-out」已被本轮推翻
  ok(!/图标库没有|没有 bell|log-out.*没有/.test(src), '★ 顶部「图标库没有…故纯文字」的过时注释已改（否则误导后来人）');
  // 布局与无障碍不回退
  ok(/role="menuitem"/.test(T) && /aria-label/.test(T), '★ 加图标后 menuitem 语义与 aria-label 保留');
  ok(/<Teleport\s+to="body">/.test(T), '★ 反向边界：仍 Teleport 到 body');
  const nonScoped = (/<style[^>]*>([\s\S]*?)<\/style>/.exec(src) || [])[1] || '';
  ok(/\.um-item/.test(nonScoped), '★ 反向边界：.um-item 布局样式保留（图标+文字+红点两端对齐）');
}

/* ==================== 4. tips 层级根因 ==================== */
section('4. tips 层级：脱离 #app 永久层叠上下文');
{
  const tip = read('src/components/AppTooltip.vue');
  const tipT = tpl(tip);
  const app = read('src/App.vue');
  const appT = tpl(app);
  const base = read('src/styles/base.css');
  const themes = strip(read('src/styles/themes.css'));

  ok(/<Teleport\s+to="body">/.test(tipT), '★ AppTooltip Teleport 到 body（脱离 #app z=1 层叠上下文）');
  // Beta.353：toast-wrap 从 App.vue 内联收敛为 ToastHost.vue 组件（Teleport 语义随组件走）
  ok(
    /<Teleport\s+to="body">[\s\S]{0,400}?toast-wrap/.test(tpl(read('src/components/ToastHost.vue'))),
    '★ toast-wrap 也 Teleport 到 body（Beta.353 起由 ToastHost.vue 承载，举一反三：同为 --z-toast 档）'
  );

  // Teleport 后全局 z 刻度才生效：解析数值比大小，不写死数字
  const zOf = name => {
    const m = new RegExp('--z-' + name + '\\s*:\\s*(\\d+)').exec(themes);
    return m ? Number(m[1]) : NaN;
  };
  ok(zOf('toast') > zOf('dropdown'), '★ --z-toast 高于 --z-dropdown（同一根上下文里 tips 才能压住菜单）');
  const tipRule = ownRule(strip(base), 'app-tip');
  ok(/z-index:\s*var\(--z-toast\)/.test(tipRule), '★ .app-tip 仍走 --z-toast 全局刻度（不写裸数字）');
  const toastRule = ownRule(strip(base), 'toast-wrap');
  ok(/z-index:\s*var\(--z-toast\)/.test(toastRule), '★ .toast-wrap 仍走 --z-toast 全局刻度');

  // 根因不动：#app 的 z-index:1 是压流光层所需，别顺手删
  ok(
    /html\[data-glass='on'\]\s*#app\s*\{[^}]*z-index:\s*1/.test(themes),
    '★ 反向边界：#app 的 z-index:1 保留（要压住流光层，删了背景会翻车）'
  );

  // Teleport 后既有能力仍成立
  ok(/<Transition\s+name="app-tip">/.test(tipT), '★ 反向边界：<Transition name=app-tip> 退场动画保留');
  const tipScript = stripJs((/<script setup>([\s\S]*)<\/script>/.exec(tip) || [])[1] || '');
  ok(/useTooltip/.test(tipScript), '★ 反向边界：仍用 useTooltip 单例逻辑');
  const tt = stripJs(read('src/composables/useTooltip.js'));
  ok(/getElementById\('app-tip'\)/.test(tt), '★ 反向边界：定位靠 getElementById（Teleport 到 body 后仍找得到）');
  ok(/document\.addEventListener\('mouseover'/.test(tt), '★ 反向边界：document 事件委托保留（Teleport 不影响委托）');
  ok(!/<style\s+scoped/.test(tip), '★ AppTooltip 无 scoped 样式（样式在 base.css 全局，Teleport 后不会丢样式）');
}

done();
