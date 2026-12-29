/**
 * Beta.370 「导出下拉三处合一 + 单篇文档包 + 口令框统一」契约
 * （先红后绿，需经活性变异验证）
 *
 * 【用户需求（原话）】
 *   「全局搜索页的导出文档包、md、pdf按钮合并为一个下拉导出按钮，功能与文档页、
 *     共享页的导出按钮合并为同一个模块（相当于给当前文档页、共享页的按钮模块
 *     加一个导出文档包）」
 *
 * 【规格拍板（AskUserQuestion，不得自行改动）】
 *   q-0 「导出文档包」在文档页 / 局域共享页 = **导出当前这一篇**（不是整个库）。
 *        需新增单篇打包通道：文档页按 id 取本机文档、共享页把远端载荷交给主进程，
 *        都打成 .chilldocpack（带作者元信息、可选口令、L1/L2 签名）。
 *   q-1 三处统一走设置页那个**可选口令框**（PackPassModal mode=set，留空即不加密）。
 *        口令框收敛进共享模块，三处零重复；顺带修搜索页把 MouseEvent 当口令的 bug。
 *
 * 【源码级摸底结论（已核实，不是猜测）】
 *   ① 三处导出 UI 现状：
 *      - SearchPage.vue   .sw-export-group 三个并列 btn-sm（exportPack/Md/Pdf，批量按筛选）
 *      - PostView.vue / LanShare.vue  同一个 ShareMenu.vue 下拉（两项：MD/PDF，单篇）
 *      - SettingsPage.vue / DataSection.vue  四个并列按钮（导入/文档包/MD/PDF），
 *        文档包走 exportPackWithPass → PackPassModal。**不在本次合并范围**。
 *   ② ShareMenu.vue 是唯一可复用的「按钮模块」：文件名与 share-* CSS 类名是内部标识，
 *      Beta.359 起锁定保留，本轮继续沿用（no-duplicate-code 单一来源）。
 *   ③ 后端通道：pack:export 走 archpack.buildZipPack(db, filter, pass)，按 filter 批量；
 *      post:exportMd/Pdf 按 id 单篇；share:exportDoc 按渲染进程载荷单篇。
 *      **没有单篇 .chilldocpack 通道**，共享文档本机库里也没有记录 → 必须新增。
 *   ④ archpack.buildZipPack 里 manifest / L1 / L2 / ZIP 构造是唯一实现，
 *      本轮抽出 packFromPosts 核心，让批量与单篇共用，不复制一份。
 *   ⑤ i18n：12 语 post.exportMd/exportPdf 与 common.export 已存在；
 *      新增 post.exportPack（12 语），主进程 menu.packExportTitle/packFilter 复用、零新增。
 *   ⑥ 图标 folder 已在 gen-icons.mjs 登记（零新增图标）。
 *
 * 【断言活性】负向锁一律跑在剥注释文本上；正向锁要求「真读源码变量」。
 *
 * 运行：node electron/verify/beta370-export-menu-unified.test.mjs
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

/** 剥块注释 / HTML 注释 / 行注释（.vue 组件用） */
const strip = s =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^[ \t]*\/\/.*$/gm, '');
/** 只剥 JS 注释（.mjs / .js / .cjs 契约与脚本的元断言用） */
const stripJs = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
const tplOf = src => {
  const m = /<template>([\s\S]*)<\/template>/.exec(src);
  return m ? strip(m[1]) : '';
};
const scriptOf = src => {
  const m = /<script setup>([\s\S]*?)<\/script>/.exec(src);
  return m ? strip(m[1]) : '';
};

const SM = 'src/components/post/ShareMenu.vue';
const smRaw = read(SM);
const smTpl = tplOf(smRaw);
const smScript = scriptOf(smRaw);
const smAll = strip(smRaw);

const spRaw = read('src/pages/SearchPage.vue');
const spTpl = tplOf(spRaw);
const spScript = scriptOf(spRaw);
const spAll = strip(spRaw);
const pvRaw = read('src/pages/PostView.vue');
const pvTpl = tplOf(pvRaw);
const lsRaw = read('src/pages/LanShare.vue');
const lsTpl = tplOf(lsRaw);
const lsAll = strip(lsRaw);

