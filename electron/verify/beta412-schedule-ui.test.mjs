/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 组合图标 + 震动 + 还有N天 UI 层契约
 *
 * 守护：
 *   1. Icon.vue 的 CUSTOM 有三个组合图标 alarm-dot / alarm-alert / alarm-cross，
 *      均基于闹钟主体（circle r8 + 指针 + 铃铛脚）叠加装饰；
 *   2. alarm-cross 含两条交叉 path（x），alarm-alert 含感叹号线+点，alarm-dot 含右上小圆；
 *   3. ScheduleCard 时间到态（soon）图标复用 ax-shake 震动（不另造 keyframes）；
 *   4. ScheduleCard 用 daysUntil 渲染「还有N天」（later 组不再显示静态 schLater）；
 *   5. 12 语 home.*.js 都有 schInDays（带 {n} 占位），zh-TW 与 zh-CN 逐字转形一致。
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');

const iconSrc = read('src/components/Icon.vue');
const schSrc = read('src/components/home/ScheduleCard.vue');
const animSrc = read('src/styles/animations.css');

/** 取 CUSTOM 里某个键的定义块（到下一个同级键或 CUSTOM 结束） */
function customBlock(name) {
  const at = iconSrc.indexOf(`'${name}':`);
  if (at < 0) return '';
  const next = iconSrc.indexOf("\n  '", at + 5);
  const end = next < 0 ? iconSrc.indexOf('\n};', at) : next;
  return iconSrc.slice(at, end);
}

/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 第 1 节改守「经 PhaseIcon 渲染」（装饰已独立成图标） */
section('1. 三态图标经 PhaseIcon 渲染（闹钟 + 独立徽章）');
{
  /* // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 历史契约如实改写：Beta.414 起装饰不再画进闹钟画布（会挤在铃锤/指针间错位），
     改为独立徽章图标叠在右上角。几何与定位的完整判据在 beta414-phase-badge-tab-menu，这里只守渲染入口。 */
  const phaseSrc = read('src/components/PhaseIcon.vue');
  for (const [file, phaseExpr] of [
    ['src/components/home/ScheduleCard.vue', 'rowPhase\\(r\\)'],
    ['src/components/home/NotesBoard.vue', 'remindPhase\\(n\\)'],
    ['src/components/home/NoteReader.vue', 'remindPhase'],
    ['src/components/PostCard.vue', 'phaseOfRemind\\(remind\\)']
  ]) {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 判据放宽一层：PhaseIcon 的 :phase 可能带 "|| 'none'" 兜底（未设置态并入同一组件），只锚到表达式本身 */
    ok(new RegExp(`<PhaseIcon\\b[^>]*:phase="${phaseExpr}`).test(read(file)), `★ ${file} 用 PhaseIcon 渲染三态`);
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 改写：439 起闹钟骨架由 phase-alarm-shapes.js 提供（仍来自 Lucide alarm-clock），模板里不再有 <Icon name="alarm">；判据改为「骨架四条腿齐全」 */
  const shapeSrc = read('src/components/phase-alarm-shapes.js');
  ok((shapeSrc.match(/M5 3 2 6|m22 6-3-3|M6\.38 18\.7 4 21|M17\.64 18\.67 20 21/g) || []).length === 4,
    '★ 底层仍是闹钟（Lucide alarm-clock 的四条腿在骨架数据里，未设/已设同一个闹钟形）');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 第 2 节改守图标库里的三枚实心徽章 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.428 · 如实改写：三枚符号合成一枚实心时钟（并排在闹钟旁边，见 PhaseIcon） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 再改写：状态图标整体取消，图标库不再保留任何 mark-* 徽章 */
section('2. 状态图标已整体取消（图标库不保留任何 mark-* 徽章）');
{
  const lib = read('src/components/icon-antd.js');
  const gen = read('scripts/gen-icons.mjs');
  const block = (k) => {
    const at = lib.search(new RegExp(`'?${k}'?:\\s*\\{`));
    return at < 0 ? '' : lib.slice(at, lib.indexOf('\n  },', at));
  };
  for (const k of ['mark-clock', 'mark-dot', 'mark-alert', 'mark-x']) {
    ok(!block(k), `★ 图标产物不再生成 ${k}（Beta.436 收敛为单枚闹钟）`);
  }
  ok(!/['"]mark-clock['"]:\s*\[/.test(gen), '★ 清单不再登记 mark-clock（清单是图标唯一来源）');
  ok(/(['"]?)alarm\1:\s*\{/.test(lib), '★ 闹钟本体图标仍在（未设/已设共用）');
}

section('3. 时间到态复用 ax-shake 震动（不另造 keyframes）');
{
  ok(/@keyframes ax-shake/.test(animSrc), '★ ax-shake 已存在（单一来源，复用不新造）');
  ok(/is-soon[\s\S]{0,200}ax-shake|ax-shake[\s\S]{0,200}is-soon/.test(schSrc) || /animation:\s*ax-shake/.test(schSrc),
    '★ 日程卡时间到态图标挂 ax-shake 震动');
  ok(!/@keyframes\s+sch-shake/.test(schSrc), '不另造 sch-shake（复用全局 ax-shake）');
}

section('4. 还有N天：用 daysUntil 动态渲染');
{
  ok(/daysUntil\(/.test(schSrc), '★ ScheduleCard 调用 daysUntil 算天数');
  ok(/schInDays/.test(schSrc), '★ 用 home.schInDays 文案（带 {n}）');
  ok(!/\{\{\s*groupLabel\(r\.group\)\s*\}\}[\s\S]{0,40}schLater/.test(schSrc),
    '★ later 组不再显示静态「更晚」标签');
}

section('5. 12 语 schInDays 齐全 + 繁简映射一致');
{
  const files = readdirSync(path.join(ROOT, 'src/i18n/parts')).filter(f => /^home\..*\.js$/.test(f));
  ok(files.length === 12, `12 个 home 语言文件（实得 ${files.length}）`);
  let miss = 0;
  let zh = '';
  let tw = '';
  for (const f of files) {
    const s = read(`src/i18n/parts/${f}`);
    if (!/schInDays\s*:/.test(s)) {
      miss++;
      console.error(`    ✗ ${f} 缺 schInDays`);
    }
    if (!/\{n\}/.test(s.slice(s.indexOf('schInDays')))) console.error(`    ✗ ${f} schInDays 缺 {n} 占位`);
    if (f === 'home.zh-CN.js') zh = (/schInDays:\s*'([^']*)'/.exec(s) || [])[1] || '';
    if (f === 'home.zh-TW.js') tw = (/schInDays:\s*'([^']*)'/.exec(s) || [])[1] || '';
  }
  ok(miss === 0, `★ 全部语言有 schInDays（缺 ${miss}）`);
  ok(zh.includes('{n}') && tw.includes('{n}'), `★ 中英占位符保留（zh=${zh} tw=${tw}）`);
  /* 繁体 = 简体逐字转形：还→還、天不变 */
  ok(tw === zh.replace(/还/g, '還'), `★ zh-TW 为 zh-CN 逐字转形（tw=${tw} 期望 ${zh.replace(/还/g, '還')}）`);
}

done();
