/**
 * Beta.356 全局搜索 UI 重构 + tips 滚动条 + 皮肤浮窗瞬移 契约测试
 * （先红后绿，需经活性变异验证）
 *
 * 【用户需求（三项）】
 *   1. 「为什么 tips 有滚动条？」—— 自绘 tips 气泡右侧出现一条粗滚动条滑块，
 *      而 tips 是 pointer-events:none，滚动条根本拖不动。要求解释并根除。
 *   2. 「全局搜索的置顶按钮改排第一位，为什么背景流光比主窗口的浓？
 *      重构优化全局搜索 UI 设计，把窗口收窄」
 *   3. 「皮肤浮窗打开与关闭会位置瞬移」
 *
 * 【规格拍板（AskUserQuestion，不得自行改动）】
 *   q-0 置顶按钮「第一位」= 三枚控制按钮里排最左（置顶 → 最小化 → 关闭）
 *   q-1 窗口尺寸 = 760 × 600（原 1000×720），MIN 同步下调
 *   q-2 流光 = 搜索窗关掉（毛玻璃模式搜索窗纯色底，主窗观感一字不改）
 *   q-3 重构范围 = 本轮 4 项 ＋ 克制收紧（标题栏间距/内容区 padding 统一），不新增组件
 *
 * 【根因（源码已核实，不是猜测）】
 *   ① tips 滚动条：base.css .app-tip 同时有 overflow-y:auto 与 -webkit-line-clamp:3。
 *      clamp 截到 3 行后被截内容仍算盒内 → scrollHeight > clientHeight → auto 画滚动条；
 *      且 .app-tip 是 pointer-events:none，滚动条拖不动，纯视觉噪声。
 *      举一反三：全仓 line-clamp 仅 2 处，PostCard .pc-snip 已是标准 overflow:hidden。
 *   ② 流光比主窗浓：themes.css body::before 六枚百分比光斑 + 固定 blur(40px)，
 *      body::after 两枚固定 px 光晕；窗口 760 比主窗 1280 小 → 光斑密度/叠加 alpha
 *      更高、固定尺寸层相对更大、内容遮挡更少。收窄只会更明显。
 *   ③ 浮窗瞬移两层：
 *      · 首帧无坐标：popupStyle 初值 {}，watch 里 nextTick(updatePosition) 在 DOM
 *        渲染后才写 top/left → 首帧浮层落静态位置，第二帧才跳到按钮下方。
 *      · 主因：<Transition> 的 transform 作用在根 .skin-mask，而 .sk-popup 是
 *        position:fixed；祖先有非 none transform 会成为后代 fixed 的包含块 →
 *        动画一启停，坐标基准在「视口」与「.skin-mask」间切换，开、关各跳一次。
 *
 * 【正解】
 *   · .app-tip overflow-y:auto → overflow:hidden（line-clamp 标准配套）。
 *   · 置顶按钮整块移到最小化之前；SEARCH_W/H → 760/600；main.js 复用 WINDOW_MODE
 *     给 html 打 data-win；themes.css 用 html[data-win='search'] 限定关 body::before/after。
 *   · .sw-root 原加 --sw-gap 刻度；Beta.358 起内容区改为复用主窗 .main 的
 *     padding:20px 24px 40px + --card-gap:16px，私有间距刻度已删。
 *   · ★ Beta.368：--sw-gap 与 .sw-bar 右内距一并移除 —— 主窗 .titlebar-skin
 *     右侧零内距、窗口控件右缘贴窗口右缘；搜索窗多 8px 右内距把关闭按钮左推，
 *     违反「窗口控件贴边」的系统级同源规范（像素实测 24px vs 16px）。
 *   · SkinPopup 坐标上移到根 .skin-mask（maskStyle），.sk-popup 去 fixed 变流内；
 *     watch(open) 改同步 updatePosition()（flush:'pre' → 首帧即带坐标）。
 *
 * 【断言活性】负向锁跑在剥注释文本上；§4 反向锁剔除 reduced-* 媒体段后再查，
 *   避免把既有无障碍降级（合法的无 data-win 隐藏）误判成违规。
 *
 * 运行：node electron/verify/beta356-search-window-ui.test.mjs
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');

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
/** 取某选择器的单层规则体（不匹配 ::after 等派生选择器） */
function rule(css, selector) {
  const re = new RegExp(`(?:^|\\n)\\s*${selector}\\s*\\{([^}]*)\\}`, 'm');
  const m = re.exec(css);
  return m ? m[1] : '';
}
/** 取 `name.value = { ... };` 的对象体（对象内无嵌套，安全） */
function styleAssign(js, name) {
  const re = new RegExp(`${name}\\.value\\s*=\\s*\\{([\\s\\S]*?)\\};`);
  const m = re.exec(js);
  return m ? m[1] : '';
}
/** 剥掉某个 @media 段（配对大括号），避免既有无障碍降级干扰反向锁 */
function stripMedia(src, headerRe) {
  let s = src;
  let guard = 0;
  while (guard++ < 20) {
    const m = headerRe.exec(s);
    if (!m) break;
    const start = s.indexOf('{', m.index);
    if (start < 0) break;
    let depth = 0;
    let end = -1;
    for (let i = start; i < s.length; i++) {
      if (s[i] === '{') depth++;
      else if (s[i] === '}') {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end < 0) break;
    s = s.slice(0, m.index) + s.slice(end + 1);
  }
  return s;
}
/** 递归列出 src 下所有 .css/.vue */
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(css|vue)$/.test(name)) out.push(p);
  }
  return out;
}

