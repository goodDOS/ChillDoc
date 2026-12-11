/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.413 · 新增契约：控件几何/表面统一 + 毛玻璃首页卡片同源 + 圆角阶梯归一
 *
 * 【守护什么】
 *   用户三条诉求，逐条落成不变量（结构性判据，不手抄可派生清单）：
 *     1. 所有下拉按钮 / 搜索框同高同底：
 *        - 令牌 --ctrl-h（标准单行控件高度）/ --radius-xs（最小圆角档）在 themes.css :root 单一来源；
 *        - form 下拉、日期触发器、hex 输入、区域搜索框统一 height:var(--ctrl-h) + background:var(--surface)；
 *        - 删除 SearchFilters 对触发器/字段输入的二次 height:30px 覆盖（一处职责一处实现）；
 *        - 单行 input.input 统一高度，textarea 不受影响；
 *        - .input 背景保持 var(--surface)（beta350 已确立，本轮不推翻）。
 *     2. 毛玻璃下最近文档卡与统计卡同源：
 *        - .r-item / .r-empty 从装饰层（--glass-fill-3）移入阅读层（与 .panel 同组 --glass-fill-1）；
 *        - 降级组同步从 --surface-3 组移入 --surface 组。
 *     3. 近似尺寸归一：孤立 3px / 6px 圆角收敛到 --radius-xs。
 *
 * 【活性】契约须能被旧值证伪：注入 height:30px / 把 .r-item 放回装饰层 → 报红。
 * 运行：node electron/verify/beta413-control-unify.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = rel => readFileSync(path.join(root, rel), 'utf8');
/** 剥注释：判据只看真实代码，不被说明文字里的旧值干扰 */
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
/** 取某规则块（到第一个 }）——用于精确核对单条声明 */
const block = (src, head) => {
  const i = src.indexOf(head);
  if (i < 0) return '';
  const j = src.indexOf('}', i);
  return src.slice(i, j < 0 ? src.length : j + 1);
};

const themes = strip(read('src/styles/themes.css'));
const base = strip(read('src/styles/base.css'));
const dd = strip(read('src/components/Dropdown.vue'));
const dp = strip(read('src/components/DatePicker.vue'));
const cp = strip(read('src/components/ColorPicker.vue'));
const sf = strip(read('src/components/SearchFilters.vue'));
const rn = strip(read('src/components/RegionNav.vue'));
const ts = strip(read('src/components/settings/ThemeSection.vue'));
const ai = strip(read('src/components/settings/AiCodeSection.vue'));
const sp = strip(read('src/components/SharePanel.vue'));

section('1. 令牌单一来源：--ctrl-h / --radius-xs 定义在 themes.css :root');
ok(/--ctrl-h:\s*34px/.test(themes), '★ --ctrl-h: 34px 定义（标准单行控件高度）');
ok(/--radius-xs:\s*4px/.test(themes), '★ --radius-xs: 4px 定义（最小圆角档）');

section('2. 下拉 / 搜索族同高同底：height:var(--ctrl-h) + background:var(--surface)');
const ddForm = block(dd, '.dd-trigger {');
ok(/height:\s*var\(--ctrl-h\)/.test(ddForm), '★ form 下拉触发器高度走 --ctrl-h');
ok(/background:\s*var\(--surface\)/.test(ddForm), '★ form 下拉触发器底色 var(--surface)');
const dpTrig = block(dp, '.dp-trigger {');
ok(/height:\s*var\(--ctrl-h\)/.test(dpTrig), '★ 日期触发器高度走 --ctrl-h');
ok(/background:\s*var\(--surface\)/.test(dpTrig), '★ 日期触发器底色 var(--surface)');
const cpHex = block(cp, '.cp-hex {');
ok(/background:\s*var\(--surface\)/.test(cpHex), '★ hex 输入框底色 var(--surface)');
const sbFilter = block(rn, '.sb-filter {');
ok(/height:\s*var\(--ctrl-h\)/.test(sbFilter), '★ 区域搜索框高度走 --ctrl-h');
ok(/background:\s*var\(--surface\)/.test(sbFilter), '★ 区域搜索框底色 var(--surface)');
const sbAdd = block(rn, '.sb-filter-add {');
ok(/background:\s*var\(--surface\)/.test(sbAdd), '★ 区域搜索旁「+」钮同底色');
/* 反向：输入族控件不得再残留 var(--input-bg)（统一到 surface 单一来源） */
ok(!/var\(--input-bg\)/.test(dd + dp + cpHex + sbFilter + sbAdd), '★ 下拉/搜索控件不再用 --input-bg（消除双底色来源）');

