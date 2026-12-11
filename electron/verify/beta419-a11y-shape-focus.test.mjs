/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.419 · 新建契约：P0 无障碍硬伤修复 —— 全局 :focus-visible 焦点环 + 语义徽标/纯色圆点形状双编码。
 *
 * Beta.419 契约（视觉审美全修·轮次 1 / P0）：
 *   A. 全局焦点环：--focus-ring token + 低特异性 :where(...):focus-visible outline，
 *      键盘聚焦任意 button/a/[role=button]/[tabindex] 都有可见指示；
 *      用 :where() 零特异性 → 组件已有的更高特异性焦点规则自然覆盖，杜绝双环；
 *      box-shadow 焦点环（tabs）补 outline:none 抑制全局环，避免双重描边。
 *   B. 徽标形状双编码：.badge.ok/warn/info/danger 各带 ::before 几何形状，
 *      颜色之外再靠形状区分语义（色盲可辨）；不改变既有 --c-*-weak/--c-* 成对配色。
 *   C. 纯色圆点形状编码：StatCards 的草稿/回收站、SharePanel 的访问成功/失败
 *      由「仅颜色」升级为「颜色 + 形状」，不再是色盲不可辨的纯色圆点。
 */
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';
import { stripCmt } from './_attribution.mjs';

const { ok, section, done } = createHarness();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const src = (p) => stripCmt(read(p));

/** 取出某个选择器块的内容（从 selector 到配对的 }），去注释后匹配 */
function block(css, selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(^|[},])\\s*${esc}\\s*\\{`, 'm');
  const m = re.exec(css);
  if (!m) return null;
  const start = css.indexOf('{', m.index + m[0].length - 1);
  let depth = 0;
  for (let i = start; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (!depth) return css.slice(start + 1, i);
    }
  }
  return null;
}

(async () => {
  section('1. 全局焦点环（token + 低特异性 :where 兜底）');
  {
    const themes = src('src/styles/themes.css');
    const base = src('src/styles/base.css');

    ok(/--focus-ring\s*:/.test(themes), '★ themes.css 定义 --focus-ring token（单一来源）');
    ok(/--focus-ring\s*:\s*var\(--accent\)/.test(themes), '★ --focus-ring 跟随当前主题 accent（一套 token 通吃九主题）');

    const ring = block(base, ":where(a[href], button, [role='button'], [tabindex]):focus-visible");
    ok(!!ring, '★ base.css 有全局 :where(...):focus-visible 焦点环规则');
    ok(ring && /outline\s*:/.test(ring), '★ 全局环用 outline（不参与布局、不被 overflow 裁切）');
    ok(ring && /outline\s*:\s*var\(--focus-ring-width/.test(ring), '★ 环宽走 --focus-ring-width token');
    ok(ring && /solid\s+var\(--focus-ring/.test(ring), '★ 环色走 --focus-ring token');
    ok(ring && !/box-shadow/.test(ring), '★ 全局环不画 box-shadow（沿用 Beta.285「不用外扩辉光」结论）');

    /* 双环防护：命中全局选择器的 box-shadow 焦点环必须显式 outline:none 抑制全局环 */
    const tabs = src('src/styles/tabs.css');
    const tabRing = block(tabs, '.tab:focus-visible');
    const tabBtnRing = block(tabs, '.tabbar-btn:focus-visible');
    ok(tabRing && /box-shadow/.test(tabRing) && /outline\s*:\s*none/.test(tabRing),
      '★ .tab 的 box-shadow 焦点环加 outline:none（避免与全局环双描边）');
    ok(tabBtnRing && /box-shadow/.test(tabBtnRing) && /outline\s*:\s*none/.test(tabBtnRing),
      '★ .tabbar-btn 的 box-shadow 焦点环加 outline:none（同上）');
  }

  section('2. 语义徽标形状双编码');
  {
    const base = src('src/styles/base.css');
    /* 四个 ::before 共享一段基础样式（分组选择器）+ 各自一段形状样式。
     * block() 只取首个匹配：若某变体恰好排在分组末位，会误取共享块。
     * 故用 shapeRule 收集「选择器后紧跟 {」的所有块并合并，确保拿到形状声明。
     * 这是夹具解析修正，不改变任何断言口径。 */
    const shapeRule = (cls) => {
      const re = new RegExp(`\\.badge\\.${cls}::before\\s*\\{([^}]*)\\}`, 'g');
      let m;
      const bodies = [];
      while ((m = re.exec(base))) bodies.push(m[1]);
      return bodies.join('\n');
    };
    for (const cls of ['ok', 'warn', 'info', 'danger']) {
      const shape = shapeRule(cls);
      ok(shape.length > 0, `★ .badge.${cls}::before 形状线索存在`);
      ok(/(clip-path|border-radius)/.test(shape), `★ .badge.${cls}::before 用几何形状表达语义（非纯文字）`);
    }
    /* 四种形状必须彼此不同（否则「形状编码」是假的）——取各变体专属形状声明比对 */
    const shapeSig = (cls) => {
      const all = shapeRule(cls);
      const geo = (all.match(/(?:clip-path|border-radius|transform)\s*:[^;]+/g) || []).join('|');
      return geo;
    };
    const sig = ['ok', 'warn', 'info', 'danger'].map(shapeSig);
    ok(new Set(sig).size === 4, '★ 四种徽标形状各不相同（真正可区分，非四处同形）');

    /* 不破坏既有配色成对写法（theme-single-source 契约同款断言）
     * Beta.420 如实改写：字色升级为 *-text 变量加本色 fallback，底色仍是 --c-*-weak，
     * 本色仍是 fallback 值 —— 变量层收敛不变，故本意（无硬编码 hex）仍成立。 */
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.420 · 如实改写徽标配色断言以适配 Beta.420 的 *-text 变量加本色 fallback 写法 */
    for (const [cls, key, textVar] of [['ok', 'green', 'ok-text'], ['warn', 'orange', 'warn-text'], ['info', 'teal', 'info-text']]) {
      const colorExpr = `var\\(--${textVar},\\s*var\\(--c-${key}\\)\\)`;
      const re = new RegExp(`\\.badge\\.${cls}\\s*\\{[^}]*background:\\s*var\\(--c-${key}-weak\\)[^}]*color:\\s*${colorExpr}`);
      ok(re.test(base), `★ .badge.${cls} 仍是 --c-${key}-weak 弱底 + 变量字色（含本色 fallback，无硬编码 hex）`);
    }
  }

  section('3. 纯色圆点形状编码');
  {
    const stat = src('src/components/home/StatCards.vue');
    const share = src('src/components/SharePanel.vue');

    const draft = block(stat, '.d-draft');
    const trash = block(stat, '.d-trash');
    ok(draft && /(border-radius|clip-path)/.test(draft), '★ 草稿圆点有形状线索（非纯圆点）');
    ok(trash && /(border-radius|clip-path)/.test(trash), '★ 回收站圆点有形状线索（非纯圆点）');
    ok(draft && trash && draft !== trash, '★ 草稿/回收站形状不同（色盲可区分）');

    const vok = block(share, '.sp-vis-dot.ok');
    const vfail = block(share, '.sp-vis-dot.fail');
    ok(vok && /(border-radius|clip-path)/.test(vok), '★ 访问成功圆点有形状线索');
    ok(vfail && /(border-radius|clip-path)/.test(vfail), '★ 访问失败圆点有形状线索');
    ok(vok && vfail && vok !== vfail, '★ 成功/失败形状不同（色盲可区分）');
  }

  done();
})();