const baseRaw = read('src/styles/base.css');
const baseCss = strip(baseRaw);
const themesRaw = read('src/styles/themes.css');
const themesCss = strip(themesRaw);
const swRaw = read('src/pages/SearchWindow.vue');
const swCode = strip(swRaw);
const swTpl = tplOf(swRaw);
const swCss = styleOf(swRaw);
const winJs = strip(read('electron/window.js'));
const mainJs = strip(read('src/main.js'));
const skinRaw = read('src/components/SkinPopup.vue');
const skinTpl = tplOf(skinRaw);
const skinJs = scriptOf(skinRaw);
const skinCss = styleOf(skinRaw);
const runTests = read('scripts/run-tests.mjs');

/* ============ 1. tips 滚动条根除（含举一反三全仓扫描） ============ */
section('1. tips：.app-tip 不再出滚动条，全仓 line-clamp 块无一用 auto/scroll');
{
  const tip = rule(baseCss, '\\.app-tip');
  ok(tip !== '', '找到 .app-tip 主规则块');
  ok(
    /overflow:\s*hidden/.test(tip),
    '★ .app-tip 用 overflow: hidden（-webkit-line-clamp 的标准配套，截断但不画滚动条）'
  );
  ok(
    !/overflow(-y)?:\s*(auto|scroll)/.test(tip),
    '★ 反向锁：.app-tip 不得有任何 auto/scroll 溢出（会画出 pointer-events:none 拖不动的滚动条）'
  );
  ok(
    /-webkit-line-clamp:\s*3/.test(tip) && /pointer-events:\s*none/.test(tip),
    '（能力不丢）保留三行截断与 pointer-events:none（tips 不参与命中测试）'
  );

  /* 举一反三：全仓凡用 line-clamp 的规则块，都不得配 auto/scroll 溢出 */
  const clampViolations = [];
  let clampCount = 0;
  for (const f of walk(path.join(ROOT, 'src'))) {
    /* 必须剥注释再扫：注释里解释根因时会写「overflow-y:auto」这类字面量，
       不剥会把说明文字当成真实声明误报（判定只看生效的 CSS，不看散文）。 */
    const src = strip(readFileSync(f, 'utf8'));
    for (const m of src.matchAll(/\{([^{}]*)\}/g)) {
      const body = m[1];
      if (!/line-clamp/.test(body)) continue;
      clampCount++;
      if (/overflow(-y|-x)?:\s*(auto|scroll)/.test(body)) {
        clampViolations.push(path.relative(ROOT, f));
      }
    }
  }
  ok(clampCount >= 2, `（依据）全仓检出 ${clampCount} 处 line-clamp 规则块（含 .app-tip 与 PostCard .pc-snip）`);
  ok(
    clampViolations.length === 0,
    `★ 举一反三：所有 line-clamp 块都不得用 auto/scroll${clampViolations.length ? ' → 违规：' + clampViolations.join(', ') : ''}`
  );
  ok(
    /overflow:\s*hidden/.test(rule(strip(read('src/components/PostCard.vue')), '\\.pc-snip')),
    '（正例保留）PostCard .pc-snip 的 overflow:hidden 是本轮对齐的标准写法'
  );
}

