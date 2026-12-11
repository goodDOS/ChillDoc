/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · [1]节随首页两列布局更新（home-cols 不再有窄屏断点、两列恒成立），.r-list 单栏与宽屏断言及[2]节日程/提醒全部保留
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · [6]节首页抓取收敛到 useReminders（不再直调 A.reminders/自写 loadReminders），两条旧断言按新结构如实改写
 *
 * Beta.398 契约二：首页版式（近期文章单栏 / 断点同源）+ 日程卡位置与提醒入口。
 *
 * 用户原话：
 *   ① 「首页近期文章板块窄屏模式下改为单栏显示，不要把便签挤下去」
 *   ② 「首页便签上方新增日程卡片」
 *
 * 为什么这两件事测试写在一起：
 *   它们都描述「首页那一栏的排布」。近期文章单栏是为了不挤走便签，
 *   日程卡插在便签上方又多吃了一截高度 —— 版式一旦不同源，两个需求会互相打架：
 *   文章区在自己单栏、整页却还是双列，右列被压到 300px 下限，便签和日程一起被挤。
 *
 * 断言原则：
 *   · 断点不写死数值 —— 从 Home.vue 与 RecentPosts.vue 各抓一次现算比对。
 *     写死 1280 的话，有人把两处一起改成 1200 也照样绿，但「同源」才是真诉求。
 *   · 断言前先剥注释：判据不能依赖注释长度（Beta.397 focus-glow 踩过，
 *     Beta.398 的 .r-list 注释 12 行直接把字符窗口撑爆造成假红）。
 *   · 裸 1fr 检查单列时也要做：minmax(0,1fr) 才是能收缩的那一种。
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');

let pass = 0;
let fail = 0;
const ok = (cond, label) => {
  if (cond) {
    pass++;
    console.log('  ✓ ' + label);
  } else {
    fail++;
    console.log('  ✗ ' + label);
  }
};
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
/* 剥注释：CSS 与 JS 注释都会被下面的正则当成代码命中（Beta.398 实测） */
const stripCmt = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');

const homeSrc = read('src/pages/Home.vue');
const recentSrc = read('src/components/home/RecentPosts.vue');
const schSrc = read('src/components/home/ScheduleCard.vue');
const notesSrc = read('src/components/home/NotesBoard.vue');
const postViewSrc = read('src/pages/PostView.vue');

console.log('[1] Beta.405：首页两列恒成立；近期文章窄屏单栏（断点只在 .r-list）');

/** 从某文件里抓「某选择器的某个 @media 块内」的 grid-template-columns 值 */
function mediaCols(src, selector) {
  const code = stripCmt(src);
  /* 花括号配平取整块再筛：用 {0,400} 字符窗口会因为注释长短变化而假红
   * （Beta.398 的 .r-list 注释 12 行正好把窗口撑爆过）。 */
  const blocks = [];
  for (let i = code.indexOf('@media'); i >= 0; i = code.indexOf('@media', i + 1)) {
    const braceAt = code.indexOf('{', i);
    if (braceAt < 0) continue;
    let depth = 0;
    for (let j = braceAt; j < code.length; j++) {
      if (code[j] === '{') depth++;
      else if (code[j] === '}' && --depth === 0) {
        blocks.push({ head: code.slice(i, braceAt), body: code.slice(braceAt + 1, j) });
        i = j;
        break;
      }
    }
  }
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const b of blocks) {
    const bp = /max-width:\s*(\d+)px/.exec(b.head);
    if (!bp) continue;
    const m = new RegExp(`(?:^|[},])\\s*${esc}\\s*\\{([^}]*)\\}`, 'm').exec(b.body);
    if (m) return { bp: Number(bp[1]), body: m[1] };
  }
  return null;
}

const homeNarrow = mediaCols(homeSrc, '.home-cols');
const recentNarrow = mediaCols(recentSrc, '.r-list');

