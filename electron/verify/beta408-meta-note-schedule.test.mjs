/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.408 · 元信息卡排版/便签去时间与放大图标/日程标题卡外/日程图标三态
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 方案B 需求反转：phaseOf 改按时刻、PHASE_ICON 换组合图标，本节判据如实改写
 *
 * 用户 2026-11-22 四条需求（附三张截图）：
 *   ① 优化文档编辑页第一位卡片内容排版（用户在澄清里选「仅优化元信息卡」，字段数据卡 FieldRenderer 仍留右栏）。
 *   ② 便签取消日程时间显示，取消放大图标（改为点击空白处放大），优化排版。
 *   ③ 日程卡片与左边最近文档没对齐，且日程标题应在卡片外与其它卡片风格统一。
 *   ④ 所有已设置日程图标应区分未到、准备到、过期区别。
 *
 * 【本契约与历史契约的关系】
 *   · 需求②推翻 beta362/beta398 的「便签显示提醒时间」与 beta405 的「必须有 note-expand 按钮」——
 *     这两条是本轮用户明确要求删除的，属需求变更（非回归），故本契约反向断言其不存在。
 *   · 需求④三态：未设仍用 alarm（保持 beta362/398/392 的静态 alarm 断言），已设按相位换图标，
 *     用「未设/已设」双分支静态共存，历史静态图标断言继续成立。
 *
 * 断言活性：相位判定做纯函数真实数值断言（非 grep），注入过去/今天/明天/后天四个时间点。
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');
const cssBlock = (src, sel) => {
  const code = stripComments(src);
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`${esc}\\s*\\{([^}]*)\\}`).exec(code);
  return m ? m[1] : '';
};

const pvSrc = read('src/pages/PostView.vue');
const notesSrc = read('src/components/home/NotesBoard.vue');
const schSrc = read('src/components/home/ScheduleCard.vue');
const homeSrc = read('src/pages/Home.vue');

section('① 元信息卡排版（PostView.vue 编辑页第一张卡）');
{
  /* 第一张卡给一个语义锚点 .meta-card（页内查找/样式定位都用它），
   * 内部四行（分区/分类、标签、文档编号）排成对齐网格，而非各自 inline style 的 flex。 */
  ok(/class="card meta-card"/.test(pvSrc), '★ 元信息卡带 .meta-card 锚点');
  const meta = cssBlock(pvSrc, '.meta-card');
  ok(/display:\s*grid/.test(meta), '★ .meta-card 用 grid 排表单行');
  ok(/grid-template-columns/.test(meta), '.meta-card 定义对齐列');
  ok(/gap:/.test(meta), '.meta-card 用统一 gap（不再各处 margin-top 手调）');
  /* 字段数据卡仍留在编辑页右栏（用户选「仅优化元信息卡」） */
  const editLayout = stripComments(pvSrc).slice(stripComments(pvSrc).indexOf('class="edit-layout"'));
  ok(/<FieldRenderer/.test(editLayout), '字段数据卡 FieldRenderer 仍在编辑布局内（未挪位）');
}

section('② 便签：去时间显示、去放大按钮、点空白处放大');
{
  ok(!/class="note-remind-at"/.test(notesSrc), '★ 便签不再显示提醒时间文字（note-remind-at 已移除）');
  ok(!/class="note-expand"/.test(notesSrc), '★ 便签放大图标按钮已移除（note-expand 不存在）');
  ok(!/name="maximize"/.test(notesSrc), '★ 便签卡内不再有 maximize 图标');
  /* 「改为点击空白处放大」：卡片根仍是可聚焦 role=button + @click 打开浮窗；
   * textarea @click.stop 保留（点进去是打字，不是放大），故卡片空白区（padding/留白）负责放大。 */
  const cardTag = (/<div[\s\S]*?class="note-card"[\s\S]*?>/.exec(notesSrc) || [''])[0];
  ok(/@click="openReader\(n\)"/.test(cardTag), '★ 便签卡整卡点击打开放大浮窗（点空白处放大）');
  ok(/role="button"/.test(cardTag) && /tabindex="0"/.test(cardTag), '整卡可聚焦且语义为 button（键盘也能放大）');
  ok(/@keydown\.enter/.test(cardTag) && /@keydown\.space/.test(cardTag), 'Enter/Space 可放大（无障碍）');
  const taTag = (/<textarea[\s\S]*?>/.exec(notesSrc) || [''])[0];
  ok(/@click\.stop/.test(taTag), 'textarea 仍 @click.stop（点文字区是打字，不与放大冲突）');
  /* 排版：底部只留闹钟 + 色点 + 删除，不再有日期/时间两处信息 —— 闹钟是唯一时间线索 */
  ok(/class="note-foot"/.test(notesSrc) && /class="note-lead"/.test(notesSrc), '底栏仍用 note-lead/note-actions 两组（沿用共享语言）');
}