/* ============ 2. 置顶排最左（Beta.358：顺序收敛到 WindowControls 单一来源） ============ */
section('2. 窗口按钮顺序：置顶 → 最小化 → 放大 → 关闭（改查组件单一来源）');
{
  const wcTpl356 = tplOf(read('src/components/WindowControls.vue'));
  const iPin = wcTpl356.search(/v-if="showPin"/);
  const iMin = wcTpl356.search(/name="minus"/);
  const iMax = wcTpl356.search(/win-maximize/);
  const iClose = wcTpl356.search(/class="win-btn close"/);
  ok(
    iPin >= 0 && iMin >= 0 && iMax >= 0 && iClose >= 0 && iPin < iMin && iMin < iMax && iMax < iClose,
    '★ 顺序 置顶 → 最小化 → 放大 → 关闭（置顶仍排最左，四枚定义收敛到组件一处）'
  );
  const wcBtns356 = wcTpl356.match(/<button[\s\S]*?<\/button>/g) || [];
  ok(
    wcBtns356.length > 0 && wcBtns356.every(b => /:aria-label=/.test(b) && /:title=/.test(b)),
    '★ 纯图标按钮 aria-label + title 双可读线索齐全（收敛到组件，重排不得丢无障碍）'
  );
  ok(
    /<WindowControls[^>]*mode="search"/.test(swTpl),
    '★ SearchWindow 复用 <WindowControls mode="search">（通道按 mode 隔离，不误控主窗口）'
  );
}

/* ============ 3. 窗口收窄 760×600 + 间距克制收敛 ============ */
section('3. 搜索窗宽度 760 / 高度 720（Beta.357）+ 间距统一 + 窗口控件贴边（Beta.368）');
{
  const num = name => {
    const m = new RegExp(`\\b${name}\\s*=\\s*(\\d+)`).exec(winJs);
    return m ? Number(m[1]) : -1;
  };
  const W = num('SEARCH_W');
  const H = num('SEARCH_H');
  const MINW = num('SEARCH_MIN_W');
  const MINH = num('SEARCH_MIN_H');
  ok(W === 760, `★ SEARCH_W 仍 760（Beta.357 只改高度；实得 ${W}）`);
  ok(H === 720, `★ SEARCH_H = 720（Beta.356 曾收到 600，Beta.357 按用户要求回到 720；实得 ${H}）`);
  ok(MINW === 680, `★ SEARCH_MIN_W 同步下调到 680（原 760；实得 ${MINW}）`);
  ok(MINH === 460, `★ SEARCH_MIN_H 同步下调到 460（原 480；实得 ${MINH}）`);
  ok(MINW < W && MINH < H, '（依据）MIN 均小于默认尺寸，窗口仍可再缩一点');
  ok(
    /width:\s*SEARCH_W/.test(winJs) && /minWidth:\s*SEARCH_MIN_W/.test(winJs),
    '（依据）常量仍被 showSearchWindow 的 BrowserWindow 配置消费，不是死常量'
  );

  /* ★ Beta.368：窗口控件贴边 ★
     主窗 .titlebar-skin 只有 padding-left:12px、右侧零内距，.win-btn 右缘直接贴
     窗口右缘。搜索窗此前多一层 padding-right:var(--sw-gap)=8px，把关闭按钮整体
     左推 8px（像素实测最右图标距右缘 24px vs 主窗 16px）。贴边是系统级同源规范，
     故连同私有 --sw-gap 一并删除 —— 不留无调用方的死 token。 */
  ok(!/--sw-gap/.test(swCss), '★ Beta.368：--sw-gap 私有刻度已删（贴边后无调用方，不留死 token）');
  ok(!/--sw-pad/.test(swCss), '★ 反向锁（Beta.358）：私有间距刻度已删，内容区不再与主窗 .main 分叉');
  const swBar = rule(swCss, '\\.sw-bar');
  ok(
    !/padding-right/.test(swBar),
    '★ .sw-bar 无右内距，窗口控制按钮右缘与主窗 .titlebar-skin 同样贴窗口右缘'
  );
  const tbSkin = rule(baseCss, '\\.titlebar-skin');
  ok(
    /padding-left:\s*12px/.test(tbSkin) && !/padding-right/.test(tbSkin),
    '（依据）主窗 .titlebar-skin 只有 12px 左内距、右侧零内距（贴边基准，两窗同源）'
  );
  ok(
    /padding:\s*20px 24px 40px/.test(rule(swCss, '\\.sw-main')) && /--card-gap:\s*16px/.test(swCss),
    '★ .sw-main 复用主窗 .main 的 padding:20px 24px 40px + --card-gap:16px（风格统一）'
  );
  ok(
    !/background:\s*var\(--bg\)/.test(rule(swCss, '\\.sw-root')),
    '★ .sw-root 仍无实色 background（beta352 契约：不盖住 body 底色）'
  );
}

