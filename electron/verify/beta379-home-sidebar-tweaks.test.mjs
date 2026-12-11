/**
 * Beta.379：首页统计四项修复（用户截图 + 明确要求）
 *
 * ① 登录统计刻度线过长 → 缩短到「短如尺子」（见 beta376 §1 的长度上限锁，本契约补齐 y 轴上限）
 * ② 皮肤浮窗标题栏 blur 更强 + 浮窗进出场动画
 * ③ 首页卡片详情浮窗更详细（不照搬小卡片已有信息）
 * ④ 森林 / 拿铁 / 碧水 三主题侧栏改深色
 *
 * 运行：node electron/verify/beta379-home-sidebar-tweaks.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = rel => readFileSync(path.join(root, rel), 'utf8');
const styleOf = sfc => [...sfc.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
const tplOf = sfc => (sfc.match(/<template>([\s\S]*)<\/template>/) || ['', ''])[1];
/** 取出某个 @keyframes 的块体（按花括号配对，不跨帧误匹配） */
function keyframesBody(css, name) {
  const i = css.search(new RegExp(`@keyframes\\s+${name}\\s*\\{`));
  if (i < 0) return '';
  let depth = 0;
  let start = -1;
  for (let j = i; j < css.length; j++) {
    if (css[j] === '{') {
      depth++;
      if (depth === 1) start = j + 1;
    } else if (css[j] === '}') {
      depth--;
      if (depth === 0) return css.slice(start, j);
    }
  }
  return '';
}

section('1. 登录统计：Y 轴 7 档刻度线缩短（preserveAspectRatio:none 会横向拉伸，须按视觉像素收紧）');

{
  const tpl = tplOf(read('src/components/home/LoginStats.vue'));
  ok(/preserveAspectRatio="none"/.test(tpl), '★ 仍为拉伸铺满（none）——故刻度长度必须按视觉像素折算，不能按 viewBox 单位直觉给');

  const yt = tpl.match(/x1="2"[\s\S]{0,60}?x2="([\d.]+)"/);
  const len = yt ? Number(yt[1]) - 2 : NaN;
  ok(!!yt && len > 0, `★ Y 刻度自左轴 (x=2) 向右延伸（实测端点 x2=${yt ? yt[1] : 'NA'}）`);
  ok(len <= 2.0, `★ Y 刻度视觉长度受控（≤2.0 单位；横向拉伸约 2 倍 → 实际 ≤4px，实测 ${isNaN(len) ? 'NA' : len.toFixed(2)} 单位）`);
  ok(len >= 0.8, `★ Y 刻度不能短到看不见（≥0.8 单位，实测 ${isNaN(len) ? 'NA' : len.toFixed(2)}）`);

  const xt = tpl.match(/y1="94"[\s\S]{0,60}?y2="([\d.]+)"/);
  const xlen = xt ? 94 - Number(xt[1]) : NaN;
  ok(!isNaN(xlen) && xlen > 0 && xlen <= 3.2, `★ X 刻度同样短（≤3.2 单位，实测 ${isNaN(xlen) ? 'NA' : xlen.toFixed(2)}）`);

  // 回归锁：禁止回退成原来的 x2="6"（4 单位 = 视觉约 8px，用户截图里「钉子」般过长）
  ok(!/x1="2"[\s\S]{0,60}?x2="6"/.test(tpl), '★ 未回退为 x2="6" 的长刻度');
}

section('2. 皮肤浮窗：标题栏更强 blur（须先解除 Backdrop Root）+ 进出场动画');

