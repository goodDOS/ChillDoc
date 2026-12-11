/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.443 · 新建契约：便签卡闹钟 paper 纸底模式（修复深色主题下「未到」图标不可见）
 *
 * 【用户反馈 2026-12-02】「时间未到的配色有问题」+ 截图：淡紫便签纸上一个淡灰闹钟，几乎看不见。
 *   用户拍板：便签卡「四态都用便签固定色」。
 *
 * 【根因】
 *   便签卡是固定浅色纸底、不随主题翻转（NotesBoard .note-card 注释明写「不能用 --text」）。
 *   Beta.439 把便签图标并进 PhaseIcon 后，图标内部四态色写死主题 token（--text/--text-3/...）。
 *   深色主题下 --text = #e8ebf1 浅白，叠在浅紫便签纸 #e5dbff 上 → 浅底浅字，对比度约 1.1。
 *   便签按钮 .note-remind-btn 本有一套固定墨色四态（Beta.408），却被图标内部 color 覆盖，形同虚设。
 *
 * 【修复（全局思维：差异用参数表达，不在便签侧写覆盖补丁）】
 *   PhaseIcon 新增 paper prop：该模式下四态色改继承父容器 currentColor，
 *   便签卡按钮的固定墨色四态因此生效；实心盘反白改用 --paper（便签底色），不用主题 --surface。
 *   默认模式（其它四个展示点：日程行/文档页头/文档卡/便签浮窗）四态 token 色完全不变。
 *
 * 【本契约守什么】
 *   1. paper prop 存在且默认 false（不影响既有调用）。
 *   2. paper 模式：四态色继承 currentColor，soon 反白用 --paper。
 *   3. 默认模式四态 token 色不变（与 beta439 一致，防回归）。
 *   4. 便签卡真正接入：传 paper、注入 --paper、四态固定色定义仍在。
 *   5. 对比度：四态固定色叠在六种便签纸底上均可辨（行为用例，非源码字符串）。
 *
 * 运行：node electron/verify/beta443-note-alarm-paper-colors.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const strip = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const phaseVue = read('src/components/PhaseIcon.vue');
const code = strip(phaseVue);
const tpl = strip((/<template>([\s\S]*?)<\/template>\s*<script/.exec(phaseVue) || ['', ''])[1]);
const noteSrc = read('src/components/home/NotesBoard.vue');
const noteCode = strip(noteSrc);

/** 取行首锚定的选择器规则体 */
const rule = (sel, src) => {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp('^' + esc + '\\s*\\{([\\s\\S]*?)\\}', 'm').exec(src);
  return m ? m[1] : '';
};

// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.443 · 新建契约首节：锁 paper prop 声明与默认 false
section('1. paper prop：存在、布尔、默认 false（既有调用不受影响）');
{
  ok(/paper:\s*\{\s*type:\s*Boolean,\s*default:\s*false\s*\}/.test(code),
    '★ PhaseIcon 声明 paper:Boolean 且默认 false');
  ok(/'phase-paper':\s*paper/.test(tpl), '★ paper=true 时根 span 挂 phase-paper 类');
}

section('2. paper 模式：四态色继承 currentColor、soon 反白用 --paper');
{
  const paperRule = rule('.phase-ico.phase-paper .phase-svg', code);
  ok(/color:\s*inherit/.test(paperRule), '★ paper 模式图标色 = inherit（继承便签按钮固定墨色，不再用主题 token）');

  const soonPaper = rule('.phase-ico.phase-paper.phase-soon .pa-mark path', code);
  ok(/stroke:\s*var\(--paper,\s*var\(--surface\)\)/.test(soonPaper),
    '★ paper 模式 soon 反白感叹号用 --paper（便签底色），回退 --surface');
  // 优先级必须高于默认 soon 规则，否则被 var(--surface) 覆盖
  ok(code.indexOf('.phase-ico.phase-paper.phase-soon .pa-mark path') < code.indexOf('.phase-ico.phase-soon .pa-mark path'),
    'paper 反白规则 specificity 更高（.phase-paper 多一类）');
}