/* ============ 4. 搜索窗关流光（主窗一字不改） ============ */
section('4. 仅搜索窗关闭 body::before/::after 流光层');
{
  ok(
    /dataset\.win\s*=\s*WINDOW_MODE/.test(mainJs),
    '★ main.js 用 windowMode 的 WINDOW_MODE 给 html 打 data-win（复用单一来源，不另写 hash 判断）'
  );
  ok(
    /import\s+\{[^}]*WINDOW_MODE[^}]*\}/.test(mainJs),
    '（依据）WINDOW_MODE 仍从 utils/windowMode 引入（不是在本文件重写常量）'
  );

  /* 新增规则：选择器带 data-win='search'，同时覆盖两层，声明 display:none */
  const newRules = [...themesCss.matchAll(/([^{}]*data-win='search'[^{}]*)\{([^}]*)\}/g)];
  const joined = newRules.map(m => m[1] + '{' + m[2] + '}').join('\n');
  ok(newRules.length >= 1, "★ themes.css 存在 html[data-win='search'] 限定的规则");
  ok(
    /body::before/.test(joined) && /body::after/.test(joined),
    '★ 规则同时关掉 body::before（六点彩色流光）与 body::after（两枚光晕）'
  );
  ok(/display:\s*none/.test(joined), '★ 关法是 display:none（不生成该层，最干净）');
  ok(/data-glass='on'/.test(joined), '★ 只在毛玻璃模式下关（非毛玻璃本就是纯色，无需多一条规则）');

  /* 反向锁：剔除既有 reduced-* 无障碍降级段后，不得有「无 data-win 限定」的全局隐藏 */
  const noReduce = stripMedia(
    stripMedia(themesCss, /@media \(prefers-reduced-transparency: reduce\)/),
    /@media \(prefers-reduced-motion: reduce\)/
  );
  const bad = [...noReduce.matchAll(/([^{}]+)\{([^{}]*display:\s*none[^{}]*)\}/g)].filter(
    m => /body::(before|after)/.test(m[1]) && !/data-win/.test(m[1])
  );
  ok(bad.length === 0, `★ 反向锁：不存在误伤主窗的全局 body::before/after { display:none }（实得 ${bad.length} 条）`);
}

/* ============ 5. 皮肤浮窗开合不瞬移（坐标上移根 + 同步定位） ============ */
section('5. SkinPopup：坐标上移到根、去 fixed 后代、首帧即带坐标');
{
  const maskTag = (/<div[^>]*class="skin-mask"[^>]*>/.exec(skinTpl) || [''])[0];
  ok(
    /:style="maskStyle"/.test(maskTag),
    '★ 根 .skin-mask 持 maskStyle（坐标写在动画根上，transform 不再切换 fixed 后代的包含块）'
  );
  const popupTag = (/<div[^>]*class="sk-popup"[^>]*>/.exec(skinTpl) || [''])[0];
  ok(popupTag !== '', '（依据）找到 .sk-popup 标签');

  const maskBody = styleAssign(skinJs, 'maskStyle');
  const popupBody = styleAssign(skinJs, 'popupStyle');
  ok(maskBody !== '', '（依据）找到 maskStyle.value 赋值');
  ok(
    /position:\s*'fixed'/.test(maskBody) && /\btop:/.test(maskBody) && /\bleft:/.test(maskBody),
    '★ maskStyle 含 position:fixed + top/left（定位职责完整上移到根）'
  );
  ok(/\bwidth:/.test(maskBody), '★ maskStyle 含 width（根有确定宽度，.sk-popup 才能 width:100% 跟随）');
  ok(
    !/position|\btop:|\bleft:/.test(popupBody),
    '★ 反向锁：popupStyle 不再含 fixed 定位/top/left（.sk-popup 变流内，无 fixed 后代 → 无基准切换）'
  );

  /* ★ Beta.364 收窄范围：原断言是「整个脚本不得出现 nextTick」，目的是保证**定位**不被推迟到
     DOM 渲染之后。Beta.364 为「首帧模糊同步」引入了 nextTick —— 它只用于图层面板的预热判定
     （读计算样式必须在 DOM 落位之后），与坐标无关。真正要守的是「定位仍在 flush:pre 里同步完成」，
     故改为锁 updatePosition 的函数体与其调用点。
     不删断言、不绕过：定位一旦挪进 nextTick，这条立刻报红。 */
  const updatePosBody = (/function\s+updatePosition\s*\(\)\s*\{([\s\S]*?)\n\}/.exec(skinJs) || ['', ''])[1];
  ok(
    updatePosBody !== '' && !/\bnextTick\b|\bsetTimeout\b|requestAnimationFrame/.test(updatePosBody),
    '★ 反向锁：updatePosition 体内无 nextTick / setTimeout / rAF（坐标同步算出，不推迟到下一帧）'
  );
  const watchIf = (/if\s*\(v\)\s*\{([\s\S]{0,300}?)\n\s*\}/.exec(skinJs) || ['', ''])[1];
  ok(
    /updatePosition\(\)/.test(watchIf) && !/nextTick/.test(watchIf),
    '★ watch(open) 的 open 分支同步调用 updatePosition()（flush:pre → 首帧即带坐标）'
  );
  ok(/computeFixedPosition/.test(skinJs), '（依据）定位仍复用 utils/positionPopup 单一算法，不另写一份 rect 计算');

  /* 动画契约保留（beta353 成果不得被本轮改坏） */
  ok(/<Transition\s+name="sk">/.test(skinTpl), '（保留）<Transition name="sk"> 仍在根节点');
  ok(
    /\.sk-enter-active/.test(skinCss) && /\.sk-leave-active/.test(skinCss) && /ax-rise-out/.test(skinCss),
    '（保留）入场/退场动画仍在（Beta.383 改指动画模块 ax-rise-*）'
  );
  ok(/prefers-reduced-motion/.test(skinCss), '（保留）reduced-motion 下禁用动画的无障碍口径仍在');
  ok(
    !/backdrop-filter/.test(rule(skinCss, '\\.skin-mask')),
    '★ 反向锁：.skin-mask 规则块仍不带 backdrop-filter（nav-toolbar-a11y 硬约束）'
  );
}