{
  const themes = read('src/styles/themes.css');

  /* Backdrop Root 铁律：带 backdrop-filter 的元素会吞掉后代的 backdrop-filter。
     故 .sk-popup 必须自身无滤镜、把模糊交给 ::before 垫层，否则 .sk-head 写多厚都无效。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 面板档玻璃合并成逗号组，锚点改为「含该类名的规则组」——语义不松：仍要求块体内有该声明 */
  const skGlassGroup = (() => {
    const re = /([^{}]*\.sk-popup(?!:)[^{}]*)\{([^{}]*)\}/;
    const m = re.exec(themes.replace(/\/\*[\s\S]*?\*\//g, ''));
    return m ? m[2] : '';
  })();
  const skBeforeGroup = (() => {
    const re = /([^{}]*\.sk-popup::before\b[^{}]*)\{([^{}]*)\}/;
    const m = re.exec(themes.replace(/\/\*[\s\S]*?\*\//g, ''));
    return m ? m[2] : '';
  })();
  ok(
    /backdrop-filter:\s*none/.test(skGlassGroup),
    '★ 玻璃档下 .sk-popup 自身 backdrop-filter:none（否则它是 Backdrop Root，标题栏滤镜必失效）'
  );
  ok(
    /backdrop-filter:\s*var\(--glass-blur-float\)/.test(skBeforeGroup),
    '★ .sk-popup 的模糊改由 ::before 垫层承担（与侧栏同一套既有模式）'
  );
  ok(
    /html\[data-glass='on'\] \.sk-head[\s\S]{0,80}?\{[^}]*backdrop-filter:\s*var\(--glass-blur\)/.test(themes),
    '★ 标题栏 .sk-head 用更厚一档的 --glass-blur（16px，强于浮层本体 10px）'
  );
  // 比浮层本体更厚：数值上 --glass-blur 必须大于 --glass-blur-float
  const blur = (themes.match(/--glass-blur:\s*blur\((\d+)px\)/) || [])[1];
  const blurFloat = (themes.match(/--glass-blur-float:\s*blur\((\d+)px\)/) || [])[1];
  ok(Number(blur) > Number(blurFloat), `★ 标题栏模糊严强于浮层本体（${blur}px > ${blurFloat}px）`);

  const sfc = read('src/components/SkinPopup.vue');
  const skCss = styleOf(sfc);

  // 进出场：内层位移 + 缩放；外层淡入淡出。
  // ★ Beta.383：关键帧收进动画模块（单一来源），组件侧锁「引用」，模块侧取帧验数值。
  const anim = read('src/styles/animations.css');
  ok(
    /\.sk-enter-active\s+\.sk-popup\s*\{[^}]*animation:\s*ax-rise-in/.test(skCss),
    '★ 进场：内层 .sk-popup 播放 ax-rise-in（位移 + 缩放）'
  );
  ok(
    /\.sk-leave-active\s+\.sk-popup\s*\{[^}]*animation:\s*ax-rise-out/.test(skCss),
    '★ 退场：内层 .sk-popup 播放 ax-rise-out（有方向感地收起）'
  );
  /* 逐帧取块体判断，不用跨帧正则 —— 否则 sk-pop 被删掉 transform 后，
     正则仍可能从 sk-out 里匹配到，造成「漏网」（本轮活性变异实测发现的锁漏洞）。
     并且不能只判「含 transform」：from 与 to 都写同样的 transform 等于没有动画，
     必须断言两帧的 transform 不同（一个起始态、一个终态）。 */
  const frameOf = (body, name) => {
    const m = body.match(new RegExp(`${name}\\s*\\{[^}]*\\}`));
    return m ? m[0] : '';
  };
  const popFrom = frameOf(keyframesBody(anim, 'ax-rise-in'), 'from');
  const popTo = frameOf(keyframesBody(anim, 'ax-rise-in'), 'to');
  const outFrom = frameOf(keyframesBody(anim, 'ax-rise-out'), 'from');
  const outTo = frameOf(keyframesBody(anim, 'ax-rise-out'), 'to');
  const tf = s => (s.match(/transform\s*:\s*([^;}]+)/) || ['', ''])[1].trim();

  ok(/translateY\(/.test(tf(popFrom)) && /scale\(/.test(tf(popFrom)), '★ sk-pop 起始帧含位移 + 缩放');
  ok(/translateY\(/.test(tf(outTo)) || /scale\(/.test(tf(outTo)), '★ sk-out 结束帧含位移或缩放');
  ok(tf(popFrom) !== '' && tf(popTo) !== '' && tf(popFrom) !== tf(popTo),
    `★ sk-pop 两帧 transform 不同（起点「${tf(popFrom)}」≠ 终点「${tf(popTo)}」，否则等于没动画）`);
  ok(tf(outFrom) !== '' && tf(outTo) !== '' && tf(outFrom) !== tf(outTo),
    `★ sk-out 两帧 transform 不同（起点「${tf(outFrom)}」≠ 终点「${tf(outTo)}」）`);
  ok(/\bopacity\s*:/.test(popFrom) && /\bopacity\s*:/.test(outFrom), '★ 两帧都保留 opacity（淡入淡出，不硬切）');

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 原判据「退场定时器 > 动画时长」随定时器一起作废：
     改用 CSS 填充模式收尾后，visibility:hidden 写在退场关键帧的末帧，由浏览器在动画演完那一刻兑现，
     结构上不存在「定时器比动画短 → 动画被截断」这种可能。这里改为锁住这个新前提（末帧写 hidden + forwards）。 */
  const leaveMs = (skCss.match(/animation:\s*(?:ax-rise-out|sk-fade-out)\s+([\d.]+)s/) || [])[1];
  ok(Number(leaveMs) > 0, `★ 退场动画仍有时长（${leaveMs}s，不是 0 时长的硬切）`);
  ok(
    /@keyframes\s+sk-fade-out[\s\S]*?\bto\s*\{[^}]*visibility:\s*hidden/.test(sfc),
    '★ 退场隐藏落在关键帧末帧（动画演完才不可见，不可能被谁提前掐断）'
  );
  ok(
    !/hideTimer\s*=\s*setTimeout/.test(sfc),
    '★ 不再有「收起后延时挂隐藏类」的定时器（Beta.434：那正是退场被竞态掐掉的根因）'
  );

  // 无障碍：减弱动效时必须整体关掉
  ok(/prefers-reduced-motion:\s*reduce[\s\S]{0,400}\.sk-enter-active\s+\.sk-popup[\s\S]{0,200}animation:\s*none/.test(sfc),
    '★ prefers-reduced-motion 下连内层动画一并关闭');

  // 标题栏吸顶（内容滚动时标题与关闭按钮可见）
  ok(/\.sk-head\s*\{[^}]*position:\s*sticky/.test(sfc), '★ 标题栏 sticky 吸顶');
}

section('3. 首页卡片详情浮窗：补充小卡片未展示的明细数据');

{
  const sfc = read('src/components/home/StatDetail.vue');
  const cards = read('src/components/home/StatCards.vue');

  // 小卡片只有：总量/今日新增/近7日/环比 —— 浮窗必须有「前 7 日、峰值、日均、区间、占比」等
  for (const [key, label] of [
    ['detailPrev7', '前 7 日基期'],
    ['detailPeak', '峰值日'],
    ['detailAvgPerDay', '日均'],
    ['detailShare', '占比'],
    ['detailRange', '区间']
  ]) {
    ok(new RegExp(`t\\('home\\.${key}'`).test(sfc), `★ 浮窗含「${label}」(home.${key})`);
  }

  // 这三项小卡片确实没有（防止「只是把小卡片搬进来」）
  ok(!/detailPrev7|detailPeak|detailShare/.test(cards), '★ 上述明细确实不在小卡片里（不是照搬）');

  // 数据必须来自后端字段，不允许凭空造数
  ok(/props\.stats\.newPrev7/.test(sfc), '★ 前 7 日基期取 stats.newPrev7（后端真实字段）');
  ok(/props\.stats\.usagePrev7/.test(sfc), '★ 时长基期取 stats.usagePrev7（后端真实字段）');
  ok(/loginDays/.test(sfc), '★ 登录明细取 stats.loginDays7');

  // 除零保护：占比分母为 0 不得输出 NaN
  ok(/function share\(part,\s*whole\)[\s\S]{0,220}if\s*\(!w\)\s*return/.test(sfc), '★ 占比有除零保护（分母 0 返回「—」而非 NaN）');
  ok(!/function share\(part,\s*total\)/.test(sfc), '★ share() 的参数名不再叫 t（否则遮蔽 i18n 的 t()）');
}

section('4. 森林 / 拿铁 / 碧水：侧栏为浅色，且不再重绑全局 token');

/* ★ Beta.388：本节断言整体反转 —— 用户明确要求「把森林拿铁碧水的导航栏改回浅色吧」。
 *   Beta.379 当初把这三个主题的侧栏改成深色，做法是在 .sidebar 上**重绑全局 token**
 *   （--text → --side-text 等）。那套做法带出一个不是一笔改色能收场的问题：
 *   .skin-mask / .plp-popup 是侧栏的后代（Teleport 不改 CSS 继承），
 *   它们吃到「深底用的浅字」，面板底却仍是 var(--surface) 纯白 → 白底浅字，
 *   也就是用户报的「浮窗文字选色有问题」。
 *   本轮侧栏回浅色，重绑随之删除；浮层另有独立的 token 复位防线（beta388 契约守着）。
 *   ⇒ 这里不再断言"--side-* 存在 + 亮度 < 0.08"，改为断言"不存在 + 亮度接近浅色"，
 *     数字与含义都跟着新需求走，不是为了让测试变绿而放宽。 */
{
  const themes = read('src/styles/themes.css');

  const lum = h => {
    const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
    const f = c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };

  for (const theme of ['forest', 'latte', 'aqua']) {
    const block = (themes.match(new RegExp(`\\[data-theme='${theme}'\\]\\s*\\{([\\s\\S]*?)\\n\\}`)) || [])[1] || '';
    ok(/--sidebar-bg:\s*#[0-9a-f]{6}/i.test(block), `★ ${theme} 仍定义 --sidebar-bg`);

    /* 不再有侧栏专用前景色：有它就意味着又回到了「侧栏内重绑 token」的老路 */
    ok(!/--side-text:/.test(block), `★ ${theme} 不再定义 --side-text（侧栏不做深色重绑）`);
    ok(!/--side-active:/.test(block), `★ ${theme} 不再定义 --side-active`);
    ok(!/--side-border:|--side-hover:|--side-accent:/.test(block), `★ ${theme} 不再定义 --side-border / --side-hover / --side-accent`);

    /* 浅色判定：亮度 > 0.7（与主内容同一量级），不再是深色（原阈值 < 0.08） */
    const hex = (block.match(/--sidebar-bg:\s*#([0-9a-f]{6})/i) || [])[1];
    ok(
      hex && lum(hex) > 0.7,
      `★ ${theme} 侧栏底色确为浅色（#${hex} 相对亮度 ${hex ? lum(hex).toFixed(3) : 'NA'} > 0.7）`
    );
  }

  /* 整段重绑规则必须消失：三主题联合选择器 + --text: var(--side-text) */
  ok(
    !/\[data-theme='forest'\] \.sidebar,\s*\n\[data-theme='latte'\] \.sidebar,\s*\n\[data-theme='aqua'\] \.sidebar\s*\{/.test(themes),
    '★ 三主题联合的 .sidebar 重绑规则已删除（回浅色后无需作用域重映射）'
  );
  ok(!/--text:\s*var\(--side-text\)/.test(themes), '★ 不再有 --text → --side-text 的重映射');

  // 主内容全局 token 未被污染：主题块里 --text 仍是浅色主题的深色字
  const forestBlock = (themes.match(/\[data-theme='forest'\]\s*\{([\s\S]*?)\n\}/) || [])[1] || '';
  const textHex = (forestBlock.match(/--text:\s*#([0-9a-f]{6})/i) || [])[1];
  ok(textHex && parseInt(textHex.slice(0, 2), 16) < 0x60, `★ forest 全局 --text 仍是深色字（#${textHex}）`);
}

done();
