/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 新建契约：闹钟四态（灰空心/空心/实心强调+感叹号+跳动/红空心+大叉）
 *
 * 【用户原话 2026-12-02】
 *   「闹钟：灰=未设置、空心=未到、实心强调色指针改为感叹号+快速跳动=准备到、
 *     红空心，指针改为大叉叉=过期」
 *
 * 【这一轮要纠正什么】
 *   Beta.436 把状态编码收敛成「只靠颜色」，理由是 13~18px 里塞不下第二枚图形。
 *   那个理由只对「旁边再挤一枚图标」成立 —— 用户要的是**同一枚闹钟里换中心符号**，
 *   图形仍然只有一枚。所以 439 是 436 的延伸而不是回退：
 *     436 守住「不许出现第二枚图标」；
 *     439 补上「同一枚里用形状区分四态」。
 *
 * 【四态口径】
 *   none    未设置  空心 + 指针    --text-3  不动
 *   future  未到    空心 + 指针    --text    不动
 *   soon    准备到  实心 + 感叹号  --accent  ax-hop 快速跳动
 *   overdue 过期    空心 + 大叉    --danger  不动
 *
 * 【为什么这样分维度】
 *   四态若只用颜色，红绿色盲只能靠文字标签；加上填充（空心/实心）与符号（/!/×），
 *   任一维度单独失效仍可区分。窄位里也只有一个图形，不会重演 428 的「两枚图标挤成一团」。
 *
 * 【为什么必须用契约守】
 *   这些全是「静态能跑、肉眼才看得出」的图形语义：把 soon 改回空心、把叉改回指针，
 *   构建、lint、页面功能全都不报错，只有用户看图才会发现 —— 必须逐条钉住。
 *
 * 运行：node electron/verify/beta439-alarm-four-states.test.mjs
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

const shapes = strip(read('src/components/phase-alarm-shapes.js'));
const phaseVue = read('src/components/PhaseIcon.vue');
const code = strip(phaseVue);
const tpl = strip((/<template>([\s\S]*?)<\/template>\s*<script/.exec(phaseVue) || ['', ''])[1]);
const anims = strip(read('src/styles/animations.css'));

/** 取某选择器的规则体（行首锚定，避免被派生选择器抢命中） */
const rule = (sel, src) => {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp('^' + esc + '\\s*\\{([\\s\\S]*?)\\}', 'm').exec(src);
  return m ? m[1] : '';
};

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · §1 四相位 → 中心符号的映射与三种符号路径（单一来源）
section('1. 形状数据：四个相位各自映射到正确符号（单一来源）');
{
  ok(/export const ALARM_FACE/.test(shapes), '★ 表盘圆心/半径是数据（不是散落在模板里的坐标）');
  ok(/export const ALARM_LEGS/.test(shapes), '★ 四条腿是数据（铃铛两腿 + 支脚两只）');
  const legs = (shapes.match(/M5 3 2 6|m22 6-3-3|M6\.38 18\.7 4 21|M17\.64 18\.67 20 21/g) || []).length;
  ok(legs === 4, `★ 骨架四条腿齐全且来自 Lucide alarm-clock（实得 ${legs} 条）`);

  const mapOf = (ph) =>
    (new RegExp(`${ph}:\\s*'(\\w+)'`).exec((/MARK_OF_PHASE\s*=\s*\{([\s\S]*?)\}/.exec(shapes) || ['', ''])[1]) || [
      '',
      ''
    ])[1];
  ok(mapOf('none') === 'pointer', `★ 未设置 → 指针（实得 ${mapOf('none')}）`);
  ok(mapOf('future') === 'pointer', `★ 未到 → 指针（实得 ${mapOf('future')}）`);
  ok(mapOf('soon') === 'excl', `★ 准备到 → 感叹号（实得 ${mapOf('soon')}）`);
  ok(mapOf('overdue') === 'cross', `★ 过期 → 大叉（实得 ${mapOf('overdue')}）`);

  /* 三种符号必须真的不同：如果 cross 还写着 pointer 的路径，上面四条映射照样能过 */
  const markBlock = (/ALARM_MARKS\s*=\s*\{([\s\S]*?)\n\};/.exec(shapes) || ['', ''])[1];
  const pointer = (/pointer:\s*\[([^\]]*)\]/.exec(markBlock) || ['', ''])[1];
  const excl = (/excl:\s*\[([^\]]*)\]/.exec(markBlock) || ['', ''])[1];
  const cross = (/cross:\s*\[([^\]]*)\]/.exec(markBlock) || ['', ''])[1];
  ok(!!pointer && !!excl && !!cross, '★ 三种中心符号都有路径数据');
  ok(excl !== pointer && cross !== pointer && excl !== cross, '★ 三种符号两两不同（不是换个名字复用同一段路径）');
  ok(/M12 8\.6v5\.6/.test(excl) && /M12 17h\.01/.test(excl), '★ 感叹号 = 竖线 + 圆点（不是问号/句号）');
  ok((cross.match(/M/g) || []).length === 2, '★ 大叉 = 两条对角斜线');
  /* 「大叉叉」：跨度要明显大于原指针（原指针只占 y 9→15、x 12→14） */
  ok(/M7\.5 8\.5 16\.5 17\.5/.test(cross), '★ 叉的跨度 9×9（约表盘直径 56%，用户要的「大」）');
}

