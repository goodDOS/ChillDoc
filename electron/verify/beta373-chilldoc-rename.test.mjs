/**
 * Beta.373 契约：产品更名「文档盒 Archbox」→「ChillDoc」
 * （先红后绿，需经活性变异验证）
 *
 * 【用户需求（原话）】
 *   「更名，所有 Archbox文档盒 改为 ChillDoc」
 *   后续（Beta.374）：「继续，并把名称改彻底，不必兼容」——
 *   推翻上一轮「保留技术 ID」的拍板，连技术 ID 一并改为 chilldoc / ChillDoc。
 *
 * 【规格拍板（Beta.373，AskUserQuestion）】
 *   q-0 范围 = 显示名 + 产物/包名（含 12 语字典、窗口/托盘标题、index.html、
 *       README/AGENTS/CONTRIBUTING/LICENSE、导出落款、下载卡片、npm name、productName、
 *       exe 名、数据目录名）。
 *   q-1 数据目录 = 跟着改为 ChillDoc（跟随 APP_NAME 单一数据源）。
 *   q-2 历史验收清单 / 下载卡片 = 保留历史原话，不回改。
 *
 * 【Beta.374 推翻项（用户「把名称改彻底，不必兼容」）】
 *   上一轮明确保留的技术 ID 全部改为 chilldoc / ChillDoc：
 *   .archboxpack→.chilldocpack / archbox-img://→chilldoc-img:// /
 *   serverName: archbox→chilldoc / mcp-archbox→mcp-chilldoc / mcp__archbox__→mcp__chilldoc__ /
 *   mcpServers.archbox→chilldoc / X-Archbox-→X-Chilldoc- / ARCHBOX_RELEASE_*→CHILLDOC_RELEASE_* /
 *   archbox-pre-restore→chilldoc-pre-restore / archbox.theme→chilldoc.theme /
 *   github.com/goodDOS/Archbox→ChillDoc / 测试临时目录 archbox-*-→chilldoc-* /
 *   文档包 MAGIC ARCHBOX-PACK→CHILLDOC-PACK / 发布私钥环境变量同步更名。
 *   ★ 外部契约提醒：ARCHBOX_RELEASE_* 由打包/CI 侧注入，改名后需同步改注入端；
 *     公开仓库 slug goodDOS/Archbox 需到 GitHub 侧改名为 ChillDoc（沙箱无法改）。
 *
 * 【源码级摸底结论（已核实，不是猜测）】
 *   ① 更名前的显示名是「<中文名> Archbox」**两段式分色**：
 *      · BrandMark.vue   {{ BRAND_NAME }} + <span class="ver">Archbox v{{version}}</span>
 *      · UserGate.vue    t('settings.gateTitle')('文档盒 ') + <span class="en">Archbox</span>
 *      · AboutPage.vue   t('about.appName')('文档盒') + <span class="en">t('about.appNameEn')('Archbox')</span>
 *      机械替换把两段都改成同一个词 ⇒ 三处都出现「ChillDoc ChillDoc」重复叠加，
 *      而原契约只锁「BRAND_NAME 经 i18n 引用」，抓不到这种视觉事故。
 *   ② 12 语 settings.*.js 的 gateTitle 原值带尾空格（为拼接 span 留的分隔），
 *      12 语 about.*.js 的 appNameEn 在收敛为单词展示后成为死键（含 en/es/it 的
 *      'Document Box' 旧中文名英译）。韩语 about/tray 里还有「문서함」本地意译残留
 *      —— 产品名是常量，不随语言意译。
 *   ③ 更名批量替换采用「保护集占位 → 有序替换 → 还原」，技术 ID 一字未动。
 *   ④ standardize.test.mjs 里一批断言随机械替换改了字面量，语义却失真：
 *      · §15「不再截断为「ChillDoc」」—— 新名下 'ChillDoc' 恰是正确写法，反向锁反了；
 *      · §15b「无『ChillDoc』旧名残留文案 / D:\ChillDoc」—— 新名下 D:\ChillDoc 是合法路径；
 *      · §28「"ChillDoc" 本来就含「文档」」—— 拉丁字母品牌名并不含中文；
 *      · §28「切繁体会被译成「ChillDoc」」—— 自相矛盾；
 *      · §28 防叠加只查「文档ChillDoc」，覆盖不到新形态 ChillDocChillDoc；
 *      · TRANSLATION_EXEMPT 仍登记已删除的 appNameEn。
 *      本轮已如实改写（不放水、不改断言样板），并由本契约反向锁住改写结果。
 *
 * 【这一场锁什么】
 *   A 命名单一来源：appinfo / package.json / package-lock / index.html / i18n 常量 /
 *     main.setName 全部为 ChillDoc，且 APP_DIR_NAME 派生自 APP_NAME。
 *   B 单词展示：三处 Vue 无两段式、无重复叠加；12 语 gateTitle 无尾空格；
 *     12 语 about 无 appNameEn 死键、appName 一律 ChillDoc；BRAND_FULL 与 BRAND_NAME 同值。
 *   C 12 语零旧名 / 零本地意译：无 文档盒 / 文檔盒 / Archbox / 문서함 / Document Box。
 *   D 彻底更名：技术 ID 全部改为 chilldoc / ChillDoc，旧 archbox 形态在聚合源码零残留。
 *   E 历史归档保留原话：验收清单 / 下载卡片仍能读到「文档盒 Archbox」。
 *   F 注册与交叉引用：run-tests 已注册；standardize 的改写结果不可回退。
 *   G 业务源码（不含 verify 断言禁词表）中文旧名零残留。
 *
 * 【断言活性】所有正向锁「真读源码再正则/解析」，不把答案抄成字面量；
 *   单词展示与死键清理均为负向锁，故意回退任一处即报红（活性变异靶点）。
 *
 * 运行：node electron/verify/beta373-chilldoc-rename.test.mjs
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
const walk = (dir, exts, skip = []) => {
  let out = [];
  for (const e of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if (skip.includes(e.name)) continue;
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) out = out.concat(walk(rel, exts, skip));
    else if (exts.some(x => e.name.endsWith(x))) out.push(rel);
  }
  return out;
};

const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'is', 'ar', 'it', 'es'];
const part = (domain, lang) => read(`src/i18n/parts/${domain}.${lang}.js`);
const about = Object.fromEntries(LANGS.map(l => [l, part('about', l)]));
const settings = Object.fromEntries(LANGS.map(l => [l, part('settings', l)]));
const tray = Object.fromEntries(LANGS.map(l => [l, part('tray', l)]));

/* 业务源码 + 公开文档聚合；排除 electron/verify（那里出现的旧名是反向锁禁词表与历史注释） */
const LIVE = [
  ...walk('src', ['.js', '.vue', '.css']),
  ...walk('electron', ['.js', '.mjs', '.cjs'], ['verify']),
  ...walk('scripts', ['.js', '.mjs', '.cjs']),
  ...walk('docs', ['.md']),
  'index.html',
  'package.json',
  'package-lock.json',
  'README.md',
  'AGENTS.md',
  'CONTRIBUTING.md',
  'LICENSE',
  'eslint.config.mjs'
];
const ALL = LIVE.map(read).join('\n');
/* 技术 ID 也常出现在 verify/ 的真实用例里（如 wire-fill.pixel.cjs 写 localStorage 键），
   它们同样是「保留」的证据；中文旧名检查仍用上面的 ALL，避开断言禁词表。 */