const packIpc = stripJs(read('electron/ipc/pack.js'));
const expIpc = stripJs(read('electron/ipc/exports.js'));
const archSrc = stripJs(read('electron/services/archpack.js'));
const preSrc = stripJs(read('electron/preload.js'));
const ueSrc = stripJs(read('src/composables/useExports.js'));
const genIcons = stripJs(read('scripts/gen-icons.mjs'));
const runTests = read('scripts/run-tests.mjs');
const stdRaw = read('electron/verify/standardize.test.mjs');

const partsDir = path.join(ROOT, 'src/i18n/parts');
const LANGS = readdirSync(partsDir)
  .filter(f => /^common\..+\.js$/.test(f))
  .map(f => f.replace(/^common\.|\.js$/g, ''));

/* ═════════════ 0. 依据：文件真实非空（防空文件把反向锁骗绿） ═════════════ */
section('0. 依据：源码与字典真实读到');
{
  ok(smRaw.length > 500 && spRaw.length > 500, '（依据）ShareMenu / SearchPage 真实读到且非空');
  ok(pvRaw.length > 500 && lsRaw.length > 500, '（依据）PostView / LanShare 真实读到且非空');
  ok(archSrc.length > 5000 && packIpc.length > 1000, '（依据）archpack / pack IPC 真实读到');
  ok(LANGS.length === 12, `（依据）i18n 共 ${LANGS.length} 语字典`);
}