section('③ 日程标题移到卡外，与「最近文档」同风格');
{
  /* 标题块 .sch-title-row 必须在 .sch 卡片外壳之外，且与 RecentPosts 的 .section-title 同源 */
  ok(/class="sch-title-row section-title"/.test(schSrc), '★ 日程标题独立成块 .sch-title-row + 全局 section-title');
  const schTpl = stripComments(schSrc).slice(0, stripComments(schSrc).indexOf('<style'));
  const iTitle = schTpl.indexOf('sch-title-row');
  const iCard = schTpl.indexOf('class="sch"');
  ok(iTitle > 0 && iCard > iTitle, '★ 日程标题在 .sch 卡片**之外**（DOM 顺序：标题在前，卡片在后）');
  /* 风格统一：标题行复用 section-title 的视觉（图标+文字，非卡片内部头） */
  ok(/section-title/.test(cssBlock(schSrc, '.sch-title-row')) || /class="sch-title-row[^"]*section-title/.test(schSrc)
     || /section-title/.test(schTpl.slice(iTitle, iTitle + 400)),
    '★ 日程标题样式与 section-title 同源（与最近文档/便签板一致）');
  ok(/t\('home\.schedule'\)/.test(schSrc), '标题文案仍用 home.schedule（i18n）');
  /* 卡片外壳、内距、圆角保持（beta398 契约兼容，不破坏卡片语言） */
  ok(/class="sch"/.test(schSrc), '日程卡外壳 .sch 仍在');
  ok(/padding:\s*11px 13px/.test(cssBlock(schSrc, '.sch')), '卡片内距仍 11px 13px（与统计卡同刻度）');
  /* 对齐：Home.vue 里 ScheduleCard 与 RecentPosts 同处两列顶部（标题在同一水平线） */
  const leftIdx = homeSrc.indexOf('<RecentPosts');
  const rightIdx = homeSrc.indexOf('<ScheduleCard');
  ok(leftIdx > 0 && rightIdx > 0, '左右两列分别挂 RecentPosts / ScheduleCard');
}

