/**
 * Beta.391：登录心跳图节点悬停要显示信息。
 *
 * 用户原话：「鼠标放在折线图节点上没有显示信息」，附「登录统计」卡片截图。
 *
 * 【根因（Beta.376 自己埋的）】
 *   Beta.376 按用户当时的要求做了「节点不画圆点」，并把取值方式判给了
 *   「整卡点击后的详情浮窗」；同一次改动里 `loginSparkTip` 文案也一并废弃不用。
 *   于是折线图上没有任何可悬停的东西 —— 不是提示层坏了，是它从来没有触发点。
 *
 * 【实现形态（Beta.391 定稿）】
 *   节点热区用 HTML 绝对定位的 <span>，不画 SVG <circle>：
 *   本图 viewBox 100×100 被 preserveAspectRatio:none 横向拉伸约 2 倍，
 *   SVG 里的圆会变成椭圆；而且 fill:none 的圆在 SVG 里**不接收指针事件**，
 *   「有节点」和「点得到」是两件事。
 *
 * 【这一场锁什么】
 *   ① 一天一个热区，热区带 title（走全站提示层）与 aria-label；
 *   ② 热区位置由 JS 给的百分比决定，且与折线顶点同一套坐标换算；
 *   ③ 图内**没有任何可见标记点**，热区保持透明（用户两次否掉圆点，见下）；
 *   ④ 文案说「第几天 / 哪天 / 几次」，0 次也如实写 0（0 次与无记录是两件事）；
 *   ⑤ i18n 12 语齐备。
 *
 * 【③ 的两次否决（别再来第三次）】
 *   Beta.376：用户要求「节点不画圆点」，当时把取值方式判给整卡详情浮窗；
 *   Beta.391：为了「有东西可悬停」又加回 5px 小圆点 —— 用户看图第一眼仍是
 *             「这排点碍眼」，Beta.392 再次要求去掉。
 *   结论：悬停能力靠 **20px 透明热区** 实现，不靠可见图元。图中除折线与
 *   坐标轴外不应有任何装饰性标记；也不得给热区加背景/边框来「变相画点」。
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
function ruleBody(src, header) {
  const i = src.indexOf(header);
  if (i < 0) return '';
  let start = src.indexOf('{', i);
  if (start < 0) return '';
  let depth = 0;
  for (let j = start; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') {
      depth--;
      if (depth === 0) return src.slice(start + 1, j);
    }
  }
  return '';
}

const sfc = read('src/components/home/LoginStats.vue');
const code = stripComments(sfc);
const tpl = (/<template>([\s\S]*?)<\/template>/.exec(sfc) || ['', ''])[1];
const css = [...sfc.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');

/* ───────────────── ① 每个数据点都有可悬停热区 ───────────────── */
section('① 数据点有可悬停热区');
const hitTag = (/<(span|circle)[^>]*class="spark-hit"/.exec(tpl) || ['', ''])[1];
ok(hitTag === 'span', '热区是 HTML <span>（SVG 里的圆会被 preserveAspectRatio:none 拉成椭圆）');
ok(/v-for="\(p, i\) in d\.sparkPoints"/.test(tpl), '按 sparkPoints 逐点渲染（一天一个热区，不多不少）');
ok(!/<circle/.test(tpl), '不再画 SVG 圆点（与上一条同一理由）');
ok(/v-for="\(p, i\) in d\.sparkPoints"[\s\S]{0,800}?:title="t\('home\.loginNodeTip'/.test(tpl),
  '每个热区带 title：文案走 home.loginNodeTip（全站提示层接管，不另造气泡）');
ok(/v-for="\(p, i\) in d\.sparkPoints"[\s\S]{0,800}?:aria-label="t\('home\.loginNodeTip'/.test(tpl),
  '同一热区带 aria-label（读屏拿到同一条信息）');
const tipCall = (/t\('home\.loginNodeTip',\s*\{([\s\S]{0,160}?)\}\)/.exec(code) || ['', ''])[1];
ok(/day/.test(tipCall) && /date/.test(tipCall) && /n/.test(tipCall), '提示参数含 day / date / n（第几天·哪天·几次）');