/* ═════════════ 1. 后端：单篇文档包通道（规格 q-0） ═════════════ */
section('1. 新增 pack:exportPost 单篇打包通道');
{
  ok(/handle\('pack:exportPost'/.test(packIpc), '★ pack.js 注册 pack:exportPost 单篇打包通道');
  ok(/packExportPost:\s*p\s*=>\s*call\('pack:exportPost',\s*p\)/.test(preSrc), '★ preload 桥接 packExportPost');
  ok(/A\.packExportPost\(/.test(ueSrc), '★ useExports.js 组合式调用 A.packExportPost');
  // 核心收敛：批量与单篇共用同一份 manifest 构造，不得复制
  ok(/function packFromPosts\s*\(/.test(archSrc), '★ archpack 抽出 packFromPosts 核心（单一来源）');
  ok(/buildZipPackForPosts/.test(archSrc) && /buildZipPackForPosts/.test(packIpc), '★ 导出并调用 buildZipPackForPosts');
  ok(
    /module\.exports\s*=\s*\{[\s\S]*?buildZipPackForPosts[\s\S]*?\}/.test(archSrc),
    '★ buildZipPackForPosts 已在 module.exports 导出'
  );
  ok(/postToPack/.test(archSrc) && /postToPack/.test(packIpc), '★ 单篇条目复用 archpack.postToPack（作者元信息随包走）');
  ok(
    (archSrc.match(/manifest\s*=\s*\{/g) || []).length === 1,
    '★ 反向锁：archpack 里 manifest 构造只出现一次（批量与单篇不各写一份）'
  );
  // 两条数据来源：本机按 id、共享按载荷
  ok(/p\.id/.test(packIpc) && /p\.post/.test(packIpc), '★ 通道同时支持 { id } 本机文档与 { post } 共享载荷');
  ok(/pass/.test(packIpc), '★ 通道接收可选口令 pass（L2 加密）');
  ok(/parseZipPackBuffer/.test(packIpc), '★ 导出后解包自检（CRC32 + 口令解密）不省');
  ok(/safeAudit|getLog\(\)\.info/.test(packIpc), '★ 单篇导出写审计与运行日志');
}

/* ═════════════ 2. 安全与复用：不另写清洗/规整 ═════════════ */
section('2. 共享载荷复用既有规整（零重复）');
{
  // 共享文档 HTML 来自网络对端，必须复用 exports.js 的 normalizeSharedPost（内含 db.cleanHtml）
  ok(
    /normalizeSharedPost/.test(packIpc),
    '★ pack.js 复用 exports.js 的 normalizeSharedPost（不另写一套 cleanHtml 白名单）'
  );
  ok(
    /module\.exports\s*=\s*\{[\s\S]*?normalizeSharedPost[\s\S]*?\}/.test(expIpc),
    '★ exports.js 已导出 normalizeSharedPost 供复用'
  );
  ok(
    (packIpc.match(/cleanHtml|allowedTags/g) || []).length === 0,
    '★ 反向锁：pack.js 零 cleanHtml / allowedTags（清洗唯一来源在 exports.js）'
  );
  // 文件名复用既有 exportFileName（Windows 非法字符清洗、限长）
  ok(/exportFileName/.test(packIpc) && /exportFileName/.test(expIpc), '★ 单篇包文件名复用 exportFileName 清洗');
  // 主进程侧零新增文案：复用 menu.packExportTitle / menu.packFilter
  ok(/menu\.packExportTitle/.test(packIpc) && /menu\.packFilter/.test(packIpc), '★ 保存对话框复用既有 menu 域文案（零新增）');
}

/* ═════════════ 3. ShareMenu：三项 + 三 emit + 内部口令框 ═════════════ */
section('3. ShareMenu 演进为三处共用导出模块');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 旧 post.exportMd 项已删；Markdown 导出改由标准 Markdown（post.exportStdMd）承担，顺序仍是 文档包 → 标准 Markdown → PDF */
  const iPack = smScript.indexOf("t('post.exportPack')");
  const iMd = smScript.indexOf("t('post.exportStdMd')");
  const iPdf = smScript.indexOf("t('post.exportPdf')");
  ok(iPack >= 0 && iMd >= 0 && iPdf >= 0 && iPack < iMd && iMd < iPdf, '★ ACTIONS 顺序：文档包 → 标准 Markdown → PDF（与设置页同序，且 Markdown 仍在 PDF 前）');
  ok(/defineEmits\(\[[\s\S]*?'export-pack'[\s\S]*?\]\)/.test(smScript), '★ 新增 export-pack emit 声明');
  ok(/defineEmits\(\[[\s\S]*?'export-stdmd'[\s\S]*?\]\)/.test(smScript) && /'export-pdf'/.test(smScript), '★ export-stdmd / export-pdf emit 保留（功能不回归）');
  // 口令框收敛进模块内部（规格 q-1：三处零重复）
  ok(/<PackPassModal\b/.test(smTpl), '★ ShareMenu 内部挂 PackPassModal（口令框单一来源）');
  ok(/mode="set"/.test(smTpl), '★ 口令框用 set 模式（可留空 = 不加密）');
  ok(/emit\('export-pack'/.test(smScript), '★ 拿到口令后 emit export-pack（口令随事件传给宿主）');
  ok(/passOpen/.test(smScript), '★ 口令框显隐由组件内部状态管理');
  // 既有能力不得回退
  ok(/<Teleport to="body">/.test(smTpl), '★ 下拉弹层仍 Teleport 到 body');
  ok(/<Icon\s+name="upload"/.test(smTpl), '★ 触发器仍是 upload 图标（Beta.359 定稿）');
  ok(/:aria-label="t\('common\.export'\)"/.test(smTpl) && /:title="t\('common\.export'\)"/.test(smTpl), '★ 无障碍双线索保留');
  ok(/share-menu|share-popup|share-option/.test(smRaw), '★ 边界锁：share-* CSS 类名保留（内部标识）');
  ok(/const triggerClass = computed/.test(smScript) && /'btn btn-icon'/.test(smScript) && /'btn btn-sm'/.test(smScript), '★ icon / sm 两种触发器形态都保留');
  ok(/zIndex:\s*'var\(--z-dropdown\)'/.test(smScript), '★ 弹层层级走全局 z-index 刻度');
  // 零新增图标：folder 已是既有登记
  ok(/icon:\s*'folder'/.test(smScript) && /^\s*folder\s*:/m.test(genIcons), '★ 文档包项用既有 folder 图标（零新增）');
}

/* ═════════════ 4. 三处页面复用同一组件 + 接线 ═════════════ */
section('4. 三处页面共用同一个 ShareMenu');
{
  const importRe = /import ShareMenu from '\.\.\/components\/post\/ShareMenu\.vue'/;
  ok(/<ShareMenu\b/.test(pvTpl) && importRe.test(strip(pvRaw)), '★ 文档详情页仍挂同一个 ShareMenu');
  ok(/<ShareMenu\b/.test(lsTpl) && importRe.test(lsAll), '★ 共享详情页仍挂同一个 ShareMenu');
  ok(/<ShareMenu\b/.test(spTpl) && importRe.test(spAll), '★ 搜索页改用同一个 ShareMenu（不再三个并列按钮）');
  ok(/@export-pack=/.test(pvTpl) && /@export-pack=/.test(lsTpl) && /@export-pack=/.test(spTpl), '★ 三处都接了 @export-pack');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 旧 @export-md 绑定删除；Markdown 导出改由 @export-stdmd 承担 */
  ok(
    /@export-stdmd=/.test(pvTpl) && /@export-pdf=/.test(pvTpl) &&
      /@export-stdmd=/.test(lsTpl) && /@export-pdf=/.test(lsTpl) &&
      /@export-stdmd=/.test(spTpl) && /@export-pdf=/.test(spTpl),
    '★ 三处 标准 Markdown / PDF 事件绑定齐全（原有功能不回归）'
  );
  // 口令框只在组件内部出现一次：三处页面不得各挂一份
  const pagePass = [strip(pvRaw), lsAll, spAll].filter(s => /<PackPassModal\b/.test(s)).length;
  ok(pagePass === 0, `★ 反向锁：三处页面零 PackPassModal（口令框只在 ShareMenu 内一份，实得 ${pagePass} 处）`);
}

/* ═════════════ 5. 搜索页：三按钮合并 + MouseEvent bug 修复 ═════════════ */
section('5. 搜索页导出组收进下拉并修口令 bug');
{
  const expBtns = spTpl.match(/<button[^>]*@click="export\w+"[^>]*>/g) || [];
  ok(expBtns.length === 0, `★ 反向锁：搜索页不再有三个并列导出按钮（实得 ${expBtns.length}）`);
  ok(!/@click="exportPack"/.test(spTpl), '★ 反向锁：@click=exportPack 已删（MouseEvent 不再被当口令传）');
  ok(/sw-export-group/.test(spTpl), '★ .sw-export-group 容器保留（结果区右侧归位不变）');
  ok(/<ShareMenu[^>]*size="sm"/.test(spTpl), '★ 搜索页下拉用 sm 形态（带可见「导出」文字，与结果区一排相称）');
  ok(/useExports\(/.test(spScript), '★ 搜索页仍走批量 useExports（导出语义按筛选条件不变）');
  ok(/@export-pack="\w+"/.test(spTpl), '★ 搜索页 @export-pack 绑定具名处理函数（不用内联表达式丢口令）');
  // 空结果禁用：下拉要能整体禁用
  ok(/:disabled="!rows\.length"/.test(spTpl), '★ 无结果时下拉禁用（沿用原三个按钮的禁用口径）');
}

/* ═════════════ 6. i18n：12 语 post.exportPack + 繁简字形 ═════════════ */
section('6. 12 语 post.exportPack 与死键清理');
{
  const missPack = [];
  const missMdPdf = [];
  for (const l of LANGS) {
    const postS = stripJs(read(`src/i18n/parts/post.${l}.js`));
    if (!/^\s*exportPack\s*:/m.test(postS)) missPack.push(l);
    if (/^\s*exportMd\s*:/m.test(postS) || !/^\s*exportPdf\s*:/m.test(postS) || !/^\s*exportStdMd\s*:/m.test(postS)) missMdPdf.push(l);
  }
  ok(missPack.length === 0, `★ 12 语 post.exportPack 全部存在${missPack.length ? ' → 缺失：' + missPack.join('、') : ''}`);
  ok(missMdPdf.length === 0, `★ 12 语 post 旧 exportMd 零残留 / exportPdf + exportStdMd 保留${missMdPdf.length ? ' → 异常：' + missMdPdf.join('、') : ''}`);
  const cn = /exportPack:\s*'([^']+)'/.exec(stripJs(read('src/i18n/parts/post.zh-CN.js')));
  const tw = /exportPack:\s*'([^']+)'/.exec(stripJs(read('src/i18n/parts/post.zh-TW.js')));
  ok(!!cn && cn[1] === '导出文档包' && !!tw && tw[1] === '導出文檔包', '★ 繁简 exportPack 各自正确字形（导出文档包 / 導出文檔包）');
  // ShareMenu 组件 t() key 白名单：只允许既有 common.export 与 post 域四项。
  // ★ \b 不能省：emit('export-pack' ...) 结尾的 't(' 会被宽松的 /t\(/ 误当成翻译调用，
  //   把 emit 的事件名混进 key 列表报假红（Beta.370 首轮实测踩过）。
  const tKeys = [...smAll.matchAll(/\bt\(\s*'([^']+)'/g)].map(m => m[1]);
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 导出格式，key 白名单显式登记 post.exportTxt */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 新增标准 Markdown 导出格式，key 白名单显式登记 post.exportStdMd（同 Beta.450 登记 exportTxt 的惯例） */
  const ALLOWED = ['common.export', 'post.exportPack', 'post.exportTxt', 'post.exportPdf', 'post.exportStdMd'];
  ok(
    tKeys.length > 0 && tKeys.every(k => ALLOWED.includes(k)),
    `★ ShareMenu t() key 全在白名单（零新增域；实得 ${[...new Set(tKeys)].join('、') || '空'}）`
  );
  // ★ Beta.372：搜索页带 {n} 的三个旧键（exportPack / exportMd / exportPdf）已零引用并清理。
  //   依据断言不再靠 exportPack 字样（删键后该依据会失效），改成「真读仍存在的键」+ 更强的
  //   「三死键 12 语零残留」反向锁 —— 是加严，不是删断言放水。
  const searchS = stripJs(read('src/i18n/parts/search.zh-CN.js'));
  ok(/\btitle\s*:/.test(searchS) && /\bhistoryLabel\s*:/.test(searchS),
    '★ search 域字典真实读到（改用 title / historyLabel 作依据，不依赖已清的旧导出键）');
  const DEAD = /^\s*export(?:Pack|Md|Pdf)\s*:/m;
  const deadLeft = LANGS.filter(l => DEAD.test(stripJs(read(`src/i18n/parts/search.${l}.js`))));
  ok(deadLeft.length === 0,
    `★ 12 语 search 三死键 exportPack / exportMd / exportPdf 零残留${deadLeft.length ? ' → 残留：' + deadLeft.join('、') : ''}`);
}

/* ═════════════ 7. 边界锁：既有契约与断言样板 ═════════════ */
section('7. 边界锁与注册');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · standardize 锁的 ACTIONS 锚点随 md→stdmd 更新 */
  ok(/t\('post\.exportStdMd'\)/.test(stdRaw), '★ standardize 仍锁 ACTIONS 的 标准Markdown/PDF 顺序');
  ok(/<Teleport to="body">/.test(stdRaw), '★ standardize 仍锁 Teleport');
  ok(
    /beta370-export-menu-unified\.test\.mjs/.test(runTests),
    '★ scripts/run-tests.mjs 已注册本契约（否则 npm test 不会跑它）'
  );
  const testListBody = /const TESTS = \[([\s\S]*?)\n\];/.exec(runTests);
  ok(!!testListBody && !/\.e2e\.cjs|\.check\.cjs/.test(stripJs(testListBody[1])), '★ 边界锁：npm test 编排未纳入实机 e2e/check 脚本');
}

done();