section('④ 日程图标三态：未到 / 准备到 / 过期');
{
  /* 4.1 纯函数 phaseOf 真实数值断言（不是 grep）
   * schedule.js import 的 timefmt → i18n 链在纯 Node 下加载不了（i18n 又依赖 store）。
   * 用 data URL 注入 timefmt 三个原语的替身，加载**真实的 schedule.js 源码**再测 phaseOf ——
   * 测的仍是产品逻辑本身，只是把与本判定无关的日期原语 stub 掉。 */
  const schedSrc = read('src/utils/schedule.js');
  const stub = [
    "const dateOnly = (s) => (typeof s === 'string' ? s.slice(0, 10) : '');",
    "const minuteOf = (s) => (typeof s === 'string' ? s.slice(11, 16) : '');",
    "const dayAfter = (s) => { const d0 = dateOnly(s); if (!d0) return ''; const [y,m,dd]=d0.split('-').map(Number); const dt=new Date(y,m-1,dd); dt.setDate(dt.getDate()+1); const p=(n)=>String(n).padStart(2,'0'); return `${dt.getFullYear()}-${p(dt.getMonth()+1)}-${p(dt.getDate())}`; };"
  ].join('\n');
  const patched = schedSrc.replace(/^\s*import\s*\{[^}]*\}\s*from\s*'\.\/timefmt';?\s*$/m, stub);
  ok(patched !== schedSrc, '注入 timefmt 替身成功（否则 data URL 加载会连带 i18n）');
  const schedMod = await import('data:text/javascript;base64,' + Buffer.from(patched).toString('base64'));
  ok(typeof schedMod.phaseOf === 'function', '★ schedule.js 导出 phaseOf 纯函数');
  /* ★ Beta.412 方案B 反转：phaseOf 从「按日期」收紧为「按时刻」。
   * 旧判据「今天/明天一律 soon」已不符用户口径，如实改写：
   * 今天晚些还没到点 = future（圆点），明天 = future；只有已过点且未跨天才是 soon。 */
  const NOW = '2026-11-22 12:00:00';
  const cases = [
    ['2026-11-21 09:00:00', 'overdue', '早于今天 → 过期'],
    ['2026-11-20 23:59:59', 'overdue', '前天 → 过期'],
    ['2026-11-22 08:00:00', 'soon', '今天已过点 → 时间到'],
    ['2026-11-22 12:00:00', 'soon', '正好此刻 → 时间到'],
    ['2026-11-22 23:59:59', 'future', '今天晚些还没到点 → 未到（圆点）'],
    ['2026-11-23 07:00:00', 'future', '明天 → 未到（圆点）']
  ];
  for (const [at, expect, label] of cases) {
    const got = schedMod.phaseOf(at, NOW);
    ok(got === expect, `★ phaseOf(${at}) = ${expect}（实得 ${got}）— ${label}`);
  }
  ok(schedMod.phaseOf('', NOW) === 'future', '空时间串兜底为 future（不崩）');
  ok(schedMod.phaseOf(null, NOW) === 'future', 'null 兜底为 future（不崩）');

  /* 4.2 三态编码（Beta.436 改写）：闹钟恒为单枚，状态由 PhaseIcon 配色 + 各页面文字标签承担 */
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 原节按相位选图标（历史追溯，形态已被后续轮次取代）
  // 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 如实改写：PHASE_ICON 随并排方案删除，相位判定 phaseOf 不变
  ok(schedMod.PHASE_ICON === undefined, '★ 不再导出 PHASE_ICON（单枚闹钟无需图标映射）');
  ok(typeof schedMod.phaseOf === 'function', '★ phaseOf 仍在（三态判定未删）');

  /* 4.3 全部已设提醒图标消费相位（举一反三：便签卡/日程行/文档页头/文档卡/便签浮窗） */
  ok(/phaseOf\(|PHASE_ICON|remindPhaseIcon/.test(notesSrc), '★ 便签卡按相位选提醒图标');
  ok(/PHASE_ICON|phaseOf\(|:name="rowIcon/.test(schSrc), '★ 日程行按相位选图标');
  ok(/phaseOf\(|PHASE_ICON|remindPhaseIcon/.test(pvSrc), '★ 文档页头提醒按相位选图标');
  const pcSrc = read('src/components/PostCard.vue');
  const nrSrc = read('src/components/home/NoteReader.vue');
  /* // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 图标键映射收归 PhaseIcon：消费方判据改为「共享 phaseOf + 经 PhaseIcon 渲染」 */
  ok(/phaseOf/.test(pcSrc) && /<PhaseIcon\b/.test(pcSrc), '★ 举一反三：文档列表卡已设提醒标记按相位选图标');
  ok(/phaseOf/.test(nrSrc) && /<PhaseIcon\b/.test(nrSrc), '★ 举一反三：便签放大浮窗已设提醒图标按相位选');
  /* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 文档页头 / 日程行同样经 PhaseIcon 渲染 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 正则去掉闭合引号：未设置态并入后 :phase 带 "|| 'none'" 兜底 */
  ok(/<PhaseIcon\b[^>]*:phase="remindPhase/.test(pvSrc) && /<PhaseIcon\b[^>]*:phase="rowPhase\(r\)"/.test(schSrc),
    '★ 文档页头 / 日程行同样经 PhaseIcon 渲染');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 如实改写：未设置分支不再渲染静态 <Icon name="alarm">，
     而是并入 PhaseIcon 传 'none'（灰空心）。这样四态只在组件里定义一次，页头不会维护两套渲染。 */
  ok(/<PhaseIcon\b[^>]*:phase="remindPhase\s*\|\|\s*'none'"/.test(pvSrc), "文档页未设提醒分支走 PhaseIcon('none')（四态同源）");

  /* 4.4 三态颜色 token（语义色，不写死 hex）：三态各有一条色彩规则且都走 var(--) */
  const phaseRules = ['.sch-row.is-overdue', '.sch-row.is-soon', '.sch-row.is-future'];
  for (const sel of phaseRules) {
    const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rule = (new RegExp(esc + '[^{]*\\{([^}]*)\\}').exec(stripComments(schSrc)) || ['', ''])[1];
    ok(/var\(--/.test(rule), `${sel} 着色走 token（实得：${rule.trim().slice(0, 40)}）`);
  }
}

section('⑤ 改动文件留模型名 + 具体型号');
{
  const MODEL = 'Tencent Hunyuan Hy';
  const MODEL_ID = 'hy4flash-free';
  for (const f of [
    'src/pages/PostView.vue',
    'src/components/home/NotesBoard.vue',
    'src/components/home/ScheduleCard.vue',
    'src/utils/schedule.js'
  ]) {
    ok(read(f).includes(MODEL), `★ ${f} 含模型名 ${MODEL}`);
    ok(read(f).includes(MODEL_ID), `★ ${f} 含具体型号 ${MODEL_ID}`);
  }
}

section('⑥ 契约已注册');
ok(read('scripts/run-tests.mjs').includes('beta408-meta-note-schedule.test.mjs'), '★ 已注册进 scripts/run-tests.mjs');

done();
