/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.408 · 需求变更：便签取消日程时间显示（note-date/note-remind-at 删）、放大按钮改点空白处，判据如实改写（②节），非功能回归
 *
 * Beta.362：便签提醒并排 + 阅读浮窗 + 闹钟图标 + 列表标记 + 删除提醒 + 导出面板毛玻璃/动画。
 *
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.405 · 同步需求变更：放大便签改为可编辑（textarea），原第245行「不放 textarea / 只读占位」断言已按新口径改写。
 *
 * 用户原话（一条消息里八件事，附便签卡截图）：
 *   「便签的时间提醒按钮应当与日期并排，取消提醒时间的图标，提醒时间直接显示在提醒按钮旁边，
 *     且可以点开浮窗阅读信息（放大版便签）。时间提醒图标应当是闹钟图标。
 *     文档页的时间提醒图标应当在收藏按钮右边。文档列表应当体现文档是否收藏与设置提醒。
 *     删除提醒功能不完善。导出列表依旧没 blur 效果且缺少动画」
 *
 * 【这一场为什么必须存在，而不是把断言塞进 beta398 / beta392】
 *   那两份契约写的是**上一版行为**（便签两行、提醒按钮在导出之后、导出面板只在 wire 组）。
 *   本轮用户明确改了口径，已在原文件按新口径改写并注明「需求方改了口径」。
 *   但「为什么改」的证据属于这一次交付，不是那两次 —— 放回原文件会让后来者
 *   读不出「这条断言从哪天起换了意思」。故新行为另立一场，两份契约各自守自己那一段历史。
 *
 * 【六件事的根因各不相同，没有一件是「样式没调好」】
 *   ① 便签日期与提醒分家：Beta.399 把底栏改成纵向两行（日期一行、控件一行），
 *      用户看到的是「日期孤零零一行，提醒在下一行」。
 *   ② 旧版已设提醒时在日期后另挂「日历图标 + 时分」，与按钮重复表达同一件事。
 *   ③ 图标库没有闹钟（只有 clock=AntD HistoryOutlined 与 calendar），
 *      提醒借用 calendar 是权宜，语义不对。
 *   ④ 文档页提醒按钮排在「导出」之后，与收藏隔了两个按钮。
 *   ⑤ 列表卡片完全看不到收藏/提醒状态 —— 数据就在那里，只是没人渲染。
 *   ⑥ 删除提醒「不完善」的真因：reminders:delete 是 **guarded 通道**，
 *      票据只能由 opcode:verify 写入；渲染层从没弹过验密框 ⇒ 永远没有票据 ⇒ 永远删不掉。
 *   ⑦ 导出面板没 blur：Beta.392 把它加进了 wire 实底组，却没加进毛玻璃 A 档；
 *      且组件底色写死 var(--surface)。两份问题叠加，开了毛玻璃还是同一块不透明板。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

function stripComments(src) {
  return src
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/** 取某个选择器的规则体（花括号配平；锚点用「行首 + 选择器 + {」避免命中注释里的同名串） */
function ruleBody(src, selector) {
  const re = new RegExp(String.raw`(?:^|\n)\s*` + selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + String.raw`\s*\{`);
  const m = re.exec(src);
  if (!m) return '';
  const start = src.indexOf('{', m.index);
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start + 1, i);
    }
  }
  return '';
}

/** 取 <template> 内、剥掉注释后的代码 */
function tplOf(file) {
  const src = read(file);
  const tpl = (/<template>([\s\S]*)<\/template>/.exec(src) || ['', ''])[1];
  return stripComments(tpl);
}

/* ══════════════════════════════════════════════════════════════
   ① 闹钟图标：库里有 alarm，不是手搓
   ══════════════════════════════════════════════════════════════ */
section('① 闹钟图标 alarm（图标库单一来源）');

const genScript = read('scripts/gen-icons.mjs');
const iconLib = read('src/components/icon-antd.js');
/* ★ 只判「清单里有 alarm 这个键」是不够的：把来源换成任何别的图标（如 CalendarOutlined）
 *   键名仍在、断言照样绿。活性变异实测就是这么漏过的。这里必须锁**来源与形状名**：
 *   图标库（AntD/lucide）里没有现成的闹钟，若来源写 antd，只能是拿日历改名糊过去。 */
ok(/^\s*alarm:\s*\[\s*'lucide',\s*'alarm-clock'\s*\]/m.test(genScript),
  '★ ICONS 清单里 alarm = lucide / alarm-clock（唯一来源，不手搓路径、不拿日历改名）');
