/**
 * Beta.359 「分享 → 导出」+ 图标改 upload + 全局搜索页真实截图 契约测试
 * （先红后绿，需经活性变异验证）
 *
 * 【用户需求（原话）】
 *   「把文档页面与局域共享页面的分享按钮改为导出并修改图标。给全局搜索页面截图。」
 *
 * 【规格拍板（AskUserQuestion，不得自行改动）】
 *   q-0 图标 = 「upload（推荐）」：与设置页 settings.packExport / 搜索页 search.exportPack
 *       全站一致，gen-icons 已登记，零新增图标。
 *   q-1 文案 = 「复用 common.export（推荐）」：12 语零新增，顺手清掉 post 域
 *       share / shareTitle 两组死键（12 语 × 2）。
 *   q-2 截图 = 「真实窗口 --shot（推荐）」：跑项目自带截图管线拍独立搜索窗。
 *
 * 【源码级摸底结论（已核实，不是猜测）】
 *   ① 两处「分享按钮」其实是同一个组件 src/components/post/ShareMenu.vue 的触发器：
 *      文档详情页 PostView.vue:45、局域共享详情页 LanShare.vue:186。下拉两项本来就是
 *      「导出 Markdown / 导出 PDF」，故「分享」名不副实 → 改为「导出」是正名，
 *      改一处即得两处（no-duplicate-code 单一来源）。
 *   ② 触发器现状：Icon name="share"、title 用 post.shareTitle（带 {n}）、
 *      aria-label 与 sm 形态可见文字用 post.share。
 *   ③ share 图标全仓 src/ 仅此一处使用；upload 在 gen-icons.mjs:99 / icon-antd.js 已登记。
 *   ④ 12 语 post.* 各含 share / shareTitle 两键（仅 ShareMenu 引用）；12 语 common.* 均含 export。
 *   ⑤ standardize.test.mjs:2656 硬断言「分享下拉仍用 share 图标」——属规格变更导致的
 *      过时判据，必须如实换依据（同 Beta.358 改写 6 份契约先例），不是放松规格。
 *   ⑥ 4 份 .e2e.cjs / .check.cjs 实机取证脚本按「分享」文案定位按钮，不在 npm test
 *      编排内；按交付流程 §5「不改测试断言样板」本轮不动，如实登记为已知限制。
 *
 * 【后续演进（Beta.370，不影响本契约历史结论）】
 *   下拉由两项扩为三项（新增「导出文档包」post.exportPack，12 语），搜索页三个并列
 *   导出按钮合并进同一个 ShareMenu。故 §2 的 t() 白名单如实补进 post.exportPack，
 *   并把 /t\(/ 收紧为 /\bt\(/（防 emit 事件名 'export-pack' 结尾误判为翻译调用）。
 *   q-1「触发器文案改 common.export、12 语零新增」是 Beta.359 当时那个动作的结论，
 *   与本轮「新增一项菜单」是两个独立动作，二者不矛盾。
 *
 * 【后续演进（Beta.372，不影响本契约历史结论）】
 *   搜索页三个并列导出按钮并入 ShareMenu 后，搜索域 12 语的
 *   search.exportPack / exportMd / exportPdf 三键已零引用，本轮全部清理。
 *   q-0 里「搜索页 search.exportPack」仅指 Beta.359 当时的图标一致性依据，
 *   属历史规格记录而非现存键；现状以 post.exportPack（文档包）及 post.exportMd / Pdf 为准。
 *
 * 【断言活性】负向锁一律跑在剥注释文本上；既有契约改写的正向锁要求「真读源码变量」
 *   （smSrc2 = read(...)），防止注释里提一嘴就骗绿（Beta.358 独立评审 Minor 的教训）。
 *   t() key 白名单锁同时证明「文案已改 + 零新增域」（Beta.370 白名单如实扩充 post.exportPack）。
 *
 * 运行：node electron/verify/beta359-share-to-export.test.mjs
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
  } catch {
    return '';
  }
};

/** 剥块注释 / HTML 注释 / 行注释（只用于 .vue 组件：那里 <!-- --> 是真实注释边界）。
 *  行注释统一用 [ \t]* 而非 \s* —— \s 含换行，在 m 模式下会跨行吞噬「空行+注释行」。 */