const VERIFY_ALL = walk('electron/verify', ['.js', '.mjs', '.cjs'])
  .filter(f => !/beta373-chilldoc-rename\.test\.mjs|standardize\.test\.mjs/.test(f))
  .map(read).join('\n');
const ALL_TECH = ALL + '\n' + VERIFY_ALL;

/* ── A 命名单一来源 ── */
section('A. 命名单一来源（显示名 + 产物/包名 + 数据目录）');
const appinfo = read('electron/services/appinfo.js');
const pkg = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));
const html = read('index.html');
const i18nIndex = read('src/i18n/index.js');
const mainSrc = read('electron/main.js');

ok(/const APP_NAME = 'ChillDoc'/.test(appinfo), "★ appinfo.APP_NAME = 'ChillDoc'");
ok(/const APP_DIR_NAME = APP_NAME/.test(appinfo), '★ APP_DIR_NAME 派生自 APP_NAME（数据目录跟随产品名）');
ok(pkg.name === 'chilldoc', `★ package.json name = chilldoc（实际：${pkg.name}）`);
ok(pkg.productName === 'ChillDoc', `★ package.json productName = ChillDoc（实际：${pkg.productName}）`);
ok(
  /com\.chilldoc\.app/.test(JSON.stringify(pkg.build || {})) || !/com\.archbox\.app/.test(JSON.stringify(pkg.build || {})),
  '★ appId 已随包名改为 com.chilldoc.app（无 com.archbox.app 残留）'
);
ok(lock.name === 'chilldoc', `★ package-lock 顶层 name 同步（实际：${lock.name}）`);
ok(lock.packages && lock.packages[''] && lock.packages[''].name === 'chilldoc', '★ package-lock packages[""].name 同步');
ok(/<title>ChillDoc<\/title>/.test(html), '★ index.html <title> 为 ChillDoc');
ok(/export const BRAND_NAME = 'ChillDoc'/.test(i18nIndex), "★ BRAND_NAME = 'ChillDoc'");
ok(/export const BRAND_FULL = 'ChillDoc'/.test(i18nIndex), "★ BRAND_FULL = 'ChillDoc'");
{
  const bn = (/export const BRAND_NAME = '([^']*)'/.exec(i18nIndex) || [])[1];
  const bf = (/export const BRAND_FULL = '([^']*)'/.exec(i18nIndex) || [])[1];
  ok(bn && bn === bf, `★ 更名后 BRAND_FULL 与 BRAND_NAME 同值（${bn} / ${bf}），不构成第二份可漂移真相`);
}
/* ★ Beta.398：main.js 改为先 `const info = require('./services/appinfo')`
 *   再分别取 APP_NAME / APP_ID（同一段里还要设 Windows 通知身份）。
 *   断言因此同时接受「直接 require(...).APP_NAME」与「绑定 info 后 info.APP_NAME」，
 *   两者都是「走单一数据源」，不允许的是写字面量。 */
