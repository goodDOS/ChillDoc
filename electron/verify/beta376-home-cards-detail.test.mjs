/**
 * Beta.376 契约：首页统计卡改造（用户 2026-11-11 原话）
 *
 *   「把首页登陆统计的心跳图的近7天登录次数小标题删掉，且心跳图改为以下样式：
 *     2条坐标线是极细的灰线，相交处有出头，心跳线是极细的蓝色线，节点不要圆点，
 *     在坐标线内侧画上极细的灰色的刻度线，类似尺子，用来表示day/hour。
 *     删内容构成卡片，用登陆统计填充原位置（改为与登陆统计卡片相同网格尺寸）。
 *     所有卡片均可点开浮窗看详情数据（数据需实用非为填充而填充）」
 *
 * 【这一场锁什么】
 *   ① 登录统计：心跳图小标题删除；十字轴交点双向出头；轴线/折线/刻度均极细；
 *      无节点圆点；x 刻度对齐每天、y 刻度按次数档位，均在轴内侧；
 *   ② 布局：StatCards 删「内容构成」panel；LoginStats 以 .panel 网格项进入同一网格
 *      （与其它统计卡同尺寸），Home.vue 不再在 .home-cols 单独渲染它；
 *   ③ 详情浮窗：六张统计卡均整卡可点（role=button + tabindex + 回车/空格），
 *      复用既有 Modal；明细只取后端真实字段（last7 / usage7 / loginDays7 /
 *      storagePath / lan.postViewToday），不虚构填充；
 *   ④ i18n：12 语新增 9 个键齐备；契约已注册进 run-tests。
 *
 * 【断言活性】本契约必须能被「回潮旧结构」的活性变异打红；纯源码断言，读剥注释文本。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = rel => readFileSync(path.join(root, rel), 'utf8');
const stripComments = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

section('1. 登录统计心跳图：删小标题、十字轴出头、极细线、无圆点、内侧刻度');

{
  const sfc = read('src/components/home/LoginStats.vue');
  const css = [...sfc.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
  const tpl = (/<template>([\s\S]*?)<\/template>/.exec(sfc) || ['', ''])[1];
  const code = stripComments(sfc);

  ok(!/hb-title/.test(code), '★ 心跳图小标题已删（无 .hb-title）');
  ok(!/loginSparkTitle/.test(code), '★ LoginStats 不再引用 loginSparkTitle（小标题彻底移除）');
  ok(
    /M2 0 V100 M0 94 H100/.test(tpl),
    '★ 十字轴：垂直 M2 0 V100 + 水平 M0 94 H100（交点处上下左右都出头，不是贴边 L 形）'
  );
  ok(!/spark-dot/.test(code), '★ 节点圆点已删（无 .spark-dot）');
  ok(
    /\.spark-axis\s*\{[^}]*stroke-width:\s*0?\.\d+/.test(css),
    '★ 坐标线极细（stroke-width < 1px）且为灰线（var(--text-3)）'
  );
  ok(/\.spark-axis\s*\{[^}]*stroke:\s*var\(--text-3\)/.test(css), '★ 坐标线颜色 = 灰（--text-3）');
  ok(
    /\.spark-line\s*\{[^}]*stroke-width:\s*(?:0?\.\d+|1\b)/.test(css),
    '★ 心跳线极细（stroke-width ≤ 1px）'
  );
  ok(/\.spark-line\s*\{[^}]*stroke:\s*var\(--accent\)/.test(css), '★ 心跳线为主题强调色（当前主题下为蓝）');
  ok(
    /\.spark-ticks\s+line\s*\{[^}]*stroke-width:\s*0?\.\d+/.test(css),
    '★ 刻度线极细（stroke-width < 1px）'
  );
  ok(/\.spark-ticks\s+line\s*\{[^}]*stroke:\s*var\(--text-3\)/.test(css), '★ 刻度线为灰（--text-3）');
  ok(
    /v-for="\(x, i\) in d\.xTicks"/.test(tpl) && /v-for="\(y, i\) in d\.yTicks"/.test(tpl),
    '★ x / y 刻度都渲染（x = day、y = 次数档位，类似尺子）'
  );
  /* ★ Beta.379 更新：原断言写死 y2="90" / x2="6"，用户截图反馈「7 轴刻度线太长」。
     本图 preserveAspectRatio:none 横向拉伸约 2 倍，x2="6"（4 单位）实际约 8px，7 档排出像长钉子。
     故改为锁「长度上限」而非写死具体值：刻度必须自内侧端点向轴外延伸且不超 2.6 单位，
     既守住「短如尺子」的原意，也允许以后微调，同时禁止回退成长刻度。 */
  const xt = tpl.match(/y1="94"[\s\S]{0,60}?y2="([\d.]+)"/);
  ok(!!xt && 94 - Number(xt[1]) > 0 && 94 - Number(xt[1]) <= 3.2,
    `★ x 刻度在坐标线内侧且短（自底轴 94 向上 ≤3.2 单位，实测 ${xt ? (94 - Number(xt[1])).toFixed(2) : 'NA'}）`);
  const yt = tpl.match(/x1="2"[\s\S]{0,60}?x2="([\d.]+)"/);
  ok(!!yt && Number(yt[1]) - 2 > 0 && Number(yt[1]) - 2 <= 2.6,
    `★ y 刻度在坐标线内侧且短（自左轴 2 向右 ≤2.6 单位，实测 ${yt ? (Number(yt[1]) - 2).toFixed(2) : 'NA'}）`);
}