const strip = s =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^[ \t]*\/\/.*$/gm, '');
/** 只剥 JS 注释，用于 .mjs / .js / .cjs 契约与脚本的元断言。
 *  ★ 绝不能套用 strip：脚本里出现 <!-- 字面量（Vue 模板字符串 / 正则）时，
 *    非贪婪 HTML 注释匹配会把两个 --> 之间的真实代码整段吞掉（本轮踩过，202742→100304）。 */
const stripJs = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
const tplOf = src => {
  const m = /<template>([\s\S]*)<\/template>/.exec(src);
  return m ? strip(m[1]) : '';
};
const scriptOf = src => {
  const m = /<script setup>([\s\S]*?)<\/script>/.exec(src);
  return m ? strip(m[1]) : '';
};

const SM_PATH = 'src/components/post/ShareMenu.vue';
const smRaw = read(SM_PATH);
const smTpl = tplOf(smRaw);
const smScript = scriptOf(smRaw);
const smAll = strip(smRaw);

const pvRaw = read('src/pages/PostView.vue');
const lsRaw = read('src/pages/LanShare.vue');
const pvStrip = strip(pvRaw);
const lsStrip = strip(lsRaw);

const genIcons = stripJs(read('scripts/gen-icons.mjs'));
const iconSrc = stripJs(read('src/components/icon-antd.js'));
const runTests = read('scripts/run-tests.mjs');
const standardizeRaw = read('electron/verify/standardize.test.mjs');
const stdStrip = stripJs(standardizeRaw);
const themeTrans = stripJs(read('electron/verify/theme-transition.test.mjs'));

const partsDir = path.join(ROOT, 'src/i18n/parts');
const LANGS = readdirSync(partsDir)
  .filter(f => /^common\..+\.js$/.test(f))
  .map(f => f.replace(/^common\.|\.js$/g, ''));

/* ═════════════ 0. 基础：文件真实非空（防空文件把反向锁骗绿） ═════════════ */
section('0. 依据：组件与字典真实读到');
{
  ok(smRaw.length > 500, `（依据）ShareMenu.vue 真实读到且非空（实得 ${smRaw.length} 字符）`);
  ok(LANGS.length === 12, `（依据）i18n 共 ${LANGS.length} 语字典`);
  ok(pvRaw.length > 500 && lsRaw.length > 500, '（依据）PostView / LanShare 两页真实读到');
  ok(standardizeRaw.length > 5000, '（依据）standardize.test.mjs 真实读到');
}