/* ★ Beta.405：用户否掉三列等高，恢复「左右两列」，不再分窄屏档。
 * Home.vue 已删除 .home-cols 的窄屏断点（最小窗口 960px 下两列恒成立），
 * 「整页单栏 / 断点同源」这些旧诉求随之作废；近期文章的窄屏单栏改由
 * RecentPosts.vue 自己的 .r-list 断点独立负责。反守 home-cols 断点不回来。 */
ok(!homeNarrow, '★ Home.vue 不再有 .home-cols 窄屏 @media 断点（Beta.405 两列恒成立）');
ok(!!recentNarrow, '★ RecentPosts.vue 的 .r-list 仍保留窄屏 @media 规则（独立负责单栏）');

/* 单列必须是 minmax(0,1fr)：裸 1fr 的最小尺寸取 min-content，
 * 统计卡 min 340px / 长标题会把列撑破 —— 与 .set-layout 同源的老坑。
 * .r-list（最近文档列表本身）窄屏仍是单列，这条与 Beta.405 无关，继续守。 */
const singleOf = (narrow, name) => {
  if (!narrow) return ok(false, name + '：没抓到规则');
  const body = narrow.body;
  ok(/grid-template-columns\s*:\s*minmax\(\s*0\s*,\s*1fr\s*\)/.test(body), `★ ${name} 单列写 minmax(0,1fr)（裸 1fr 撑破列）`);
  ok(!/grid-template-columns\s*:\s*1fr/.test(body), `${name} 不存在裸 1fr 单列`);
  ok(!/repeat\(/.test(body), `${name} 窄屏确认是单列而不是多列 repeat()`);
};
singleOf(recentNarrow, '.r-list');

/* 宽屏仍是双列/两栏：别为了修窄屏把宽屏也压成单列（那是另一回事，用户没要） */
const wideCols = (src, selector) => {
  const code = stripCmt(src);
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`(?:^|[},])\\s*${esc}\\s*\\{([^}]*)\\}`, 'm').exec(code);
  return m ? m[1] : '';
};
ok(/repeat\(\s*2\s*/.test(wideCols(recentSrc, '.r-list')), '近期文章宽屏仍为双列（本次只改窄屏）');
ok(/minmax\(\s*0\s*,[^)]*\)\s+minmax\(/.test(wideCols(homeSrc, '.home-cols')), '首页宽屏仍为两栏且两侧都可收缩');

console.log('\n[2] 日程卡放在便签上方');

ok(/<ScheduleCard/.test(homeSrc), '★ Home.vue 挂载了 <ScheduleCard>');
/* 位置：同在 .home-right 内，且 ScheduleCard 出现在 <NotesBoard /> 之前 */
const rightStart = homeSrc.indexOf('class="home-right"');
ok(rightStart > 0, '★ 右列有独立容器 .home-right（日程与便签同列纵向排列）');
if (rightStart > 0) {
  const tail = homeSrc.slice(rightStart);
  const schIdx = tail.indexOf('<ScheduleCard');
  const notesIdx = tail.indexOf('<NotesBoard');
  ok(schIdx > 0 && notesIdx > 0 && schIdx < notesIdx, '★ 日程卡在便签卡**上方**（DOM 顺序，不是视觉 trick）');
}

/* .home-right 必须是纵向 flex + 与全站卡片同一个 gap：不另发明间距 */
const rightCss = (() => {
  const code = stripCmt(homeSrc);
  const m = /\.home-right\s*\{([^}]*)\}/.exec(code);
  return m ? m[1] : '';
})();
ok(/flex-direction\s*:\s*column/.test(rightCss), '.home-right 纵向排列');
ok(/gap\s*:\s*var\(--card-gap\)/.test(rightCss), '★ 间距走 var(--card-gap)（与首页其它卡片一致，不硬编码 18px 之类）');
ok(/min-width\s*:\s*0/.test(rightCss), '★ .home-right 有 min-width:0（否则长标题把整列顶宽，单栏又失效）');

console.log('\n[3] 日程卡自身不破坏卡片语言');

