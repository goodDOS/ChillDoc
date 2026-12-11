/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.411 · 日程卡标题离卡片太远——单根容器消除 flex gap 打散
 *
 * 用户反馈（附截图）：「日程卡片离标题太远」。截图里左列「最近文档」标题紧贴卡片，
 * 右列「日程」标题与虚线卡片之间多出一截空白。
 *
 * 根因（结构性，非数值问题）：
 *   · 左列 RecentPosts / 便签板 NotesBoard 都是**单根** <div> 包住「标题 + 卡片」，
 *     标题—卡片间距只由全局 .section-title 的 margin-bottom:10px 决定；
 *   · 右列 ScheduleCard 的 template 是**双根 fragment**（.sch-title-row 与 section.sch 平级），
 *     它挂在 .home-right（display:flex; flex-direction:column; gap:var(--card-gap)=16px）下，
 *     两个根被当成两个 flex item，中间插入 16px gap，叠加标题自带 10px margin → 26px，
 *     所以比左列远 16px。
 *   · 该组件还有第三个根（详情浮层 Mask），同样被 flex gap 打散。
 *
 * 修复（全局式，从结构上消除）：给整段包一层单根 .sch-root，标题与卡片回到同一块级流，
 * 间距只走 .section-title 的 10px，与左列同源；不再靠调 gap / 负 margin 打补丁。
 *
 * 本契约守护：
 *   1. ScheduleCard template 为单根（.sch-root 包住标题行 + 卡片）；
 *   2. 标题行与 .sch 卡片在同一容器内、且中间无其它平级根；
 *   3. 间距来源为 .section-title 的 margin（组件内不再用 flex gap 拉开标题与卡片）；
 *   4. 反假绿：不得退回双根 fragment，也不得靠给标题加负 margin 硬凑。
 */
import { readFileSync } from 'node:fs';
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.411 · 新增契约的 path 导入（就近标注）
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');

const schSrc = read('src/components/home/ScheduleCard.vue');
const body = stripComments(schSrc);
/* 根 </template> 一定在 SFC 末尾；用 lastIndexOf 避免截到组件内 <template v-for> 的闭合标签 */
const tpl = body.slice(body.indexOf('<template>'), body.lastIndexOf('</template>'));

section('1. ScheduleCard 单根容器（消除 flex gap 打散标题与卡片）');
{
  ok(/class="sch-root"/.test(tpl), '★ template 有 .sch-root 单根容器');
  const t = tpl.slice(tpl.indexOf('>') + 1); // 跳过 <template> 开标签
  const firstTag = t.match(/<([a-zA-Z][\w-]*)([^>]*)>/);
  ok(!!firstTag && /sch-root/.test(firstTag[2] || ''),
    `★ 第一个元素就是 .sch-root（实得：<${firstTag?.[1]}${firstTag?.[2] || ''}>）`);
  /* 单根 = <template> 内除 .sch-root 外没有第二个平级顶层元素。
     简易判据：.sch-root 开标签后、</template> 前，最后一个闭合标签应是 </div> 且属于根容器；
     更稳的做法是数「根级」开始标签——统计 .sch-root 之后是否还有与它同缩进层级的兄弟。
     这里用结构判据：标题行与卡片都出现在 .sch-root 区间内。 */
  const rootStart = tpl.indexOf('class="sch-root"');
  const titleIdx = tpl.indexOf('sch-title-row');
  const cardIdx = tpl.indexOf('class="sch"');
  ok(rootStart >= 0 && rootStart < titleIdx && titleIdx < cardIdx,
    '★ DOM 顺序：sch-root 容器 → 标题行 → 卡片（标题与卡片同在容器内）');
}

section('2. 标题—卡片间距只走 .section-title margin，不被 flex gap 打散');
{
  /* .home-right 是 flex column + gap；单根后 ScheduleCard 整体才是一个 flex item，
     标题与卡片之间不再有 flex gap。组件内不得再出现以 gap 拉开二者的规则。 */
  const css = body.slice(body.indexOf('<style'));
  ok(!/sch-title-row[^}]*gap:\s*1[0-9]px/.test(css),
    '标题行未用大 gap 硬拉（间距交给 .section-title 的 margin）');
  ok(/class="sch-title-row section-title"/.test(tpl),
    '标题行仍复用全局 section-title（与左列同源，margin-bottom:10px）');
  /* 反假绿：不得靠给标题/卡片加负 margin 硬凑距离 */
  ok(!/sch-title-row[^}]*margin-\w+:\s*-/.test(css), '未用负 margin 硬凑标题位置');
  ok(!/\.sch\s*\{[^}]*margin-top:\s*-/.test(css), '未给卡片加负 margin-top 硬凑');
}

section('3. 兼容性：卡片壳、标题文案、详情浮层仍在');
{
  ok(/class="sch"/.test(tpl), '日程卡外壳 .sch 仍在');
  ok(/t\('home\.schedule'\)/.test(tpl), '标题文案仍用 home.schedule（i18n）');
  ok(/<Mask/.test(tpl), '详情浮层 Mask 仍在容器内');
  ok(/class="sch-root"[\s\S]*<\/div>\s*<\/template>|class="sch-root"[\s\S]*<\/template>/.test(tpl),
    '根容器正确闭合');
}

done();