/* ═════════════ 1. 触发器图标：share → upload（零新增图标） ═════════════ */
section('1. 触发器图标改 upload');
{
  ok(/<Icon\s+name="upload"/.test(smTpl), '★ 触发器图标改为 name="upload"（与全站导出按钮一致）');
  ok(!/name="share"/.test(smTpl), '★ 反向锁：ShareMenu 模板零 name="share"（旧节点互联图标已清除）');
  ok(!/<svg\b/i.test(smTpl), '★ 反向锁：触发器零内联 svg（AGENTS.md §4.5 图标只用图标库）');
  // upload 是既有登记，不是本轮新增
  ok(/^\s*upload\s*:/m.test(genIcons), '★ upload 已在 gen-icons.mjs 登记（零新增图标）');
  ok(/["']?upload["']?\s*:/.test(iconSrc), '★ upload 已在 icon-antd.js 产物登记');
  // 图标库是「全集」定义，share 键保留不算死代码（删它要重生成 icon-antd.js 产物，
  // 属无谓扩大）；本轮只改引用它的那个触发器。
  ok(
    /^\s*share\s*:\s*\['antd'/m.test(genIcons),
    '★ 边界锁：gen-icons.mjs 仍保留 share 图标定义（图标库全集，不擅自删）'
  );
}

/* ═════════════ 2. 文案：三处统一复用 common.export（零新增 i18n） ═════════════ */
section('2. 触发器文案统一 common.export');
{
  const exportHits = (smTpl.match(/t\('common\.export'\)/g) || []).length;
  ok(exportHits >= 3, `★ title / aria-label / sm 可见文字三处都走 t('common.export')（实得 ${exportHits} 处）`);
  ok(
    !/post\.shareTitle|post\.share\b/.test(smAll),
    '★ 反向锁：ShareMenu 零 post 域 share 与 shareTitle 引用（旧文案已清）'
  );
  // 白名单锁：组件里所有 t() key 都必须是白名单键。
  // ★ \b 不能省：emit('export-pack' ...) 结尾的 't(' 会被宽松的 /t\(/ 误当成翻译调用，
  //   把事件名混进 key 列表报假红（Beta.370 首轮实测踩过）。
  // ★ Beta.370：下拉新增「导出文档包」项，post.exportPack 是合法新增键，白名单如实扩充；
  //   「零新增 i18n」的旧措辞不再成立（该键确为本轮新增），故改称「零新增域」。
  const tKeys = [...smAll.matchAll(/\bt\(\s*'([^']+)'/g)].map(m => m[1]);
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 导出格式，key 白名单显式登记 post.exportTxt */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 新增标准 Markdown 导出格式，key 白名单显式登记 post.exportStdMd（同 Beta.450 登记 exportTxt 的惯例） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 旧 md 导出已删除（post.exportMd 键移除），白名单同步去掉 post.exportMd */
  const ALLOWED = ['common.export', 'post.exportPack', 'post.exportTxt', 'post.exportPdf', 'post.exportStdMd'];
  ok(
    tKeys.length > 0 && tKeys.every(k => ALLOWED.includes(k)),
    `★ 组件 t() key 全在白名单（零新增域；实得 ${[...new Set(tKeys)].join('、') || '空'}）`
  );
  // 无障碍双线索（ui-theme-rules §8）：纯图标按钮 aria-label + title 都不得缺
  ok(/:aria-label="t\('common\.export'\)"/.test(smTpl), '★ 纯图标按钮仍带 aria-label（读屏线索）');
  ok(/:title="t\('common\.export'\)"/.test(smTpl), '★ 纯图标按钮仍带 title（悬停线索）');
  ok(/:aria-expanded="open"/.test(smTpl) && /aria-haspopup="menu"/.test(smTpl), '★ 下拉语义 ARIA 保留');
}

/* ═════════════ 3. i18n：12 语死键清零 + 既有键不误删 ═════════════ */
section('3. 12 语 post 域死键清零 / common.export 保留');
{
  const deadKeys = [];
  const missExport = [];
  const missMdPdf = [];
  for (const l of LANGS) {
    const postS = stripJs(read(`src/i18n/parts/post.${l}.js`));
    if (/^\s*share\s*:/m.test(postS) || /^\s*shareTitle\s*:/m.test(postS)) deadKeys.push(l);
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 旧 exportMd 已删；保留 exportPdf 且新增 exportStdMd 作为 Markdown 导出 */
    if (/^\s*exportMd\s*:/m.test(postS) || !/^\s*exportPdf\s*:/m.test(postS) || !/^\s*exportStdMd\s*:/m.test(postS)) missMdPdf.push(l);
    const commonS = stripJs(read(`src/i18n/parts/common.${l}.js`));
    if (!/^\s*export\s*:/m.test(commonS)) missExport.push(l);
  }
  ok(
    deadKeys.length === 0,
    `★ 12 语 post 域 share / shareTitle 死键全部清除${deadKeys.length ? ' → 残留：' + deadKeys.join('、') : ''}`
  );
  ok(
    missExport.length === 0,
    `★ 12 语 common.export 全部保留（复用既有键，零新增）${missExport.length ? ' → 缺失：' + missExport.join('、') : ''}`
  );
  ok(
    missMdPdf.length === 0,
    `★ 12 语 post 旧 exportMd 零残留 / exportPdf + exportStdMd 保留${missMdPdf.length ? ' → 异常：' + missMdPdf.join('、') : ''}`
  );
  // 繁体是简体逐字转字形（导出 → 導出），不做台湾化意译；二者本就不同形，
  // 故这里锁「各自是正确字形」，而不是「相等」（相等反而是简体复制的坏味道）。
  const cnExport = /export:\s*'([^']+)'/.exec(stripJs(read('src/i18n/parts/common.zh-CN.js')));
  const twExport = /export:\s*'([^']+)'/.exec(stripJs(read('src/i18n/parts/common.zh-TW.js')));
  ok(
    !!cnExport && cnExport[1] === '导出' && !!twExport && twExport[1] === '導出',
    '★ 繁简 common.export 各自是正确字形（导出 / 導出，逐字转字形而非同字复制）'
  );
}