section('2. 结构：仍然只有一枚闹钟，没有第二枚图标');
{
  const svgs = tpl.match(/<svg\b/g) || [];
  ok(svgs.length === 1, `★ 模板只有一个 svg 根（实得 ${svgs.length} 个）`);
  const circles = tpl.match(/<circle\b/g) || [];
  ok(circles.length === 1, `★ 只有一个表盘圆（实得 ${circles.length} 个）`);
  ok(!/<Icon\b/.test(tpl), '★ 不再嵌一枚库图标（骨架已是数据，不需要两套渲染）');
  ok(!/position:\s*absolute/.test(code), '★ 无绝对定位覆盖（436 的「不撞图标」仍然成立）');
  ok(!/\bgap:/.test(code), '★ 无并排 gap（同上）');
  ok(/v-for="d in LEGS"/.test(tpl), '★ 四条腿由数据循环渲染');
  ok(/v-for="d in mark"/.test(tpl), '★ 中心符号由相位数据循环渲染');
}

section('3. 四态配色：灰只给未设置，四者两两不同');
{
  const colorOf = (ph) =>
    (new RegExp(`\\.phase-ico\\.phase-${ph} \\.phase-svg\\s*\\{[^}]*color:\\s*var\\((--[\\w-]+)\\)`).exec(code) || [
      '',
      ''
    ])[1];
  const cols = {
    none: colorOf('none'),
    future: colorOf('future'),
    soon: colorOf('soon'),
    overdue: colorOf('overdue')
  };
  ok(cols.none === '--text-3', `★ 未设置 = 最淡灰（实得 ${cols.none}）`);
  ok(cols.future === '--text', `★ 未到 = 正文色（实得 ${cols.future}）——「灰」专属未设置，两态才不会混成同一档`);
  ok(cols.soon === '--accent', `★ 准备到 = 强调色（实得 ${cols.soon}）`);
  ok(cols.overdue === '--danger', `★ 过期 = 告警红（实得 ${cols.overdue}）`);
  ok(new Set(Object.values(cols)).size === 4, '★ 四态配色两两不同');
}

section('4. 准备到 = 实心表盘 + 反白感叹号');
{
  ok(/\.phase-ico\.phase-soon \.pa-body circle\s*\{[^}]*fill:\s*currentColor/.test(code),
    '★★ 准备到：表盘实心填充（用户原话「实心强调色」）');
  ok(/\.phase-ico\.phase-soon \.pa-mark path\s*\{[^}]*stroke:\s*var\(--surface\)/.test(code),
    '★ 实心上的感叹号用 --surface 反白（填满的圆里符号必须镂空才看得见）');
  /* 只许 soon 实心：其余三态若也 fill，四态就退化成三态 */
  const filled = [...code.matchAll(/\.phase-ico\.phase-(\w+) \.pa-body circle\s*\{([^}]*)\}/g)].filter(([, , b]) =>
    /fill:\s*currentColor/.test(b)
  );
  ok(filled.length === 1 && filled[0][1] === 'soon', '★ 只有准备到是实心（其余保持空心）');
}

section('5. 快速跳动：ax-hop 全局唯一，减少动效可关');
{
  ok(/@keyframes ax-hop/.test(anims), '★ ax-hop 关键帧在 animations.css（动效单一来源，不在组件里另造）');
  const hop = (/@keyframes ax-hop\s*\{([\s\S]*?)\n\}/.exec(anims) || ['', ''])[1];
  ok(/translateY\(-2\.5px\)/.test(hop), '★ 跳动幅度 2.5px（14px 图标上足够可见，又不把整行视线带跑）');
  ok(/\.phase-ico\.phase-soon \.phase-svg\s*\{[^}]*animation:\s*ax-hop/.test(code), '★ 准备到的闹钟挂 ax-hop');
  ok(/animation:\s*ax-hop 0\.5s/.test(code), '★ 0.5s 一轮（用户原话「快速」）');
  ok(/@media \(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.phase-ico\.phase-soon \.phase-svg\s*\{[^}]*animation:\s*none/.test(code),
    '★ 减少动效下停跳（只关动效，不关颜色与形状）');
}

section('6. 五个展示点同源：未设置也走 PhaseIcon');
{
  const users = [
    'src/components/home/ScheduleCard.vue',
    'src/components/home/NotesBoard.vue',
    'src/components/home/NoteReader.vue',
    'src/components/PostCard.vue',
    'src/pages/PostView.vue'
  ];
  for (const f of users) {
    ok(/<PhaseIcon\b/.test(read(f)), `★ ${path.basename(f)} 经 PhaseIcon 渲染`);
  }
  /* 未设置态曾经由各页面各写一枚 <Icon name="alarm">，两套渲染必然漂移 */
  for (const f of ['src/components/home/NotesBoard.vue', 'src/pages/PostView.vue']) {
    const src = read(f);
    ok(!/<Icon[^>]*name="alarm"/.test(src), `${path.basename(f)} 不再单独渲染 <Icon name="alarm">（未设置已并入 PhaseIcon）`);
    ok(/:phase="[^"]*\|\| 'none'"/.test(src) || /:phase="[^"]*'none'/.test(src) || /\|\| 'none'/.test(src),
      `${path.basename(f)} 未设置相位明确传 'none'`);
  }
  /* 日程行曾经自己挂 ax-shake，和组件内的跳动会叠两套 */
  const sch = read('src/components/home/ScheduleCard.vue');
  ok(!/animation:\s*ax-shake/.test(sch), '★ 日程行不再自己挂 ax-shake（跳动已上收到组件，全站同一套）');
  ok(!/'is-soon':/.test(sch), '★ 日程行的 .is-soon 分支已删（状态类在组件内）');
}

section('7. 元断言：本契约已进测试编排');
{
  const runner = read('scripts/run-tests.mjs');
  ok(/beta439-alarm-four-states\.test\.mjs/.test(runner), '★ 已注册到 scripts/run-tests.mjs');
}

done();