/* ───────────────── ② 位置：百分比与折线同一套换算 ───────────────── */
section('② 热区位置与折线顶点同源');
ok(/xPct:/.test(code) && /yPct:/.test(code), 'sparkPoints 额外给出 xPct / yPct（相对绘图区的百分比）');
ok(/xPct:\s*\(\(x - 2\) \/ 96\) \* 100/.test(code), 'xPct = (x−2)/96：viewBox 绘图区从 2 起、到 98 止');
ok(/yPct:\s*\(y \/ 94\) \* 100/.test(code), 'yPct = y/94：底轴在 94');
ok(/:style="\{ left: p\.xPct \+ '%', top: p\.yPct \+ '%' \}"/.test(tpl), '热区用 left/top 百分比定位（不写死像素）');
const hitCss = ruleBody(css, '.spark-hit');
ok(/margin:\s*-10px 0 0 -10px/.test(hitCss), '以 (left, top) 为圆心（margin 负半尺寸）');
ok(/position:\s*absolute/.test(hitCss), '热区绝对定位（父级 .spark 是 relative）');
/* ★ 边缘点必须留在可视范围内：绘图区从 x=2 起、到 98 止，首点/末点各有一半热区
 *   落在容器外，而父级是 overflow:visible 的普通盒 —— 不钳制就会被相邻内容压住
 *   （实测首点上半圆被裁）。钳制会牺牲 2px 精度，换来 7 个点都点得到。
 * ★ 写法选 class 而不是属性选择器 [data-edge='first']：后者实测在 Vite 下
 *   选择器能匹配、规则也在表里，但 left 仍取内联的 0%（原因未深究），
 *   而 .spark-hit.edgeFirst 与 .spark-hit:hover 同构、稳定生效。 */
ok(
  /\.spark-hit\.edgeFirst\s*\{[^}]*?left:\s*10px/.test(css) && /\.spark-hit\.edgeLast\s*\{[^}]*?right:\s*10px/.test(css),
  '首/末热区用 .edgeFirst / .edgeLast 钳在容器边缘'
);
ok(/:class="\{ edgeFirst: i === 0, edgeLast:/.test(tpl), '模板按序号标 edgeFirst / edgeLast');
ok(!/\.spark-hit:first-child/.test(css), '不用 :first-child（容器首个子元素是 <svg>，永远匹配不到热区）');

/* ───────────────── ③ 视觉：无可见标记点，热区仍可悬停 ───────────────── */
section('③ 图内无可见标记点（热区保持透明）');
ok(!/\.spark-node/.test(css), '★ 不再有 .spark-node 圆点样式（Beta.376 + Beta.392 两次否掉）');
ok(!/class="spark-node"/.test(tpl), '★ 模板不渲染任何可见圆点元素');
ok(!/<circle/.test(tpl), '仍不画 SVG 圆点');
/* 热区本身不能「变相成点」：透明方块只负责接收指针，不该有可见外观。
   背景/边框若被加回来，用户的观感就还是「一排点」，只是形状换了。
   复用 ② 节已取的 hitCss（同一规则体，不重复解析）。 */
ok(!/background(?:-color)?:/i.test(hitCss), '★ 热区不设背景（透明；加背景等于换个形状的点）');
ok(!/border(?:-(?:top|right|bottom|left))?(?:-width)?:/i.test(hitCss), '★ 热区不设边框');
ok(!/box-shadow:/i.test(hitCss), '★ 热区不设投影/光环');
ok(!/\.spark-hit:hover/.test(css), '★ 没有 hover 放大/描边规则（图里不该有会变的点）');
/* 尺寸断言保留：去掉的是「看得见」，不是「点得到」。20px 仍是可点下限。 */
const hitW = Number((/\.spark-hit\s*\{[\s\S]{0,400}?width:\s*(\d+)px/.exec(css) || ['', '0'])[1]);
ok(hitW >= 20, `热区 ≥20px（去掉可见点后更依赖热区尺寸，实测 ${hitW}px）`);
ok(!/prefers-reduced-motion/.test(css), '节点过渡随圆点一起删除，组件不再需要降动效分支');

/* ───────────────── ④ 文案与注释不再与现状相反 ───────────────── */
section('④ 文案与注释不再与现状相反');
ok(!/改由整卡点击后的详情浮窗给出/.test(sfc), '组件注释已改口（原来写着「不靠节点悬停」）');
ok(/home\.loginNodeTip/.test(code), '引用了 loginNodeTip 文案键');

/* ───────────────── ⑤ 12 语齐备 ───────────────── */
section('⑤ i18n：12 语各有一条 loginNodeTip');
const langs = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'it', 'ru', 'ar', 'is'];
for (const lng of langs) {
  const src = read(`src/i18n/parts/home.${lng}.js`);
  const m = (/loginNodeTip:\s*'([^']+)'/.exec(src) || ['', ''])[1];
  ok(!!m && /\{day\}/.test(m) && /\{date\}/.test(m) && /\{n\}/.test(m), `${lng} 有 loginNodeTip 且 day/date/n 三占位齐全`);
}

done();