/* ═════════════ 4. 两处页面仍复用同一组件（零另写一套按钮） ═════════════ */
section('4. 文档页 / 局域共享页仍复用单一来源');
{
  const importRe = /import ShareMenu from '\.\.\/components\/post\/ShareMenu\.vue'/;
  ok(/<ShareMenu\b/.test(pvStrip) && importRe.test(pvStrip), '★ 文档详情页仍挂同一个 ShareMenu');
  ok(/<ShareMenu\b/.test(lsStrip) && importRe.test(lsStrip), '★ 局域共享详情页仍挂同一个 ShareMenu');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 旧 @export-md 已删除，Markdown 导出改由 @export-stdmd（标准 Markdown）；PDF 绑定不变 */
  ok(
    /@export-stdmd="exportOneStdMd"/.test(pvStrip) && /@export-pdf="exportOnePdf"/.test(pvStrip),
    '★ 文档页 标准 Markdown + PDF 导出事件绑定保留（功能不回归）'
  );
  ok(
    /@export-stdmd="exportShared\('stdmd'\)"/.test(lsStrip) && /@export-pdf="exportShared\('pdf'\)"/.test(lsStrip),
    '★ 局域共享页 标准 Markdown + PDF 导出事件绑定保留（走 share:exportDoc 而非本机通道）'
  );
  ok(
    !/name="share"/.test(pvStrip) && !/name="share"/.test(lsStrip),
    '★ 反向锁：两页零 name="share" 图标（没有另写一套分享按钮）'
  );
  ok(
    !/post\.shareTitle|post\.share\b/.test(pvStrip) && !/post\.shareTitle|post\.share\b/.test(lsStrip),
    '★ 反向锁：两页零 post 域分享文案引用'
  );
  ok(/:busy="exporting"/.test(lsStrip), '★ 局域共享页 busy 忙碌态仍传给组件');
}

