/**
 * 存储占用统计（Beta.328）单测。
 *
 * 【用户需求】
 *   ① 「数据存储页顶部添加统计板块，用横条统计当前数据储存盘与所有数据库的体积占比」
 *   ② 「数据清理页显示当前主数据库体积」
 *
 * 【本场锁什么】
 *   ① 后端 diskusage 能真的量出「分区容量」与「所有 .db」，且数字自洽
 *      （分段之和 = 总量、占比在 0..1 内），用真实临时目录而不是 mock；
 *   ② 前端不自己算体积（体积只有主进程量的准），只消费 storage:volume；
 *   ③ 两条横条的语义分开：盘内两级占比缺一不可，且数据库段有最小可见宽度
 *      （0.002% 在 10px 高的条上是 0 像素，不设下限等于没画）；
 *   ④ 统计卡挂在 DataSection 内部、是 .card-stack 的直接子元素
 *      （在外面包一层会让卡片零间距相贴，见 settings-card-gap 那场的根因）；
 *   ⑤ 清理页的主库体积与 compactDb 预检共用同一次请求的结果。
 *
 * 运行：node electron/verify/storage-usage.test.mjs
 */
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { ok, section, done } = createHarness();

const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const du = require(path.join(ROOT, 'electron/services/diskusage.js'));

section('1. diskusage：分区容量');

// 用真实路径（项目根）量一次：只要求"量得到且自洽"，不假设具体数值
const vol = du.volumeOf(ROOT);
ok(vol.ok === true, '（依据）能读到所在分区的容量');
ok(vol.totalBytes > 0, `分区总量为正（实得 ${vol.totalBytes} B）`);
ok(vol.freeBytes >= 0 && vol.freeBytes <= vol.totalBytes, '可用量落在 0..总量 之间');
ok(
  Math.abs(vol.usedBytes + vol.freeBytes - vol.totalBytes) <= 1024 * 1024,
  '已用 + 可用 ≈ 总量（分段之和必须等于整条横条，否则比例画不对）'
);
ok(
  du.volumeOf('/definitely/not/here/xyz').ok === false,
  '★ 路径不存在时返回 ok:false，不抛错（统计块不该让整页打不开）'
);

section('2. diskusage：所有数据库文件');

// 造一个临时数据目录：主库 + 共享副本 + 备份子目录 + 一个非库文件
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-du-'));
fs.mkdirSync(path.join(tmp, 'backup'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'archive.db'), Buffer.alloc(120 * 1024));
fs.writeFileSync(path.join(tmp, 'share.db'), Buffer.alloc(30 * 1024));
fs.writeFileSync(path.join(tmp, 'backup', 'archive-20261028.db'), Buffer.alloc(50 * 1024));
fs.writeFileSync(path.join(tmp, 'notes.txt'), 'hello');

const files = du.dbFilesOf(tmp);
ok(files.length === 3, `递归找到全部 .db（实得 ${files.length}：主库 + 共享副本 + 备份）`);
ok(
  files.some(f => f.rel === 'backup/archive-20261028.db'),
  '★ 备份子目录里的库也算进去（只 stat 已知文件名的实现会漏掉这部分）'
);
ok(!files.some(f => f.rel === 'notes.txt'), '非 .db 文件不计入');
ok(files[0].bytes >= files[files.length - 1].bytes, '按体积降序（明细里最占地方的排最前）');

const st = du.storageStats(tmp);
const sumDb = st.dbFiles.reduce((s, f) => s + f.bytes, 0);
ok(st.dbBytes === sumDb, '★ dbBytes = 各文件之和（合计与明细同源，不会出现"总数对不上明细"）');
ok(st.dbBytes === (120 + 30 + 50) * 1024, `dbBytes 精确等于 200 KB（实得 ${st.dbBytes}）`);
ok(st.otherBytes === 5, 'otherBytes = 数据目录合计 − 数据库合计（notes.txt 的 5 字节）');
ok(st.dbOfDir > 0.99 && st.dbOfDir <= 1, '数据库在数据目录里的占比接近 100%');
ok(st.dbOfVolume > 0 && st.dbOfVolume <= 1, '数据库在分区里的占比落在 0..1');
ok(typeof st.totalText === 'string' && /[0-9]/.test(st.totalText), '体积文本已格式化（前端不自己做除法）');

