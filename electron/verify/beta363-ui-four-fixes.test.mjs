/**
 * Beta.363 契约：本轮四项 UI 修复（刷新合并 / 紧凑筛选器 / 标识色非圆 / 三套浅色主题对比度）
 *
 * 【为什么要有这一场】
 *   四项都是「既有能力在真实界面里语义/观感不对」，不是缺功能：
 *     · ① 我的共享抽屉左上角已有总刷新，分区行头还挂「更新全部」，两个按钮让人困惑；
 *       合并时极易**悄悄丢掉** lan:syncNow 的后端 rebuild 广播语义（只留前端重拉）。
 *     · ② 紧凑筛选器方案在设计稿/原型里定稿，产品代码一个点都没落地；且 SearchFilters
 *       被「所有文档」页复用，全局改会污染主窗 —— 必须用 compact prop 隔离，且两版共用同一份
 *       字段标记（只切容器类），否则六个筛选项会在两版各写一遍，与唯一清单分叉。
 *     · ③ 标识色色块 10~16px 却用 --radius-sm(8px)，被 CSS 钳成正圆，与「圆角方块」的
 *       形制注释自相矛盾；举一反三时不能误伤真正应为圆的控件（拖动柄 / 状态点 / 滑条）。
 *     · ④ 三套新浅色主题文字对比度达标，但 border/bg 太浅导致「控件边界糊成一片」；
 *       历史 28 组 PAIRS 不覆盖 UI 边界，光看「零不达标」会漏判。
 *
 * 【本场锁什么】
 *   1. 刷新合并：行头按钮消失、syncAll/doSync 无死代码、loadAll 同时承担同步广播 + 重拉、
 *      12 语字典清掉 syncAllBtn 死键、common.refresh 仍恰好一次。
 *   2. 紧凑筛选：compact prop 隔离（PostsPage 零影响）、v-if 互斥、sf-compact 骨架、
 *      56px 定宽标签两列网格、chip/+-n/语境计数/动态 --more-h/aria/focus-visible/
 *      reduced-motion 全部到位；结果区 v-if 互斥 + 导出组归位 + list-meta 契约不破。
 *   3. 色块形制：--radius-dot 单一来源、.region-dot 与 .dot 都改用它、wire 方角覆盖、
 *      真圆控件（cp-thumb / StatCards .dot / cp-hue）保持圆形。
 *   4. 主题对比度：三套浅色 bg/border/border-strong 与旧值不同、UI 边界对比度**现取现算**
 *      （Beta.367：bg/surface 阈值由 1.15 调为 1.03 —— 1.15 连 light 自己 1.091 都过不了；
 *       见下方 pairs 处的完整理由。border 两条阈值不动。）
 *      达阈值（border/surface≥2.60、border-strong/surface≥3.00、bg/surface≥1.03）、
 *      21 组文字/语义色仍 ≥4.5:1、light/dark/dusk 基线四变量逐字不动、预览页单一来源同步。
 *
 * 运行：node electron/verify/beta363-ui-four-fixes.test.mjs
 */
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.460 · 夹具路径修复：新增 existsSync，主题探索预览页为一次性产物、缺产物时跳过而非崩溃
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';
import { toTw } from './tw-han-map.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = rel => readFileSync(path.join(root, rel), 'utf8');
const LANGS = ['ar', 'de', 'en', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru', 'zh-CN', 'zh-TW'];
const NEW_LIGHT = ['forest', 'latte', 'aqua'];

/**
 * 抠出 <script setup> / <template> / <style scoped> 段。
 * 注意：Vue SFC 里 <script setup> 的结束标签仍是 </script>（不带 setup），
 * 因此 script 段统一传 'script'；tag 只用于构造开标签正则，收尾按标准 HTML 标签。
 * （历史坑：传 'script setup' 会构造 </script setup>，正则永不命中 → script 段为空 → 假绿。）
 */
const seg = (s, tag) => {
  // 组件里若同时存在 <script>（导出常量）与 <script setup>（defineProps / 逻辑），
  // 契约关心的是后者 —— 优先抓 <script setup>，否则会命中只有常量的第一个 script 段。
  if (tag === 'script') {
    const setup = /<script\s+setup[^>]*>([\s\S]*?)<\/script>/.exec(s);
    if (setup) return setup[1];
  }
  // 按开/闭标签配平抓取根段：Vue 根 <template> 内常有 <template #slot> 或
  // <template v-if> 子块，非贪婪正则会在第一个 </template> 处提前截断（漏掉 v-else-if 等）。
  const re = new RegExp(`<${tag}[^>]*>|</${tag}>`, 'g');
  let depth = 0,
    start = -1,
    m;
  while ((m = re.exec(s))) {
    if (m[0].startsWith('</')) {
      depth--;
      if (depth === 0 && start >= 0) return s.slice(start, m.index);
    } else {
      if (depth === 0) start = m.index + m[0].length;
      depth++;
    }
  }
  return '';
};
/** 取 [data-theme='x'] 块内容（花括号配平） */
function themeBlock(css, name) {
  const head = `[data-theme='${name}'] {`;
  const i = css.indexOf(head);
  if (i < 0) return null;
  let depth = 0;
  for (let j = i + head.length - 1; j < css.length; j++) {
    if (css[j] === '{') depth++;
    else if (css[j] === '}') {
      depth--;
      if (depth === 0) return css.slice(i + head.length, j);
    }
  }
  return null;
}
const cssVars = block => {
  const out = {};
  for (const m of (block || '').matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
};
const lin = c => {
  c /= 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};
const lum = h => {
  const n = parseInt(h.slice(1), 16);
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
};
const cr = (a, b) => {
  const x = lum(a),
    y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const HEX = /^#[0-9a-fA-F]{6}$/;

/* ══════ 1. 刷新合并：总刷新承担同步 + 重拉，行头「更新全部」退场 ══════ */
section('1. SharePanel：左上角总刷新替换「更新全部」，同步广播语义不丢');
{
  const sp = read('src/components/SharePanel.vue');
  const tpl = seg(sp, 'template');
  const script = seg(sp, 'script');
  ok(!/syncAllBtn/.test(tpl), '★ 分区行头不再渲染「更新全部」按钮（syncAllBtn 从模板退场）');
  ok(!/function\s+syncAll\b/.test(script), '★ syncAll 函数已删（无死代码）');
  ok(!/\bdoSync\b/.test(sp), '★ doSync 已删（同步逻辑并入 loadAll，不留孤儿函数）');
  const loadAll = (script.match(/async function loadAll\s*\([^)]*\)\s*\{([\s\S]*?)\n\}/) || ['', ''])[1];
  ok(/lanSyncNow/.test(loadAll), '★ loadAll 内含 lanSyncNow（后端 rebuild 广播语义被合并保留）');
  ok(/await\s+load\(\)/.test(loadAll), '★ loadAll 仍调 load()（状态 + 分区 + 榜单流水一次重拉）');
  ok(/sharedSet\.value\.size/.test(loadAll), '★ 仅当存在共享分区时才广播（对齐原按钮 disabled 条件）');
  /* ★ CloseBook.401：入口数量按「绑定 loadAll 的按钮」数，不按文案引用次数。
   *   纯图标按钮要同时带 title + aria-label，一次按钮就引用两次 common.refresh ——
   *   数文案会把「换成图标」误判成「多了入口」。 */
  ok(
    (tpl.match(/@click="loadAll"/g) || []).length === 1,
    '★ 全抽屉仍恰好一个刷新入口（只有一处 @click="loadAll"）'
  );
  ok(/@click="loadAll"/.test(tpl), '★ 头部按钮仍绑定 loadAll（合并后的唯一刷新落点）');
  for (const l of LANGS) {
    const d = read(`src/i18n/parts/lanshare.${l}.js`);
    ok(!/syncAllBtn\s*:/.test(d), `★ lanshare.${l}.js 清掉 syncAllBtn 死键`);
    ok(/allUpdated\s*:/.test(d), `★ lanshare.${l}.js 保留 allUpdated（同步成功反馈复用）`);
  }
}

/* ══════ 2. 紧凑筛选器：compact 隔离 + v-if 互斥 + 方案要点落地 ══════ */
section('2. SearchFilters / SearchPage：紧凑版落地且主窗零影响');
{
  const sf = read('src/components/SearchFilters.vue');
  const sfTpl = seg(sf, 'template');
  const sfScript = seg(sf, 'script');
  const sfStyle = seg(sf, 'style');
  ok(/compact:\s*\{\s*type:\s*Boolean/.test(sfScript), '★ SearchFilters 声明 compact prop（默认 false）');
  // ★ 密度切换只改容器类：两版共用同一份字段标记，不双份挂载、不用 [hidden] 叠加。
  //   同时锁住「六个筛选项各只有一处渲染分支」—— 为两版各抄一遍控件就是清单分叉的开始。
  ok(
    /:class="compact \? 'card sf-compact' : 'card search-filters'"/.test(sfTpl),
    '★ 密度切换只切容器类（不双份挂载、不用 hidden）'
  );
  {
    const branches = (sfTpl.match(/f === '/g) || []).length;
    ok(branches === 6, `★ 六个筛选项各只有一处渲染分支（得 ${branches}，期望 6；两版共用不复制控件）`);
  }
  ok(/sf-compact/.test(sfTpl), '★ 紧凑根节点 .sf-compact 存在');
  // 触摸目标 44px 由 --hero-h 单一来源提供（Beta.366 抽变量，此前两处各写 44px 字面值）。
  // 这里同时锁「变量定义在 44px」与「输入框、按钮都读它」，避免只改一处导致高度错位。
  ok(
    /sf-hero/.test(sfTpl) && /--hero-h:\s*44px/.test(sfStyle),
    '★ 主搜索条独立成段（.sf-hero / --hero-h: 44px 触摸目标）'
  );
  {
    const uses = (sfStyle.match(/height:\s*var\(--hero-h\)/g) || []).length;
    ok(uses === 2, `★ 搜索框与主按钮共用 --hero-h（得 ${uses} 处，期望 2；不各写 44px）`);
  }
  ok(/name="search"/.test(sfTpl), '★ 主搜索条左侧 search 图标');
  ok(/:focus-within/.test(sfStyle), '★ 焦点态只换边框（focus-within → accent，不画外扩辉光）');
  ok(/<div v-if="!compact" class="sf-row">/.test(sfTpl), '★ 紧凑版不在筛选卡内重复渲染搜索框');
  ok(/sf-c-grid/.test(sfTpl) || /sf-c-grid/.test(sfStyle), '★ 连续两列网格 .sf-c-grid');
  ok(/56px/.test(sfStyle), '★ 标签定宽 56px（左沿对齐，不随文案伸缩）');
  ok(/sf-c-chip/.test(sfTpl), '★ 已生效条件 chip 汇总渲染');
  ok(/sf-c-plus/.test(sfTpl), '★ 折叠区 +n 披露渲染');
  ok(/activeSummary/.test(sfTpl), '★ 计数带语境（共 N 项 · 已生效 M 项），不裸显数字');
  ok(/scrollHeight/.test(sfScript) && /--more-h/.test(sf), '★ 折叠高度按 scrollHeight 动态写入 --more-h（不写死）');
  /* ★ CloseBook.401：折叠按钮已抽成全局 <CollapseToggle>（用户要求与分区页字段统计同设计），
   *   aria-expanded / aria-controls 由**组件本体**渲染，调用方只负责传 controls 与文案。
   *   断言因此拆两半：组件必须真的输出这两个属性；调用方必须把 controls 传进去
   *   （只留组件、调用方忘了传 → aria-controls 不出，读屏不知道控制的是哪一块）。 */
  const ctSrc = read('src/components/CollapseToggle.vue');
  ok(
    /aria-expanded=/.test(ctSrc) && /aria-controls=/.test(ctSrc),
    '★ CollapseToggle 本体渲染 aria-expanded / aria-controls'
  );
  ok(
    /<CollapseToggle[\s\S]{0,320}?controls="sf-c-more"/.test(sfTpl),
    '★ 紧凑筛选器给折叠按钮传了 controls="sf-c-more"（指向折叠区 id）'
  );
  ok(/focus-visible/.test(sfStyle), '★ 紧凑按钮补 :focus-visible 可见 outline');
  ok(/prefers-reduced-motion/.test(sfStyle), '★ 支持 prefers-reduced-motion（关过渡但终态正确）');
  ok(/aria-label/.test(sfTpl) && /title=/.test(sfTpl), '★ chip 移除按钮同时带 aria-label + title');
  ok(
    /export const SEARCH_FILTER_KEYS\s*=\s*Object\.freeze\(\s*\['date',\s*'region',\s*'category',\s*'tag',\s*'field',\s*'origin'\]/.test(sf),
    '★ 筛选清单仍是唯一冻结常量（顺序不变，页面不重写）'
  );

  const sp = read('src/pages/SearchPage.vue');
  const spTpl = seg(sp, 'template');
  ok(/:compact\s*=/.test(spTpl), '★ SearchPage 传入 :compact（启用紧凑版）');
  ok(/sw-export-group/.test(spTpl), '★ 导出组收进结果区 .sw-export-group（与结果语义归位）');
  ok(/sw-count/.test(spTpl), '★ 结果计数改左对齐大数字 .sw-count');
  ok(!/sw-results-bar/.test(spTpl), '★ 去掉装饰性左右细线 .sw-results-bar');
  ok(/class="dim list-meta"/.test(spTpl), '★ 计数行保留 class="dim list-meta"（standardize 硬校验口径）');
  ok(/v-else-if/.test(spTpl), '★ 结果 / 空 / 未搜索用 v-if 互斥分支（Pager 不再常驻叠加）');
  // Beta.370：三个并列 btn-sm 导出按钮合并为文档页/共享页共用的单个 ShareMenu 下拉。
  // 事实变化 → 判据如实改写（同 Beta.358/359 先例），不是删断言放松规格；
  // 「beta358 契约不破」的精神是「导出功能不删 + 窄窗不挤」，单下拉更满足，故换依据。
  // ★ 负向锁跑在剥 HTML 注释文本上：SearchPage 的 Beta.370 说明注释里留有旧 @click="exportPack" 字样，
  //   seg() 返回的模板段未剥注释，不剥会被注释骗绿。
  const spTplNoComment = spTpl.replace(/<!--[\s\S]*?-->/g, '');
  const expBtns = spTplNoComment.match(/<button[^>]*@click="export\w+"[^>]*>/g) || [];
  ok(expBtns.length === 0, `★ 反向锁：三个并列导出按钮已并入下拉（实得 ${expBtns.length}）`);
  ok(
    /<ShareMenu[^>]*size="sm"/.test(spTplNoComment),
    '★ 导出组改用三处共用的 ShareMenu 下拉（size="sm"，窄窗更省横向空间）'
  );
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 旧 md 导出已删除，Markdown 导出改由 @export-stdmd（标准 Markdown）承担；三项导出证明换依据 */
  ok(
    /@export-pack=/.test(spTplNoComment) && /@export-stdmd=/.test(spTplNoComment) && /@export-pdf=/.test(spTplNoComment),
    '★ 文档包 / 标准 Markdown / PDF 三项导出功能全部保留（beta358 功能不删的契约不破）'
  );

  const pp = read('src/pages/PostsPage.vue');
  ok(!/compact/.test(seg(pp, 'template')), '★ 「所有文档」页零 compact（主窗不受紧凑改造影响）');

  for (const l of LANGS) {
    const d = read(`src/i18n/parts/search.${l}.js`);
    ok(/activeSummary\s*:/.test(d) && /noFilters\s*:/.test(d), `★ search.${l}.js 新增 activeSummary / noFilters 文案`);
  }
  // 繁体 = 简体逐字转字形
  {
    const cnSrc = read('src/i18n/parts/search.zh-CN.js');
    const twSrc = read('src/i18n/parts/search.zh-TW.js');
    const val = (s, k) => (new RegExp(`\\b${k}:\\s*'([^']*)'`).exec(s) || ['', ''])[1];
    for (const k of ['activeSummary', 'noFilters']) {
      const cn = val(cnSrc, k),
        tw = val(twSrc, k);
      ok(!!cn && tw === toTw(cn), `★ search.${k} 繁体 = 简体逐字转字形`);
    }
  }
}

/* ══════ 3. 标识色不是圆形：--radius-dot 单一来源 + 真圆控件保留 ══════ */
section('3. 色块形制：圆角方块单一来源，真正应圆的控件不动');
{
  const comp = read('src/styles/components.css');
  const tax = read('src/pages/Taxonomy.vue');
  ok(/--radius-dot\s*:/.test(comp), '★ 定义 --radius-dot 共享变量（色块圆角单一来源）');
  const region = (comp.match(/\.region-dot\s*\{[^}]*\}/) || [''])[0];
  ok(/border-radius:\s*var\(--radius-dot\)/.test(region), '★ .region-dot 改用 --radius-dot（不再被 8px 钳成正圆）');
  ok(!/border-radius:\s*var\(--radius-sm\)/.test(region), '★ .region-dot 不再用 --radius-sm');
  const taxDot = (tax.match(/\.dot\s*\{[^}]*\}/) || [''])[0];
  ok(/border-radius:\s*var\(--radius-dot\)/.test(taxDot), '★ Taxonomy 标识色 .dot 同步改用 --radius-dot');
  ok(/wire[^\n]*--radius-dot|--radius-dot:\s*0/.test(comp), '★ wire 方角语义覆盖（--radius-dot: 0）');
  // 举一反三：真正代表状态/交互的圆形控件必须保留
  const cp = read('src/components/ColorPicker.vue');
  ok(/border-radius:\s*50%/.test(cp), '（依据）取色器拖动柄仍为圆形（交互控件，不误改）');
  const stats = read('src/components/home/StatCards.vue');
  ok(/border-radius:\s*50%/.test(stats), '（依据）首页状态点仍为圆形（状态语义，不误改）');
}

/* ══════ 4. 三套浅色主题：UI 边界对比度现取现算达标 ══════ */
section('4. forest / latte / aqua：控件边界不再糊，文字对比度不回退');
{
  const css = read('src/styles/themes.css');
  const OLD = {
    forest: { bg: '#eef2e9', border: '#bccdb0', 'border-strong': '#9fb18f' },
    latte: { bg: '#f5efe6', border: '#d9cbb8', 'border-strong': '#c4b19a' },
    aqua: { bg: '#eef6f5', border: '#bcd8d4', 'border-strong': '#9cc4bf' }
  };
  const PAIRS = [
    ['text', 'bg'],
    ['text', 'surface'],
    ['text', 'surface-2'],
    ['text', 'surface-3'],
    ['text-2', 'surface'],
    ['text-2', 'surface-2'],
    ['text-2', 'surface-3'],
    ['text-3', 'bg'],
    ['text-3', 'surface'],
    ['text-3', 'surface-2'],
    ['text-3', 'surface-3'],
    ['accent', 'bg'],
    ['accent', 'surface'],
    ['accent', 'surface-2'],
    ['accent', 'accent-weak'],
    ['accent-hover', 'surface-2'],
    ['accent-text', 'accent'],
    ['danger', 'surface'],
    ['ok', 'surface'],
    ['warn', 'surface']
    /* ★ Beta.372：mark-text/mark-bg 已从本「全 ≥4.5」表摘出。
     *   Beta.369 时高亮是「反相 --surface」派生值，能现算进这张通用 AA 表；
     *   Beta.372 用户拍板改为「反相 --accent + 文字保留 = 高亮反相色」，互补色对对比度低
     *   （8/9 套 < 4.5），用户明知并接受 —— 不能再拿主题文字 AA 表去锁它。
     *   高亮的色相现算与低对比已知限制由 beta372 / beta369 契约专门守护（单一来源）。 */
  ];
  for (const t of NEW_LIGHT) {
    const v = cssVars(themeBlock(css, t));
    for (const [k, old] of Object.entries(OLD[t])) {
      ok(!!v[k] && v[k].toLowerCase() !== old, `★ ${t} --${k} 已调深（不再等于旧值 ${old}）`);
    }
    ok(v['scroll-thumb'] === v['border-strong'], `★ ${t} --scroll-thumb 仍跟随 --border-strong`);
    // 表面层级保持不变（只压暗 bg / border / border-strong，不动 surface 四级）
    for (const k of ['surface', 'surface-2', 'surface-3']) {
      ok(HEX.test(v[k] || ''), `（依据）${t} --${k} 仍是合法色值（四级表面未被改动）`);
    }
    /* ★ Beta.367：--bg / --surface 的阈值从 1.15 降到 1.03 ★
     * 起因：用户要求「几款新浅色主题的背景底色应当接近白色，可以学商务明亮的做法」。
     * 而 1.15 这条**连基准主题 light 自己都过不了**（light: bg #f4f5f7 / surface #ffffff
     * = 1.091），说明它不是「学 light」的合理门槛，而是一条误设的绝对值。
     *
     * 这条断言真正要守的是「页面底与卡片底不是同一种白，卡片能浮起来」。
     * 而边界可辨其实**由 --border 承担**（border/surface ≥ 2.6 那条才是主力，
     * 且卡片还有 --shadow），不靠 bg 自身的色差。
     * 故阈值改为 1.03：能拦住「bg 与 surface 写成同一个值」这种真错误，
     * 又不与「接近白色」的要求打架。border 两条阈值一字未动。 */
    const pairs = [
      ['border', 'surface', 2.6],
      ['border-strong', 'surface', 3.0],
      ['bg', 'surface', 1.03]
    ];
    for (const [a, b, lim] of pairs) {
      const r = cr(v[a], v[b]);
      ok(r >= lim, `★ ${t} ${a}/${b} 现算 ${r.toFixed(2)}:1 ≥ ${lim}:1（控件边界可辨）`);
    }
    let min = Infinity;
    const bad = [];
    /* ★ Beta.372：本表只验主题「文字 / 语义色」对比度，高亮派生色不再掺入。
     *   Beta.369 时高亮是「反相 --surface」派生值，曾就地现算进这张通用 AA 表；
     *   Beta.372 改为「反相 --accent + 文字保留 = 高亮反相色」，互补色对对比度低
     *   （8/9 套 < 4.5），用户明知并接受。旧版按 --surface 现算的 invH / markBg /
     *   markText / pick 是错基准死代码，按 no-duplicate-code 彻底删除；
     *   高亮语义由 beta369 / beta372 契约单一来源守护。 */
    for (const [a, b] of PAIRS) {
      const ca = v[a],
        cb = v[b];
      if (!HEX.test(ca || '') || !HEX.test(cb || '')) {
        bad.push(`${a}/${b}(缺值)`);
        continue;
      }
      const r = cr(ca, cb);
      min = Math.min(min, r);
      if (r < 4.5) bad.push(`${a}/${b}=${r.toFixed(2)}`);
    }
    ok(
      bad.length === 0,
      `★ ${t} 文字/语义色 ${PAIRS.length} 组仍全 ≥ 4.5:1（最低 ${Number.isFinite(min) ? min.toFixed(2) : 'N/A'}:1）` +
        (bad.length ? ' → ' + bad.slice(0, 5).join(' | ') : '')
    );
  }
  // 基线主题逐字不动（只改三套浅色，light/dark/dusk 零漂移）
  const BASE = {
    light: { bg: '#f4f5f7', border: '#e4e7ec' },
    dark: { bg: '#101216', border: '#2a2f3a' },
    dusk: { bg: '#1b2029', border: '#3a4351' }
  };
  for (const [t, want] of Object.entries(BASE)) {
    const v = cssVars(themeBlock(css, t));
    for (const [k, val] of Object.entries(want)) {
      ok((v[k] || '').toLowerCase() === val, `★ 基线 ${t} --${k} 逐字保留 ${val}（未漂移）`);
    }
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.460 · 预览页是 Beta.360 一次性探索产物、本就不在仓库：改为相对仓库定位（root 上一级产物空间），存在才校验同源、缺失打印跳过原因——避免硬编码 /workspace 绝对路径在 CI 干净 clone 下 ENOENT 崩溃。断言本体不变，产物在时仍严格校验。 */
  const previewPath = path.join(root, '..', '主题阵容-配色探索.html');
  if (existsSync(previewPath)) {
    const preview = readFileSync(previewPath, 'utf8');
    const SYNC = {
      forest: ['#eef2e9', '#bccdb0', '#9fb18f'],
      latte: ['#f5efe6', '#d9cbb8', '#c4b19a'],
      aqua: ['#eef6f5', '#bcd8d4', '#9cc4bf']
    };
    for (const [t, olds] of Object.entries(SYNC)) {
      const v = cssVars(themeBlock(css, t));
      for (const [k, old] of [['bg', olds[0]], ['border', olds[1]], ['border-strong', olds[2]]]) {
        ok(
          !preview.includes(`"${k}":"${old}"`) && preview.includes(`"${k}":"${v[k]}"`),
          `★ 预览页 ${t} 的 ${k} 与产品 CSS 同源（旧值退场、新值同源）`
        );
      }
    }
  } else {
    console.log('  （跳过）一次性探索预览页不在产物空间，同源断言仅在本地有该产物时校验');
  }
}

done();
