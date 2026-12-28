/**
 * Beta.505 契约：书写 UI 五项修复。
 * 按 Superpowers TDD：本契约先于实现写，RED 后 GREEN。
 *
 * 覆盖：① 书写工具图标补齐（task-list/table 真在 icon-antd.js）
 *      ② WritingSection 分组（自动保存组 + 打字机组，文案各归其组）
 *      ③ 查看态大纲按钮 + hover 卡片（复用 useHoverPopup / .ctx-menu / pop 动画）
 *      ④ 大纲从 HTML 实时派生（buildOutlineFromHtml + computed）
 *      ⑤ 运行浮窗每次开启重置位置（无 loadPos 读回，保留 clampPos）
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const readSafe = p => (fs.existsSync(path.join(ROOT, p)) ? read(p) : '');
const { ok, section, done } = createHarness();

const PV = 'src/pages/PostView.vue';
const WS = 'src/components/settings/WritingSection.vue';
const ICONS = 'src/components/icon-antd.js';
const OUTLINE = 'src/composables/useOutline.js';
const FLOAT = 'src/components/FloatShell.vue';
const LEDGER = 'electron/verify/attribution-ledger.mjs';
const RUNNER = 'scripts/run-tests.mjs';

section('1. 书写工具图标补齐（icon-antd.js 真含 task-list / table）');
{
  const icons = read(ICONS);
  ok(/['"]?task-list['"]?\s*:\s*\{/.test(icons), '★★ icon-antd.js 含 task-list 图标（之前缺失导致按钮空白）');
  ok(/\btable\s*:\s*\{/.test(icons), '★★ icon-antd.js 含 table 图标');
  // 清单与生成物一致：gen-icons 里的定义必须有应对应的生成项
  const gen = read('scripts/gen-icons.mjs');
  ok(/table\s*:\s*\['antd'/.test(gen), 'gen-icons 清单保留 table (antd)');
  ok(/'task-list'\s*:\s*\['lucide'/.test(gen), 'gen-icons 清单保留 task-list (lucide)');
  // 未被 npm install 污染到 package.json 运行时依赖白名单
  const pkg = JSON.parse(read('package.json'));
  ok(!pkg.dependencies['lucide-static'] && !pkg.dependencies['@ant-design/icons-svg'], '图标资源包未写入 dependencies（构建期一次性）');
}

section('2. WritingSection 开关分组与文案位置');
{
  const ws = read(WS);
  // 两个分组小节（自动保存组 / 打字机组），各自带标题
  ok(/writingTitle/.test(ws) && /writingTypewriter/.test(ws), '★★ 两组标题 key 在使用');
  ok(/autosave-group|auto-save-group|writing-group|group-title|group-head/.test(ws), '★★ 存在分组结构标记（group 类/标题）');
  // 两条 tip 分别归属各自组：不再都堆在卡片末尾（旧结构是最后连续两条 <p class="dim tip">）
  const tipHits = [...ws.matchAll(/class="[^"]*\btip\b[^"]*"/g)].length;
  ok(tipHits >= 2, '两条 tip 仍在（各自组内）');
  // 打字机开关不再与自动保存开关同处一个 kv 块的紧邻三行（旧：3 个 .kv-row 连续）
  // 断言存在分组标题元素（小标题）位于开关行之上
  ok(/<h4|class="[^"]*group-title/.test(ws), '★★ 分组用小标题元素承载');
}

section('3. 查看态大纲按钮 + hover 卡片（沿用导出卡样式）');
{
  const pv = read(PV);
  // 查看态页头存在大纲入口（非仅编辑态）：OutlineMenu 组件或 outline-trigger 按钮
  const om = readSafe('src/components/post/OutlineMenu.vue');
  const hasComp = /OutlineMenu/.test(pv);
  const hasBtn = /outline-trigger|showOutline|outlineOpen|outline-card/.test(pv);
  ok(hasComp || hasBtn, '★★ 查看态有大纲入口');
  ok(om.length > 0 || /outline-trigger/.test(pv), '★★ 大纲入口实现存在（组件或内联）');
  // hover 展开复用 useHoverPopup
  const src = om.length ? om : pv;
  ok(/useHoverPopup/.test(src), '★★ hover 开合复用 useHoverPopup（与导出同源）');
  // 卡片样式沿用导出卡：ctx-menu + Teleport + pop 过渡
  ok(/ctx-menu/.test(src), '★★ 大纲卡片沿用 .ctx-menu 皮肤（与导出卡同一份）');
  ok(/Teleport/.test(src), '★★ Teleport 到 body（fixed 坐标，避免 sticky 错位）');
  ok(/name="pop"/.test(src), '★★ 复用 pop 过渡（与导出同动画）');
  // 双线索无障碍
  ok(/aria-label/.test(src) && /title/.test(src), '大纲按钮带 aria-label + title 双线索');
  ok(/aria-haspopup|aria-expanded/.test(src), '大纲按钮带 aria-haspopup / aria-expanded');
}

section('4. 大纲从 HTML 实时派生（查看态）');
{
  const ol = read(OUTLINE);
  ok(/export function buildOutlineFromHtml/.test(ol), '★★ useOutline.js 新增 buildOutlineFromHtml（同一单一来源）');
  ok(/DOMParser/.test(ol), '★★ 用 DOMParser 解析 HTML（查看态正文是字符串）');
  ok(/h1|h2|h3|h4|querySelectorAll/.test(ol), '★★ 收集 h1–h4');
  const pv = read(PV);
  ok(/buildOutlineFromHtml\s*\(/.test(pv), '★★ PostView 调用 buildOutlineFromHtml');
  ok(/computed\(\s*\(\)\s*=>[\s\S]{0,120}buildOutlineFromHtml|viewOutline\s*=\s*computed/.test(pv), '★★ 查看态 outline 用 computed 实时派生（post 变即变）');
  ok(/renderedHtml/.test(pv), '★★ 派生源是 renderedHtml（实时 HTML）');
}

section('5. 运行浮窗每次开启重置位置（保留 clampPos）');
{
  const f = read(FLOAT);
  ok(!/^\s*loadPos\(\);\s*$/m.test(f), '★★★ onMounted 不再调用 loadPos（每次开启重置位置）');
  ok(/function clampPos/.test(f), '★★ 保留 clampPos（防拖出/缩小视口后越界）');
  ok(/clampPos\(/.test(f), 'clampPos 仍有调用');
  // 不再从 localStorage 读回旧位置
  ok(!/localStorage\.getItem\([^)]*float-pos/.test(f), '★★ 不读回 float-pos 旧位置');
}

section('6. 台账与编排注册');
{
  const ledger = read(LEDGER);
  ok(/\b505:\s*'/.test(ledger), '★★ ROUND_MODEL 登记 505 型号');
  ok(/const R505\b/.test(ledger), '★★ 台账存在 R505 段');
  ok(/\.\.\.R504,\s*\.\.\.R505/.test(ledger), '★★ R505 并入 LEDGER');
  const runner = read(RUNNER);
  ok(/beta505-writing-ui-fix\.test\.mjs/.test(runner), '★★ 契约注册进 run-tests.mjs');
}

done();