section('3. 默认模式四态 token 色不变（beta439 回归守卫）');
{
  const colorOf = (ph) =>
    (new RegExp(`\\.phase-ico\\.phase-${ph} \\.phase-svg\\s*\\{[^}]*color:\\s*var\\((--[\\w-]+)\\)`).exec(code) || ['', ''])[1];
  ok(colorOf('none') === '--text-3', '默认 未设置 = --text-3');
  ok(colorOf('future') === '--text', '默认 未到 = --text');
  ok(colorOf('soon') === '--accent', '默认 准备到 = --accent');
  ok(colorOf('overdue') === '--danger', '默认 过期 = --danger');
  // paper 规则必须写在四态 token 规则之外（独立选择器），不是把它们改掉
  ok(/\.phase-ico\.phase-none \.phase-svg\s*\{[^}]*color:\s*var\(--text-3\)/.test(code),
    '默认四态规则体仍在（paper 用独立选择器覆盖，未改写默认）');
}

section('4. 便签卡真正接入 paper');
{
  ok(/<PhaseIcon[^>]*\bpaper\b[^>]*>/.test(noteSrc) || /<PhaseIcon[\s\S]{0,200}?paper[\s\S]{0,50}?\/>/.test(noteSrc),
    '★ 便签卡 PhaseIcon 传 paper');
  ok(/'--paper':\s*n\.color/.test(noteSrc), '★ 便签卡注入 --paper=n.color（供实心盘反白取便签底色）');
  // 四态固定色定义必须还在（paper 模式继承的就是它们）
  const btn = (suffix) => rule('.note-remind-btn' + suffix, noteCode);
  ok(colorOfBtn('') === 'var(--note-ink-faint)', '未设置 = --note-ink-faint（固定 faint 灰）');
  ok(colorOfBtn('.phase-future') === 'var(--note-ink-soft)', '★ 未到 = --note-ink-soft（固定墨，深色主题下不再变浅白）');
  ok(colorOfBtn('.phase-soon') === '#8a6d00', '准备到 = #8a6d00（琥珀）');
  ok(colorOfBtn('.phase-overdue') === 'var(--note-danger)', '过期 = --note-danger（红）');
  function colorOfBtn(suffix) {
    const body = btn(suffix);
    return (/\bcolor:\s*([^;]+)/.exec(body) || ['', ''])[1].trim();
  }
}

section('5. 行为用例：四态固定色叠六种便签纸底均可辨（非源码字符串）');
{
  // WCAG 相对亮度 / 对比度（图形的 3:1 门槛）
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const blend = (fg, a, bg) => fg.map((c, i) => a * c + (1 - a) * bg[i]);
  const lum = (c) => {
    const f = (v) => (v /= 255) <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const contrast = (a, b) => {
    const l1 = lum(a), l2 = lum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  // 与 NOTE_COLORS 一致（从便签卡源码派生，防手抄漂移）
  const nc = /NOTE_COLORS\s*=\s*\[([^\]]+)\]/.exec(noteCode);
  ok(!!nc, '★ NOTE_COLORS 从便签卡源码可解析');
  const papers = nc ? [...nc[1].matchAll(/#[0-9a-f]{6}/gi)].map((m) => m[0]) : [];
  ok(papers.length === 6, `★ 六种便签纸底（实得 ${papers.length}）`);

  // 四态固定色（从便签按钮规则体取，不对着数字抄）
  const softA = /--note-ink-soft:\s*rgba\(0,\s*0,\s*0,\s*([\d.]+)\)/.exec(noteCode);
  const faintA = /--note-ink-faint:\s*rgba\(0,\s*0,\s*0,\s*([\d.]+)\)/.exec(noteCode);
  ok(!!softA && !!faintA, '★ 固定墨色 alpha 从便签卡变量可解析');
  const soonM = /\.note-remind-btn\.phase-soon\s*\{[^}]*color:\s*(#[0-9a-f]{6})/i.exec(noteCode);
  ok(!!soonM, '★ soon 琥珀色从便签卡规则可解析');

  for (const p of papers) {
    const bg = rgb(p);
    const future = blend([0, 0, 0], parseFloat(softA[1]), bg);
    const none = blend([0, 0, 0], parseFloat(faintA[1]), bg);
    const soon = rgb(soonM[1]);
    const tag = p;
    // 用户报的「未到」必须清晰（≥3:1，图形门槛）
    ok(contrast(future, bg) >= 3, `★ ${tag} 未到对比度 ${contrast(future, bg).toFixed(2)} ≥ 3（原来主题浅白≈1.1）`);
    ok(contrast(none, bg) > 2, `${tag} 未设置对比度 ${contrast(none, bg).toFixed(2)} > 2（最弱态，仍可辨）`);
    ok(contrast(soon, bg) >= 3, `${tag} 准备到对比度 ${contrast(soon, bg).toFixed(2)} ≥ 3`);
  }
}

done();
