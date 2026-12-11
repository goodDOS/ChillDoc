/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 闹钟图标收敛为单枚（三态只靠颜色）
 *
 * 用户原话（2026-12-02，两张截图）：「闹钟图标问题还是很大，你选个最优方案」
 *
 * 根因：四轮迭代都在往 13~18px 的闹钟位里塞第二枚图形——
 *   Beta.412 画进闹钟画布→糊；Beta.414/425 角标覆盖右上→吃掉表盘；
 *   Beta.428 并排→两个圆形图标挤成一团（闹钟 + 红圆点撞在一起）。
 * 这是几何约束，调参无解；收敛为单枚闹钟，从结构上让「撞图标」无法再发生。
 *
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 本契约收缩为「结构 + 语义」守门
 *   439 用户改了口径：「灰=未设置、空心=未到、实心强调色指针改为感叹号+快速跳动=准备到、
 *   红空心，指针改为大叉叉=过期」。形状要参与编码，但**仍然只有一枚闹钟**——
 *   436 反对的是「旁边再挤一枚」，不是「同一枚里换符号」，所以 436 的结构诉求继续有效。
 *   配色与动效的具体判据移交 beta439（四态），本文件不再重复，避免同一事实两处断言。
 *
 * 本契约守三件事：
 *   1. 结构：恒为单枚闹钟（一个 svg / 一个表盘圆），无覆盖、无并排
 *   2. 同源：五个展示点共用同一组件
 *   3. 语义：状态仍有文字标签（图标不独自承担状态编码）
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

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · §1 单枚结构（436 的核心诉求，439 继续沿用）
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · §1 结构守门：改为自绘单枚 SVG 后，仍只允许一个 svg 根与一个表盘圆
section('1. 结构：单枚闹钟，没有第二枚图形');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 439 起是自绘单枚 SVG，判据从「恰好一个库图标」换成「恰好一个 svg 根 + 一个表盘圆」 */
  const svgs = tpl.match(/<svg\b/g) || [];
  ok(svgs.length === 1, `★ 模板只有一个 svg 根（实得 ${svgs.length}）`);
  const circles = tpl.match(/<circle\b/g) || [];
  ok(circles.length === 1, `★ 只有一个表盘圆（实得 ${circles.length}）`);
  ok(/:width="px"/.test(tpl) && /:height="px"/.test(tpl), '★ 闹钟尺寸由 px 单一来源驱动（自绘 svg 直接吃 px，不经 Icon 的 size）');
  ok(!/position:\s*absolute|gap:/.test(code), '★ 无覆盖 / 无并排补丁（结构上不可能再撞图标）');
  ok(/\.phase-svg\s*\{[^}]*display:\s*block/.test(code), '★ 闹钟满幅显示（不缩放不位移）');
}

section('2. 五个展示点共用同一组件（举一反三）');
{
  const users = [
    'src/components/home/ScheduleCard.vue',
    'src/components/home/NotesBoard.vue',
    'src/components/home/NoteReader.vue',
    'src/components/PostCard.vue',
    'src/pages/PostView.vue'
  ];
  for (const f of users) {
    const src = read(f);
    ok(/<PhaseIcon\b/.test(src), `★ ${path.basename(f)} 用 PhaseIcon 渲染（同源，不各写一套）`);
    ok(!/<Icon[^>]*:name="mark/.test(src), `${path.basename(f)} 不自己拼第二枚图标`);
  }
}

section('3. 状态语义仍有文字标签（图标不再独自编码状态）');
{
  const sch = read('src/components/home/ScheduleCard.vue');
  ok(/class="sch-tag"/.test(sch) && /rowTag\(r\)/.test(sch), '★ 日程行右侧仍有状态文字标签');
  ok(/schInDays/.test(sch), '★ 更晚组仍有「还有N天」文字');
  const pv = read('src/pages/PostView.vue');
  ok(/post\.remindBadge/.test(pv) && /withTz\(myReminder\.remind_at\)/.test(pv),
    '★ 文档页头仍有提醒文字（title/aria-label 里的「提醒徽标 · 带时区时间」）');
  const nr = read('src/components/home/NoteReader.vue');
  ok(/remindText/.test(nr), '★ 便签浮窗仍有提醒文字');
}

section('4. 元断言：结构守门仍注册，四态语义由 beta439 承接');
{
  const runner = read('scripts/run-tests.mjs');
  ok(/beta436-alarm-single-icon\.test\.mjs/.test(runner), '★ 本契约仍在测试编排里');
  ok(/beta439-alarm-four-states\.test\.mjs/.test(runner), '★ 四态契约（beta439）已注册（配色/动效不在本文件重复断言）');
}

done();