section('3. 单行输入统一高度，textarea 不受影响');
ok(/input\.input\s*\{[^}]*height:\s*var\(--ctrl-h\)/.test(base), '★ 单行 input.input 高度走 --ctrl-h');
ok(/input\.input\s*\{[^}]*padding-top:\s*0/.test(base), '★ 单行输入上下 padding 归零（避免撑高越过令牌）');
ok(!/textarea\.input\s*\{[^}]*height:\s*var\(--ctrl-h\)/.test(base), '★ textarea.input 不被固定高度（多行输入保留自然高）');
const inputBase = block(base, '.input,\ntextarea.input {');
ok(/background:\s*var\(--surface\)/.test(inputBase), '（兼容 beta350）.input 底色仍是字面 var(--surface)');

section('4. 删除 SearchFilters 的二次 height:30px 覆盖（一处职责一处实现）');
const sfDdDp = block(sf, '.f-item :deep(.dd-trigger),');
ok(sfDdDp && !/height:\s*30px/.test(sfDdDp), '★ 筛选下拉/日期不再被二次压成 30px');
const sfInput = block(sf, '.f-item .input {');
ok(sfInput && !/height:\s*30px/.test(sfInput), '★ 筛选字段输入不再被二次压成 30px');

section('5. 毛玻璃首页卡片同源：.r-item / .r-empty 归入阅读层（与 .panel 同组）');
/* 阅读层组：html[data-glass=on] .card, … .tags-editor { background: var(--glass-fill-1) } */
const readGroup = block(themes, "html[data-glass='on'] .card,");
ok(/--glass-fill-1/.test(readGroup), '（定位）阅读层组用 --glass-fill-1');
ok(/\.r-item/.test(readGroup), '★ .r-item 已进阅读层组（与统计卡 .panel 同源）');
ok(/\.r-empty/.test(readGroup), '★ .r-empty 已进阅读层组');
/* 装饰层组：.badge … { background: var(--glass-fill-3) } 不得再含首页卡 */
const decoGroup = block(themes, "html[data-glass='on'] .badge,");
ok(/--glass-fill-3/.test(decoGroup), '（定位）装饰层组用 --glass-fill-3');
ok(!/\.r-item/.test(decoGroup) && !/\.r-empty/.test(decoGroup), '★ 首页卡已移出装饰层（不再更透更薄）');
/* 降级组（prefers-reduced-transparency）：主组 --surface 含首页卡，装饰组 --surface-3 不含 */
const degradeSurface = block(themes, "html[data-glass='on'] .card,\n  html[data-glass='on'] .panel,");
ok(/\.r-item/.test(degradeSurface), '（降级）.r-item 在主 surface 组');
const degradeDeco = block(themes, "html[data-glass='on'] .badge,\n  html[data-glass='on'] .chip,");
ok(!/\.r-item/.test(degradeDeco) && !/\.r-empty/.test(degradeDeco), '（降级）首页卡已移出 --surface-3 装饰组');

section('6. 圆角阶梯归一：孤立 3px / 6px → var(--radius-xs)');
ok(!/border-radius:\s*3px/.test(ts), '★ 主题预览卡不再用孤立 3px');
ok(/var\(--radius-xs\)/.test(ts), '★ 主题预览卡改用 --radius-xs');
ok(!/border-radius:\s*6px/.test(dp), '★ 日期面板不再用孤立 6px');
ok(!/border-radius:\s*6px/.test(cp), '★ 取色面板不再用孤立 6px');
ok(!/border-radius:\s*6px/.test(ai), '★ AI 配置面板不再用孤立 6px');
ok(!/border-radius:\s*6px/.test(sp), '★ 共享抽屉不再用孤立 6px');

section('7. 活性自测（判据可被旧值证伪，非恒真）');
ok(!/height:\s*var\(--ctrl-h\)/.test('height: 30px;'), '反例：旧值 height:30px 不满足统一令牌');
/* 装饰层判据对「.r-item 仍在装饰组」必须报红——用同一 block 判据跑一份伪造源码 */
const fakeDeco = "html[data-glass='on'] .badge,\nhtml[data-glass='on'] .r-item {\n background: var(--glass-fill-3);\n}";
const fakeDecoBlock = block(fakeDeco, "html[data-glass='on'] .badge,");
ok(/\.r-item/.test(fakeDecoBlock), '反例：伪造的装饰层含 .r-item 时判据能命中（证明第5节反向检查非空转）');
ok(/--glass-fill-1/.test('background: var(--glass-fill-1);'), '正例：阅读层判据可命中');
ok(!/--glass-fill-1/.test('background: var(--glass-fill-3);'), '反例：装饰层值不满足阅读层判据');
ok(/var\(--ctrl-h\)/.test('height: var(--ctrl-h);'), '正例：令牌判据可命中');

done();