ok(
  /app\.setName\(\s*require\('\.\/services\/appinfo'\)\.APP_NAME\s*\)|app\.setName\(\s*info\.APP_NAME\s*\)/.test(mainSrc),
  '★ main.js app.setName 走 APP_NAME 单一数据源'
);
const setNameRow = (mainSrc.split('\n').find(l => /app\.setName\(/.test(l)) || '');
ok(!/(文档盒|文檔盒|Archbox)/.test(setNameRow), '★ app.setName 行无旧产品名字面量');

/* ── B 单词展示（更名的核心：两段式 → 单词，无重复叠加） ── */
section('B. 单词展示：三处两段式分色已收敛、无 ChillDoc 重复叠加');
const brand = read('src/components/BrandMark.vue');
const gate = read('src/components/UserGate.vue');
const aboutPage = read('src/pages/AboutPage.vue');
const DISPLAY_VUE = { 'BrandMark.vue': brand, 'UserGate.vue': gate, 'AboutPage.vue': aboutPage };

const brandTpl = brand.replace(/<!--[\s\S]*?-->/g, '');
ok(/\{\{ BRAND_NAME \}\}/.test(brandTpl) && !/ChillDoc/.test(brandTpl), '★ BrandMark.vue 模板品牌名只经 BRAND_NAME 常量，无产品名字面量');
ok(/<span class="ver">v\{\{ version \}\}<\/span>/.test(brand), '★ BrandMark.vue .ver 只留版本号（不再重复产品名）');
ok(!/class="en"/.test(gate), '★ UserGate.vue 不再有第二段分色 <span class="en">');
ok(!/appNameEn/.test(aboutPage), '★ AboutPage.vue 不再引用 appNameEn');
ok(/<h2>\{\{ t\('about\.appName'\) \}\}<\/h2>/.test(aboutPage), '★ AboutPage.vue 收敛为单词 <h2>');
for (const [name, src] of Object.entries(DISPLAY_VUE)) {
  ok(!/ChillDoc\s*ChillDoc|ChillDocChillDoc/.test(src), `★ ${name} 无「ChillDoc ChillDoc」重复叠加`);
  ok(!/(文档盒|文檔盒|Archbox)/.test(src), `★ ${name} 无旧产品名残留`);
}

const gateVals = LANGS.map(l => (/\bgateTitle:\s*'([^']*)'/.exec(settings[l]) || [])[1]);
ok(gateVals.every(v => v === 'ChillDoc'), `★ 12 语 settings.gateTitle 一律 'ChillDoc' 且无尾空格（实际：${[...new Set(gateVals)].join(' / ')}）`);
ok(
  LANGS.every(l => !/appNameEn/.test(about[l])),
  '★ 12 语 about 字典 appNameEn 死键零残留'
);
ok(
  LANGS.every(l => /\bappName:\s*'ChillDoc'/.test(about[l])),
  '★ 12 语 about.appName 一律 ChillDoc（产品名常量不参与翻译）'
);
ok(
  /TRANSLATION_EXEMPT/.test(read('electron/verify/standardize.test.mjs')) &&
    !/'appNameEn'/.test(read('electron/verify/standardize.test.mjs')),
  '★ standardize 的 TRANSLATION_EXEMPT 不再登记已删除的 appNameEn'
);

/* ── C 12 语零旧名 / 零本地意译 ── */
section('C. 12 语字典：零旧产品名、零本地意译');
const DICT_ALL = LANGS.map(l => about[l] + settings[l] + tray[l]).join('\n');
ok(!/文档盒|文檔盒|Archbox/.test(DICT_ALL), '★ about/settings/tray 12 语无中文旧名与 Archbox 品牌名');
ok(!/문서함/.test(DICT_ALL), '★ 12 语无韩语本地意译「문서함」（产品名是常量）');
ok(!/Document Box/.test(DICT_ALL), '★ 12 语无旧中文名的英译「Document Box」');
ok(/open:\s*'ChillDoc 열기'/.test(tray.ko), '★ tray.ko open 改用产品名常量写法（ChillDoc 열기）');
ok(/subtitle:\s*'ChillDoc ·/.test(about.ko), '★ about.ko subtitle 以 ChillDoc 开头，无「문서함 」前缀');
ok(/desc:\s*'ChillDoc는/.test(about.ko), '★ about.ko desc 以 ChillDoc는 开头，无「문서함 」前缀');

/* ── D 彻底更名：技术 ID 不再保留旧 archbox 形态（Beta.374 推翻上轮「保留」拍板） ── */
section('D. 彻底更名：技术 ID 全部改为 chilldoc / ChillDoc（旧 archbox 形态零残留）');
/* 新形态必须在聚合源码里逐项存在 */
const TECH_NEW = [
  [/\.chilldocpack/, '.chilldocpack 文档包扩展名'],
  [/chilldoc-img:\/\//, 'chilldoc-img:// 正文图片短链协议'],
  [/CHILLDOC_RELEASE_[A-Z_]+/, 'CHILLDOC_RELEASE_* 发布私钥环境变量'],
  [/X-Chilldoc-(?:Host|Mac)/, 'X-Chilldoc-* 局域共享协议头'],
  [/serverName:\s*chilldoc|mcp-chilldoc|mcp__chilldoc__/, 'MCP serverName / 插件 id / 工具名前缀'],
  [/github\.com\/goodDOS\/ChillDoc/, '公开仓库 URL'],
  [/chilldoc-pre-restore/, 'chilldoc-pre-restore 备份目录名'],
  [/chilldoc\.theme/, 'chilldoc.theme localStorage 键'],
  [/mcp_servers\.chilldoc|mcpServers\.chilldoc/, '各客户端配置里的 chilldoc 段名'],
  [/'chilldoc'/, "SERVER_NAME / serverInfo.name = 'chilldoc'"],
  [/CHILLDOC-PACK/, '文档包 MAGIC = CHILLDOC-PACK']
];
for (const [re, label] of TECH_NEW) ok(re.test(ALL_TECH), `★ 新形态已落地：${label}`);
/* 旧形态在聚合源码里必须彻底消失（历史验收清单 / 下载卡片不计入 —— 那里保留「文档盒 Archbox」原话） */
const TECH_OLD = [
  /\.archboxpack/, /archbox-img:\/\//, /X-Archbox-/, /serverName:\s*archbox|mcp-archbox|mcp__archbox__/,
  /ARCHBOX_RELEASE_[A-Z_]+/, /archbox-pre-restore/, /archbox\.theme/,
  /mcp_servers\.archbox|mcpServers\.archbox/, /goodDOS\/Archbox/, /ARCHBOX-PACK/, /'archbox'/
];
for (const re of TECH_OLD) ok(!re.test(ALL_TECH), `★ 旧形态已清除：${re}`);
/* 聚合「存在」不够：某个文件被单独改掉、别处仍有同名串时聚合仍会绿。
   故再把关键技术 ID 绑定到具体源文件；代码类断言剥注释，避免注释里的旧串假绿。 */
const CODE_OF = rel =>
  read(rel)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^[ \t]*\/\/.*$/gm, '');
const TECH_FILES = [
  ['electron/services/db-images.js', /chilldoc-img:\/\//, '正文图片短链协议（代码）', true],
  ['electron/services/archpack.js', /\.chilldocpack/, '文档包扩展名', false],
  ['electron/ipc/lanshare.js', /X-Chilldoc-(?:Host|Mac)/, '局域共享协议头（代码）', true],
  ['electron/services/mcp-config.js', /serverName:\s*chilldoc/, 'MCP serverName（配置片段）', true],
  ['scripts/build-win-unpacked.mjs', /CHILLDOC_RELEASE_[A-Z_]+/, '发布私钥环境变量（代码）', true],
  ['electron/api/mcp.js', /SERVER_NAME = 'chilldoc'/, 'MCP SERVER_NAME（代码）', true],
  ['README.md', /github\.com\/goodDOS\/ChillDoc/, '公开仓库 URL', false]
];
for (const [rel, re, label, stripIt] of TECH_FILES) {
  const body = stripIt ? CODE_OF(rel) : read(rel);
  ok(re.test(body), `★ 绑定文件新形态：${label}（${rel}）`);
}
ok(!/archbox/i.test(ALL_TECH), '★ 依据：聚合源码已无任何 archbox 形态（不是假绿）');

/* ── E 历史归档保留原话 ── */
section('E. 历史归档保留原话（用户 q-2）');
const rootFiles = readdirSync(ROOT);
const checklists = rootFiles.filter(f => /^验收清单-.*\.md$/.test(f));
const cards = rootFiles.filter(f => /^下载卡片-.*\.html$/.test(f));
ok(checklists.length > 0, `★ 存在历史验收清单（${checklists.length} 份）`);
ok(
  checklists.some(f => /文档盒 Archbox/.test(read(f))),
  '★ 历史验收清单仍保留「文档盒 Archbox」原话，未回改'
);
ok(
  cards.length === 0 || cards.some(f => /文档盒 Archbox/.test(read(f))),
  '★ 历史下载卡片若存在，同样保留原话'
);

/* ── F 注册与交叉引用 ── */
section('F. 注册与 standardize 改写结果不可回退');
const runTests = read('scripts/run-tests.mjs');
ok(/beta373-chilldoc-rename\.test\.mjs/.test(runTests), '★ 本契约已注册进 scripts/run-tests.mjs');
const std = read('electron/verify/standardize.test.mjs');
ok(/!\/\(文档盒\|文檔盒\|Archbox\)\/\.test\(mainSrc15/.test(std), '★ standardize §15 setName 反向锁已改为「旧名零残留」（不再锁 ChillDoc 字面量）');
ok(/无产品名重复叠加（更名后单词展示）/.test(std), '★ standardize §15b 已加入「重复叠加」负向锁，且覆盖 4 处');
ok(/ChillDoc\\s\*ChillDoc\|ChillDocChillDoc\|文档ChillDoc/.test(std), '★ standardize §28 防叠加已覆盖 ChillDocChillDoc 新形态');
ok(/品牌名 ChillDoc 是拉丁字母专名/.test(std), '★ standardize §28 禁用词注释已修正（不再声称含「文档」）');

/* ── G 业务源码中文旧名零残留 ── */
section('G. 业务源码 / 公开文档零中文旧名');
ok(!/文档盒|文檔盒/.test(ALL), '★ src/electron(非 verify)/scripts/docs/根文件 无「文档盒 / 文檔盒」残留');
ok(!/ChillDoc\s*ChillDoc|ChillDocChillDoc/.test(ALL), '★ 聚合源码无产品名重复叠加');
ok(/ChillDoc/.test(ALL), '★ 依据：聚合源码确实读到 ChillDoc（非空假绿）');

done();