section('2. 删「内容构成」+ 登录统计入网格（与其他统计卡同尺寸）');

{
  const sfc = read('src/components/home/StatCards.vue');
  const code = stripComments(sfc);
  const tpl = (/<template>([\s\S]*?)<\/template>/.exec(sfc) || ['', ''])[1];

  ok(!/composeTitle/.test(code), '★ 「内容构成」panel 已删（无 composeTitle）');
  ok(!/home\.composeRegion|home\.composeCategory|home\.composeTag|home\.composeField|home\.composeNote/.test(code),
    '★ compose 系列文案不再被 StatCards 引用（panel 已删）');
  ok(!/d\.compose\b/.test(code), '★ compose 数据不再计算/渲染');
  ok(/<LoginStats\s+:stats="stats"\s*\/>/.test(tpl), '★ 登录统计以 LoginStats 组件进入统计网格');
  ok(
    /<section class="panel login"[^>]*cardProps\('login'\)/.test(tpl),
    '★ 登录统计使用与其他卡片相同的 .panel 网格项（同网格尺寸）'
  );
  const home = read('src/pages/Home.vue');
  ok(!/<LoginStats/.test(home), '★ Home.vue 不再在 .home-cols 单独渲染 LoginStats（已搬入 StatCards）');
}

section('3. 所有统计卡片可点开详情浮窗（真实数据，非填充）');

{
  const sfc = read('src/components/home/StatCards.vue');
  const code = stripComments(sfc);
  for (const k of ['docs', 'usage', 'clean', 'security', 'lan', 'login']) {
    ok(new RegExp(`cardProps\\('${k}'\\)`).test(code), `★ ${k} 卡片接入 cardProps（整卡可点 + 键盘可达）`);
  }
  ok(/<StatDetail\s+v-if="detailKey"/.test(code), '★ 详情浮窗按 detailKey 条件渲染');
  ok(/role:\s*'button'/.test(code) && /tabindex:\s*'0'/.test(code), '★ 卡片有 role=button + tabindex');
  ok(/onKeydown/.test(code) && /Enter/.test(code), '★ 回车/空格可打开详情（键盘可达）');
  ok(/\.panel:hover\s*\{/.test(code) && /\.panel:focus-visible\s*\{/.test(code), '★ 卡片有 hover / focus 可见反馈');

  const sd = read('src/components/home/StatDetail.vue');
  ok(/<Modal\s/.test(sd), '★ 复用既有 Modal 组件，不另造浮层');
  for (const k of ['docs', 'usage', 'clean', 'security', 'lan', 'login']) {
    ok(new RegExp(`dk === '${k}'`).test(sd), `★ 详情分支覆盖 ${k}`);
  }
  ok(
    /stats\.last7/.test(sd) && /stats\.usage7/.test(sd) && /stats\.loginDays7/.test(sd),
    '★ 明细取自后端真实字段（last7 / usage7 / loginDays7），不虚构填充'
  );
  ok(/stats\.storagePath/.test(sd), '★ 数据库完整路径取自 storagePath（卡片上不显示，浮窗给出）');
  ok(/lan\.postViewToday/.test(sd), '★ 今日文档浏览取自 lan.postViewToday（真实字段，非占位）');
  ok(/stats\.loginLastAt/.test(sd), '★ 最近登录时间取自 stats.loginLastAt');
}

section('4. i18n：12 语新增 9 键齐备');

{
  const langs = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'is', 'ar', 'it', 'es'];
  const KEYS = [
    'viewDetail',
    'detailDate',
    'detailCount',
    'detailDuration',
    'detailAvg',
    'detailPath',
    'detailTodayViews',
    'detailTimes',
    'detailFailWarn'
  ];
  for (const l of langs) {
    const s = read(`src/i18n/parts/home.${l}.js`);
    const miss = KEYS.filter(k => !new RegExp(`^\\s{2}${k}:`, 'm').test(s));
    ok(miss.length === 0, `★ home.${l} 9 个新键齐备${miss.length ? ' → 缺：' + miss.join(',') : ''}`);
  }
}

section('5. 契约已注册进测试编排');

{
  const rt = read('scripts/run-tests.mjs');
  ok(/beta376-home-cards-detail\.test\.mjs/.test(rt), '★ beta376 已注册进 run-tests.mjs');
}

done();