ok(/class="sch"/.test(schSrc), '日程卡外壳 .sch');
ok(/var\(--surface\)/.test(schSrc) && /var\(--border\)/.test(schSrc), '底色/描边走 token（随主题变化）');
ok(/border-radius:\s*var\(--radius\)/.test(schSrc), '圆角走 --radius（统一所有主题的圆角）');
ok(/padding:\s*11px 13px/.test(schSrc), '内距与统计卡 .panel 同刻度（11px 13px）');

/* 三列布局：标题列必须能收缩 */
const rowCss = (() => {
  const code = stripCmt(schSrc);
  const m = /\.sch-row\s*\{([^}]*)\}/.exec(code);
  return m ? m[1] : '';
})();
ok(
  /grid-template-columns\s*:\s*\d+px\s+minmax\(\s*0\s*,\s*1fr\s*\)\s+auto/.test(rowCss),
  '★ 日程行三列：时间定宽 + 标题 minmax(0,1fr) + 状态 auto'
);

/* 逾期不能只靠颜色：色盲用户看不出「红」。要有图标形状线索。 */
ok(/Icon[^>]*name="warn"/.test(schSrc), '★ 逾期行有前导 warn 图标（颜色之外的第二线索）');
ok(/is-overdue[\s\S]{0,120}var\(--danger\)/.test(stripCmt(schSrc)), '逾期用 --danger 语义色（不写死红）');

/* 空态与「+N」收口 */
ok(/sch-empty/.test(schSrc) && /t\('home\.schEmpty'\)/.test(schSrc), '空态用 home.schEmpty 文案');
ok(/\{\{\s*more\s*\}\}/.test(schSrc) || /\+/.test(schSrc), '超出上限有 +N 收口');

/* 动效降级：不能因为加了 transition 就在 reduce 模式下仍然渐变 */
ok(/prefers-reduced-motion/.test(schSrc), '★ 尊重 prefers-reduced-motion');

console.log('\n[4] 提醒入口（文档页头 + 便签卡）');

ok(/ReminderDialog/.test(postViewSrc), '★ 文档页挂载了 <ReminderDialog>');
ok(/btn-remind/.test(postViewSrc), '文档页头有提醒按钮 .btn-remind');
/* 纯图标按钮必须双线索（aria-label + title），且 aria-label 走 t() 不硬编码中文 */
const remindBtn = (() => {
  const code = stripCmt(postViewSrc);
  const i = code.indexOf('btn-remind');
  if (i < 0) return '';
  // 往前找这个 <button 的起点，往后到 > 结束
  const start = code.lastIndexOf('<button', i);
  const end = code.indexOf('>', code.indexOf('btn-remind'));
  return start >= 0 && end > start ? code.slice(start, end) : '';
})();
ok(/aria-label=/.test(remindBtn), '★ 提醒按钮带 aria-label（纯图标按钮的无障碍唯一线索）');
ok(/title=/.test(remindBtn), '★ 提醒按钮带 title（悬停提示）');
ok(/aria-label="[^"]*t\(/.test(remindBtn), '★ aria-label 走 t()，不硬编码中文');
/* ★ Beta.362 改写：用户原话「时间提醒图标应当是闹钟图标」。
 *   旧断言要求 calendar —— 那只是「别跟版本历史的 clock 撞」的权宜选择，
 *   用户要的是语义正确的闹钟。图标库已由 scripts/gen-icons.mjs 从 lucide 取
 *   `alarm-clock` 生成（不手搓路径），故这里改锁 alarm，并顺带守住「不许退回 clock」。 */
/* ★ 图标在按钮的**内容**里（`<Icon>` 在 `>` 之后），上面切出来的 remindBtn 只到起始标签，
 *   所以这里另取「起始标签 → 闭合 </button>」这一段，否则永远读不到图标名（实得「无」）。 */