/* ============ 6. 元断言：已注册进测试编排 ============ */
section('6. 元断言');
ok(
  /beta356-search-window-ui\.test\.mjs/.test(runTests),
  '★ scripts/run-tests.mjs 已注册本契约测试（否则 npm test 不会跑它）'
);

/* ============ 7. 紧凑筛选器「展开 / 收起」按钮位置 ============ */
/* ★ Beta.396 需求变更（如实记录，勿当成回归）★
 *   Beta.374 用户要求右对齐（与「重置筛选」右缘对照）；本轮用户改为
 *   「简化成一个向下的钝角箭头在中间底部」——按钮从文字按钮改成纯箭头，
 *   位置由右对齐改为整行居中。故本节断言从 justify-self:end 改为 center，
 *   其余结构前提（整行、2 列网格）继续成立；纯图标与底部位置由 beta396 深锁。 */
section('7. 全局搜索紧凑筛选器：展开按钮整行居中（Beta.396 起）');
{
  const sfCss = styleOf(read('src/components/SearchFilters.vue'));
  const toggle = rule(sfCss, '\\.sf-c-toggle');
  ok(toggle !== '', '★ 找到 .sf-c-toggle 规则（紧凑版展开/收起按钮）');
  ok(
    /grid-column:\s*1\s*\/\s*-1/.test(toggle),
    '★ .sf-c-toggle 占满整行（grid-column:1 / -1），居中才有整行作为参照'
  );
  ok(
    /justify-self:\s*center/.test(toggle),
    '★ .sf-c-toggle 居中（justify-self:center）—— Beta.396 用户要求「中间底部」'
  );
  ok(!/justify-self:\s*end/.test(toggle), '不再右对齐（Beta.374 的右缘对齐诉求已被新需求取代）');
  /* 依据：紧凑网格确为 2 列，按钮整行居中才会落在卡片水平中线 */
  const grid = rule(sfCss, '\\.sf-c-grid');
  ok(
    /grid-template-columns/.test(grid) && /repeat\(\s*2/.test(grid),
    '（依据）.sf-c-grid 仍为 2 列网格，按钮整行居中即卡片中线'
  );
  /* 「重置筛选」仍右对齐（它不受本轮影响），保留这条依据防止有人顺手改掉 */
  const head = rule(sfCss, '\\.sf-c-head');
  ok(/display:\s*flex/.test(head), '（依据）.sf-c-head 仍是 flex 容器，承载右对齐的「重置筛选」');
  ok(
    /margin-left:\s*auto/.test(rule(sfCss, '\\.sf-c-reset')),
    '（依据）.sf-c-reset「重置筛选」仍 margin-left:auto 右对齐（本轮未动它）'
  );
}

done();