ok(/^\s*calendar:\s*\[/m.test(genScript), 'calendar 仍保留（其它地方仍在用，不是拿它换掉）');
ok(/alarm:\s*\{/.test(iconLib) || /alarm:\s*'/i.test(iconLib), '图标库产物 icon-antd.js 里生成了 alarm（说明脚本真的跑过，不是只改了清单）');
/* 库里既有 50+ 个图标，随便 grep 一个 <path> 都会命中 —— 必须定位到 alarm 那一条再判 */
/* 产物是「图标描述对象」（s:'stroke', ch:[{t:'circle',a:{...}}]），不是现成的 svg 字符串 ——
 * 所以形状要看 ch 里的图元类型，不能 grep '<circle'（那必然假红）。 */
const alarmEntry = (() => {
  const i = iconLib.indexOf('alarm:');
  if (i < 0) return '';
  /* 花括号配平取整条定义，不能按缩进切：对象是多行展开的，按行切只拿到第一层 */
  const start = iconLib.indexOf('{', i);
  let depth = 0;
  for (let k = start; k < iconLib.length; k++) {
    if (iconLib[k] === '{') depth++;
    else if (iconLib[k] === '}') {
      depth--;
      if (depth === 0) return iconLib.slice(i, k + 1);
    }
  }
  return iconLib.slice(i, i + 900);
})();
ok(/t:\s*'circle'/.test(alarmEntry), '★ alarm 含圆形钟面（t:circle）');
ok((alarmEntry.match(/t:\s*'path'/g) || []).length >= 2, '★ alarm 含指针与铃脚（至少 2 条 path）—— 是闹钟不是普通圆圈');
ok(/s:\s*'stroke'/.test(alarmEntry), 'alarm 是描边图标（与 lucide 形一致，fill 图标塞不进同样尺寸的按钮）');

/* ══════════════════════════════════════════════════════════════
   ② 便签底栏：日期与提醒同行，时间紧贴按钮，不再有重复图标
   ══════════════════════════════════════════════════════════════ */
section('② 便签底栏：日期 · 闹钟 · 提醒时间同一行');

const notesTpl = tplOf('src/components/home/NotesBoard.vue');
const notesFile = read('src/components/home/NotesBoard.vue');
const notesStyle = (/<style[\s\S]*<\/style>/.exec(notesFile) || [''])[0];

const leadBlock = (() => {
  const i = notesTpl.indexOf('class="note-lead"');
  if (i < 0) return '';
  const j = notesTpl.indexOf('class="note-actions"', i);
  return notesTpl.slice(i, j > i ? j : notesTpl.length);
})();
ok(!!leadBlock, '★ 底栏拆成 .note-lead（左组）与 .note-actions（右组）两组');

/* ══════ Beta.408 需求变更（用户 2026-11-22）：便签取消「日程时间显示」 ══════
 * 原契约要求「日期 → 闹钟 → 提醒时间」三者并排；用户新需求把日期与提醒时间
 * 两个文字都去掉，底栏只留闹钟按钮（图标按三态区分）。以下是需求变更后的新判据：
 * 这是需求反向（用户明确要删），不是功能回归，故如实改写而非绕过。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 用户「便签要显示创建日期」：推翻 Beta.408「不显示日期」，改为正向断言当前便签卡渲染 note-date */
ok(/class="note-date"/.test(notesFile), '★ Beta.554：便签卡显示创建日期（note-date）');
ok(!/class="note-remind-at"/.test(notesFile), '★ Beta.408：便签不再显示提醒时间文字（note-remind-at 已删）');
const iBtn = leadBlock.indexOf('note-remind-btn');
ok(iBtn >= 0, '★ 左组仍保留闹钟按钮（设提醒/看三态的唯一入口）');

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 历史契约如实改写：439 起未设置态也并入 PhaseIcon（传 'none'，灰空心），左组不再有静态 <Icon name="alarm">；原判据（静态图标恰好一个 alarm）已随需求作废，「用的是闹钟、不是 calendar」保留 */
const leadIcons = [...leadBlock.matchAll(/<Icon\s+name="([a-z-]+)"/g)].map(m => m[1]);
ok(leadIcons.length === 0, `★ 左组不再有静态库图标（四态统一由 PhaseIcon 渲染，实得 ${leadIcons.join(', ') || '无'}）`);
ok(/<PhaseIcon\b/.test(leadBlock), '★ 闹钟按钮由 PhaseIcon 渲染（未设置 = 灰空心，已设 = 按相位）');
ok(!/name="calendar"/.test(leadBlock), '★ 不许退回 calendar 冒充提醒');
// 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 历史契约如实改写：已设提醒分支改用 PhaseIcon 传相位（装饰为独立图标，见 beta414）
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 去掉闭合引号：:phase 带 "|| 'none'" 兜底
ok(/<PhaseIcon\b[^>]*:phase="remindPhase\(n\)/.test(leadBlock), '★ Beta.408：已设提醒分支按相位动态选图标');
ok(!/note-remind\b(?!-)/.test(notesFile), '旧的 .note-remind 类已彻底删除（无残留样式与引用）');

/* 按钮仍要双线索（纯图标按钮的无障碍底线），且都走 t() */
const remindBtnTag = (() => {
  const i = leadBlock.indexOf('<button');
  return i >= 0 ? leadBlock.slice(i, leadBlock.indexOf('>', i) + 1) : '';
})();
ok(/aria-label="/.test(remindBtnTag) && /:title="/.test(remindBtnTag), '闹钟按钮带 aria-label 与 title 双线索');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 判据载体从库图标换成 PhaseIcon（闹钟骨架仍在），保留「不许用 calendar」 */
ok(/<PhaseIcon\b/.test(leadBlock) && !/name="calendar"/.test(leadBlock), '★ 便签卡用闹钟图标（PhaseIcon），不再用 calendar');

/* 样式：一行两组。这一条与 beta399 里被改写的断言是同一事实的两处守卫 ——
   beta399 守「那次回归不许复发」，这里守「这次需求真的落地了」。
   Beta.444 用户看截图指出闹钟与圆点被折成两行，取消换行兜底、强制同一行。 */
const foot = ruleBody(notesStyle, '.note-foot');
ok(/display:\s*flex/.test(foot) && !/flex-direction:\s*column/.test(foot), '★ .note-foot 横排（不是纵向两行）');
// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 闹钟与圆点同行：底栏不再换行兜底，强制同一行（窄屏靠 grid 列宽 180px 兜底）
ok(!/flex-wrap:\s*wrap/.test(foot), '★ .note-foot 不换行 —— 闹钟与圆点强制同一行（Beta.444）');
const actions = ruleBody(notesStyle, '.note-actions');
ok(/margin-left:\s*auto/.test(actions), '★ 右组 margin-left:auto 钉右（色点与删除不被撕开）');
/* Beta.408 需求④：便签闹钟三态色 class（随 phase 走）—— 取代旧的 remindInline 时间文字断言 */
ok(/\.note-remind-btn\.phase-overdue/.test(notesStyle), '★ Beta.408：过期态有独立着色规则');
ok(/\.note-remind-btn\.phase-soon/.test(notesStyle), '★ Beta.408：准备到态有独立着色规则');
ok(/\.note-remind-btn\.phase-future/.test(notesStyle), '★ Beta.408：未到态有独立着色规则');
// 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 图标键映射收归 PhaseIcon，消费方只需共享 phaseOf
ok(/phaseOf/.test(notesFile) && /import PhaseIcon from/.test(notesFile), '★ Beta.408：便签用共享 phaseOf 判三态、经 PhaseIcon 渲染（与日程/文档同源）');

/* ══════════════════════════════════════════════════════════════
   ③ 点击卡片打开放大阅读浮窗
   ══════════════════════════════════════════════════════════════ */
section('③ 便签放大阅读浮窗（NoteReader）');

const readerFile = 'src/components/home/NoteReader.vue';
ok(fs.existsSync(path.join(ROOT, readerFile)), '★ 新建了 NoteReader.vue（放大版便签）');
const readerSrc = read(readerFile);
const readerTpl = tplOf(readerFile);

/* 卡片根：可点、可聚焦、可键盘触发 */
/* ★ 从 `<div` 起取，不要把前面的注释一起吃进来：
 *   模板里紧挨着卡片的那段注释写着「整张卡是可聚焦的 role="button"」，
 *   多带 40 个字符就会把注释里的 role="button" 当成标签属性 ——
 *   把真标签改成 role="presentation" 时，开头的 role 断言照样通过（活性变异实测）。
 *   template 已由 tplOf 剥过 HTML 注释，这里只需从最近的 '<div' 起切。 */
const cardTag = (() => {
  const i = notesTpl.indexOf('class="note-card"');
  if (i < 0) return '';
  const start = notesTpl.lastIndexOf('<div', i);
  const end = notesTpl.indexOf('>', notesTpl.indexOf('@keydown', i));
  return start >= 0 && end > start ? notesTpl.slice(start, end + 1) : '';
})();
ok(/@click="openReader\(n\)"/.test(cardTag), '★ 点卡片空白处打开阅读浮窗');
ok(/tabindex="0"/.test(cardTag) && /role="button"/.test(cardTag), '★ 卡片可聚焦且声明 role=button（键盘用户也能开）');
ok(/@keydown\.enter/.test(cardTag) && /@keydown\.space/.test(cardTag), '★ Enter / Space 可打开（不是只有鼠标能点）');
ok(/aria-label/.test(cardTag), '★ 卡片有 aria-label（读屏知道「打开便签」而不是一段可点文字）');

/* ★ 卡内控件必须 @click.stop，否则「点星标/闹钟/色点/删除」会顺带打开浮窗。
 *   这是本需求最容易回归的一处：以后往卡里加任何可点元素，都得记得 .stop。
 *   做法：把卡内「除根元素外」的可点控件全部找出来，逐个确认带 .stop。 */
const cardInner = (() => {
  const i = notesTpl.indexOf('class="note-card"');
  const j = notesTpl.indexOf('class="note-add"', i);
  return i >= 0 ? notesTpl.slice(i, j > i ? j : notesTpl.length) : '';
})();
/* 卡片根自己的 @click="openReader(n)" 本来就不该 .stop（它就是入口）。
 * 故先切掉根的起始标签，再检查「卡内其它控件」。 */
const cardRoot = cardInner.slice(0, cardInner.indexOf('>') + 1);
const cardBody = cardInner.slice(cardInner.indexOf('>') + 1);
ok(/@click="openReader\(n\)"/.test(cardRoot), '卡片根的点击就是打开浮窗（不是 .stop，否则永远开不了）');
const plainClicks = [...cardBody.matchAll(/@(?:click|mousedown|pointerdown)(?!\.stop)[\s]*=/g)];
ok(plainClicks.length === 0, `★ 卡内除根以外所有点击都带 .stop（实得 ${plainClicks.length} 处未带：会「点控件却打开浮窗」）`);
ok(/class="note-foot" @click\.stop/.test(cardInner), '底栏整块 @click.stop（色点之间点空白也不该开浮窗）');
const textareaTag = cardInner.slice(cardInner.indexOf('<textarea'), cardInner.indexOf('>', cardInner.indexOf('<textarea')) + 1);
ok(/@click\.stop/.test(textareaTag), '★ textarea 的点击不冒泡（点进去是要打字，不是要开浮窗）');
ok(/@keydown\.stop/.test(textareaTag), '★ textarea 的按键不冒泡（否则空格/回车被卡片的 role=button 抢走，打不出字）');

/* ★ import 路径必须真能解析：lint（eslint）不查模块解析，写错 './Icon.vue'
 *   会顺利过 lint 与全部文本断言，直到 build 才炸（本轮真实踩到：
 *   `Could not resolve "./Icon.vue" from "src/components/home/NoteReader.vue"`）。
 *   这里对所有新文件的相对 import 逐个做 fs 存在性检查，把「build 才能发现」提前到 npm test。 */
const importTargets = [...readerSrc.matchAll(/from\s+'(\.[^']+)'/g)].map(m => m[1]);
ok(importTargets.length >= 3, `NoteReader 有相对 import（实得 ${importTargets.length} 条）`);
const brokenImports = importTargets.filter(rel => {
  const abs = path.resolve(path.dirname(path.join(ROOT, readerFile)), rel);
  /* 省略扩展名的写法（如 '../i18n'）补 .js / /index.js 再判 */
  return !(
    fs.existsSync(abs) ||
    fs.existsSync(abs + '.js') ||
    fs.existsSync(path.join(abs, 'index.js')) ||
    fs.existsSync(abs + '.vue')
  );
});
ok(brokenImports.length === 0, `★ NoteReader 的相对 import 全部能解析${brokenImports.length ? ' → 解析不到：' + brokenImports.join(', ') : ''}`);

/* 浮窗内容：★ Beta.405 改为可编辑、复用 Modal、提醒时间带时区
 * （原「只读」口径已被用户推翻：放大便签要同样可编辑、有滚动。新契约见 beta405-note-reader-edit） */
ok(/<Modal/.test(readerTpl), '★ 浮窗复用 Modal（遮罩 / Esc / 退场动画不另写一套）');
/* ★ 要在 .nr-body 的规则体里判断，不能 grep 整文件：
 *   .nr-body 段里有注释「white-space: pre-wrap 负责呈现」（文件头也有），
 *   注释满足 /white-space:\s*pre-wrap/ 之后，把真声明改成 normal 也照样绿。
 *   活性变异实测：整文件 grep 的那一版漏过。 */
const nrBody = ruleBody(stripComments(readerSrc.match(/<style[\s\S]*<\/style>/)[0]), '.nr-body');
ok(/white-space:\s*pre-wrap/.test(nrBody), '★ .nr-body 声明 white-space:pre-wrap（便签的换行本身就是排版）');
ok(/max-height/.test(nrBody) && /overflow-y:\s*auto/.test(nrBody), '.nr-body 限高并自身滚动（长便签不把浮窗撑到屏外）');
/* ★ Beta.405 需求变更：浮窗正文改为可编辑 textarea（用户「放大的便签应当同样可编辑，有滚动」）。
 *   原断言「不放 textarea（双编辑竞态）」已被推翻：note 是同一响应式对象，两处 v-model 天然同步，
 *   浮窗遮罩态下卡片 textarea 不可见、不会并发 blur，竞态担忧不再成立。新口径由
 *   beta405-note-reader-edit 守护（textarea + v-model note.content + @blur 保存 + 限高滚动）。 */
ok(/<textarea[\s\S]*?v-model="note\.content"/.test(readerTpl), '★ 浮窗正文是可编辑 textarea，绑 note.content（Beta.405 推翻旧只读口径）');
ok(/localMinuteTz/.test(readerSrc), '浮窗里的提醒时间带时区（核对「我定的是几点」时唯一可信的一处）');
ok(/noteReaderTitle/.test(readerTpl), '浮窗标题走 i18n');
const emptyState = /:placeholder="t\('home\.notePlaceholder'\)"/.test(readerTpl);
ok(emptyState, '空便签有占位态（textarea placeholder 复用 notePlaceholder，打开空便签不留一片空白）');

/* ══════════════════════════════════════════════════════════════
   ④ 文档页：提醒按钮在收藏右边、用闹钟
   ══════════════════════════════════════════════════════════════ */
section('④ 文档页提醒按钮位置与图标');

const postView = read('src/pages/PostView.vue');
const pvTpl = stripComments((/<template>([\s\S]*?)<\/template>/.exec(postView) || ['', ''])[1]);
const viewHead = (() => {
  const i = pvTpl.indexOf('class="page-head sticky-head"');
  const j = pvTpl.indexOf('class="post-layout"', i);
  return i >= 0 ? pvTpl.slice(i, j > 0 ? j : pvTpl.length) : '';
})();
const iFav = viewHead.indexOf('btn-fav');
const iRemind = viewHead.indexOf('btn-remind');
const iFind = viewHead.indexOf('findOpen');
const iExport = viewHead.indexOf('ShareMenu');
ok(iFav > 0 && iRemind > iFav, '★ 提醒按钮在收藏按钮右边（用户原话）');
ok(iRemind < iFind && iRemind < iExport, '★ 且不再排在导出之后（旧版与收藏隔了两个按钮）');
const pvRemindFull = (() => {
  const i = viewHead.indexOf('btn-remind');
  const start = viewHead.lastIndexOf('<button', i);
  const close = viewHead.indexOf('</button>', i);
  return start >= 0 && close > start ? viewHead.slice(start, close) : '';
})();
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 同上：提醒按钮经 PhaseIcon 渲染闹钟，跨页面仍是同一枚 */
ok(/<PhaseIcon\b/.test(pvRemindFull), '★ 文档页提醒按钮也用闹钟（PhaseIcon，跨页面统一认知）');
ok(/aria-label=/.test(pvRemindFull) && /:title=/.test(pvRemindFull), '文档页提醒按钮双线索齐全');

/* 日程卡装的全是提醒，图标跟着统一 —— 否则「日程用日历、提醒用闹钟」两套认知 */
const schSrc = read('src/components/home/ScheduleCard.vue');
ok(/name="alarm"/.test(schSrc), '日程卡标题也用闹钟图标（同一件事同一个符号）');

/* ══════════════════════════════════════════════════════════════
   ⑤ 文档列表卡片显示收藏 / 提醒标记
   ══════════════════════════════════════════════════════════════ */
section('⑤ 文档列表卡片的收藏与提醒标记');

const pcSrc = read('src/components/PostCard.vue');
const pcTpl = tplOf('src/components/PostCard.vue');
ok(/class="pc-mark"/.test(pcTpl), '★ 卡片标题行有 .pc-mark（状态标记）');
/* ★ Beta.408 需求变更：已设提醒标记按三态换图标（warn/alarm/clock），
 * 与便签/日程/文档页同源。收藏仍是静态 star；提醒改为动态相位图标。 */
ok(/name="star"/.test(pcTpl), '★ 收藏用星（静态）');
// 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 历史契约如实改写：文档卡提醒标记改用 PhaseIcon 传相位
ok(/<PhaseIcon\b[^>]*:phase="phaseOfRemind\(remind\)"/.test(pcTpl), '★ Beta.408：提醒标记按相位动态选图标');
// 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 图标键映射收归 PhaseIcon，消费方只需共享 phaseOf
ok(/phaseOf/.test(read('src/components/PostCard.vue')) && /import PhaseIcon from/.test(read('src/components/PostCard.vue')),
  'Beta.408：文档卡提醒标记用共享 phaseOf 判三态、经 PhaseIcon 渲染');
ok(/v-if="isFav"/.test(pcTpl) && /v-if="remind"/.test(pcTpl), '两个标记都是条件渲染（没收藏/没提醒就不出现）');
/* 用 span 不用 button：卡片整体是「打开文档」的点击区，卡内再放可点按钮会误触 */
const markTags = [...pcTpl.matchAll(/<(span|button)\s+class="pc-mark"[^>]*>/g)].map(m => m[0]);
ok(markTags.length === 2, `卡内有两个 .pc-mark（实得 ${markTags.length}）`);
ok(markTags.every(t => t.startsWith('<span')), `★ 两个标记都是 span 不是 button（实得 ${markTags.map(t => t.slice(1, 5)).join(', ')}）—— 卡内按钮会「点标记却打开文档」`);
/* ★ 逐条检查两个标记各自的属性，而不是在整段模板里 grep 一次：
 *   只要求「模板里存在一个 :title」时，去掉其中一个（甚至两个都改掉一个）都能通过。
 *   活性变异实测：把提醒标记的 :title 改成 :data-tip，原来那条照样全绿。 */
const markAttrs = markTags.map(t => ({
  hasAria: /:aria-label="/.test(t),
  hasTitle: /:title="/.test(t)
}));
ok(markAttrs.every(a => a.hasAria), '★ 两个标记各自都带 aria-label（图标本身对读屏不可见）');
ok(markAttrs.every(a => a.hasTitle), '★ 两个标记各自都带 title（悬停能知道具体是什么）');
/* 收藏标记的文案必须指向「收藏」而不是别处：shell.favTitle 是「收藏夹」页标题，
 * 用在标记上语义就是错的（Beta.362 曾错用一次）。 */
ok(/:title="t\('shell\.favAdd'\)"/.test(markTags[0]) && /:aria-label="t\('shell\.favAdd'\)"/.test(markTags[0]),
  '★ 收藏标记的 title / aria-label 都用 shell.favAdd（不是收藏夹页标题 favTitle）');
/* 提醒标记的提示要带时间：只说「已设提醒」用户还得点进去看几点 */
ok(/remindTip/.test(pcSrc) && /localMinuteTz/.test(pcSrc), '★ 提醒标记的 title 带具体时间（localMinuteTz）');
/* 数据来源单一：不在这里自己 invoke reminders:list */
ok(/useReminders/.test(pcSrc), '★ 提醒数据走 useReminders 共享缓存（60 张卡不各发一次 IPC）');
ok(!/A\.reminders\(/.test(pcSrc), '卡片自己不再直调 A.reminders()（那正是要消除的 60 次 IPC）');
/* 收藏状态也要有单一来源 */
ok(/isFavorite/.test(pcSrc), '收藏状态走既有 isFavorite（不在这里另写一份判断）');

const remSrc = read('src/composables/useReminders.js');
ok(/const list = ref\(\[\]\)/.test(remSrc), 'useReminders 用模块级单例 list（组件卸载不清空）');
ok(/refCount/.test(remSrc) && /bus\.on\('refresh'/.test(remSrc), 'useReminders 有引用计数与全局刷新订阅');
ok(/byEntity/.test(remSrc), 'useReminders 提供 byEntity(type, id)');

/* ══════════════════════════════════════════════════════════════
   ⑥ 删除提醒：先验操作码（guarded 通道的唯一正确用法）
   ══════════════════════════════════════════════════════════════ */
section('⑥ 清除提醒必须先验操作码');

const rdSrc = read('src/components/ReminderDialog.vue');
const rdCode = stripComments(rdSrc);
ok(/requireOpCode/.test(rdCode), '★ ReminderDialog 引入了 requireOpCode');
const onClear = (() => {
  const i = rdCode.indexOf('async function onClear');
  if (i < 0) return '';
  const j = rdCode.indexOf('\n}', i);
  return rdCode.slice(i, j > i ? j : i + 1200);
})();
ok(!!onClear, '取到 onClear 函数体');
/* 顺序是关键：必须先 await 验码、再调 reminderDelete。
 * 只 grep 两个名字都在文件里是不够的 —— 反过来写也能过，那是「先删后验」的假绿。 */
const iVerify = onClear.indexOf('requireOpCode');
const iDelete = onClear.indexOf('A.reminderDelete');
ok(iVerify > 0 && iDelete > iVerify, '★ onClear 里 requireOpCode 在 A.reminderDelete 之前（先验后删）');
ok(/if\s*\(!passed\)\s*return/.test(onClear), '★ 验码未通过就直接 return（不允许「失败也照样调一次」）');
ok(/busy\.value/.test(onClear), 'onClear 有 busy 守卫（连点不会重复弹框）');

/* 主进程侧：这条通道确实是 guarded —— 两头对齐才算真修好 */
const postsIpc = read('electron/ipc/posts.js');
ok(/handle\('reminders:delete'[\s\S]{0,200}guarded:\s*true/.test(postsIpc), '主进程 reminders:delete 仍是 guarded 通道（前端验码才有效）');

/* ══════════════════════════════════════════════════════════════
   ⑦ 导出面板：毛玻璃 + 进出场动画
   ══════════════════════════════════════════════════════════════ */
section('⑦ 导出面板毛玻璃与动画');

const smSrc = read('src/components/post/ShareMenu.vue');
/* ★ 断言必须锚到**真组件**，不能只 grep 片段：模板里紧挨着就有注释
 *   「加 <Transition name="pop">」，而且把 name 改成 pop2 / none 时片段仍在。
 *   活性变异实测：把 name 改成 none，原来的断言照样通过（假绿）。 */
const smTpl = (/<template>([\s\S]*?)<\/template>/.exec(smSrc) || ['', ''])[1];
const iTeleport = smTpl.indexOf('<Teleport to="body">');
const iTrans = smTpl.indexOf('<Transition name="pop">', iTeleport);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 面板类名由 share-popup 改为「ctx-menu share-popup」（复用菜单档），锚点同步 */
const iPopup = smTpl.indexOf('class="ctx-menu share-popup"');
const iTransClose = smTpl.indexOf('</Transition>', iPopup);
ok(iTeleport > 0, '面板 Teleport 到 body（页头是 sticky、.main 是滚动容器，绝对定位会跟着滚）');
ok(iTrans > iTeleport && iTrans < iPopup, '★ 面板包在 <Transition name="pop"> 里（且 Transition 在 Teleport 内部，否则动画作用在空注释节点上）');
ok(iTransClose > iPopup, 'Transition 的收尾标签在面板之后（包裹关系成立，不是自闭标签）');
/* 用的是全局 name=pop（对应 components.css 的 .pop-enter-active/.pop-leave-active）：
   改了 name 就等于没有动画，且不会有任何报错 —— 故这里必须显式锁名字。 */
ok(/<Transition name="pop">/.test(smTpl.slice(iTeleport)), '★ 过渡名恰为 pop（改了名就没有 .pop-* 类，动画静默消失）');
ok(!/<Transition[^>]*name="(?!pop")/i.test(smTpl.slice(iTeleport, iPopup + 10)), '没有第二个不同名的 Transition 包着面板');
/* 复用全局工具类，而不是抄 Dropdown 的 scoped .dd-* */
ok(!/\.pop-enter-active\s*\{/.test(smSrc), '不在本组件重复定义 .pop-enter-active（全局 components.css 已有一份）');
const compCss = read('src/styles/components.css');
ok(/\.pop-enter-active\s*\{[\s\S]{0,200}ax-pop-in/.test(compCss), '全局 .pop-enter-active 用 ax-pop-in 关键帧');
ok(/\.pop-leave-active\s*\{[\s\S]{0,200}ax-pop-out/.test(compCss), '★ 全局 .pop-leave-active 用 ax-pop-out（关闭要有退场，不能瞬间卸载）');

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 导出面板改挂 .ctx-menu：组件底色与毛玻璃整段改判，不再查自己的皮肤
/* 组件底色与毛玻璃：CloseBook.440 起全部来自菜单档（.ctx-menu）。
 * 历史：430 前组件自己写 var(--surface)；430 因 fallback 失效翻转为实底；
 * 435 上收到 components.css；437 按形态拆成独立一段 —— 四轮都在为
 * 「它要不要有自己的一份皮肤」打转。440 用户要求「用更多浮窗同一样式」，
 * 答案是不再有一份：面板挂 .ctx-menu，与「更多」浮层 / 右键菜单同源。
 * 于是「非玻璃态实底」「开玻璃 22%」「wire 回退」「降级回退」四条都由
 * ContextMenu.vue + themes.css 的 .ctx-menu 承担，本组件只剩图标+文字横排。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 导出面板改挂 .ctx-menu：皮肤判据改查菜单档那一份 */
const ctxMenuSrc = read('src/components/ContextMenu.vue');
const ctxMenuBody = (stripComments(ctxMenuSrc).match(/\.ctx-menu \{([\s\S]*?)\n\}/) || ['', ''])[1];
ok(ctxMenuBody !== '', '取到菜单档共同皮肤段（取不到时下一条会假绿）');
ok(
  /background:\s*var\(--surface\)\s*;/.test(ctxMenuBody) && !/background:\s*var\(--glass-fill-float/.test(ctxMenuBody),
  '★ 菜单档非玻璃态用实底 var(--surface)（导出面板随 .ctx-menu）；半透明与模糊只由毛玻璃档位规则给'
);
/* 组件侧不写 backdrop-filter：一旦写了它就是 Backdrop Root */
/* ★ 必须先剥注释：注释里会提到这些属性名，不剥会把自己的说明当成声明。 */
const smStyle = stripComments((/<style>([\s\S]*?)<\/style>/.exec(smSrc) || ['', ''])[1]);
ok(!/backdrop-filter/.test(smStyle), '★ 组件侧不写 backdrop-filter（写了就是 Backdrop Root，后代滤镜全废）');
ok(!/(?:^|\n)\s*background\s*:/.test(smStyle), '★ 组件侧不写 background（皮肤只有 .ctx-menu 一份）');

/* 主题层：导出面板不单独成档，靠 .ctx-menu 进 A 档 */
const themes = read('src/styles/themes.css');
const themesNoCmt = stripComments(themes);
ok(
  !/(?:^|\n)html\[[^\]]*\] \.share-popup/.test(themesNoCmt),
  '★ themes.css 里没有 .share-popup 档位规则（改由 .ctx-menu 承担，不再单独开档）'
);
const aTierBody = (() => {
  const i = themesNoCmt.indexOf("html[data-glass='on'] .dd-popup");
  if (i < 0) return '';
  const end = themesNoCmt.indexOf('\n}', i);
  return end > i ? themesNoCmt.slice(i, end + 2) : '';
})();
ok(/\.ctx-menu/.test(aTierBody), '★ 浮层档 A 含 .ctx-menu（导出面板随之玻璃化）');
ok(
  /var\(--glass-fill-float\)/.test(aTierBody) && /var\(--glass-blur-float\)/.test(aTierBody),
  'A 档配方 22% + --glass-blur-float（与「更多」浮层逐项同值）'
);
const wireBody = (() => {
  const i = themesNoCmt.indexOf("html[data-theme='wire'] .dd-popup");
  if (i < 0) return '';
  const end = themesNoCmt.indexOf('\n}', i);
  return end > i ? themesNoCmt.slice(i, end + 2) : '';
})();
ok(
  /\.ctx-menu/.test(wireBody) && /background:\s*var\(--surface\)/.test(wireBody),
  'wire 主题仍是实底（线框主题不用半透明分层，与其它浮层同口径）'
);

/* ══════════════════════════════════════════════════════════════
   ⑧ i18n：新键 12 语齐全
   ══════════════════════════════════════════════════════════════ */
section('⑧ 新键 12 语齐全');

const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'it', 'ru', 'ar', 'is'];
for (const key of ['noteReaderTitle', 'noteExpand']) {
  const missing = LANGS.filter(l => {
    const f = path.join(ROOT, 'src/i18n/parts', `home.${l}.js`);
    if (!fs.existsSync(f)) return true;
    return !new RegExp(String.raw`^\s{2}` + key + String.raw`:\s*'`, 'm').test(read(path.join('src/i18n/parts', `home.${l}.js`)));
  });
  ok(missing.length === 0, `home.${key} 12 语齐全${missing.length ? ' → 缺 ' + missing.join(', ') : ''}`);
}
const clearPwdMissing = LANGS.filter(l => {
  const rel = `src/i18n/parts/post.${l}.js`;
  if (!fs.existsSync(path.join(ROOT, rel))) return true;
  return !/^\s{2}remindClearPwd:\s*'/m.test(read(rel));
});
ok(clearPwdMissing.length === 0, `post.remindClearPwd 12 语齐全${clearPwdMissing.length ? ' → 缺 ' + clearPwdMissing.join(', ') : ''}`);

/* 用的键必须在字典里存在（写错 key 时 t() 会原样返回 key，界面上直接露 'home.noteExpand'） */
for (const [file, key, domain] of [
  [readerFile, 'noteReaderTitle', 'home'],
  ['src/components/home/NotesBoard.vue', 'noteExpand', 'home'],
  ['src/components/ReminderDialog.vue', 'remindClearPwd', 'post']
]) {
  const src = read(file);
  ok(new RegExp(String.raw`t\('` + domain + String.raw`\.` + key + String.raw`'`).test(src), `${path.basename(file)} 用了 t('${domain}.${key}')`);
  ok(new RegExp(String.raw`^\s{2}` + key + String.raw`:\s*'`, 'm').test(read(`src/i18n/parts/${domain}.zh-CN.js`) || ''),
    `${domain}.${key} 在 zh-CN 字典里存在（否则界面会原样显示 key）`);
}

done();