const remindBtnFull = (() => {
  const code = stripCmt(postViewSrc);
  const i = code.indexOf('btn-remind');
  if (i < 0) return '';
  const start = code.lastIndexOf('<button', i);
  const close = code.indexOf('</button>', i);
  return start >= 0 && close > start ? code.slice(start, close) : '';
})();
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 判据改写：439 起闹钟由 PhaseIcon 自绘（四态同源），不再有 <Icon name="alarm">；
   「必须是闹钟、不许用 clock（版本历史已占用）或 calendar」这条语义不变。 */
ok(/<PhaseIcon\b/.test(remindBtnFull), '提醒按钮用 PhaseIcon 渲染闹钟（四态同源；clock 已被版本历史按钮占用）');
ok(!/name="(clock|calendar)"/.test(remindBtnFull), '提醒按钮不用 clock / calendar 冒充闹钟');

ok(/note-remind-btn/.test(notesSrc), '★ 便签卡有提醒按钮 .note-remind-btn');
ok(/ReminderDialog/.test(notesSrc), '便签卡挂载了 <ReminderDialog>');
ok(/entity-type="note"/.test(notesSrc), '便签的实体类型是 note');
ok(/entity-type="post"/.test(postViewSrc), '文档的实体类型是 post');

/* 已设提醒要有可见反馈：否则用户点完不知道设没设上 */
ok(/remind-dot/.test(postViewSrc), '文档页已设提醒有 .remind-dot 角标');
ok(/remindOf|remindAt/.test(notesSrc), '便签卡把已设提醒的时间显示出来');

console.log('\n[5] 提醒弹窗的时间口径');

const dlgSrc = read('src/components/ReminderDialog.vue');
ok(/from '\.\.\/utils\/timefmt'/.test(dlgSrc), '★ 弹窗的时间格式来自 timefmt（唯一来源）');
ok(!/padStart\(2,\s*'0'\)/.test(stripCmt(dlgSrc)), '★ 弹窗内不内联 padStart（standardize [5] 口径）');
ok(!/\.slice\(0,\s*10\)/.test(stripCmt(dlgSrc)), '★ 弹窗内不内联 slice(0,10)');
ok(/localMinuteTz/.test(dlgSrc), '预览走 localMinuteTz（带时区标注，用户核对的是本地时间）');
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 原生 time 输入改自建 TimePicker：此条如实改写为「自建控件字体继承，不写死字族」，与 DatePicker 同口径；断言样板框架不动 */
ok(/font:\s*inherit/.test(stripCmt(read('src/components/TimePicker.vue'))), '自建时间控件字体继承（与 DatePicker 同口径，不写死字族）');

/* 不存「猜出来的时间」：日期或时间缺一个就拦下 */
ok(/errRemindTime/.test(dlgSrc), '★ 日期/时间不全时用 post.errRemindTime 报错，不默认成 00:00');

console.log('\n[6] 首页把提醒数据接进来');

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.409 · [6] 节两条旧断言按 useReminders 单一来源新结构改写
 * ★ Beta.409 需求变更：抓取从「本页自写 A.reminders()/loadReminders」收敛到
 *   useReminders 单一来源（消除与 PostCard 等的两处重复抓取，且失败态可见）。
 *   这两条旧断言反映 Beta.398 的旧结构，现按新结构如实改写——不是删除、不是绕过。 */
const homeCode409 = stripCmt(homeSrc);
ok(/useReminders\(\)/.test(homeCode409) && !/A\.reminders\(\)/.test(homeCode409),
  '★ 首页通过 useReminders 取提醒列表（Beta.409 收敛单一来源，不再直调 A.reminders）');
ok(/reloadReminders|reload\b/.test(homeCode409),
  '首页用 useReminders 的 reload 轮询刷新（取代旧 loadReminders）');
/* nowStr 与 reminders 同刷新：只更数据不更 now，跨零点会停在昨天 */
ok(/nowStr\.value\s*=/.test(homeSrc), '★ 刷新时同时更新 nowStr（跨零点后分组才跟着走）');
ok(/localTime/.test(homeSrc) && !/padStart\(2,\s*'0'\)/.test(stripCmt(homeSrc)), 'nowStr 走 timefmt.localTime，不自己拼');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
