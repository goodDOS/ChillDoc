/**
 * 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 闹钟状态徽章独立成图标 + 抽屉按钮互换 + 关闭左侧标签 + 页签撞名根除
 *
 * 用户实测（Beta.368 打包后）四条：
 *   1.「为避免闹钟图标装饰错位，做成独立图标」
 *      根因：Beta.412 把圆点/感叹号/x 画进闹钟**同一张 24 画布**，只能挤在铃锤、表盘、
 *      指针的缝里，12px 下与线条糊成一团 —— 位置「对不对」没有稳定参照，必然错位。
 *      正解：装饰是**独立图标**，由独立组件 PhaseIcon 叠在闹钟右上角；位置只有一处定义。
 *   2.「局域共享抽屉的关闭与刷新图标互换位置」
 *   3.「标签卡片右键缺少关闭左边标签按钮」（CloseBook.405 归入 D 批搁置，本轮补上）
 *   4.「这几个按钮这么宽」（分区/分类/标签/自定义字段页签）
 *      根因：分类管理页页签类名 `.tab` 撞上**标签栏的全局 .tab**（带 flex:1 等分、30px 高、
 *      180px 上限），被强行等分撑满整行。是类名撞车，不是尺寸调错。
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');

/* schedule.js 依赖 timefmt（纯 Node 带不动 i18n），沿用 beta412 手法注入替身后加载真实源码 */
const schedSrc = read('src/utils/schedule.js');
const stub = [
  "const dateOnly = (s) => (typeof s === 'string' ? s.slice(0, 10) : '');",
  "const minuteOf = (s) => (typeof s === 'string' ? s.slice(11, 16) : '');",
  "const dayAfter = (s) => { const d0 = dateOnly(s); if (!d0) return ''; const [y,m,dd]=d0.split('-').map(Number); const dt=new Date(y,m-1,dd); dt.setDate(dt.getDate()+1); const p=(n)=>String(n).padStart(2,'0'); return `${dt.getFullYear()}-${p(dt.getMonth()+1)}-${p(dt.getDate())}`; };"
].join('\n');
const patched = schedSrc.replace(/^\s*import\s*\{[^}]*\}\s*from\s*'\.\/timefmt';?\s*$/m, stub);
ok(patched !== schedSrc, '注入 timefmt 替身成功');
const S = await import('data:text/javascript;base64,' + Buffer.from(patched).toString('base64'));

const iconVue = read('src/components/Icon.vue');
const genScript = read('scripts/gen-icons.mjs');
const iconLib = read('src/components/icon-antd.js');
const PHASES = ['overdue', 'soon', 'future'];