/* ═════════════ 5. 组件功能不回归（下拉 / 顺序 / 定位 / 键盘 / 主题） ═════════════ */
section('5. ShareMenu 功能不回归');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 旧 post.exportMd 已删；顺位改断「标准 Markdown 在 PDF 前」 */
  const iMd = smScript.indexOf("t('post.exportStdMd')");
  const iPdf = smScript.indexOf("t('post.exportPdf')");
  ok(iMd >= 0 && iPdf >= 0 && iMd < iPdf, '★ ACTIONS 仍是「标准 Markdown 在前、导出 PDF 在后」');
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.441 · 用户「应当使用对应格式图标」：本行原断言「两项图标仍是 file-text / file」，那是 359 的旧事实；现改为断「从 DOC_FORMAT_ICON 取形」，格式形本身（file-markdown / file-pdf）由 beta441 契约守，避免同一事实两处断言
  ok(/icon:\s*DOC_FORMAT_ICON\.stdmd/.test(smScript) && /icon:\s*DOC_FORMAT_ICON\.pdf/.test(smScript), '★ 标准 Markdown 与 PDF 仍各有自己的格式图标（改写为 DOC_FORMAT_ICON.stdmd）');
  ok(/defineEmits\(\[[\s\S]*?'export-stdmd'[\s\S]*?\]\)/.test(smScript) && /'export-pdf'/.test(smScript), '★ export-stdmd / export-pdf 两个 emit 声明保留');
  ok(/<Teleport to="body">/.test(smTpl), '★ 弹层仍 Teleport 到 body（不受 sticky 页头影响）');
  ok(/role="menu"/.test(smTpl) && /role="menuitem"/.test(smTpl), '★ 弹层 menu / menuitem 语义保留');
  ok(/const triggerClass = computed/.test(smScript), '★ triggerClass 仍按 size 计算（两种形态）');
  ok(/'btn btn-icon'/.test(smScript) && /'btn btn-sm'/.test(smScript), '★ icon / sm 两个形态类名都保留');
  ok(/props\.busy/.test(smScript), '★ busy 忙碌态仍禁用触发器（防重复提交）');
  ok(/function onKey\(/.test(smScript) && /ArrowDown|Escape|Tab/.test(smScript), '★ 键盘导航（上下/ESC/Tab）保留');
  ok(/zIndex:\s*'var\(--z-dropdown\)'/.test(smScript), '★ 弹层层级走全局 z-index 刻度（不写死数字）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 导出面板改挂 .ctx-menu：颜色变量改从菜单档那一份查，组件侧不再自带颜色 */
  const ctxSkin = (smRaw && read('src/components/ContextMenu.vue').match(/\.ctx-menu \{([\s\S]*?)\n\}/) || ['', ''])[1];
  ok(
    /var\(--surface\)/.test(ctxSkin) && /var\(--text\)/.test(ctxSkin) && /class="ctx-menu share-popup"/.test(smRaw),
    '★ 弹层颜色走主题变量（经 .ctx-menu 菜单档，全主题通吃）'
  );
  // CSS 类名与组件文件名是内部标识，不擅自改（防牵动大量契约）
  ok(/share-menu|share-popup|share-option/.test(smRaw), '★ 边界锁：share-* CSS 类名保留（内部标识，不是用户可见文案）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 导出面板改挂 .ctx-menu，theme-transition 清单里由 'ctx-menu' 代表菜单档；不再要求单独出现 share-popup */
  ok(/'ctx-menu'/.test(themeTrans), '★ 边界锁：theme-transition 的菜单档类名判据仍成立（由 .ctx-menu 代表，零回归）');
}

/* ═════════════ 6. 既有契约如实改写（元断言：真读源码，不是注释字样） ═════════════ */
section('6. standardize 过时图标断言已如实换依据');
{
  // 反向锁：旧的「正向断言 ShareMenu 用 share 图标」已删。
  // 注意 standardize 另有一条反向断言「其它局域共享组件不再用 share 图标」（ok(!/...)），
  // 那条应保留；本正则要求 ok( 后直接是正则字面量，不会误伤 ok(!/...)。
  ok(
    !/ok\(\s*\/<Icon name="share"\/\.test\(/.test(stdStrip),
    '★ standardize 不再正向断言 ShareMenu 用 share 图标（规格变更 → 依据更新）'
  );
  // 正向锁：新判据必须真读组件源码变量 smSrc2，而不是注释里提一嘴或写死 true
  ok(
    /ok\(\s*\/<Icon name="upload"\/\.test\(smSrc\d*\)/.test(stdStrip),
    '★ standardize 新增 upload 正向判据且真读 ShareMenu.vue 源码'
  );
  // 锁到「read 的目标就是 ShareMenu.vue」：只锁 read( 会被「改读别的文件」骗绿
  // （独立只读评审 Minor）。
  ok(
    /const smSrc2\s*=\s*read\([\s\S]{0,120}ShareMenu\.vue/.test(stdStrip),
    '★ standardize 仍真读 ShareMenu.vue 源码（不是只删旧串 / 注释字样 / 改读别处骗绿）'
  );
  // 既有成果不得回退：这些护栏在 standardize 里必须还在
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · standardize 锚点随 md→stdmd 更新 */
  ok(/t\('post\.exportStdMd'\)/.test(stdStrip), '★ standardize 仍锁 ACTIONS 顺序（导出标准 Markdown 在前）');
  ok(/<Teleport to="body">/.test(stdStrip), '★ standardize 仍锁 Teleport 到 body');
  // 直接定位事件绑定字面：不能用 [<ShareMenu[^>]*]，源文本是正则字面量自带 > 字符，
  // 会把 [^>]* 提前截断造成假红（本轮踩过）。
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · standardize 共享导出锚点随 md→stdmd 更新 */
  ok(
    /@export-stdmd="exportShared/.test(stdStrip) && /@export-pdf="exportShared/.test(stdStrip),
    '★ standardize 仍锁两处 ShareMenu 复用（导出走 share:exportDoc）'
  );
}

/* ═════════════ 7. 边界锁：e2e/check 断言样板未被顺手改动 ═════════════ */
section('7. 不改测试断言样板（如实登记为已知限制）');
{
  const e2e1 = stripJs(read('electron/verify/post-share-export.e2e.cjs'));
  const e2e2 = stripJs(read('electron/verify/lan-sharemenu.check.cjs'));
  const e2e3 = stripJs(read('electron/verify/share-export-fix.check.cjs'));
  const e2e4 = stripJs(read('electron/verify/post-export.e2e.cjs'));
  ok(e2e1.length > 500 && e2e2.length > 500, '（依据）两份实机取证脚本真实读到');
  ok(
    /assert\(\s*\/分享\/\.test\(/.test(e2e1) && /assert\(\s*\/分享\/\.test\(/.test(e2e2),
    '★ 两份 e2e 仍按「分享」旧口径定位按钮（本轮按 §5 规矩不动，验收清单如实登记）'
  );
  ok(e2e3.length > 500 && e2e4.length > 500, '（依据）另两份 .check / .e2e 脚本保留未被删档');
  // 不含本契约在内的旧口径不在 npm test 编排里（避免全量门禁被实机脚本拖挂）。
  // 用正则抓 TESTS 数组体，而非 indexOf('];')——后者会被数组内任何含 ]; 的字符串截断。
  const testListBody = /const TESTS = \[([\s\S]*?)\n\];/.exec(runTests);
  ok(!!testListBody, '（依据）已定位 run-tests.mjs 的 TESTS 数组体');
  // 负向锁跑在剥注释文本上：数组体注释里若提及 .e2e.cjs 不该造成假红
  // （独立只读评审 Minor）。
  ok(
    !!testListBody && !/\.e2e\.cjs|\.check\.cjs/.test(stripJs(testListBody[1])),
    '★ 边界锁：npm test 编排未纳入 e2e/check 实机脚本（剥注释后判定，避免注释字样误报红）'
  );
}

/* ═════════════ 8. 元断言：注册 + 截图管线可用 ═════════════ */
section('8. 注册与截图管线依据');
{
  ok(
    /beta359-share-to-export\.test\.mjs/.test(runTests),
    '★ scripts/run-tests.mjs 已注册本契约（否则 npm test 不会跑它）'
  );
  const shots = stripJs(read('electron/shots.js'));
  ok(
    /getSearchWindow\(\)/.test(shots) && /capturePage\(\)/.test(shots),
    '★ 截图管线仍支持独立搜索窗（showSearchWindow + capturePage，--shot 拍搜索窗）'
  );
  ok(/SHOT_DIR/.test(shots), '★ 截图输出目录可配（SHOT_DIR 隔离，避免覆盖既有截图）');
  ok(/showSearchWindow\(\{ q:/.test(shots), '★ 截图管线的 search: 项走独立窗口（不是给主窗发 e2e:goto）');
}

done();