// 分母为 0 的边界：不能出现 NaN/Infinity，否则横条宽度算出 "NaN%" 整条塌掉
const empty = du.storageStats(path.join(tmp, 'no-such-dir'));
ok(empty.dbBytes === 0 && empty.dbCount === 0, '目录不存在时给 0 与空明细');
ok(Number.isFinite(empty.dbOfDir) && Number.isFinite(empty.dbOfVolume), '★ 分母为 0 时占比是有限数（不是 NaN）');

section('3. IPC：体积只由主进程量');

const storageSrc = read('electron/ipc/storage.js');
ok(/handle\('storage:volume'/.test(storageSrc), '★ 注册 storage:volume 通道');
/* ★ Beta.335：基准从「数据目录」细化为「当前账户目录」★
 *   一账户一库之后数据根下是 accounts/<uid>/ 整棵树，量数据根会把
 *   **其它账户**的库也列进明细 —— 用户 A 能看到用户 B 有几个库、各占多大。
 *   隔离不只挡读文档，体量信息也是账户间的边界。 */
ok(
  /handle\('storage:volume',[\s\S]{0,200}diskusage\.storageStats\(db\.currentAccountDir\(\)/.test(storageSrc),
  '★ 量的是当前账户目录，不是数据根（否则会暴露其它账户的库体积）'
);
ok(
  !/handle\('storage:volume',[\s\S]{0,200}storageStats\(keystore\.readDataDir\(\)\)/.test(storageSrc),
  '★ storage:volume 不得以数据根为基准'
);
const preloadSrc = read('electron/preload.js');
ok(/storageVolume: \(\) => call\('storage:volume'\)/.test(preloadSrc), '★ preload 暴露 storageVolume');

section('4. StorageUsage 组件：两条横条的语义');

const usageSrc = read('src/components/settings/StorageUsage.vue');
ok(/A\.storageVolume\(\)/.test(usageSrc), '★ 体积走 storageVolume（不在渲染层自己算）');
/* 剥注释再测：组件头注释里**必须**提到 fs.statfs（解释"为什么不在前端算"），
 * 不剥的话这条会被自己的说明文字判死。 */
const usageNoComment = usageSrc
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');
ok(
  !/statfsSync|readdirSync|statSync/.test(usageNoComment),
  '★ 渲染层不做文件系统统计（渲染进程没有 fs，写了也跑不了）'
);
ok(/dbOfVolume/.test(usageSrc) && /dbOfDir/.test(usageSrc), '★ 两级占比都画：本盘内 / 数据目录内');
/* 最小可见宽度：10px 高的条上，0.002% 会被四舍五入成 0 像素 —— 用户看到的是"没画" */
ok(/max\(\$\{[\s\S]{0,60}minPx\}px\)|max\(/.test(usageSrc), '★ 数据库段有最小可见宽度（占比极小时仍画得出来）');
ok(/function pctText/.test(usageSrc) && /<0\.01%/.test(usageSrc), '★ 极小占比显示「<0.01%」而不是「0%」');
ok(
  /Math\.min\(1/.test(usageSrc) && /Math\.max\(0/.test(usageSrc),
  '★ 宽度计算夹在 0..1（脏数据或分母异常不会把条画出界）'
);
ok(/usageMeasuring|loading/.test(usageSrc), '有测量中状态（不画假横条）');
ok(/dbFiles/.test(usageSrc) && /v-if="v\.dbCount > 1"/.test(usageSrc), '多个库时给出逐文件明细（只一个库时不必展开）');
/* 与全站字体/主题单一来源一致 */
ok(/var\(--font-mono\)/.test(usageSrc), '等宽字体走 --font-mono（不写死字体栈）');
/* 负向：组件里不得出现"写死字族名"的 font-family（一律 var(--font-mono) / var(--font-ui)）。
 * 用逐行判断而不是整段正则：CSS 里可能同时出现多行 font-family，只测第一处会漏。 */
const hardFont = usageSrc.split('\n').filter(l => /font-family:/.test(l) && !/font-family:\s*var\(/.test(l));
ok(hardFont.length === 0, `字体族只引用变量（写死 ${hardFont.length} 处）`);

section('5. 统计卡的位置：.card-stack 的直接子元素');

const dataSrc = read('src/components/settings/DataSection.vue');
ok(/import StorageUsage from '\.\/StorageUsage\.vue'/.test(dataSrc), '★ DataSection 引入统计卡');
ok(
  /<div class="card-stack">\s*(<!--[\s\S]*?-->\s*)?<StorageUsage \/>/.test(dataSrc),
  '★ 统计卡是 .card-stack 的第一个直接子元素（不做外层包装，否则卡片零间距相贴）'
);
const settingsSrc = read('src/pages/SettingsPage.vue');
ok(
  !/<div[^>]*class="card-stack"[\s\S]{0,80}<StorageUsage/.test(settingsSrc),
  '★ SettingsPage 不再自建一层包装（间距唯一来源是 .card-stack > .card + .card）'
);

section('6. 清理页：当前主数据库体积');

const cleanSrc = read('src/components/settings/CleanupSection.vue');
ok(/cleanupDbSizeLabel/.test(cleanSrc), '★ 清理卡顶部显示主库体积');
ok(
  /stats\.compactDb[\s\S]{0,80}sizeText/.test(cleanSrc),
  '★ 体积取自 compactDb 预检结果（同一次请求，不另开 IPC —— 两次查会漂移）'
);
ok(
  /computed\(\(\) => \{[\s\S]{0,200}dbSizeText/.test(cleanSrc) || /const dbSizeText = computed/.test(cleanSrc),
  'dbSizeText 是 computed（预检回来后自动更新）'
);
ok(/return s && s\.sizeText \? s\.sizeText : '…'/.test(cleanSrc), '未测量完成时给省略号（0 B 会被读成"库是空的"）');
ok(/openMounted|onMounted/.test(cleanSrc), '（依据）进入清理页即自动预检，用户不必先点扫描');

const usageGeoSrc = read('src/components/settings/StorageUsage.vue');
const importSrc = read('src/components/ImportWizard.vue');
const baseSrc = read('src/styles/base.css');
const statCardsSrc = read('src/components/home/StatCards.vue');
const statDetailSrc = read('src/components/home/StatDetail.vue');
const regionSrc = read('src/pages/RegionView.vue');
const themesSrc = read('src/styles/themes.css');

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 第 7 节如实改写：几何从「各组件自写 999px 胶囊」上收为 base.css 的 .pbar，并断言五处调用方都在用 */
section('7. 进度条几何：唯一来源 .pbar（Beta.426 全站统一）');

/* ★ 用户两次反馈是同一个几何问题的两面 ★
 *   第一次：「进度条之间竟然是圆角」→ 接缝不该有圆角；
 *   第二次：「所有进度条两端要圆角」→ 整条两端必须有圆角。
 *   两者并不矛盾，正确形态唯一：**外层裁形、内层不裁**。
 *   —— 父级 border-radius + overflow:hidden 负责两端；每个段自己 border-radius:0，
 *      且相邻段之间不许有 gap（gap 会露出底色，等于在接缝处"画"出两条圆弧）。
 *
 * ★ Beta.426 追加：几何只允许有一份 ★
 *   用户要求「储存进度条复用首页卡片的进度条样式」。原来 5 份轨道实现里，
 *   首页/统计/大区是 radius-sm 无描边，存储/导入是 999px + inset 描边 —— 两种外观。
 *   现统一到 base.css 的 .pbar：组件里再出现 .u-bar/.pg-track/.cat-bar/.h-track
 *   的轨道几何即视为回退（各写一套），断言直接报红。 */

function ruleBody(src, selector) {
  const i = src.indexOf(selector + ' {');
  if (i < 0) return '';
  return src.slice(i, src.indexOf('}', i));
}

const pbar = ruleBody(baseSrc, '.pbar');
ok(!!pbar, '★ base.css 定义 .pbar（进度条几何唯一来源）');
ok(/border-radius:\s*var\(--radius-sm\)/.test(pbar), '★ 两端圆角取 --radius-sm（与首页卡片同规格）');
ok(!/border-radius:\s*999px/.test(pbar), '★ 不再用 999px 胶囊（与首页卡片不一致的旧写法）');
ok(/overflow:\s*hidden/.test(pbar), '★ 外层 overflow:hidden（否则圆角只是视觉上骗人，子元素会溢出成方角）');
ok(/background:\s*var\(--surface-3\)/.test(pbar), '★ 轨道底色 --surface-3（与首页卡片同源）');
ok(!/box-shadow:\s*inset/.test(pbar), '★ 轨道不再用 inset 描边（首页卡片无描边，用户要求按它统一）');
ok(!/\bgap\s*:/.test(pbar), '★ 段之间不许有 gap（空隙会露出底色，接缝两侧被切成圆弧）');

const pbarSeg = ruleBody(baseSrc, '.pbar > *');
ok(/border-radius:\s*0/.test(pbarSeg), '★ 每一段自己不圆角（圆角只属于整条的两端，不属于任何一段）');
ok(!/border-radius:\s*[1-9]/.test(pbarSeg), '★ 段内不得出现非零圆角');
/* 单段（首页待整理 / 统计详情 / 大区分类 / 导入进度）保留圆头填充：
   用 :only-child 按结构判断，不按组件名特判 —— 多段的数据存储仍走接缝直角。 */
ok(
  /\.pbar > \*:only-child\s*\{[^}]*border-radius:\s*var\(--radius-sm\)/.test(baseSrc),
  '★ 单段填充沿用首页卡片的圆头（:only-child 结构判定）'
);

/* 五处调用方必须都用 .pbar —— 任何一个还在写自己的轨道样式，就是"只改一处"的半成品 */
for (const [label, src, container] of [
  ['数据存储（StorageUsage）', usageGeoSrc, 'pbar'],
  ['导入进度（ImportWizard）', importSrc, 'pbar pg-bar'],
  ['首页待整理（StatCards）', statCardsSrc, 'pbar'],
  ['统计详情（StatDetail）', statDetailSrc, 'pbar'],
  ['大区分类（RegionView）', regionSrc, 'pbar h-bar']
]) {
  ok(new RegExp(`class="${container.replace(/ /g, '\\s+')}"`).test(src), `★ ${label} 使用 .pbar 轨道`);
  /* 旧类名一个都不许留：只改其中一条 .pbar、另一条还挂 .u-bar 也算半成品 */
  ok(!/class="[^"]*\b(u-bar|pg-track|cat-bar|sd-bar|h-track)\b/.test(src), `★ ${label} 不再用旧轨道类名`);
  ok(!/\.(u-bar|pg-track|cat-bar|sd-bar|h-track)\s*\{[^}]*border-radius/.test(src), `★ ${label} 不再自写轨道圆角（几何归 .pbar）`);
}

const pgFill = ruleBody(importSrc, '.pg-fill');
ok(!/border-radius:\s*[1-9]/.test(pgFill), '★ 导入填充块自己不圆角');

section('8. 进度条配色：彩色分段 + 线框主题线框化（Beta.331）');

/* ★ 用户两轮反馈把这条钉死了 ★
 *   「第一进度条颜色对比不明显」→ 曾把数据库段改成 --text-2 深灰，结果
 *   「我要彩色进度条，怎么全灰了」——修对比度修掉了颜色信息。
 *   「线框模式下进度条要线框样式」→ 线框主题里三色归一，等于又变全黑。
 *   正确的三层：
 *     ① 默认主题：三段不同色（--c-blue / --c-green / 淡灰），颜色本身就是分段线索；
 *     ② 线框主题：实心块换 --fill-line 斜线填充（项目唯一来源），靠疏密区分；
 *     ③ 极小占比：最小可见宽度 ≥6px（0.0018% 在 900px 条上只有 0.016px）。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 段选择器随类名改名为 .pbar-seg.*（原文 .seg.* 与全局分段切换器撞车） */
const segDb = ruleBody(usageGeoSrc, '.pbar-seg.db');
const segOther = ruleBody(usageGeoSrc, '.pbar-seg.other');
const segRest = ruleBody(usageGeoSrc, '.pbar-seg.rest');

/* ★ 用户：「数据条之间不要有圆角」。
 *   根因是类名撞车：进度段曾叫 .seg，与 components.css 的分段切换器
 *   `.seg { border-radius: var(--radius-sm) }` 同名 → 每段被套上 8px 圆角 + 1px 描边。
 *   这里锁两件事：
 *     ① 进度段不得再用 .seg 这个类名（结构性防回退，不靠"再加一条压制规则"）；
 *     ② 段自身的 border-radius 必须为 0（几何归 .pbar，接缝必须是直角）。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 撞车断言剥离注释后判定（注释可自述历史类名） */
/* 判据只看代码：注释里引用历史类名（说明撞车根因）不算违规 */
const usageCodeOnly = usageGeoSrc
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/\/\*[\s\S]*?\*\//g, '');
ok(
  !/class="seg\b/.test(usageCodeOnly) && !/className:\s*'seg\b/.test(usageCodeOnly),
  '★ 进度段不得再用全局分段切换器类名 .seg（撞车会带回圆角 + 描边）'
);
ok(
  /\.pbar > \* \{[^}]*border-radius:\s*0/.test(baseSrc),
  '★ .pbar 子元素 border-radius:0（接缝直角，只有整条两端由外层裁圆）'
);

ok(/background:\s*var\(--c-blue\)/.test(segDb), '★ 数据库段用彩色 --c-blue（不是深灰）');
ok(!/var\(--text-2\)/.test(segDb) && !/var\(--border-strong\)/.test(segDb), '★ 数据库段不得再落回灰阶');
ok(/background:\s*var\(--c-green\)/.test(segOther), '★ 其它已用段用 --c-green（与数据库段可区分）');
ok(/background:\s*var\(--surface-3\)/.test(segRest), '剩余段保持极淡（读作"还空着"）');
ok(
  new Set([segDb, segOther, segRest].map(b => (b.match(/background:\s*([^;]+)/) || [])[1])).size === 3,
  '★ 三段背景互不相同（相同就等于没分段）'
);

/* 图例与横条同源：用同一组变量，不另写色值 */
for (const [sel, v] of [
  ['.lg s.db', '--c-blue'],
  ['.lg s.other', '--c-green']
]) {
  const i = usageGeoSrc.indexOf(sel);
  ok(i >= 0 && usageGeoSrc.slice(i, usageGeoSrc.indexOf('}', i)).includes(v), `图例 ${sel} 与横条同源（${v}）`);
}
/* 图例不得出现第二套写死的色值（改了横条忘了图例 = 图上两色、条上一色） */
ok(!/\.lg s\.(db|other) \{[^}]*#[0-9a-fA-F]{3,6}/.test(usageGeoSrc), '图例不写死色值，只引用变量');

/* 线框主题：必须覆盖，且必须用 --fill-line（不另造纹理） */
ok(
  /\[data-theme='wire'\] \.pbar-seg\.db \{[^}]*var\(--fill-line\)/.test(usageGeoSrc),
  '★ 线框主题下数据库段改用斜线填充 --fill-line'
);
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 线框描边随几何上收到 base.css 的 .pbar，断言改指唯一来源 */
ok(
  /\[data-theme='wire'\] \.pbar \{[^}]*border:\s*1px solid var\(--text\)/.test(baseSrc),
  '★ 线框主题下整条走墨线描边（不是内阴影灰线）'
);
ok(
  !/\[data-theme='wire'\] \.(u-bar|pg-track|cat-bar|sd-bar|h-track)/.test(usageGeoSrc + importSrc + statCardsSrc + statDetailSrc + regionSrc),
  '★ 线框描边只此一处（组件不再各写一份 wire 覆盖）'
);
ok(/\[data-theme='wire'\] \.lg s\.db/.test(usageGeoSrc), '线框主题下图例同步线框化');

/* 导入进度条：同一个"进行中"色 + 同一条线框规则 */
const pgFillBg = ruleBody(importSrc, '.pg-fill');
ok(/background:\s*var\(--c-blue\)/.test(pgFillBg), '★ 导入进度条与存储占用同色（--c-blue）');
ok(
  /\[data-theme='wire'\] \.pg-fill \{[^}]*var\(--fill-line\)/.test(importSrc),
  '★ 导入进度条线框主题下也用 --fill-line'
);

/* 最小可见宽度：宽度才是"对比不明显"的真病根，颜色换不来像素 */
const minWidths = [...usageGeoSrc.matchAll(/pct\(v\.\w+,\s*(\d+)\)/g)].map(m => Number(m[1]));
ok(minWidths.length >= 2, `两处数据库段都传了最小宽度（实得 ${minWidths.length} 处）`);
ok(
  minWidths.every(n => n >= 6),
  `★ 数据库段最小可见宽度 ≥6px（实得 ${minWidths.join('/')}；2px 只是一个点）`
);

section('9. 设置页内切换栏目要回到顶部');

/* 「设置页内的栏目切换不会重置回顶部」：
 *   nav.js 的 _resetScroll 只在换页时跑，栏目切换不经过导航出口，必须自己归零。
 *   锁三件事：有 watch(sec)、flush 是 sync（避免"先渲染再当众滚上去"）、
 *   同时覆盖 .main 与 documentElement（换布局时不用改代码）。 */
const setSrc = read('src/pages/SettingsPage.vue');
/* prettier 会把 watch(sec, () => {…}) 拆成多行 watch(\n  sec,\n  () => {…})，
 * 所以锚点只认 watch(\n  sec，不认单行写法 —— 否则格式化一次测试就误报。 */
const _w = setSrc.indexOf('watch(\n  sec,');
const scrollFix = _w >= 0 ? setSrc.slice(_w) : setSrc.slice(setSrc.indexOf('watch(sec,'));
ok(scrollFix.length > 0, '★ 有 watch(sec, …) 响应栏目切换');
ok(/flush:\s*'sync'/.test(scrollFix.slice(0, 500)), '★ flush: sync（patch 前归零，不让用户看到滚动抽搐）');
ok(/querySelector\('\.main'\)/.test(scrollFix), '归零主滚动容器 .main（与 nav.js 同一目标）');
ok(/documentElement/.test(scrollFix), '兜底 documentElement（页面自身滚动时也能归零）');
ok(/\.scrollTop\s*=\s*0/.test(scrollFix), '确实把 scrollTop 置 0');

section('10. 字段表标题：四个调用点一律不传（Beta.331）');

/* ★ 用户两次追问 「为什么有字段数据这几个字」 / 「局域共享文章页还存在 字段数据 字样」 ★
 *
 * Beta.328 把四处重复实现收敛到 FieldTable 组件，但 `title` 做成了**可选 prop**，
 * 于是"改没改干净"取决于调用方：Beta.329 删了 3 处，漏了 LanShare 那一处。
 * 这类"收敛了组件、没收敛调用参数"的漏法不会报错，只能靠遍历调用点来守。
 * 现在四处一律不传，title 成为废弃入口 —— 若将来有人又传，这里直接报红。 */
const FIELD_CALLERS = ['src/pages/PostView.vue', 'src/pages/LanShare.vue'];
let fieldCalls = 0;
for (const f of FIELD_CALLERS) {
  const src = read(f);
  // 取每个 <FieldTable ... /> 的完整标签文本（跨行的也要盖住）
  const tags = src.match(/<FieldTable[\s\S]*?\/?>/g) || [];
  fieldCalls += tags.length;
  const withTitle = tags.filter(t => /:?title\s*=/.test(t));
  ok(withTitle.length === 0, `★ ${f} 的 FieldTable 不再传 title（实得 ${withTitle.length} 处）`);
}
ok(fieldCalls === 4, `四个调用点齐全（文章页 / 历史版本预览 / 编辑预览 / 局域共享，实得 ${fieldCalls} 处）`);

/* 文案也随之废弃：留着 key 没人用，下一个改这块的人会以为它还在生效 */
const lsParts = read('src/i18n/parts/lanshare.zh-CN.js');
ok(!/fieldsTitle/.test(lsParts), '废弃的 lanshare.fieldsTitle 已从 12 语字典移除');

/* 文章页与共享页的字段表必须是同一形态：mode=card，
 * 不能一边 card 一边 bare —— 那会让同一份文档在两处显示成两种边框层级。 */
const pvSrc = read('src/pages/PostView.vue');
const lsSrc = read('src/pages/LanShare.vue');
ok(
  /<FieldTable[^>]*mode="card"/.test(pvSrc) && /<FieldTable[\s\S]{0,120}mode="card"/.test(lsSrc),
  '文章页与共享页都用 card 形态'
);

section('11. 正文模块：三处同一套留白，以文章页为准（Beta.331）');

/* ★ 用户要求「正文模块样式统一，以正文页面为准」★
 *
 * 【改造前五处各不相同】
 *   文章页正文 .body-card   → 4px 18px 14px
 *   文章页字段表 .fld-card  → **零内边距**（.card 本身不带 padding，旧规则 .fields-card 是死码）
 *   共享页字段表 .pr-fields → 6px 18px 14px
 *   共享页正文 .pr-body     → 16px 18px  （且缺 .post-content，正文排版全丢）
 *   预览弹层 .pv-sheet      → 14px 16px
 *   同一份文档在五处疏密不同，用户会怀疑哪一页才是真的。
 *
 * 【本组锁四件事】
 *   ① 留白只有一个来源（components.css 的 .post-block 家族，取 --post-pad-* 变量）；
 *   ② 字段表靠 .post-block--table 减掉 td 的 10px，文字起点与正文对齐；
 *   ③ 三处正文块都挂 .post-block，且都带 .post-content（正文排版来源）；
 *   ④ 页面内不再各自硬编码 padding（否则 scoped 会静默压过公共层）。 */
const compSrc = read('src/styles/components.css');
const pvSrc2 = read('src/pages/PostView.vue');
const lsSrc2 = read('src/pages/LanShare.vue');
const tblSrc = read('src/components/post/FieldTable.vue');

/* ① 变量契约存在，且三个类都在 */
for (const v of ['--post-pad-y', '--post-pad-x', '--post-pad-b', '--tbl-cell-pad-x']) {
  ok(new RegExp(`${v}:\\s*\\d+px`).test(compSrc), `（依据）components.css 定义 ${v}`);
}
ok(/\.post-block \{/.test(compSrc), '★ 有 .post-block（正文块）');
ok(/\.post-block--table \{/.test(compSrc), '★ 有 .post-block--table（字段表块）');
ok(/\.post-block--flush \{/.test(compSrc), '★ 有 .post-block--flush（sheet 内的无框块）');
/* 字段表块必须减掉单元格内边距，否则文字起点差一格 */
const tblBlock = (compSrc.match(/\.post-block--table \{([^}]*)\}/) || [])[1] || '';
ok(
  /calc\(var\(--post-pad-x\) - var\(--tbl-cell-pad-x\)\)/.test(tblBlock),
  '★ 字段表块用 calc 减掉 td 的 10px（否则字段名比正文首字右移 10px）'
);
ok(!/--post-pad-x\)\s*[^)]*var\(--post-pad-x\)/.test(tblBlock) || /calc/.test(tblBlock), '字段表块左右不用裸 18px');

/* ② 三处正文块都挂 .post-block + .post-content */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.431 · 文章页正文卡新增 .prose-main（阅读行宽的载体）；本断言改为锚「class 里含 post-block」而非整串字面量，避免挂新类就假红 */
ok(/class="card body-card post-block[^"]*"/.test(pvSrc2), '★ 文章页正文挂 .post-block（可带 .prose-main 等修饰类）');
ok(/class="card body-card post-block prose-main"/.test(pvSrc2), '★ 文章页正文挂 .prose-main（宽屏阅读行宽的语义载体，Beta.431）');
ok(/<div class="post-content" v-html="renderedHtml"/.test(pvSrc2), '★ 文章页正文带 .post-content');
ok(
  /class="card pr-body post-block post-content"/.test(lsSrc2),
  '★ 共享页正文同时挂 .post-block 与 .post-content（此前只有 card pr-body，排版全丢）'
);

/* ③ 字段表两种模式各用哪个块 */
ok(/post-block--table/.test(tblSrc), '★ FieldTable 的 card 模式挂 .post-block--table');
ok(/post-block--flush/.test(tblSrc), '★ FieldTable 的 bare 模式挂 .post-block--flush（留白交给 sheet）');

/* ④ 页面内不得再硬编码正文块的 padding / 不得残留死规则 */
/* 三种注释都要剥：HTML 注释、块注释、行注释。
 * 注释里保留「原来写 .body-card 带 padding」这类历史说明是刻意的，
 * 不剥会把说明文字当成生效规则。 */
const noNotes = src =>
  src
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
ok(!/\.fields-card\s*[,{]/.test(noNotes(pvSrc2)), '★ 文章页不再有 .fields-card 死规则');
const bodyCardRule = (noNotes(pvSrc2).match(/\.body-card \{([^}]*)\}/) || [])[1];
ok(bodyCardRule === undefined, '★ .body-card 不再自带 padding（模板已挂 .post-block，两处都写必有其一被忘）');
const lsFieldsRule = (noNotes(lsSrc2).match(/\.pr-fields \{([^}]*)\}/) || [])[1] || '';
ok(!/padding/.test(lsFieldsRule), '★ 共享页字段表不再自己写 padding');
const lsBodyRule = (noNotes(lsSrc2).match(/\.pr-body \{([^}]*)\}/) || [])[1] || '';
ok(!/padding/.test(lsBodyRule), '★ 共享页正文不再自己写 padding');

/* ⑤ 预览弹层的纸与正文左右取同一变量 */
const sheetRule = (noNotes(pvSrc2).match(/\.pv-sheet \{([^}]*)\}/) || [])[1] || '';
ok(/var\(--post-pad-x\)/.test(sheetRule), '★ 预览弹层 .pv-sheet 左右用 --post-pad-x（不再写死 16px）');

done();