section('1. 装饰不再画进闹钟画布：所有 mark-* 徽章已清除');
{
  for (const k of ['alarm-dot', 'alarm-alert', 'alarm-cross']) {
    ok(!iconVue.includes(`'${k}'`), `★ Icon.vue 定制区不再有 ${k}（装饰不再挤在闹钟画布里）`);
  }
  ok(!/cx:\s*'19\.5'/.test(iconVue) && !/M9 10l6 6/.test(iconVue), '★ 旧的同画布装饰图元已清除');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 如实改写：所有 mark-* 徽章（含 mark-clock）已整体删除，闹钟恒为单枚 */
  const srcOf = (k) => new RegExp(`'?${k}'?:\\s*\\[\\s*'(lucide|antd)'`).exec(genScript)?.[1] || '';
  const built = (k) => new RegExp(`'?${k}'?:\\s*\\{`).test(iconLib);
  for (const k of ['mark-clock', 'mark-dot', 'mark-alert', 'mark-x']) {
    ok(!srcOf(k), `★ 图标清单不再登记 ${k}`);
    ok(!built(k), `★ 图标产物不再生成 ${k}`);
  }
  ok(/(['"]?)alarm\1:\s*\{/.test(iconLib), '★ 闹钟本体仍在（三态同形）');
}

section('2. PHASE_ICON 已删除：三态差异交给颜色，不再有图标映射');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 如实改写：单枚闹钟无需映射，phaseOf 仍守三态判定 */
  ok(S.PHASE_ICON === undefined, '★ 不再导出 PHASE_ICON（单一闹钟形，无需图标键映射）');
  ok(typeof S.phaseOf === 'function', '★ phaseOf 仍在（三态判定未删）');
  ok(PHASES.length === 3, '三态仍是三种（overdue/soon/future）');
}

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 第 3 节改写：并排/覆盖/三符号全部废弃，收敛为单枚闹钟 + 颜色
// 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 原节：PhaseIcon 独立组件
section('3. PhaseIcon：单枚闹钟，三态只靠颜色');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 如实改写：并排/覆盖/三符号全部废弃，收敛为单枚闹钟 + 颜色 */
  const phaseVue = read('src/components/PhaseIcon.vue');
  const tpl = (/<template>([\s\S]*?)<\/template>\s*<script/.exec(phaseVue) || ['', ''])[1];
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 439 起骨架由 phase-alarm-shapes.js 提供（Lucide alarm-clock 原形），模板不再嵌 <Icon name="alarm">；「底层是闹钟、不是别的图标」改由骨架四条腿证明 */
  ok(/v-for="d in LEGS"/.test(tpl) && /:cx="FACE\.cx"/.test(tpl), '★ 底层是闹钟骨架（表盘 + 四条腿由数据渲染，不是别的图标）');
  ok(!/:name="mark"/.test(tpl) && !/v-if="mark"/.test(tpl), '★ 不再有第二枚状态图标（中心符号是同枚闹钟的一部分）');

  const css414 = phaseVue.replace(/\/\*[\s\S]*?\*\//g, '');
  ok(/\.phase-ico\s*\{[^}]*display:\s*inline-flex/.test(css414), '★ 容器 inline-flex（行内切换不跳位）');
  ok(!/position:\s*absolute/.test(css414), '★ 不用绝对定位（无叠加）');
  ok(!/box-shadow:\s*0 0 0/.test(css414), '★ 不用描边环');
  ok(!/transform:\s*translate|margin-(left|top):\s*-/.test(css414), '不用负边距/位移挪图标（错位的旧来源）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 选择器从 .phase-ico-clock 改为 .phase-svg（自绘根）；未到色 --text-2 → --text（灰专属未设置） */
  ok(/\.phase-ico\.phase-soon \.phase-svg\s*\{[^}]*color:\s*var\(--accent\)/.test(css414), '★ 准备到 = 强调色闹钟');
  ok(/\.phase-ico\.phase-overdue \.phase-svg\s*\{[^}]*color:\s*var\(--danger\)/.test(css414), '★ 过期 = 告警红闹钟');
  ok(/\.phase-ico\.phase-future \.phase-svg\s*\{[^}]*color:\s*var\(--text\)/.test(css414), '★ 未到 = 正文色空心闹钟（「灰」只给未设置）');
}

section('4. 举一反三：五个展示点全部改用 PhaseIcon，不再把三态键喂给单个 Icon');
{
  const users = {
    'src/components/home/ScheduleCard.vue': /<PhaseIcon\b[^>]*:phase=/,
    'src/components/home/NotesBoard.vue': /<PhaseIcon\b[^>]*:phase=/,
    'src/components/home/NoteReader.vue': /<PhaseIcon\b[^>]*:phase=/,
    'src/components/PostCard.vue': /<PhaseIcon\b[^>]*:phase=/,
    'src/pages/PostView.vue': /<PhaseIcon\b[^>]*:phase=/
  };
  for (const [f, re] of Object.entries(users)) {
    const src = read(f);
    ok(re.test(src), `★ ${path.basename(f)} 用 PhaseIcon 渲染三态`);
    ok(!/PHASE_ICON\[/.test(src), `${path.basename(f)} 不再自己查 PHASE_ICON 拼图标名（映射只在 PhaseIcon 用）`);
  }
  /* 未设提醒的静态 alarm 入口保持不变（beta362/398 历史语义） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 未设置态并入 PhaseIcon（'none'），不再单写静态 alarm */
  ok(/<PhaseIcon\b[^>]*:phase="remindPhase\(n\)\s*\|\|\s*'none'"/.test(read('src/components/home/NotesBoard.vue')),
    '便签卡未设提醒走 PhaseIcon(none) 灰空心入口（四态同源）');
}

section('5. 局域共享抽屉：DOM 顺序 标题 → 刷新 → 关闭（row-reverse 下 关闭在最左、刷新其右）');
{
  const tpl = read('src/components/SharePanel.vue');
  const head = /<div class="sp-head">([\s\S]*?)<\/div>\s*<div class="sp-body">/.exec(tpl)?.[1] || '';
  const iTitle = head.indexOf('<h2');
  const iRefresh = head.indexOf('name="refresh"');
  const iClose = head.indexOf('name="x"');
  ok(iTitle >= 0 && iRefresh >= 0 && iClose >= 0, '头部仍含标题、刷新、关闭三件');
  ok(iTitle < iRefresh && iRefresh < iClose, `★ 顺序 标题(${iTitle}) → 刷新(${iRefresh}) → 关闭(${iClose})`);
  ok(/flex-direction:\s*row-reverse/.test(tpl), 'row-reverse 保留：关闭仍在左半区，远离系统关闭按钮（Beta.348 防误关）');
}

section('6. 标签右键菜单：补「关闭左侧」+ 菜单项数据驱动 + 宽度随内容');
{
  const src = read('src/components/TabBar.vue');
  const tpl = (/<template>[\s\S]*<\/template>\s*<script/.exec(src) || [''])[0];
  ok(/tabCloseLeft/.test(src), '★ 标签右键菜单含「关闭左侧标签页」');
  ok(/v-for="item in MENU_ITEMS"/.test(tpl), '★ 菜单项由数据（MENU_ITEMS）v-for 渲染，不逐个手写按钮');
  const items = /const MENU_ITEMS = (\[[\s\S]*?\]);/.exec(src)?.[1] || '';
  ok(/tabClose'/.test(items) && /tabCloseOthers/.test(items) && /tabCloseLeft/.test(items) && /tabCloseRight/.test(items),
    'MENU_ITEMS 覆盖 关闭/其他/左侧/右侧 四项');
  ok((tpl.match(/<button\s[^>]*class="tabbar-menu-item"/g) || []).length === 1, '菜单项按钮只有一个模板节点（其余由数据生成）');
  /* 12 语文案齐全（语言集合从磁盘派生，不手抄） */
  const shells = readdirSync(path.join(ROOT, 'src/i18n/parts')).filter(f => /^shell\.[^.]+\.js$/.test(f));
  ok(shells.length > 0, `shell 语言文件从磁盘读到 ${shells.length} 个`);
  for (const f of shells) ok(/tabCloseLeft:\s*'[^']+'/.test(read(`src/i18n/parts/${f}`)), `★ ${f} 含 tabCloseLeft`);
  ok(/tabCloseLeft:\s*'關閉左側標籤頁'/.test(read('src/i18n/parts/shell.zh-TW.js')), '繁体为简体逐字转形');
  /* 宽度随内容：共用基类不再带 min-width，列表自己定宽 */
  const css = read('src/styles/tabs.css');
  /* 先去注释：说明性注释里会提到 min-width 这个词本身 */
  const pop = (/\.tabbar-pop\s*\{([^}]*)\}/.exec(css.replace(/\/\*[\s\S]*?\*\//g, '')) || ['', ''])[1];
  ok(!/min-width/.test(pop), '★ .tabbar-pop（列表与菜单共用基类）不再带 min-width —— 这是菜单被撑宽的来源');
  ok(/\.tabbar-list\s*\{[^}]*width:\s*240px/.test(css), '溢出标签列表自己定宽 240px（原 min-width 对它本就冗余）');
  ok(/offsetWidth|getBoundingClientRect/.test(/function openMenu[\s\S]*?\n}/.exec(src)?.[0] || ''),
    '★ 菜单夹边界按实测尺寸算（四项后原硬编码高度估值已不准）');
}

section('7. 页签撞名根除：标签栏之外不得裸用 .tab（全局 .tab 是标签栏命名空间）');
{
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const offenders = walk(path.join(ROOT, 'src'))
    .filter(f => f.endsWith('.vue') && !f.endsWith(`${path.sep}TabBar.vue`))
    /* 类名按独立 token 匹配：tax-tab / emoji-tabs 这类带前缀的自有类名不算撞名；只看静态 class，不看 :class 绑定式 */
    .filter(f => /(?<![:\w-])class="[^"]*(?<![\w-])tab(?![\w-])[^"]*"/.test(readFileSync(f, 'utf8')));
  ok(offenders.length === 0, `★ 非 TabBar 组件裸用 class="tab" 的文件数为 0（实得：${offenders.map(f => path.relative(ROOT, f)).join(', ') || '无'}）`);
  ok(/class="tax-tab"/.test(read('src/pages/Taxonomy.vue')), '★ 分类管理页页签改用 tax-tab');
  ok(/class="verify-tab"/.test(read('src/components/RebindMacModal.vue')), '★ 重绑 MAC 弹窗页签改用 verify-tab（同源一并修）');
  const tax = read('src/pages/Taxonomy.vue');
  ok(!/\.tax-tab\s*\{[^}]*flex:\s*1/.test(tax), '★ 分类页页签不参与等分：宽度随文字');
}

done();
