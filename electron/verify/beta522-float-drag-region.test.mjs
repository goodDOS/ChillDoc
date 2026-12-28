/**
 * Beta.522 契约：浮窗与主窗标题栏重叠时拖拽被主窗吞掉（.no-drag 全局化）
 *
 * 用户原话（2026-12-17）：「运行浮窗若与主窗控制栏重叠拖拉时会优先拖拉主窗导致无法拖动浮窗」
 *
 * 概念联网对齐（concept-web-align，详见 docs/规格-CloseBook.522-…）：
 *   Electron 官方文档 Custom Window Interactions · Custom draggable regions：
 *     "draggable areas ignore all pointer events. ... Setting app-region: no-drag reenables
 *      pointer events by excluding a rectangular area from a draggable region."
 *   → 44px 标题栏 .titlebar-skin 是 drag 区；覆盖其上的浮层必须自身有生效的 no-drag，
 *     否则 pointerdown 被吞、拖浮窗变成拖主窗。
 *
 * 根因：base.css 把豁免写成 `.titlebar-skin .no-drag`，只对标题栏后代生效；
 *   FloatShell 根 `.float-log no-drag` 是 fixed 挂在 App 根，类名挂空 → 浮窗从未获得 no-drag。
 * 修法：`.no-drag` 作为全局基类生效（不依赖 DOM 位置）；FindBar 同一失效模式一并修好。
 *
 * 验证点：
 *   1. base.css：.no-drag 全局规则存在且声明 no-drag；.titlebar-skin 仍为 44px drag 区
 *   2. 选择器匹配语义：不在 .titlebar-skin 内的浮窗根能被全局 .no-drag 匹配（旧规则匹配不到）
 *   3. FloatShell 根带 no-drag、fixed 定位；两浮窗（FloatLog / McpWorkFloat）共用同一外壳
 *   4. 同类排查：FindBar no-drag 一并生效；Mask .mask 自带 scoped no-drag 保持
 *   5. 单一来源：浮窗不重复声明 app-region；R522 台账并入 LEDGER；文档落盘
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => existsSync(path.join(ROOT, p));
const strip = s =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
/* 取组件 <style> 体并剥注释：scoped 样式块先净化再解析，避免注释被并入 selectorText */
function styleOf(raw) {
  const i = raw.indexOf('<style');
  if (i < 0) return '';
  const j = raw.indexOf('>', i) + 1;
  return raw.slice(j, raw.lastIndexOf('</style>')).replace(/\/\*[\s\S]*?\*\//g, '');
}
const { ok, section, done } = createHarness();

/* 从 CSS 文本抽出所有规则块（顶层，足够本契约的扁平规则） */
function parseRules(css) {
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    out.push({ selectorText: m[1].trim(), body: m[2] });
  }
  return out;
}
/* 选择器列表 → 扁平数组（去空白） */
const selectorList = sel =>
  sel
    .split(',')
    .map(s => s.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
/* 极简匹配模拟：复合选择器按 .class 片段判断；后代选择器要求祖先链包含全部前段类 */
function matchesClasses(sel, classes, ancestors) {
  const parts = sel.split(' ').filter(Boolean);
  const need = parts.map(p => (p.match(/\.[\w-]+/g) || []).map(c => c.slice(1)));
  const hasAll = (want, have) => want.length > 0 && want.every(c => have.includes(c));
  if (!hasAll(need[need.length - 1], classes)) return false;
  if (need.length === 1) return true;
  let ai = ancestors.length - 1;
  for (let i = need.length - 2; i >= 0; i--) {
    let found = false;
    for (; ai >= 0; ai--) {
      if (hasAll(need[i], ancestors[ai])) {
        found = true;
        ai--;
        break;
      }
    }
    if (!found) return false;
  }
  return true;
}

section('1. base.css：.no-drag 全局基类生效（根因修复）');
const baseCssRaw = read('src/styles/base.css');
const baseCss = baseCssRaw.replace(/\/\*[\s\S]*?\*\//g, '');
const rules = parseRules(baseCss);
{
  const tb = rules.find(r => selectorList(r.selectorText).includes('.titlebar-skin'));
  ok(tb && /-webkit-app-region:\s*drag/.test(tb.body), '（前提）主窗 .titlebar-skin 仍是 drag 区（标题栏可拖窗口）');
  ok(tb && /height:\s*44px/.test(tb.body), '（前提）.titlebar-skin 高度 44px（drag 带范围）');

  const ndRules = rules.filter(r => /-webkit-app-region:\s*no-drag/.test(r.body));
  ok(ndRules.length > 0, 'base.css 存在声明 -webkit-app-region: no-drag 的规则');
  const globalNoDrag = ndRules.filter(r => selectorList(r.selectorText).includes('.no-drag'));
  ok(globalNoDrag.length === 1, '★ .no-drag 作为独立全局选择器出现在 no-drag 规则中（不依赖 .titlebar-skin 祖先）');
  ok(
    ndRules.some(r => selectorList(r.selectorText).includes('*.no-drag') === false && selectorList(r.selectorText).includes('.no-drag')),
    '★ 全局 .no-drag 选择器不带祖先限定'
  );
  ok(
    /\/\* 改动追溯：[^*]*Beta\.522[^*]*\*\/\s*\.no-drag,\s*\n\s*\.titlebar-skin \.no-drag\s*\{/.test(baseCssRaw),
    '★ Beta.522 逐段追溯注释紧贴 .no-drag 规则上方；旧 .titlebar-skin .no-drag 选择器保留在合并列表'
  );
  const noDragRule = globalNoDrag[0];
  ok(/-webkit-app-region:\s*no-drag/.test(noDragRule.body), '全局 .no-drag 规则体声明 -webkit-app-region: no-drag');
}

section('2. 选择器匹配语义：浮窗根（不在标题栏内）能获得豁免');
{
  const noDragRules = parseRules(baseCss).filter(r => /-webkit-app-region:\s*no-drag/.test(r.body));
  const allSelectors = noDragRules.flatMap(r => selectorList(r.selectorText));
  /* 场景：.float-log.no-drag 挂在 App 根，祖先链 ['.app-shell'] 不含 .titlebar-skin */
  const floatClasses = ['float-log', 'no-drag'];
  const floatAncestors = [['app-shell']];
  const matchedNow = allSelectors.some(sel => matchesClasses(sel, floatClasses, floatAncestors));
  ok(matchedNow, '★ 根下 .float-log.no-drag 命中 no-drag 规则（修复后：修复前仅 .titlebar-skin .no-drag 匹配不到）');
  const onlyOld = ['.titlebar-skin .no-drag'].some(sel => matchesClasses(sel, floatClasses, floatAncestors));
  ok(!onlyOld, '（根因复现）旧选择器 .titlebar-skin .no-drag 对根下浮窗匹配为 false');
  /* 标题栏内品牌区仍匹配（不回归） */
  ok(
    allSelectors.some(sel => matchesClasses(sel, ['brand', 'no-drag'], [['titlebar', 'titlebar-skin']])),
    '标题栏内 .no-drag（品牌区/占位 span）仍被匹配（旧行为不回退）'
  );
}

section('3. FloatShell：根带 no-drag 且 fixed 挂根；两浮窗共用同一外壳');
{
  const raw = read('src/components/FloatShell.vue');
  const code = strip(raw);
  const tpl = raw.slice(raw.indexOf('<template>'), raw.indexOf('</template>'));
  ok(/<div[^>]*class="float-log no-drag"/.test(tpl), '★ FloatShell 根节点保留 class="float-log no-drag"（豁免类单一来源，挂类即生效）');
  ok(/@pointerdown\.prevent="startDrag"/.test(tpl), '浮窗标题栏 .fl-head 仍由 pointerdown 触发 startDrag');
  ok(/function startDrag\(e\) \{/.test(code) && /window\.addEventListener\('pointermove', onDrag\)/.test(code), '拖拽实现保持 pointermove/pointerup 全局监听（逻辑本身正确，根因在事件被 drag 区吞）');
  const css = styleOf(raw);
  const flRule = parseRules(css).find(r => selectorList(r.selectorText).includes('.float-log') && /position:\s*fixed/.test(r.body));
  ok(flRule && /position:\s*fixed/.test(flRule.body), '（事实）浮窗根 position: fixed 挂在 App 根（不在 .titlebar-skin 后代内）');
  ok(!/app-region/.test(css), '浮窗 scoped 样式不重复声明 app-region（豁免只在 .no-drag 基类一处，不各写一份）');

  const floatLog = read('src/components/FloatLog.vue');
  const mcpFloat = read('src/components/McpWorkFloat.vue');
  ok(/<FloatShell\b/.test(floatLog) && /<FloatShell\b/.test(mcpFloat), '★ 运行浮窗（FloatLog）与 MCP 工作浮窗（McpWorkFloat）共用 FloatShell 外壳 → 一处修复两窗同时生效');
  const appVue = read('src/App.vue');
  ok(/<FloatLog\s*\/>/.test(appVue) && /<McpWorkFloat\s*\/>/.test(appVue), '（结构）两浮窗组件在 App.vue 挂载');
}

section('4. 举一反三：FindBar 同类缺陷一并修好；Mask 豁免保持');
{
  const raw = read('src/components/FindBar.vue');
  const tpl = raw.slice(raw.indexOf('<template>'), raw.indexOf('</template>'));
  ok(/class="find-bar no-drag"/.test(tpl), '★ FindBar 根保留 no-drag 类（全局规则生效后，fixed 浮层不再被标题栏吞点击）');
  const css = styleOf(raw);
  const rule = parseRules(css).find(r => selectorList(r.selectorText).includes('.find-bar') && /position:\s*fixed/.test(r.body));
  ok(rule && /position:\s*fixed/.test(rule.body), '（事实）FindBar 为 fixed 挂根，此前同样受旧选择器限定影响');

  const maskCss = read('src/components/Mask.vue');
  const maskScoped = styleOf(maskCss);
  const maskRule = parseRules(maskScoped).find(r => selectorList(r.selectorText).includes('.mask') && /position:\s*fixed/.test(r.body));
  ok(maskRule && /-webkit-app-region:\s*no-drag/.test(maskRule.body), 'Mask.vue 的 .mask scoped no-drag 保持原样（既有正确实现不动）');
  ok(/position:\s*fixed/.test(maskRule.body) && /inset:\s*0/.test(maskRule.body), '.mask 仍 fixed inset:0（全屏遮罩豁免范围不变）');
}

section('5. 台账与文档');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/522:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 522 轮型号');
  ok(/const R522 = \[/.test(ledger), 'R522 台账段存在');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.523 · R522 之后并入 R523：放宽「必须最后一段」为「R521 之后已并入」 */
  ok(/\.\.\.R521,\s*\n\s*\.\.\.R522\b/.test(ledger), 'R522 并入 LEDGER（紧接 R521 之后）');
  ok(/\[\s*'src\/styles\/base\.css',\s*'\.no-drag,'\s*\]/.test(ledger), 'R522 登记 base.css 豁免锚点（.no-drag 合并选择器行）');
  ok(exists('docs/规格-CloseBook.522-浮窗拖拽被标题栏吞.md'), '规格文档存在');
  ok(exists('验收清单-CloseBook.522-浮窗拖拽被标题栏吞.md'), '验收清单存在');
}

done();
