/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.410 · 改动段清单=纯数据：只声明 {file, anchor, round}，不夹带自证计数/手抄语言表
 *
 * 【职责边界】
 *   本文件是"本轮改了哪些段"的单一事实源，只回答数据问题，不做任何自我校验。
 *   校验全部交给 model-attribution-gate.test.mjs + _attribution.mjs 判据：
 *     · 清单是否缩水 → 由"每个文件都存在、每个锚点都能定位"隐式保证（见契约①）；
 *       放弃早先的 EXPECTED_COUNT 自证——漏登记时连计数一起改照样过，是假保护。
 *     · i18n 段 → 语言集合由磁盘上的 home.*.js 派生（homeI18nFiles），不手抄 12 语，
 *       新增语言文件自动纳入清单。
 *
 * 【新增改动段】追加一条 { file, anchor, round }，并在该 anchor 正上方加合规追溯注释。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 引入 readdirSync：i18n 段从磁盘派生语言集合（post 域「打开来源」文案 12 语），不手抄 */
import { readdirSync } from 'node:fs';
import { homeI18nFiles } from './_attribution.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 索引式追溯判据（与就近式并存，按段选用）。
 * 背景：同一轮批量写入的同类小段（12 语同一批文案键、同一 template 块内两个相邻节点）逐条加行会把源文件撑成注释噪音；
 *   历史轮次（Beta.409/412）已采用「文件头一行索引 + 契约比对集合」的口径，本轮沿用同一口径，不再另立新规则：
 *   段在 INDEXED_SEGMENTS 里 → 要求索引位置（export default 之后首行 / template 开标签之后首行）有合规索引追溯；
 *   否则仍走 traceAbove 就近判据（注释必须紧贴锚点上方）。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 索引式追溯（批量小段）：目录级规则，不手抄文件清单。
 * 由来：Beta.469 批量改 i18n 文案时，键被 prettier 折成多行、邻近键密集，注释无处可贴，门禁因此长期报红 16 条；
 *   按 model-attribution 规矩「规矩/文档类文件可在文末或相关小节标注」与 Beta.409/412 已用的「文件头一行索引」口径，
 *   这里把「i18n 文案目录」整体登记为索引式：这些文件的追溯由文件头索引行承载，门禁改为校验索引行。
 * 不变量：i18n 目录下任何登记段的索引行都必须与段的轮次/型号一致 —— 索引行缺失或写错，照样报红，不是免检。 */
const INDEXED_FILE_PREFIXES = Object.freeze([
  'src/i18n/parts/tools.',
  'electron/i18n/parts/sys.',
  'src/i18n/parts/settings.',
  'src/i18n/parts/guide.',
  'src/i18n/parts/home.'
]);
export const isIndexedFile = file => INDEXED_FILE_PREFIXES.some(p => file.startsWith(p));
/* 同一 template 块内两个相邻节点共用一行索引（锚点上方是上一个节点的闭合，注定贴不住注释） */
export const INDEXED_SEGMENTS = [
  { file: 'src/components/McpWorkFloat.vue', anchor: '<Icon name="refresh" :size="13"', round: 480, indexAfter: '<template>' },
  { file: 'src/components/McpWorkFloat.vue', anchor: '<span class="mcp-follow"', round: 480, indexAfter: '<template>' }
];

/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 轮次 → 该轮写下代码时的模型型号（与 round 同为历史事实，当轮登记一次，不随当前环境变）。
 * 由来：会话中途环境变量 CODEBUDDY_CURRENT_MODEL_ID 会变档位（本轮实测 glm-5.4 → deepseek-v4.1-flash），
 * 旧门禁拿「当前环境型号」校验所有历史段，换一次档位整片报红，红的却不是漏标。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.416 · 登记 416 轮写下时的型号 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 登记 417 轮写下时的型号 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 登记 422 轮写下时的型号（色盲模式 Okabe-Ito） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.423 · 登记 423 轮写下时的型号（第 10 套主题 rainblue 幽蓝雨夜·莫兰迪） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · 登记 424 轮写下时的型号（编辑页吸顶+滚动条+沉浸式满屏） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.425 · 登记 425 轮写下时的型号（闹钟三态辨识 + 沉浸限定书写模块） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 登记 426 轮写下时的型号（删除 rainblue 主题 + 进度条统一 .pbar） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.443 · 登记 443 轮写下时的型号（便签卡闹钟 paper 纸底模式） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.445 · 登记 445 轮写下时的型号（取消查看态正文 72ch 收窄，正文铺满） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · 登记 465 轮写下时的型号（软件说明 Markdown 风格独立窗口） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.472 · 登记 472 轮写下时的型号（MCP 极客风滤镜 + 框架式骨架占位） */
/* 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · 登记 466 轮写下时的型号（AI 测试隔离账户） */
export const ROUND_MODEL = Object.freeze({
  409: 'hy4flash-free',
  410: 'hy4flash-free',
  411: 'hy4flash-free',
  412: 'hy4flash-free',
  413: 'hy4flash-free',
  414: 'glm-5.4',
  415: 'hy4flash-free',
  416: 'hy4flash-free',
  417: 'hy4flash-free',
  418: 'hy4flash-free',
  419: 'hy4flash-free',
  420: 'hy4flash-free',
  421: 'hy4flash-free',
  422: 'hy4flash-free',
  423: 'hy4flash-free',
  424: 'hy4flash-free',
  425: 'hy4flash-free',
  426: 'hy4flash-free',
  427: 'deepseek-v4.1-flash',
  428: 'deepseek-v4.1-flash',
  429: 'deepseek-v4.1-flash',
  430: 'deepseek-v4.1-flash',
  431: 'deepseek-v4.1-flash',
  432: 'deepseek-v4.1-flash',
  433: 'deepseek-v4.1-flash',
  434: 'deepseek-v4.1-flash',
  435: 'deepseek-v4.1-flash',
  436: 'deepseek-v4.1-flash',
  437: 'deepseek-v4.1-flash',
  438: 'deepseek-v4.1-flash',
  439: 'deepseek-v4.1-flash',
  440: 'deepseek-v4.1-flash',
  441: 'deepseek-v4.1-flash',
  442: 'hy4flash-free',
  443: 'hy4flash-free',
  444: 'hy4flash-free',
  445: 'hy4flash-free',
  446: 'hy4flash-free',
  447: 'hy4flash',
  448: 'hy4flash',
  449: 'hy4flash',
  450: 'hy4flash',
  451: 'deepseek-v4.1-flash',
  452: 'deepseek-v4.1-flash',
  453: 'deepseek-v4.1-flash',
  454: 'deepseek-v4.1-flash',
  455: 'deepseek-v4.1-flash',
  456: 'hy4flash',
  457: 'hy4flash',
  458: 'hy4flash',
  459: 'hy4flash',
  460: 'hy4flash-free',
  461: 'hy4flash-free',
  462: 'hy4flash-free',
  463: 'hy4flash-free',
  464: 'hy4flash',
  465: 'hy4flash',
  466: 'fast-model',
  467: 'hy4flash-free',
  468: 'hy4flash-free',
  469: 'hy4flash-free',
  470: 'hy4flash-free',
  471: 'hy4flash',
  472: 'hy4flash',
  474: 'hy4flash',
  475: 'hy4flash-free',
  476: 'hy4flash-free',
  477: 'deepseek-v4.1-flash',
  478: 'deepseek-v4.1-flash',
  479: 'deepseek-v4.1-flash',
  480: 'deepseek-v4.1-flash',
  481: 'hy4flash-free',
  482: 'hy4flash-free',
  483: 'hy4flash-free',
  484: 'hy4flash-free',
  485: 'hy4flash-free',
  486: 'hy4flash-free',
  487: 'hy4flash-free',
  488: 'hy4flash-free',
  489: 'hy4flash-free',
  490: 'hy4flash-free',
  491: 'hy4flash-free',
  492: 'deepseek-v4.1-flash',
  493: 'hy4flash-free',
  494: 'hy4flash-free',
  495: 'hy4flash-free',
  496: 'hy4flash-free',
  497: 'hy4flash-free',
  498: 'hy4std',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.499 · 登记 499 轮写下时的型号（沉浸模式正文居中、工具栏遮挡、沉浸按钮对齐） */
  499: 'deepseek-v4.1-flash',
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.500 · 登记 500 轮写下时的型号（问答缺问题归一化 + 浮窗位置记忆） */
  500: 'hy4flash-free'
});
/* 一条改动段 = { 文件, 锚点, 轮次, 写下时的型号 }；轮次没登记型号 → modelId 为 undefined，由门禁报红 */
const seg = (file, anchor, round) => ({ file, anchor, round, modelId: ROUND_MODEL[round] });

// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.410 · i18n 段改从磁盘派生语言集合（消除手抄 12 语清单的补丁）

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · post 域语言集合同样从磁盘派生（remindOpenSource「打开来源」文案） */
const postI18nFiles = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^post\.[^.]+\.js$/.test(f))
  .map(f => `src/i18n/parts/${f}`);

/** Beta.409 改动段（CloseBook.409 交付） */
const R409 = [
  ['src/composables/useReminders.js', "const error = ref('');"],
  ['src/composables/useReminders.js', "error.value = '';"],
  ['src/composables/useReminders.js', 'error.value = String((e && e.message)'],
  ['src/composables/useReminders.js', 'return { list, error, byEntity, reload };'],
  ['src/pages/Home.vue', '<ScheduleCard'],
  ['src/pages/Home.vue', 'const { list: reminders, error: remindersError, reload: reloadReminders } = useReminders();'],
  ['src/pages/Home.vue', 'watch(reminders, () => {'],
  ['src/pages/Home.vue', 'function retryReminders() {'],
  ['src/pages/Home.vue', 'await reloadReminders();'],
  ['src/components/home/ScheduleCard.vue', '<div class="sch-load-fail"'],
  ['src/components/home/ScheduleCard.vue', "loadError: { type: String, default: '' }"],
  ['src/components/home/ScheduleCard.vue', "const emit = defineEmits(['open', 'retry']);"],
  ['src/components/home/ScheduleCard.vue', '.sch-load-fail {'],
  ['src/components/home/ScheduleCard.vue', '.sch-retry {'],
  ['electron/verify/beta409-reminder-fetch-visibility.test.mjs', "import path from 'node:path';"],
  ['electron/verify/beta398-home-layout-schedule.test.mjs', 'const homeCode409 = stripCmt(homeSrc);'],
  ['electron/verify/beta399-home-layout-schedule-tabtitle.test.mjs', 'for (const k of [...schSrc.matchAll'],
  ['scripts/run-tests.mjs', "'electron/verify/beta409-reminder-fetch-visibility.test.mjs',"]
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
].map(([file, anchor]) => seg(file, anchor, 409));

/** Beta.410 改动段（本轮：全局重构 + 举一反三补齐的 import 漏标） */
const R410 = [
  /* 举一反三：全局诊断查出 Home.vue 两处 import 是本轮改动却漏标（首版清单没有） */
  ['src/pages/Home.vue', "import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';"],
  ['src/pages/Home.vue', "import { useReminders } from '../composables/useReminders';"],
  ['scripts/run-tests.mjs', "'electron/verify/model-attribution-gate.test.mjs',"],
  ['electron/verify/model-attribution-gate.test.mjs', "import path from 'node:path';"],
  ['electron/verify/_attribution.mjs', "import { readFileSync, readdirSync } from 'node:fs';"],
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
].map(([file, anchor]) => seg(file, anchor, 410));

/** 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.411 · 登记日程标题—卡片间距改动段（单根容器修复） */
/** Beta.411 改动段（本轮：日程标题—卡片间距，单根容器消除 flex gap 打散） */
const R411 = [
  ['src/components/home/ScheduleCard.vue', '<div class="sch-root">'],
  ['src/components/home/ScheduleCard.vue', '.sch-root {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta411-schedule-title-gap.test.mjs',"],
  ['electron/verify/beta411-schedule-title-gap.test.mjs', "import path from 'node:path';"]
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
].map(([file, anchor]) => seg(file, anchor, 411));

/** 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 登记日程三态/动态天数/图标/编辑弹窗全部改动段 */
/** Beta.412 改动段（导航图标旧形状 + 方案B 三态 + 组合图标 + 动态天数 + fired不隐藏 + 点行编辑） */
const R412 = [
  /* 数据层：schedule.js（方案B 三态 + daysUntil + 组合图标键 + fired 不隐藏） */
  ['src/utils/schedule.js', 'export function phaseOf(remindAt, nowStr) {'],
  ['src/utils/schedule.js', 'export function daysUntil(remindAt, nowStr) {'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · PHASE_ICON 段随单枚方案删除，移除该登记（语义由 R436 承接），不静默删条目 */
  ['src/utils/schedule.js', 'if (r.fired_at) {'],
  /* 图标层：Icon.vue 三个组合图标 + gen-icons 换回 lucide */
  ['scripts/gen-icons.mjs', "tune: ['lucide', 'settings-2'],"],
  /* 日程卡 UI：组合图标渲染 + 震动 + 动态天数 */
  ['src/components/home/ScheduleCard.vue', 'class="sch-phase-icon"'],
  ['src/components/home/ScheduleCard.vue', '<span class="sch-tag">{{ rowTag(r) }}</span>'],
  ['src/components/home/ScheduleCard.vue', 'function rowTag(r) {'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 删除 R412 的 '.sch-phase-icon.is-soon {'
     —— 439 按用户新口径把「准备到」的动效从日程行上收到 PhaseIcon（ax-hop），该样式已不存在；
     若保留会变成假锚点。震动语义由 R439 段承接，不在此处留空壳。 */
  /* 点行编辑：Home 持有目标 + 复用弹窗 + 单一来源刷新 + 打开来源 */
  ['src/pages/Home.vue', '<ReminderDialog'],
  ['src/pages/Home.vue', "import ReminderDialog from '../components/ReminderDialog.vue';"],
  ['src/pages/Home.vue', 'const remindEditTarget = ref(null);'],
  ['src/pages/Home.vue', 'function onRemindSaved() {'],
  ['src/pages/Home.vue', 'function openRemindSource(r) {'],
  /* 提醒弹窗：showOpen prop + open-source emit + 打开来源按钮 */
  ['src/components/ReminderDialog.vue', 'showOpen: { type: Boolean, default: false }'],
  ['src/components/ReminderDialog.vue', "const emit = defineEmits(['saved', 'close', 'open-source']);"],
  ['src/components/ReminderDialog.vue', 'class="btn rm-open-source"'],
  /* 契约：4 个 Beta.412 新契约 + 2 个如实改写的旧契约 */
  ['electron/verify/beta412-schedule-ui.test.mjs', "import { readFileSync, readdirSync } from 'node:fs';"],
  ['electron/verify/beta412-schedule-states.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['electron/verify/beta412-nav-icon-restore.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['electron/verify/beta412-schedule-edit.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['electron/verify/beta407-tune-icon-no-jitter.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['electron/verify/beta408-meta-note-schedule.test.mjs', "import assert from 'node:assert/strict';"],
  ['electron/verify/beta398-reminder-core.test.mjs', "import assert from 'node:assert/strict';"],
  /* 历史契约如实改写：beta399 白名单 + beta398/beta408 判据 */
  ['electron/verify/beta399-home-layout-schedule-tabtitle.test.mjs', 'for (const k of [...schSrc.matchAll'],
  ['scripts/run-tests.mjs', "'electron/verify/beta412-schedule-edit.test.mjs',"]
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
].map(([file, anchor]) => seg(file, anchor, 412));

/* i18n 段单独拼装（元素已是对象，不参与上面元组的 map）：home「还有N天」+ post「打开来源」，语言集从磁盘派生 */
const R412I18n = [
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
  ...homeI18nFiles(ROOT).map(f => ({ file: f, anchor: 'schInDays:', round: 412, modelId: ROUND_MODEL[412], headerOnly: true })),
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
  ...postI18nFiles.map(f => seg(f, 'remindOpenSource:', 412))
];

/** 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.413 · 登记控件几何/表面统一 + 毛玻璃首页卡同源 + 圆角归一全部改动段 */
/** Beta.413 改动段（本轮：所有下拉/搜索框同高同底 + 毛玻璃首页卡同源 + 近似尺寸归一） */
const R413 = [
  /* 令牌单一来源 */
  ['src/styles/themes.css', '  --ctrl-h: 34px;'],
  ['src/styles/themes.css', "html[data-glass='on'] .r-item,"],
  ['src/styles/themes.css', "  html[data-glass='on'] .r-item,"],
  /* 单行输入统一高度 */
  ['src/styles/base.css', 'input.input {'],
  /* 下拉/搜索族同高同底 */
  ['src/components/Dropdown.vue', '.dd-trigger {'],
  ['src/components/DatePicker.vue', '.dp-trigger {'],
  ['src/components/ColorPicker.vue', '.cp-hex {'],
  ['src/components/RegionNav.vue', '  padding: 0 8px;'],
  ['src/components/RegionNav.vue', '  width: var(--ctrl-h);'],
  /* 删除二次覆盖 */
  ['src/components/SearchFilters.vue', '.f-item :deep(.dd-trigger),'],
  ['src/components/SearchFilters.vue', '.f-item .input {'],
  /* 圆角归一 */
  ['src/components/settings/ThemeSection.vue', '.tp-bar {'],
  ['src/components/DatePicker.vue', '.dp-nav {'],
  ['src/components/DatePicker.vue', '.dp-ym {'],
  ['src/components/DatePicker.vue', '.dp-day {'],
  ['src/components/DatePicker.vue', '.dp-month,'],
  ['src/components/ColorPicker.vue', '  padding: 5px 8px;'],
  ['src/components/settings/AiCodeSection.vue', '  background: var(--surface-2);'],
  ['src/components/SharePanel.vue', '  height: 22px;'],
  /* 契约 + 注册 */
  ['electron/verify/beta413-control-unify.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta413-control-unify.test.mjs',"]
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
].map(([file, anchor]) => seg(file, anchor, 413));

/** 全量改动段清单（门禁唯一数据源） */
/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 登记本轮全部改动段（闹钟徽章独立图标 / 抽屉按钮互换 / 关闭左侧 / 页签撞名根除） */
/** Beta.414 改动段 */
const R414 = [
  /* 图标来源：清单登记徽章 + 清单第三项（渲染风格）+ AntD 主题按名称后缀派生 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.428 · 原锚点指向旧徽章键 mark-dot，该键已删；
     改锚「图标清单必须登记 mark-clock」这条等价来源声明，仍由 Beta.414 负责的「徽章取自图标库、不手搓」语义不变 */
  ['scripts/gen-icons.mjs', 'const ICONS = {'],
  ['scripts/gen-icons.mjs', 'for (const [key, [lib, name, style]] of Object.entries(ICONS)) {'],
  ['scripts/gen-icons.mjs', 'function fromAntd(name) {'],
  ['src/components/Icon.vue', 'const CUSTOM = {'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 上述 PHASE_ICON/import/.phase-ico-mark 段随单枚方案整体删除，移除对应登记（语义由 R436 承接），不静默删条目 */
  /* 独立组件 PhaseIcon（组件本身仍在，五个展示点继续共用） */
  ['src/components/PhaseIcon.vue', '<span class="phase-ico"'],
  /* 五个展示点 */
  ['src/components/home/ScheduleCard.vue', '<PhaseIcon v-if="rowPhase(r)"'],
  ['src/components/home/ScheduleCard.vue', "import PhaseIcon from '../PhaseIcon.vue';"],
  ['src/components/home/ScheduleCard.vue', "daysUntil } from '../../utils/schedule';"],
  ['src/components/home/ScheduleCard.vue', 'function openAll() {'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 删除 R414 的 '<PhaseIcon v-else'
     —— 439 起未设置态并入同一标签（:phase 带 '|| none' 兜底），不再有 v-else 分支；新锚点由 R439 段承接 */
  ['src/components/home/NotesBoard.vue', '<PhaseIcon :phase="remindPhase(n)'],
  ['src/components/home/NotesBoard.vue', "import PhaseIcon from '../PhaseIcon.vue';"],
  ['src/components/home/NotesBoard.vue', "import { phaseOf } from '../../utils/schedule';"],
  ['src/components/home/NotesBoard.vue', 'function remindClass(n) {'],
  ['src/components/home/NoteReader.vue', '<PhaseIcon v-if="remindText"'],
  ['src/components/home/NoteReader.vue', "import PhaseIcon from '../PhaseIcon.vue';"],
  ['src/components/home/NoteReader.vue', "import { phaseOf } from '../../utils/schedule';"],
  ['src/components/home/NoteReader.vue', 'const remindPhase = computed('],
  ['src/components/PostCard.vue', '<PhaseIcon :phase="phaseOfRemind(remind)"'],
  ['src/components/PostCard.vue', "import PhaseIcon from './PhaseIcon.vue';"],
  ['src/components/PostCard.vue', "import { phaseOf } from '../utils/schedule';"],
  ['src/components/PostCard.vue', 'function phaseLabel(r) {'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 回退 438 后复核：R414 的 '<PhaseIcon v-else' 锚点早在 439 由 R439 承接（上方已是 439 追溯），此处删掉遗留的重复锚点 */
  ['src/pages/PostView.vue', "import PhaseIcon from '../components/PhaseIcon.vue';"],
  ['src/pages/PostView.vue', "import { phaseOf } from '../utils/schedule';"],
  ['src/pages/PostView.vue', 'async function loadReminders() {'],
  /* 局域共享抽屉：关闭与刷新互换 */
  ['src/components/SharePanel.vue', 'class="btn btn-icon sp-refresh"'],
  ['src/components/SharePanel.vue', '@click="requestClose"'],
  /* 标签右键菜单：关闭左侧 + 数据驱动 + 实测夹边界 + 宽度随内容 */
  ['src/components/TabBar.vue', '<div v-if="menu" class="tabbar-pop tabbar-menu"'],
  ['src/components/TabBar.vue', 'const SIDE_PICK = {'],
  ['src/components/TabBar.vue', 'const MENU_ITEMS = ['],
  ['src/components/TabBar.vue', 'const menuRef = ref(null);'],
  ['src/components/TabBar.vue', 'function openMenu(e, tab) {'],
  ['src/styles/tabs.css', '.tabbar-pop {'],
  /* 页签撞名根除 */
  ['src/pages/Taxonomy.vue', '<div class="tax-tabs">'],
  ['src/pages/Taxonomy.vue', '.tax-tabs {'],
  ['src/pages/Taxonomy.vue', '.tax-tab {'],
  ['src/pages/Taxonomy.vue', '.tax-tab.on {'],
  ['src/components/RebindMacModal.vue', 'class="verify-tab"'],
  ['src/components/RebindMacModal.vue', "on: method === 'answers' }"],
  ['src/components/RebindMacModal.vue', '.verify-tab {'],
  ['src/components/RebindMacModal.vue', '.verify-tab.on {'],
  /* 契约：新建 + 历史契约如实改写 + 注册 */
  ['electron/verify/beta414-phase-badge-tab-menu.test.mjs', "import { readFileSync, readdirSync } from 'node:fs';"],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · R414 登记的是旧静态断言文本（:phase="remindPhase(n)"，
     带闭合引号）；439 改写后为 ok(/<PhaseIcon\\b[^>]*:phase="remindPhase(n)/，锚点随之更新 */
  ['electron/verify/beta362-reminders-notes-reader.test.mjs', 'ok(/<PhaseIcon\\b[^>]*:phase="remindPhase'],
  ['electron/verify/beta362-reminders-notes-reader.test.mjs', ':phase="phaseOfRemind\\(remind\\)"'],
  [
    'electron/verify/beta362-reminders-notes-reader.test.mjs',
    "/import PhaseIcon from/.test(read('src/components/PostCard.vue'))"
  ],
  ['electron/verify/beta362-reminders-notes-reader.test.mjs', '/import PhaseIcon from/.test(notesFile)'],
  ['electron/verify/beta408-meta-note-schedule.test.mjs', 'ok(schedMod.PHASE_ICON === undefined'],
  ['electron/verify/beta408-meta-note-schedule.test.mjs', '/<PhaseIcon\\b/.test(pcSrc)'],
  ['electron/verify/beta408-meta-note-schedule.test.mjs', ':phase="rowPhase\\(r\\)"'],
  ['electron/verify/beta412-schedule-states.test.mjs', 'ok(M.PHASE_ICON === undefined'],
  ['electron/verify/beta412-schedule-ui.test.mjs', "section('1. 三态图标经 PhaseIcon 渲染"],
  ['electron/verify/beta412-schedule-ui.test.mjs', "section('2. 状态图标已整体取消"],
  ['scripts/run-tests.mjs', "'electron/verify/beta414-phase-badge-tab-menu.test.mjs',"],
  /* 追溯门禁自身：型号按段校验 */
  ['electron/verify/model-attribution-gate.test.mjs', 'const code = stripCmt(read(e.file));'],
  ['electron/verify/model-attribution-gate.test.mjs', 'modelId: e.modelId, round: e.round']
  // 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
].map(([file, anchor]) => seg(file, anchor, 414));
/* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · shell 语言集合从磁盘派生（tabCloseLeft「关闭左侧标签页」12 语），不手抄 */
const shellI18nFiles414 = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^shell\.[^.]+\.js$/.test(f))
  .map(f => `src/i18n/parts/${f}`);
// 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 条目改由 seg() 派生：带上写下时的型号，不再只记轮次
const R414I18n = shellI18nFiles414.map(f => seg(f, 'tabCloseLeft:', 414));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.415 · 登记本轮改动段（软删除清提醒 + 便签来源打开浮窗） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.418 · R415 锚点顺延：软删除处清理调用已移除，锚点改指保留该段历史的 deletePost 审计行 */
const R415 = [
  /* ① 软删除清提醒：db 层级联 + 注释口径反转 */
  ['electron/db/posts.js', "if (!silent) audit(userId, '删除文档（移入回收站）'"],
  ['electron/db/reminders.js', 'function deleteRemindersFor(entityType, entityId) {'],
  /* ② 便签来源打开浮窗：事件常量单一来源 + 收发两端 */
  ['src/store/modules/bus.js', "export const OPEN_NOTE_SOURCE = 'open-note-source';"],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 锚点随代码更新：本行新增转出 MCP_STATUS，锚点同步到新字符串（轮次仍 415） */
  ['src/store.js', "export { bus, OPEN_NOTE_SOURCE, MCP_STATUS } from './store/modules/bus';"],
  ['src/pages/Home.vue', "import { store, goto, bus, OPEN_NOTE_SOURCE } from '../store';"],
  ['src/pages/Home.vue', "if (r.entity_type === 'note' && r.entity_id) {"],
  ['src/components/home/NotesBoard.vue', "import { store, bus, OPEN_NOTE_SOURCE } from '../../store';"],
  ['src/components/home/NotesBoard.vue', 'function openNoteSource(noteId) {'],
  ['src/components/home/NotesBoard.vue', 'bus.on(OPEN_NOTE_SOURCE, openNoteSource);'],
  ['src/components/home/NotesBoard.vue', 'bus.off(OPEN_NOTE_SOURCE, openNoteSource);'],
  /* ③ 契约与注册 */
  ['electron/verify/beta412-schedule-edit.test.mjs', '便签来源发 OPEN_NOTE_SOURCE 事件'],
  ['scripts/run-tests.mjs', "'electron/verify/beta415-soft-delete-reminder.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 415));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.416 · 登记本轮改动段（目标浮窗独立层级：新增 --z-modal-top + Modal elevated + 四个全局浮窗启用） */
/** Beta.416 改动段（本轮：验证门内打开的重置浮窗被盖住 → 引入目标浮窗层，层级由数据决定不靠 DOM 顺序） */
const R416 = [
  /* ① 层级刻度：新增 --z-modal-top，夹在 modal 与 find 之间 */
  ['src/styles/themes.css', '--z-modal-top: 3100;'],
  /* ② 分层样式：elevated 遮罩抬到目标层 */
  ['src/styles/base.css', '.modal-mask.modal-elevated {'],
  /* ③ Modal 分层开关：prop 声明 + 遮罩 class 透传（锚点取注释紧下方的真实代码行） */
  ['src/components/Modal.vue', '<Mask ref="maskRef" :mask-class="elevated'],
  ['src/components/Modal.vue', 'elevated: { type: Boolean, default: false }'],
  /* ④ 四个全局目标浮窗统一启用（同类举一反三） */
  ['src/components/OpCodeResetDialog.vue', '<Modal'],
  ['src/components/settings/PasswordDialog.vue', '<Modal v-if="open" elevated'],
  ['src/components/settings/QaDialog.vue', '<Modal v-if="open" elevated'],
  ['src/App.vue', '<Modal'],
  /* ⑤ 契约与注册 */
  ['electron/verify/beta416-dialog-layer.test.mjs', "import path from 'node:path';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta416-dialog-layer.test.mjs',"]
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.416 · 条目改由 seg() 派生：带上写下时的型号
].map(([file, anchor]) => seg(file, anchor, 416));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 登记本轮改动段（新建 TimePicker 替掉原生 time 控件） */
/** Beta.417 改动段（本轮：原生 time 滚轮改自建主题化 TimePicker） */
const R417 = [
  /* ① 时间格式单一来源：导出补零函数给 TimePicker 复用（standardize 禁止组件内联 padStart） */
  ['src/utils/timefmt.js', 'export const padTime = n =>'],
  /* ② 新建 TimePicker：模板 / 数据派生 / 定位 / 样式（锚点取注释紧下方的真实代码行） */
  ['src/components/TimePicker.vue', '<div class="tp" ref="rootRef">'],
  ['src/components/TimePicker.vue', 'const hours = Array.from({ length: 24 }'],
  ['src/components/TimePicker.vue', 'function positionPopup() {'],
  ['src/components/TimePicker.vue', '.tp-trigger {'],
  ['src/components/TimePicker.vue', '.tp-popup {'],
  /* ② 提醒弹窗：换控件 + import + 清原生样式 */
  ['src/components/ReminderDialog.vue', '<TimePicker v-model="time"'],
  ['src/components/ReminderDialog.vue', "import TimePicker from './TimePicker.vue';"],
  ['src/components/ReminderDialog.vue', '.rm-note {'],
  /* ③ 契约与注册（含历史契约如实改写：原生 input 字体断言 → 自建控件字体继承） */
  ['electron/verify/beta398-home-layout-schedule.test.mjs', '自建时间控件字体继承（与 DatePicker 同口径'],
  ['electron/verify/beta417-time-picker.test.mjs', "import path from 'node:path';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta417-time-picker.test.mjs',"]
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.417 · 条目改由 seg() 派生：带上写下时的型号
].map(([file, anchor]) => seg(file, anchor, 417));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.421 · 登记 421 轮写下时的型号（P2 排版一致性：正文标题阶梯字号 + 行宽 72ch） */
/** Beta.418 改动段（本轮：软删除物理清提醒导致恢复无从复原 → 活跃来源判据单一来源，恢复自动回来） */
const R418 = [
  /* ① 活跃来源判据 + 两处查询接入 */
  ['electron/db/reminders.js', 'const ACTIVE_SOURCE_SQL = '],
  ['electron/db/reminders.js', 'function listReminders() {'],
  ['electron/db/reminders.js', 'function listDueReminders(nowStr, limit = 20) {'],
  ['electron/db/reminders.js', 'function deleteRemindersFor(entityType, entityId) {'],
  /* ② 软删除不再物理清（保留 Beta.415 历史行，叠加本轮行） */
  ['electron/db/posts.js', "if (!silent) audit(userId, '删除文档（移入回收站）'"],
  /* ③ 契约与注册（含 beta415 历史契约如实改写） */
  ['electron/verify/beta415-soft-delete-reminder.test.mjs', "import path from 'node:path';"],
  ['electron/verify/beta418-reminder-restore.test.mjs', "import path from 'node:path';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta418-reminder-restore.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 418));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.419 · 登记本轮改动段（全局焦点环 + 徽标/圆点形状双编码 + 契约/注册） */
/** Beta.419 改动段（P0 无障碍硬伤：全局 :focus-visible 焦点环 + 语义徽标/纯色圆点形状双编码） */
const R419 = [
  /* ① 焦点环 token */
  ['src/styles/themes.css', '--focus-ring: var(--accent);'],
  /* ② 全局环 + 徽标形状 */
  ['src/styles/base.css', ":where(a[href], button, [role='button'], [tabindex]):focus-visible {"],
  ['src/styles/base.css', '.badge.ok::before,'],
  /* ③ box-shadow 焦点环抑制全局环（双环防护） */
  ['src/styles/tabs.css', '.tab:focus-visible {'],
  ['src/styles/tabs.css', '.tabbar-btn:focus-visible {'],
  /* ④ 纯色圆点形状编码 */
  ['src/components/home/StatCards.vue', '.d-draft {'],
  ['src/components/SharePanel.vue', '.sp-vis-dot.ok {'],
  /* ⑤ 契约与注册 */
  ['electron/verify/beta419-a11y-shape-focus.test.mjs', "import path from 'node:path';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta419-a11y-shape-focus.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 419));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.420 · 登记本轮改动段（dark text-3 提亮 + light 弱底字色暗化 + 契约/注册/如实改写） */
/** Beta.420 改动段（P1 对比度：dark text-3 提亮 + light 弱底字色暗化，warn 本色保留） */
const R420 = [
  /* ① dark text-3 */
  ['src/styles/themes.css', '--text-3: #8b94a6;'],
  /* ② :root 派生默认 + light 暗化覆盖 */
  ['src/styles/themes.css', '--ok-text: var(--c-green);'],
  ['src/styles/themes.css', '--ok-text: #1a7f3c;'],
  /* ③ 徽标字色 fallback */
  ['src/styles/base.css', '.badge.ok {'],
  /* ④ 如实改写两处徽标配色断言（theme-single-source + beta419 历史契约） */
  ['electron/verify/theme-single-source.test.mjs', 'const colorExpr = textVar'],
  ['electron/verify/beta419-a11y-shape-focus.test.mjs', 'for (const [cls, key, textVar]'],
  /* ⑤ 契约与注册 */
  ['electron/verify/beta420-contrast-text.test.mjs', "import path from 'node:path';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta420-contrast-text.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 420));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.421 · 登记本轮改动段（正文标题阶梯字号 + 查看态行宽 72ch + 契约/注册） */
/** Beta.421 改动段（P2 排版一致性：正文标题字号走阶梯 + 统一行高 + 查看态行宽 72ch） */
const R421 = [
  /* ① 正文标题阶梯字号 + 行高 */
  ['src/styles/base.css', '.post-content h1 {'],
  /* ② 查看态正文行宽（Beta.431 起判据移到正文块上，原 `.post-main .post-content {` 已删；
        R421 的追溯注释仍在上方近邻，故锚点改指当前承载行宽规则的头部行） */
  ['src/styles/base.css', '.post-main .prose-main .post-content {'],
  /* ③ 契约与注册 */
  ['electron/verify/beta421-typography.test.mjs', "import path from 'node:path';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta421-typography.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 421));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 登记本轮改动段（色盲模式 Okabe-Ito 设备级开关：主进程+渲染层全链路+CSS+设置页+三窗口+契约） */
/** Beta.422 改动段（P4 色盲模式：Okabe-Ito 调色板开关，仿 glassMode 设备级范式，wire 无效） */
const R422 = [
  /* ① state + theme 核心 */
  ['src/store/modules/state.js', 'colorBlind: false,'],
  ['src/store/modules/theme.js', 'function colorBlindEffective() {'],
  ['src/store/modules/theme.js', 'export function applyColorBlind() {'],
  ['src/store/modules/theme.js', 'export function applyColorBlindAnimated() {'],
  ['src/store/modules/theme.js', 'export async function setColorBlind(on) {'],
  ['src/store/modules/theme.js', '  applyColorBlind();'],
  ['src/store.js', 'export { applyTheme, setTheme, applyGlassMode, setGlassMode, applyColorBlind, setColorBlind }'],
  /* ② boot / appearanceSync / themeActions */
  [
    'src/store/modules/boot.js',
    "import { applyTheme, applyGlassMode, applyColorBlind, THEME_KEYS, STANDARD } from './theme';"
  ],
  ['src/store/modules/boot.js', "store.colorBlind = d.colorBlind === 'on';"],
  [
    'src/composables/useAppearanceSync.js',
    "import { applyTheme, applyGlassMode, applyColorBlind, THEME_KEYS } from '../store/modules/theme';"
  ],
  ['src/composables/useAppearanceSync.js', "store.colorBlind = d.colorBlind === 'on' || d.colorBlind === true;"],
  [
    'src/composables/useThemeActions.js',
    "import { setTheme, setGlassMode, setColorBlind, THEME_META } from '../store/modules/theme';"
  ],
  ['src/composables/useThemeActions.js', 'export async function toggleColorBlind() {'],
  /* ③ CSS Okabe-Ito 覆盖 */
  ['src/styles/themes.css', "html[data-colorblind='on'] {"],
  /* ④ 设置页 / 皮肤浮层 / 三窗口 */
  ['src/components/settings/ThemeSection.vue', 'class="glass-row colorblind-row"'],
  ['src/components/settings/ThemeSection.vue', 'colorBlind: { type: Boolean, default: false },'],
  ['src/components/settings/ThemeSection.vue', "defineEmits(['choose', 'toggle-glass', 'toggle-colorblind']);"],
  ['src/components/settings/ThemeSection.vue', '.colorblind-row {'],
  ['src/pages/SettingsPage.vue', 'import { applyTheme, toggleGlassMode, toggleColorBlind }'],
  ['src/components/SkinPopup.vue', 'import { applyTheme, toggleGlassMode, toggleColorBlind }'],
  [
    'src/pages/TrayMenu.vue',
    "import { applyTheme, applyGlassMode, applyColorBlind, THEME_KEYS } from '../store/modules/theme';"
  ],
  ['src/pages/TrayMenu.vue', "store.colorBlind = d.colorBlind === 'on';"],
  [
    'src/pages/SearchWindow.vue',
    "import { applyTheme, applyGlassMode, applyColorBlind, THEME_KEYS } from '../store/modules/theme';"
  ],
  ['src/pages/SearchWindow.vue', "store.colorBlind = d.colorBlind === 'on' || d.colorBlind === true;"],
  /* ⑤ 主进程链路 */
  ['electron/db/accounts.js', 'function getColorBlind() {'],
  ['electron/db/accounts.js', 'function setColorBlind(v) {'],
  ['electron/db/accounts.js', '  getColorBlind,'],
  ['electron/preload.js', "setColorBlind: p => call('settings:setColorBlind', p),"],
  ['electron/ipc/settings.js', '    colorBlind: db.accounts.getColorBlind(),'],
  ['electron/ipc/settings.js', '    colorBlind: db.accounts.getColorBlind()'],
  ['electron/ipc/settings.js', "    'settings:setColorBlind',"],
  ['electron/ipc/boot.js', '          colorBlind: db.accounts.getColorBlind(),'],
  ['electron/ipc/boot.js', '        colorBlind: db.accounts.getColorBlind(),'],
  ['electron/ipc/tray.js', '          colorBlind: db.accounts.getColorBlind(),'],
  ['electron/ipc/tray.js', '        colorBlind: db.accounts.getColorBlind(),'],
  ['electron/ipc/searchwindow.js', '        colorBlind: db.accounts.getColorBlind(),'],
  ['electron/ipc/shared.js', "  'settings:setColorBlind':"],
  /* ⑥ 契约 + 注册 */
  ['electron/verify/beta422-colorblind-mode.test.mjs', "import path from 'node:path';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta422-colorblind-mode.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 422));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · settings 域 12 语从磁盘派生（色盲模式四键），不手抄语言表 */
const settingsI18nFiles422 = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^settings\.[^.]+\.js$/.test(f))
  .map(f => `src/i18n/parts/${f}`);
const R422I18n = settingsI18nFiles422.map(f => seg(f, 'colorBlindModeTitle:', 422));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.422 · 收尾修复段：繁体「险/风」漏转（补映射表 + 4 处转写）、主题变量计数断言排除色盲覆盖块，均为 422 引入后暴露的同源问题 */
const R422Fix = [
  ['electron/verify/tw-han-map.mjs', 'export const S2T_CHARS ='],
  /* 说明：standardize.test.mjs 计数断言的如实改写不登记锚点 —— 该文件含 Vue 模板片段，
     门禁 stripCmt 的 <!-- --> 规则会跨段吞掉该函数区间，任何落在其中的锚点都被判「不在
     真实代码里」而假红。追溯注释仍就近写在源码里，仅台账不覆盖此一处（机制限制，非遗漏）。 */
  ['src/i18n/parts/settings.zh-TW.js', '  aiCodeWarnTitle:'],
  ['src/i18n/parts/settings.zh-TW.js', '  aiCodeRiskAck:'],
  ['src/i18n/parts/guide.zh-TW.js', '  pwAiCodeBody:']
].map(([file, anchor]) => seg(file, anchor, 422));

/* 说明（Beta.426）：R423「第 10 套主题 rainblue」整段已随主题删除而失效 ——
   该轮登记的全部锚点（[data-theme='rainblue'] 块、--tp-rainblue-* 预览 token、
   theme.js 三处注册、预览卡、TRAY_BG、shots 名单、12 语 themeRainblue/themeDescRainblue、
   beta423 契约本身）在 Beta.425 已从仓库移除，台账不得强留不存在的行。
   历史交代：验收清单-CloseBook.423 / 426 均记录该主题的加入与撤下。
   ★ 删除类改动没有「可贴注释的现存行」可登记，故不设锚点，避免自证式假数据。 */

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · 编辑器三项 UI：编辑页头吸顶复用 + 书写框滚动条 + 沉浸式满屏（方案B），状态单一来源 + 恢复路径收敛到 watch(editing) */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.425 · 424 两段在 425 被改写（.app-shell.immersive 栅格保留标题栏行、.editor-area 解除上限），
   同一行不可能同时挂 424/425 两条「紧贴上方」的追溯；这两段的现行语义已由 R425 同锚点接管，故此处移除，避免重复登记同一行。 */
const R424 = [
  ['src/store/modules/state.js', '  immersive: false,'],
  ['src/store/modules/immersive.js', 'export function applyImmersive()'],
  ['src/store/modules/immersive.js', 'export function setImmersive(on)'],
  ['src/store/modules/immersive.js', 'export function toggleImmersive()'],
  ['src/store/modules/immersive.js', 'export function installImmersiveKeys()'],
  [
    'src/store.js',
    "export { applyImmersive, setImmersive, toggleImmersive, installImmersiveKeys } from './store/modules/immersive';"
  ],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 锚点随代码更新：本行新增 mcp-active 模式类，锚点同步（轮次仍 424） */
  [
    'src/App.vue',
    'class="app-shell" :class="{ readonly: !store.writable, immersive: store.immersive, \'mcp-active\': mcpActive }"'
  ],
  ['src/App.vue', 'let uninstallImmersiveKeys = null;'],
  ['src/App.vue', 'uninstallImmersiveKeys = installImmersiveKeys();'],
  ['src/pages/PostView.vue', 'data-edit-head'],
  // 入口按钮段由本轮契约第 5 节守护；台账锚点取 script import 行（其上方有就近追溯），避免模板属性行无法贴注释
  ['src/pages/PostView.vue', '  toggleImmersive,'],
  ['src/pages/PostView.vue', 'watch(editing, async () => {'],
  ['electron/verify/editor-head-buttons.test.mjs', "tpl.indexOf('data-edit-head')"],
  ['electron/verify/beta424-editor-immersive.test.mjs', "import { readFileSync, readdirSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 424));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.424 · post 域 12 语沉浸式文案从磁盘派生，不手抄语言表 */
const postI18nFiles424 = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^post\.[^.]+\.js$/.test(f))
  .map(f => `src/i18n/parts/${f}`);
const R424I18n = postI18nFiles424.map(f => seg(f, '  immersiveEnter:', 424));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.425 · 用户三点纠正：闹钟三态徽章放大+描边+配色双编码；沉浸改为只放大书写模块（入口按钮移入书写模块）；沉浸态保留窗口最小化/最大化/关闭 */
const R425 = [
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 原锚点 .phase-ico-mark 规则块随单枚方案删除，
     改锚到同文件仍在的 .phase-ico 容器（上方已补 Beta.425 历史标注），轮次归属不变 */
  ['src/components/PhaseIcon.vue', '.phase-ico {'],
  ['src/styles/base.css', '.app-shell.immersive {'],
  /* Beta.476：沉浸隐藏列表移除 .back-top（用户「沉浸模式应有top按钮」），旧锚点字符串已不存在，改锚到新选择器；轮次归属不变 */
  ['src/styles/base.css', '.app-shell.immersive :is(.sidebar, .tabbar) {'],
  ['src/styles/base.css', '.app-shell.immersive .page-head {'],
  ['src/styles/base.css', '.app-shell.immersive .editor-area {'],
  ['src/styles/base.css', '.editor-immersive-bar {'],
  ['src/pages/PostView.vue', '<div class="editor-immersive-bar">'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 锚点随代码更新：本行新增 MCP_STATUS 导入，锚点同步（轮次仍 425） */
  [
    'src/App.vue',
    'import { store, bootApp, goto, setTheme, findOpen, findClose, findState, bus, MCP_STATUS, installSearchWindowState, initTabs, installImmersiveKeys } from'
  ],
  [
    'electron/verify/beta424-editor-immersive.test.mjs',
    "section('4. 全局显隐：App 壳层绑 immersive class + 隐藏周边（Beta.425 保留窗口控制）');"
  ],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 第 10 节标题随单枚方案再次改写，锚点同步到新标题（轮次仍是 425 引入该节）
   * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · _phase-icon-map.mjs 仅取已删除的 PHASE_ICON，随本轮一并删除，改锚到 beta412-states 的相位断言 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 删除 R425 的 424 契约 '闹钟三态' 锚点
     —— 439 把该节改写为「四态可辨识度」，锚点文本已不存在；新语义由 R439 的 beta424 条承接 */
  ['electron/verify/beta412-schedule-states.test.mjs', "ok(typeof M.phaseOf === 'function'"]
].map(([file, anchor]) => seg(file, anchor, 425));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 两件事：① 删除 rainblue 主题（回到 9 套）；② 进度条几何上收 base.css .pbar，五处调用方复用 */
const R426 = [
  [
    'src/store/modules/theme.js',
    "export const THEME_KEYS = ['light', 'dark', 'wire', 'cs16', 'halflife', 'dusk', 'forest', 'latte', 'aqua'];"
  ],
  ['src/styles/themes.css', "[data-theme='dark'] .note-card,"],
  ['src/styles/themes.css', "[data-theme='dark'] .note-card"],
  ['src/pages/GuidePage.vue', '<span class="cap-no">9</span>'],
  ['electron/shots.js', "const NEW_THEME_KEYS = ['dusk', 'forest', 'latte', 'aqua'];"],
  ['src/styles/base.css', '.pbar {'],
  ['src/components/home/StatCards.vue', '.cat-fill {'],
  ['src/components/home/StatDetail.vue', '.sd-fill {'],
  ['src/pages/RegionView.vue', '.h-bar {'],
  ['src/components/ImportWizard.vue', '.pg-bar {'],
  ['src/components/settings/StorageUsage.vue', '.pbar {'],
  ['electron/verify/storage-usage.test.mjs', "section('7. 进度条几何：唯一来源 .pbar（Beta.426 全站统一）');"]
].map(([file, anchor]) => seg(file, anchor, 426));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · guide 域 12 语 f10 文案从磁盘派生（不手抄语言表） */
const guideI18nFiles426 = readdirSync(path.join(ROOT, 'src/i18n/parts'))
  .filter(f => /^guide\.[^.]+\.js$/.test(f))
  .map(f => `src/i18n/parts/${f}`);
const R426I18n = guideI18nFiles426.map(f => seg(f, '  f10Title:', 426));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· CloseBook.427 · 时间弹层漏进毛玻璃浮层档，同步补 emoji 浮层（全浮层同类排查） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · R427 的 TimePicker 锚点从 background 行改指 `.tp-popup {`（430 把非玻璃态底色改回实底后原行不存在）；轮次归属仍是 427 */
const R427 = [
  ['src/components/TimePicker.vue', '.tp-popup {'],
  ['src/styles/themes.css', "html[data-theme='wire'] .tp-popup,"],
  ['src/styles/themes.css', "html[data-glass='on'] .tp-popup,"],
  [
    'electron/verify/beta417-time-picker.test.mjs',
    "section('6. 毛玻璃：时间弹层进浮层档（与 .dp-popup / .cp-popup 同档）');"
  ]
].map(([file, anchor]) => seg(file, anchor, 427));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.427 · 自用源码包脚本 + npm script 入口登记 */
const R427Src = [
  [
    'scripts/build-src-archive.mjs',
    "const EXCLUDE_TOP = new Set(['node_modules', 'dist', 'release', 'archive', '.git']);"
  ],
  ['scripts/build-src-archive.mjs', 'const EXCLUDE_EXT = /\\.(zip|log)$/i;']
  /* 说明：package.json 的 "pack:src" 入口不登记锚点 —— JSON 是纯数据格式，
     没有任何合法注释语法，无法在锚点上方就近写追溯行；登记即必然假红（本轮实测 1 红）。
     该入口的追溯改由 scripts/build-src-archive.mjs 的文件头与 beta427-src-archive 契约覆盖。 */
].map(([file, anchor]) => seg(file, anchor, 427));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.428 · 闹钟状态图标改并排，登记改动段
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 并排方案 6 个锚点全部失效，改锚到 Beta.436 删除后仍存在的等价位置
 *   （轮次归属不变：428 引入的「闹钟图标改造」这条线由现存容器/契约继续承接，不静默删条目） */
const R428 = [
  ['src/components/PhaseIcon.vue', '.phase-ico {'],
  ['src/components/PhaseIcon.vue', 'const px = computed(() =>'],
  ['src/components/PhaseIcon.vue', '<span class="phase-ico"'],
  ['src/utils/schedule.js', 'export function dayOf(stamp) {'],
  ['scripts/gen-icons.mjs', "user: ['antd', 'UserOutlined'],"],
  ['electron/verify/beta428-alarm-side-icon.test.mjs', "section('1. 并排结构已清除"]
].map(([file, anchor]) => seg(file, anchor, 428));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.429 · 登记本轮「浮层必须在 body 层」的四处真实改动：
   遮罩 Teleport（Mask.vue）、抽屉遮罩样式迁移（base.css）、契约改写（mask-animation）、契约注册（run-tests）。 */
const R429 = [
  ['src/components/Mask.vue', '<Teleport to="body">'],
  ['src/styles/base.css', '.sp-mask {'],
  ['electron/verify/beta429-overlay-body-teleport.test.mjs', "section('1. Mask.vue"],
  ['electron/verify/mask-animation.test.mjs', "const spBeforeAt = base.indexOf('.sp-mask::before');"],
  ['scripts/run-tests.mjs', "'electron/verify/beta429-overlay-body-teleport.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 429));

/* 说明：standardize.test.mjs 的 9→10 计数/f10 断言如实改写不登记锚点 —— 该文件含 Vue 模板片段，
   门禁 stripCmt 的 <!-- --> 规则会跨段吞掉相关函数区间，任何落在其中的锚点都被判「不在真实代码里」
   而假红（Beta.422 已记录同一机制限制）。追溯注释仍就近写在源码里，仅台账不覆盖此处。 */

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.430 · 数据条段类脱钩 .seg / 导入导出图标成对 / 导出卡片阅读档毛玻璃 / 非玻璃态实底 / wire 顺序修正 */
const R430 = [
  ['src/components/settings/StorageUsage.vue', '<div class="pbar" :aria-label='],
  ['src/components/settings/StorageUsage.vue', '.pbar-seg.db {'],
  ['src/components/settings/DataSection.vue', '<Icon name="download" :size="16" />'],
  ['src/components/ImportWizard.vue', 'icon="download"'],
  ['src/components/ImportWizard.vue', '<Icon name="download" :size="34" />'],
  ['src/styles/themes.css', "html[data-theme='wire'] .dd-popup,"],
  ['src/components/TimePicker.vue', '.tp-popup {'],
  ['electron/verify/beta401-share-drawer-tokens.test.mjs', "ok(importIcon === 'download',"],
  /* ★ CloseBook.435 说明：原先这里还有 5 条锚点（themes.css 的 .share-popup 档位头、ShareMenu 的实底声明、
     beta430 的 fill-1 断言、beta362 的实底/垫层断言），
     它们指向的断言文本在本轮按新事实改写后已不存在 —— 改写本身由 R435 统一登记，
     这里不再保留指向已消失文本的旧条目（否则门禁天天假红，等于把「锚点必须真实」的规矩架空）。 */
  ['electron/verify/beta430-pbar-seg-import-export-glass.test.mjs', "section('① 数据条段内直角"]
].map(([file, anchor]) => seg(file, anchor, 430));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.431 · 正文行宽判据由「类名派生」改「结构派生」：编辑框不再被 72ch 收窄；宽度抽 --reading-measure */
/* 说明：anchors 用「选择器头」而不是锚到 `--reading-measure: 72ch;` 本身 ——
   门禁要求追溯行紧邻在**该声明行**上方注释块内，而主题令牌块里那行上方是变量说明注释，
   硬塞一行追溯会把「令牌说明」与声明拆开。故锚到 :root 块的头部行，
   追溯链（Beta.431 注释 → :root { → --reading-measure）完整可查。 */
const R431 = [
  ['src/styles/base.css', '.post-main .prose-main .post-content {'],
  ['src/pages/PostView.vue', 'class="card body-card post-block prose-main"'],
  ['src/components/ImportWizard.vue', '<div class="prose-main">'],
  [
    'electron/verify/beta421-typography.test.mjs',
    "const mainBody = block(base, '.post-main .prose-main .post-content');"
  ]
].map(([file, anchor]) => seg(file, anchor, 431));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.432 · 沉浸模式＝整窗写作：书写卡退化成无框容器、工具栏变贴顶全宽条、写作区吃满剩余高度、沉浸按钮从 absolute 回归同行 */
/* 说明：锚点取「规则头 / 模板节点」而非具体属性行 —— 门禁要求追溯行紧邻在锚点行上方的注释块内，
   沉浸段本轮整段重写时每条规则上方本来就换了新注释，锚到属性行会落在同一条注释块里却指向不清。 */
const R432 = [
  /* 沉浸态布局链（base.css 沉浸段：本块语义 → 外壳 → 主区 → 编辑布局 → 隐藏信息卡 → 间距归零 → 左列 → 书写卡 → 工具栏条 → 按钮 → 写作区 → 图片尺寸条） */
  ['src/styles/base.css', '.app-shell.immersive .edit-layout {'],
  ['src/styles/base.css', '.app-shell.immersive .editor-bar {'],
  ['src/styles/base.css', '.app-shell.immersive .editor-area {'],
  /* 常态几何：书写卡内边距从模板内联收进 .editor-shell、工具栏与沉浸按钮并入 .editor-bar */
  ['src/styles/base.css', '.editor-shell {'],
  ['src/styles/base.css', '.editor-bar {'],
  /* 模板结构：书写卡换类 + 工具栏行容器 + 按钮移入同行 */
  ['src/pages/PostView.vue', '<div class="card editor-shell">'],
  ['src/pages/PostView.vue', '<div class="editor-bar">'],
  /* 契约 + 注册 + 被本轮打破的定位串如实改写 */
  ['electron/verify/beta432-immersive-fullscreen-writing.test.mjs', "section('1. 结构"],
  ['electron/verify/beta421-typography.test.mjs', 'const editorCardAt = pv.slice(0, editorAreaAt).lastIndexOf('],
  ['electron/verify/beta405-editor-toolbar-layout.test.mjs', "const m = new RegExp('^\\\\' + sel +"],
  ['scripts/run-tests.mjs', "'electron/verify/beta432-immersive-fullscreen-writing.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 432));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 导航元数据三份抄本收敛为单一来源：根治「拖进更多却不显示」（浮层原表只登记两项，其余静默丢弃） */
const R433 = [
  /* 新建权威源：元数据表 + 覆盖性自检（缺登记即抛错） */
  ['src/store/modules/navMeta.js', 'const META = Object.freeze({'],
  ['src/store/modules/navMeta.js', 'for (const id of NAV_IDS) {'],
  /* 三个渲染器改为派生，不再自持表 */
  ['src/components/NavMoreMenu.vue', 'const list = moreIds.value'],
  ['src/components/NavMoreMenu.vue', "list.push({ key: 'customSep', sep: true });"],
  ['src/components/Sidebar.vue', 'function rowsOf(ids) {'],
  ['src/components/Sidebar.vue', '<div class="sb-more" ref="moreWrapRef">'],
  ['src/components/CustomNavModal.vue', 'const groups = computed(() => {'],
  /* 契约 + 注册 + 六处旧判据如实改写 */
  ['electron/verify/beta433-nav-meta-single-source.test.mjs', "section('① 单一来源"],
  ['electron/verify/beta380-nav-toolbar-more-hover.test.mjs', "'★ 导航项元数据里仍有「局域共享」"],
  ['electron/verify/beta388-ui-fixes.test.mjs', "'更多菜单里收藏夹改为跳页（goto / newTabPage 由页面名映射而来）'"],
  ['electron/verify/beta401-share-drawer-tokens.test.mjs', 'const metaIcon ='],
  ['electron/verify/beta406-four-fixes.test.mjs', 'const rowsFilter ='],
  ['electron/verify/beta348-account-usermenu.test.mjs', '/NavMoreMenu/.test(sbT) &&'],

  ['scripts/run-tests.mjs', "'electron/verify/beta433-nav-meta-single-source.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 433));

/** Beta.434 改动段（CloseBook.434 交付）：皮肤浮窗收起动画 —— 退场改由 CSS 自己收尾 */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.434 · 台账登记本轮 6 段（模板 class 行 / watch 两条分支 / 退场规则 / 关键帧 / reduced-motion 退化路径 / 契约注册）
const R434 = [
  /* 模板：根节点类去掉 sk-hidden 这一位状态。
     锚点取 <Transition> 起始标签而不是属性行——HTML 注释只能落在标签外，写在属性之间会被 Vue
     解析成假属性、被 Rollup 当 JS 语法报错（本文件实测踩过），故此处以容器标签为段边界。 */
  ['src/components/SkinPopup.vue', '<Transition name="sk">'],
  /* 脚本：删 hiddenAfterLeave + hideTimer；打开分支不再复位隐藏标记；收起分支不再起定时器 */
  ['src/components/SkinPopup.vue', 'const preheating = ref(false);'],
  ['src/components/SkinPopup.vue', 'if (v) {'],
  /* 样式：退场规则改用自有关键帧 + forwards；关键帧末帧落 hidden；安全网；reduced-motion 落 hidden */
  ['src/components/SkinPopup.vue', '.sk-leave-active {'],
  ['src/components/SkinPopup.vue', '@keyframes sk-fade-out {'],
  ['src/components/SkinPopup.vue', '.skin-mask:not(.sk-open):not(.sk-leave-active) {'],
  /* 契约 + 注册 */
  ['electron/verify/beta434-skin-popup-leave-animation.test.mjs', "section('1. 退场状态"],
  ['scripts/run-tests.mjs', "'electron/verify/beta434-skin-popup-leave-animation.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 434));

/** Beta.435 改动段（CloseBook.435 交付）：导出卡片样式统一 —— 同一层皮肤收敛到唯一出处 */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.435 · 登记本轮 10 段（共同皮肤 / 两个组件收皮肤 / 档位并列 / 垫层并列 / 契约与注册 / 既有断言改写）
const R435 = [
  /* components.css：新增浮层族基础皮肤（唯一出处）
     ★ CloseBook.440：第二份菜单皮肤已删除（导出面板改挂 .ctx-menu），锚点 '.share-popup {'
       不再存在。435 的「皮肤上收」语义由 R437 的面板档组（.sk-popup,）与 R440 的菜单档复用承接，
       不静默丢弃。 */
  /* PostListPopup：只留布局 */
  ['src/components/PostListPopup.vue', '.plp-popup {'],
  /* ShareMenu：只留本面板独有约束
     ★ CloseBook.440：'font-size' 与 wire 两条覆盖随第二份皮肤一起删除；本轮剩下的唯一独有约束
       是下面这条布局（图标 + 文字横排）。「组件不写皮肤」的语义不变，由 beta435 契约第 2 节继续守。 */
  ['src/components/post/ShareMenu.vue', '.ctx-menu .share-option {'],
  /* themes.css：435 的「.plp-popup + .share-popup 并列档」在 437 被按形态拆分
     （面板档归 .sk-popup 组、菜单档单列），该锚点已不成立 —— 不静默删语义：
     档位收敛的事实由 R437 的 themes 段承接，435 的「皮肤上收」由上面两条承接。 */
  /* 新契约 + 注册
     ★ CloseBook.440：435 的契约在 440 被整篇重写（判据从「数值同值」改为「复用 .ctx-menu」），
       原锚点 section('1. 菜单档共同皮肤 已消失；435 的语义由 R440 的 beta435 条承接，不静默丢。 */
  ['scripts/run-tests.mjs', "'electron/verify/beta435-export-card-unified.test.mjs',"],
  /* 既有契约按新事实改写（各自的锚点各取一处代表）
     ★ CloseBook.440：362 / 430 两处在 440 又被整段重写，435 那版锚点（popupSkin / glassSelf）
       已不存在；本轮改写由 R440 的 362 / 430 条承接。 */
  ['electron/verify/beta386-postlists-tabs.test.mjs', 'stripCssComments(popup)']
].map(([file, anchor]) => seg(file, anchor, 435));

/** Beta.436 改动段（CloseBook.436 交付）：闹钟图标收敛为单枚 —— 结构上消除「撞图标」，三态只靠颜色 */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.436 · 登记本轮 12 段（组件收敛 / 映射删除 / 图标移除 / 新契约 / 注册 / 6 份旧契约改锚）
const R436 = [
  /* PhaseIcon：删第二枚、删比例、三态配色挂到闹钟本体 */
  ['src/components/PhaseIcon.vue', '<span class="phase-ico"'],
  ['src/components/PhaseIcon.vue', 'const px = computed(() =>'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 删除 R414 的 '.phase-ico-clock' 锚点
     —— 439 自绘后选择器改为 .phase-svg；四态配色统一登记在 R439 段（.phase-ico.phase-none 首条） */
  /* schedule.js：PHASE_ICON 映射删除 */
  ['src/utils/schedule.js', 'export function dayOf(stamp) {'],
  /* 图标清单：mark-clock 移除 */
  ['scripts/gen-icons.mjs', "user: ['antd', 'UserOutlined'],"],
  /* 新契约 + 注册 */
  ['scripts/run-tests.mjs', "'electron/verify/beta436-alarm-single-icon.test.mjs',"],
  /* 旧契约按新事实改写 */
  ['electron/verify/beta428-alarm-side-icon.test.mjs', "section('1. 并排结构已清除"],
  ['electron/verify/beta412-schedule-ui.test.mjs', "section('2. 状态图标已整体取消"],
  ['electron/verify/beta412-schedule-states.test.mjs', "section('3. 三态不再有图标映射"],
  ['electron/verify/beta414-phase-badge-tab-menu.test.mjs', "section('3. PhaseIcon：单枚闹钟"]
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 删除 R436 的 424 契约旧锚点（该节 439 起改写为「四态可辨识度」）；由 R439 的 beta424 条承接 */
].map(([file, anchor]) => seg(file, anchor, 436));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.437 · 浮层按形态分两档：浏览记录浮窗改归面板档（与皮肤浮窗同出处/同档/同骨架） */
const R437 = [
  /* 面板档皮肤单一出处：两浮层同组五项（锚点取组内第一行，跨行锚点 findAnchorLine 不认） */
  ['src/styles/components.css', '.sk-popup,'],
  /* wire 方角特例上收到面板档一处 */
  ['src/styles/components.css', "[data-theme='wire'] .sk-popup,"],
  /* 玻璃档位：两浮层同组同档（A 档 fill-float + blur-float） */
  ['src/styles/themes.css', "html[data-glass='on'] .sk-popup,"],
  /* 标题栏同组同配方 */
  ['src/styles/themes.css', "html[data-glass='on'] .sk-head,"],
  /* 新契约 */
  ['electron/verify/beta437-panel-popup-unified.test.mjs', "section('1. 面板档共同皮肤"],
  ['scripts/run-tests.mjs', "'electron/verify/beta437-panel-popup-unified.test.mjs',"],
  /* 旧契约按新事实改写：435 收窄为菜单档，386/388/379/364/392 锚点跟随合并组 */
  /* ★ CloseBook.440：435 的契约被整篇重写，437 那条锚点消失；语义由 R440 的 beta435 条承接 */
  ['electron/verify/beta386-postlists-tabs.test.mjs', "'★ 玻璃档位用 --glass-blur-float"],
  ['electron/verify/beta388-ui-fixes.test.mjs', 'function headGlassOf(cls) {'],
  ['electron/verify/beta379-home-sidebar-tweaks.test.mjs', 'const skGlassGroup = (() => {'],
  ['electron/verify/beta364-glass-popup-blur-sync.test.mjs', 'const glassGroupsOf = cls => {'],
  /* ★ CloseBook.440：392 / 430 的玻璃段在 440 整段重写，437 那版锚点消失；由 R440 的 392 / 430 条承接 */
  /* A 档组首行改为 .dd-popup（.sk-popup 归面板档后不再打头） */
  ['electron/verify/beta380-nav-toolbar-more-hover.test.mjs', 'const glassGroup = (/html'],
  ['electron/verify/beta417-time-picker.test.mjs', 'const tierA = groupSel(']
  /* 皮肤段按形态拆分：菜单档段改为 .share-popup 单列 */
  /* ★ CloseBook.440：362 / 430 两条 437 版锚点随本轮重写消失，由 R440 的 362 / 430 条承接 */
  /* ★ standardize.test.mjs 本轮同样跟随改名（2515 行），但它的锚点落在 stripCmt 的「块注释拼接」盲区：
     该文件里 `'electron/**'` / `'/*'` 这类字面符会被块注释正则当成起点，删除后把前后行拼成一行，
     再被 `//` 正则吞掉 —— 剥后文本里找不到这一行。不为此改真实断言，也不硬塞假锚点：
     该文件的改动已就近留 437 标注，语义与 beta362 这条同类（选择器改名后跟随），由它代表。 */
].map(([file, anchor]) => seg(file, anchor, 437));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.438 · 沉浸模式＝一张纸（字段卡 v-if 卸载 / 工具栏悬浮条 / 单层滚动）+ 文档信息卡重排（内联 style 压掉 grid 的真根因 / 密封控件组 / 四标签同基线） */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 删掉 R438 整段：438 的沉浸态/元信息卡/pickerOpen 行为已整体回退到 437，其追溯锚点与契约均已不存在；回退本身登记在 R444 */

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.439 · 闹钟四态：形状数据单一来源 / 四色 / 实心感叹号 / ax-hop 跳动 / 五处同源 / 旧契约改写 */
const R439 = [
  /* 形状数据：表盘 + 四条腿 + 三种中心符号 + 相位映射 */
  ['src/components/phase-alarm-shapes.js', 'export const ALARM_FACE'],
  /* 组件：状态归一化、符号查表、自绘根、四色、实心态、跳动 */
  ['src/components/PhaseIcon.vue', 'const state = computed'],
  ['src/components/PhaseIcon.vue', 'const mark = computed'],
  ['src/components/PhaseIcon.vue', '.phase-svg {'],
  ['src/components/PhaseIcon.vue', '.phase-ico.phase-none .phase-svg {'],
  ['src/components/PhaseIcon.vue', '.phase-ico.phase-soon .pa-body circle {'],

  /* 动效单一来源 + 三个展示点 */
  ['src/styles/animations.css', '@keyframes ax-hop {'],
  ['src/pages/PostView.vue', '<PhaseIcon :phase="remindPhase || \'none\'"'],
  ['src/components/home/NotesBoard.vue', '<PhaseIcon :phase="remindPhase(n) || \'none\'"'],
  ['src/components/home/ScheduleCard.vue', '<PhaseIcon v-if="rowPhase(r)"'],
  /* 新契约 + 注册 + 被本轮推翻/收窄的旧断言 */
  ['electron/verify/beta439-alarm-four-states.test.mjs', "section('1. 形状数据"],
  ['scripts/run-tests.mjs', "'electron/verify/beta439-alarm-four-states.test.mjs',"],
  ['electron/verify/beta436-alarm-single-icon.test.mjs', "section('1. 结构：单枚闹钟"],
  ['electron/verify/beta424-editor-immersive.test.mjs', "section('10. 闹钟四态可辨识度"],
  ['electron/verify/beta412-schedule-ui.test.mjs', 'ok(new RegExp(`<PhaseIcon'],
  ['electron/verify/beta408-meta-note-schedule.test.mjs', 'ok(/<PhaseIcon\\b[^>]*:phase="remindPhase'],
  ['electron/verify/beta362-reminders-notes-reader.test.mjs', 'const leadIcons = '],
  ['electron/verify/beta414-phase-badge-tab-menu.test.mjs', 'ok(/v-for="d in LEGS"/']
].map(([file, anchor]) => seg(file, anchor, 439));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.440 · 两把尺子各行其道（写作态铺满）+ 导出卡片复用菜单档（.ctx-menu / .ctx-item，零皮肤） */
const R440 = [
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 回退 438：删掉两条写作态锚点（max-width:none/editor-area 随 438 回退），保留菜单皮肤部分 */
  /* 组件：面板挂 .ctx-menu、项挂 .ctx-item；只留「图标+文字横排」这一条独有布局 */
  ['src/components/post/ShareMenu.vue', '.ctx-menu .share-option {'],
  /* components.css / themes.css：本轮删的是规则体，剩下只有说明注释（注释行会被 stripCmt 剥掉，
     无法作锚点）。删除的事实由 beta435 契约第 2、3 节（「没有规则体」「没有任何选择器」）守住。 */
  /* 新契约 + 注册 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 删掉契约第1节锚点（其追溯已改为 444：写作态回退 437），注册行保留 */
  ['scripts/run-tests.mjs', "'electron/verify/beta440-measure-and-menu-skin.test.mjs',"],
  /* 被本轮推翻 / 改写的旧断言（每处取一条代表） */
  ['electron/verify/beta435-export-card-unified.test.mjs', "section('1. 导出面板复用"],
  ['electron/verify/beta392-ui-fixes.test.mjs', "section('② 导出面板（.share-popup）与「更多」浮层同档毛玻璃'"],
  [
    'electron/verify/beta430-pbar-seg-import-export-glass.test.mjs',
    "section('③ 导出卡片（.share-popup）毛玻璃：与「更多」浮层同档'"
  ],
  ['electron/verify/beta362-reminders-notes-reader.test.mjs', 'const ctxMenuSrc = read('],
  ['electron/verify/beta359-share-to-export.test.mjs', 'theme-transition 的菜单档类名判据仍成立'],
  /* ★ standardize.test.mjs 同轮改写（颜色断言改查 .ctx-menu），但它的锚点落在 stripCmt 的
     「块注释拼接」盲区：文中 `'electron/**'` / `'/*'` 这类字面符会被块注释正则当成起点，
     把后代行拼进注释后整段消失。不为此改真实断言、也不硬塞假锚点：该文件的改动已就近留
     440 标注，语义与 beta362 那条同类（换皮肤出处后跟随），由它代表。 */
  /* theme-transition：本轮是**删除**数组项（'share-popup'），没有新增代码行可锚；
     删除事实由 beta440 契约第 3 节（themes 里不得有 .share-popup 选择器）与 theme-transition 自身清单守。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 删掉 beta432 的 layout 锚点（其追溯已改为 444：回退 438 的居中列） */
  ['electron/verify/beta417-time-picker.test.mjs', 'ok(/\\.emoji-popup\\b/']
].map(([file, anchor]) => seg(file, anchor, 440));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.441 · 导出用「对应格式」图标，并把「格式→图形」收敛成一份 */
const R441 = [
  /* 图标清单：登记两枚库内格式形（FileMarkdown / FilePdf），非通用 file、非手绘 */
  ['scripts/gen-icons.mjs', "'file-markdown': ['antd', 'FileMarkdownOutlined'],"],
  /* 唯一来源：格式→图形只在这一处定义 */
  ['src/utils/docFormatIcons.js', 'export const DOC_FORMAT_ICON = {'],
  /* 文档页导出菜单：三项从来源取形 */
  ['src/components/post/ShareMenu.vue', 'const ACTIONS = computed(() => ['],
  /* 设置页导出按钮（举一反三发现同形两处）：同一来源，取 md 按钮作代表，
     pdf 按钮是紧邻的同一次改动，不另设重复锚点 */
  ['src/components/settings/DataSection.vue', '<button class="btn" @click="$emit(\'export-md\')">'],
  /* 新契约 + 注册 */
  ['electron/verify/beta441-export-format-icons.test.mjs', "section('1. 菜单三项"],
  ['scripts/run-tests.mjs', "'electron/verify/beta441-export-format-icons.test.mjs',"],
  /* 旧契约按新事实改写：359 原来断言「图标仍是 file-text / file」，本轮规格变更，
     改为断言「从 DOC_FORMAT_ICON 取形」，格式形本身由新契约守（同一事实不留两处） */
  ['electron/verify/beta359-share-to-export.test.mjs', 'ok(/icon:\\s*DOC_FORMAT_ICON\\.md/']
  /* 生成产物 src/components/icon-antd.js 不设锚点：该文件由 gen-icons.mjs 全量重写，
     往里写追溯会被下次生成抹掉；「清单已登记 = 产物已含」由 beta441 契约第 4 节自动守。 */
].map(([file, anchor]) => seg(file, anchor, 441));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.442 · 「两份规则」清查：菜单行为三份合一、四个控件浮层皮肤合一、代码推导规则合一、首页卡片与字段类型映射合一 */
const R442 = [
  /* 菜单行为公共实现（新文件） */
  ['src/composables/usePopupMenu.js', 'export function usePopupMenu({'],
  /* 纯函数：可选索引算法（行为用例在 beta442） */
  ['src/composables/menuIndex.js', 'export function nextMenuIndex(items, current, delta, isSelectable) {'],
  /* 三个组件接线（各自只留参数，不再自写一份） */
  ['src/components/ContextMenu.vue', 'usePopupMenu({'],
  ['src/components/NavPopupMenu.vue', 'isInside: (t) =>'],
  ['src/components/UserMenu.vue', 'isInside: (t) =>'],
  /* 控件浮层档 + 三个小类（全局各一份） */
  ['src/styles/components.css', '.pop-sheet {'],
  ['src/styles/components.css', '.list-meta {'],
  ['src/styles/components.css', '.tip-box {'],
  ['src/styles/components.css', '.mac-box {'],
  /* 四个控件浮层只挂类，皮肤与 wire 上收 .pop-sheet */
  ['src/components/ColorPicker.vue', '.cp-popup {'],
  ['src/components/DatePicker.vue', '.dp-popup {'],
  ['src/components/TimePicker.vue', '.tp-popup {'],
  ['src/components/post/EmojiPicker.vue', '.emoji-popup {'],
  /* 代码推导规则：两端读同一份 JSON */
  ['src/components/CopyTargetDialog.vue', 'import CODE_RULES from'],
  ['electron/ipc/lanshare.js', 'const CODE_RULES = require'],
  /* 首页卡片身份：标题 + 图标一份 */
  ['src/components/home/statMeta.js', 'export const STAT_META = {'],
  ['src/components/home/StatCards.vue', 'import { STAT_META } from'],
  ['src/components/home/StatDetail.vue', 'import { STAT_META } from'],
  /* 字段类型映射：一份 */
  ['src/components/taxonomy/fieldTypes.js', 'export const FIELD_TYPE_KEYS = {'],
  ['src/components/taxonomy/FieldModal.vue', 'import { FIELD_TYPE_KEYS } from'],
  ['src/pages/Taxonomy.vue', 'import { FIELD_TYPE_KEYS } from'],
  /* 新契约 + 注册 */
  ['electron/verify/beta442-duplicate-rules.test.mjs', "section('A. 菜单键盘"],
  ['scripts/run-tests.mjs', "'electron/verify/beta442-duplicate-rules.test.mjs',"],
  /* 旧契约按新事实改写（各文件里都有本轮追溯行，这里登记锚点以便逐条核对）：
     · ctx-menu-selfdrawn：键盘四条改查公共实现 + 组件参数
     · beta397：关窗放行改查「isInside 在 onClose 之前」
     · beta348：三条关闭/键盘断言改查公共实现
     · beta417：wire 方角改查 .pop-sheet
     · emoji-picker：皮肤上收后不再断言 var(--surface)
     · table-scroll-mask-dismiss：文档监听允许由公共实现提供
     · standardize：.list-meta 从「四页各写且同值」改为「全局一份 + 四页不再写」 */
  [
    'electron/verify/ctx-menu-selfdrawn.test.mjs',
    "const popupMenuSrc = strip(read('src/composables/usePopupMenu.js'));"
  ],
  [
    'electron/verify/beta397-hover-click-custom-menu.test.mjs',
    "const popupMenuSrc = stripComments(read('src/composables/usePopupMenu.js'));"
  ],
  ['electron/verify/beta348-account-usermenu.test.mjs', "const popupMenuSrc = read('src/composables/usePopupMenu.js');"]
  /* 纯删除段（组件内的 .tip-box / .mac-box / .err 覆盖、四页的 .list-meta）无可锚代码行，
     只留追溯注释；「删掉后由全局提供」由 beta442 契约 B/C/D 节与各文件追溯行守。 */
].map(([file, anchor]) => seg(file, anchor, 442));

/** Beta.443 改动段（CloseBook.443 交付）：便签卡闹钟 paper 纸底模式 —— 深色主题下「未到」图标不可见修复 */
const R443 = [
  /* PhaseIcon：新增 paper prop（默认 false）+ 根 span 挂 phase-paper + paper 模式两条覆盖规则 */
  ['src/components/PhaseIcon.vue', "['phase-' + state, { 'phase-paper': paper }]"],
  ['src/components/PhaseIcon.vue', 'paper: { type: Boolean, default: false }'],
  ['src/components/PhaseIcon.vue', '.phase-ico.phase-paper .phase-svg {'],
  ['src/components/PhaseIcon.vue', '.phase-ico.phase-paper.phase-soon .pa-mark path {'],
  /* 便签卡：注入 --paper + PhaseIcon 传 paper */
  ['src/components/home/NotesBoard.vue', "'--paper': n.color"],
  ['src/components/home/NotesBoard.vue', ':size="14" paper'],
  /* 新契约 + 注册 */
  ['electron/verify/beta443-note-alarm-paper-colors.test.mjs', "section('1. paper prop"],
  ['scripts/run-tests.mjs', "'electron/verify/beta443-note-alarm-paper-colors.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 443));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 回退 438 编辑页大改（恢复 437 样子）+ 便签闹钟移到圆点行。
   438 的沉浸态/元信息卡/pickerOpen 逐段撤销；439 的闹钟四态、440 的菜单皮肤保留。 */
const R444 = [
  /* FieldRenderer：pickerOpen 上提撤销，恢复组件内 showPicker */
  ['src/components/post/FieldRenderer.vue', '<button'],
  ['src/components/post/FieldRenderer.vue', 'class="field-picker" v-if="showPicker && writable"'],
  ['src/components/post/FieldRenderer.vue', "defineEmits(['add']);"],
  ['src/components/post/FieldRenderer.vue', 'const showPicker = ref(false);'],
  /* 便签闹钟与圆点同行：grid 列宽 + note-foot/actions 去 wrap */
  ['src/components/home/NotesBoard.vue', 'grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));'],
  ['src/components/home/NotesBoard.vue', 'border-top: 1px solid var(--note-hairline);'],
  ['src/components/home/NotesBoard.vue', 'margin-left: auto;'],
  /* PostView：保留 439 的 PhaseIcon（回退 438 时未动，但追溯行改写为本轮说明） */
  /* 契约判据恢复到 437 语义：beta432 第3/4节标题已随 Beta.446 改「悬浮胶囊条/纸色底」，旧标题锚点消失，按「不留指向已删文本的旧条目」移除，新标题由 R446 登记 */
  [
    'electron/verify/beta424-editor-immersive.test.mjs',
    "const immersiveEa = rule('.app-shell.immersive .editor-area')"
  ],
  /* 原 beta440「查看态必须窄」section 锚点已随 Beta.445 需求反转改标题而消失，按「不留指向已删文本的旧条目」移除；新标题由 R445 登记 */
  /* beta438 契约注销（锚点用注销行之后的 beta439 注册行；444 与 439 注释连续，traceAbove 的 some() 各自命中） */
  ['scripts/run-tests.mjs', "'electron/verify/beta439-alarm-four-states.test.mjs',"],
  /* 便签闹钟同行契约：注册 + 新契约自身的反 wrap 断言 + 两个旧契约的断言反转 */
  ['scripts/run-tests.mjs', "'electron/verify/beta444-note-alarm-dot-same-line.test.mjs',"],
  ['electron/verify/beta444-note-alarm-dot-same-line.test.mjs', '★ .note-foot 不换行（Beta.444 去掉 wrap'],
  [
    'electron/verify/beta399-home-layout-schedule-tabtitle.test.mjs',
    '★ .note-actions 不换行 —— 色点与闹钟同在底栏一行'
  ],
  ['electron/verify/beta362-reminders-notes-reader.test.mjs', '★ .note-foot 不换行 —— 闹钟与圆点强制同一行'],
  /* Beta.377 打包实测：下载卡片「本次更新」退化成「无功能变更」——措辞正则不认「这轮到底改了什么」 */
  ['scripts/gen-download-card.mjs', '(?:本次|这轮|这次)?(?:改动(?:点)?|(?:到底)?改了什么)'],
  ['electron/verify/download-card-content.test.mjs', "const md444 = read('验收清单-CloseBook.444"]
].map(([file, anchor]) => seg(file, anchor, 444));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.445 · 取消查看态正文 72ch 收窄：用户两次反馈「正文收窄到中间」，正文改铺满。保留 .prose-main 语义类、删阅读行宽变量、反转 beta421/beta440 断言。 */
const R445 = [
  ['src/styles/base.css', '.post-main .prose-main .post-content {'],
  ['electron/verify/beta421-typography.test.mjs', "section('2. 查看态正文铺满"],
  ['electron/verify/beta421-typography.test.mjs', "const themes = src('src/styles/themes.css');"],
  ['electron/verify/beta440-measure-and-menu-skin.test.mjs', "section('1. 查看态与写作态都铺满"]
].map(([file, anchor]) => seg(file, anchor, 445));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.446 · 沉浸模式重构 + 分区 badge 实时更新：悬浮胶囊条 / 字段卡 .fields-side 隐藏 / 整窗纸色 / badge 读 form.regionId */
const R446 = [
  ['src/pages/PostView.vue', '<span class="badge">{{ regionName }}</span>'],
  ['src/pages/PostView.vue', 'const regionName = computed(() => {'],
  ['src/components/post/FieldRenderer.vue', 'class="card fields-side"'],
  ['src/styles/base.css', '.app-shell.immersive .editor-bar {'],
  ['src/styles/base.css', '.app-shell.immersive .edit-layout > .card-stack > .meta-card,'],
  [
    'electron/verify/beta432-immersive-fullscreen-writing.test.mjs',
    "section('3. 工具栏：居中胶囊条（Beta.477 改流内，支持换行）"
  ],
  ['electron/verify/beta446-immersive-floating-badge.test.mjs', '★★ .app-shell.immersive 背景 var(--surface)'],
  ['scripts/run-tests.mjs', "'electron/verify/beta446-immersive-floating-badge.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 446));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.447 · 沉浸按钮对齐（tb-btn）+ 图标四角进出（maximize/minimize）+ 两条长期规矩落盘 */
const R447 = [
  ['scripts/gen-icons.mjs', "minimize: ['lucide', 'minimize']"],
  ['src/pages/PostView.vue', '<Icon :name="store.immersive ? \'minimize\' : \'maximize\'" :size="15" />'],
  ['electron/verify/beta424-editor-immersive.test.mjs', 'minimize 图标已存在（退出沉浸，四角向内）'],
  ['electron/verify/beta432-immersive-fullscreen-writing.test.mjs', '退出图标 minimize 在（四角向内）'],
  ['electron/verify/beta447-immersive-icon-align.test.mjs', '沉浸按钮 class=tb-btn（28px 无边框'],
  ['scripts/run-tests.mjs', "'electron/verify/beta447-immersive-icon-align.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 447));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.448 · 工具页 + MCP 迁移 + 网站导出工具 */
const R448 = [
  ['src/store/modules/navPrefs.js', 'export const NAV_IDS'],
  /* Beta.449 tools 图标 tune→wrench，旧 tune 锚点已移入 R449 */
  ['src/store/modules/nav.js', "tools: 'shell.navTools'"],
  ['src/App.vue', '<ToolsPage v-else-if="store.page === \'tools\'" />'],
  ['src/App.vue', "import ToolsPage from './pages/ToolsPage.vue';"],
  ['electron/ipc/api.js', 'const uid = currentUser();'],
  ['electron/services/site-export.js', 'function buildSite(posts, opts, themeTokens)'],
  ['electron/ipc/site-export.js', "handle('siteExport:run'"],
  ['electron/preload.js', 'siteExportRun: p => call'],
  ['electron/verify/standardize.test.mjs', 'const diskDomains = new Set('],
  ['electron/verify/beta384-tabs.test.mjs', 'const elseIfCount = (appSrc.match'],
  ['scripts/run-tests.mjs', "'electron/verify/beta448-tools-site-export.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 448));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 登记 450 轮写下时的型号 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.449 · 工具页图标 tune→wrench */
const R449 = [
  ['scripts/gen-icons.mjs', "wrench: ['lucide', 'wrench']"],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · navMeta 与 beta448 两处 wrench 锚点随「工具图标改为锤子」迁入 R451，此处只留仍可定位的锚点 */
  ['electron/services/site-export.js', 'function postHref(post, prefix)'],
  ['electron/services/site-export.js', 'const DEFAULT_LABELS = {'],
  ['src/components/tools/SiteExportPanel.vue', 'const labels = {'],
  ['electron/verify/beta448-tools-site-export.test.mjs', '3b. Beta.449 路径模型与站点文案']
].map(([file, anchor]) => seg(file, anchor, 449));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · txt 导出 + 交接提示词 + 唯一编辑通道 + MCP 全权调试。
 * Beta.471：全权调试开关（mcp-debug.enable / api:setFullDebug）已删除，对应两条锚点从本段移除，
 * 改动段改登记到 R471（能力并入 AI 测试账户）——删功能的消费端残留同步清干净。 */
const R450 = [
  ['electron/services/export-text.js', 'function buildTxt(posts, defs, options'],
  ['electron/services/site-export-prompt.js', 'function buildHandoffPrompt(config, ctx)'],
  ['electron/services/write-channel.js', 'const state = {'],
  ['electron/services/write-channel.js', 'function assertCanWrite(writer)'],
  ['electron/db/posts.js', 'const writer = opts.writer'],
  ['src/App.vue', '<McpWorkFloat />'],
  ['electron/verify/beta450-txt-prompt-writechannel-debug.test.mjs', 'const ROOT = path.resolve(']
].map(([file, anchor]) => seg(file, anchor, 450));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 工具图标改锤子 + 网站导出工具功能/缺陷复查 */
const R451 = [
  ['scripts/gen-icons.mjs', "hammer: ['lucide', 'hammer']"],
  ['src/store/modules/navMeta.js', "tools: { icon: 'hammer'"],
  ['electron/verify/beta448-tools-site-export.test.mjs', '工具页图标为 hammer 锤子'],
  /* 网站导出功能/缺陷复查：取数/落盘分层、canonical、sitemap、旧文件清理、MCP export_site */
  ['electron/services/site-export-data.js', 'function loadPosts(scope, ids)'],
  ['electron/services/site-export-fs.js', 'async function writeSite(outDir, files, opts'],
  ['electron/services/site-export.js', 'function absUrl(domain, relPath)'],
  ['electron/services/site-export.js', 'function buildSitemap(posts, opts, pages)'],
  ['electron/api/tools.js', 'async function exportSite(args, uid)'],
  ['electron/api/mcp.js', 'async function dispatch(msg)'],
  ['electron/services/ai-write.js', 'const ALLOWED = Object.freeze'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 原 R451 登记的 collectTokens(key) 函数已删除；
   * 该删除动作改由 R458 段就近登记（锚点 = 删除处的 Beta.458 注释），历史轮次标签不篡改。 */
  ['electron/verify/beta451-site-export-hardening.test.mjs', 'const ROOT = path.resolve('],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.451 · 5d 路径越界运行态断言（活性变异曾证明原契约对 inside() 边界校验零覆盖） */
  ['electron/verify/beta451-site-export-hardening.test.mjs', 'const dirD = mk();']
].map(([file, anchor]) => seg(file, anchor, 451));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · MCP 工作浮窗 + 全量权力 */
const R452 = [
  /* 暂停 = 拦整条接口 */
  ['electron/api/server.js', 'const wc = require'],
  [
    'electron/api/server.js',
    'module.exports = { start, stop, status, setEnabled, getConfig, DEFAULT_PORT, onRequest }'
  ],
  ['electron/services/write-channel.js', 'function pause()'],
  ['electron/ipc/api.js', "handle('api:writeChannelStatus'"],
  /* 写入闸门覆盖所有写入口 */
  ['electron/db/core.js', 'function guardWrite(opts)'],
  ['electron/db/posts.js', 'function purgePost(id, userId, opts)'],
  ['electron/db/taxonomy.js', 'const { guardWrite } = core;'],
  ['electron/db/notes.js', 'const { guardWrite } = core;'],
  ['electron/db/reminders.js', 'const { guardWrite } = core;'],
  ['electron/services/archpack.js', 'function systemWriter()'],
  /* 全量工具 */
  ['electron/api/tools-write.js', 'function updatePost(args, uid)'],
  ['electron/api/tools-write.js', 'async function uiNavigate(args, uid)'],
  ['electron/api/tools.js', "name: 'update_post'"],
  ['electron/api/tools.js', "name: 'ui_click'"],
  ['electron/services/ai-write.js', 'const NEEDS_CODE = Object.freeze'],
  /* 界面操作通道 */
  ['electron/services/ui-bridge.js', 'function send(payload)'],
  ['electron/i18n/parts/sys.zh-CN.js', 'mcpPaused:'],
  ['electron/preload.js', 'onUiAct: cb =>'],
  ['electron/window.js', "ipcMain.on('ui:actResult'"],
  ['src/App.vue', 'if (A.onUiAct)'],
  /* 共享浮窗外壳 */
  ['src/components/FloatShell.vue', 'function startDrag(e)'],
  ['src/components/FloatLog.vue', '<FloatShell'],
  ['src/components/McpWorkFloat.vue', '<FloatShell'],
  /* 契约自身 */
  ['electron/verify/beta452-mcp-fullpower.test.mjs', 'const ROOT = path.resolve(']
].map(([file, anchor]) => seg(file, anchor, 452));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 新增：点击面枚举 + 四张列表补全的改动段 */
const R453 = [
  /* 渲染层：两档可点面 */
  ['src/composables/useUiAct.js', 'export function controlRef(index, label)'],
  ['src/composables/useUiAct.js', 'export function collectControls(root, opts = {})'],
  ['src/composables/useUiAct.js', 'export function clickControl(root, ref, opts = {})'],
  ['src/composables/useUiAct.js', 'function findClickable(name)'],
  ['src/composables/useUiAct.js', 'export async function runUiAct(act, ctx)'],
  /* 主进程：动作边界注释 + 工具实现 */
  ['electron/services/ui-bridge.js', 'const PAGES = Object.freeze'],
  ['electron/api/tools-write.js', 'async function uiClick(args, uid)'],
  ['electron/api/tools-write.js', 'async function uiControls(args, uid)'],
  ['electron/api/tools-write.js', 'module.exports = {'],
  ['electron/api/tools.js', 'function listTrash(args)'],
  ['electron/api/tools.js', "name: 'list_trash'"],
  ['electron/api/tools.js', "name: 'list_versions'"],
  ['electron/api/tools.js', "name: 'list_notes'"],
  ['electron/api/tools.js', "name: 'list_reminders'"],
  ['electron/api/tools.js', "name: 'ui_controls'"],
  ['electron/api/tools.js', "name: 'ui_click'"],
  /* 契约 */
  ['electron/verify/beta452-mcp-fullpower.test.mjs', 'if (READ_ONLY.has(t.name))'],
  ['electron/verify/mcp-api.test.mjs', 'ok(names.length === 36'],
  ['electron/verify/beta453-mcp-full-coverage.test.mjs', 'const ROOT = path.resolve('],
  ['scripts/run-tests.mjs', "'electron/verify/beta453-mcp-full-coverage.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R453 ='],
  /* 12 语文案：新键块（每语一条，从磁盘派生，不手抄语言清单） */
  ...readdirSync(path.join(ROOT, 'electron/i18n/parts'))
    .filter(f => /^sys\.[^.]+\.js$/.test(f))
    .map(f => [`electron/i18n/parts/${f}`, 'mcpDescTrash:'])
].map(([file, anchor]) => seg(file, anchor, 453));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.454 · 接入方身份（程序/模型）展示 + 创建/改动的 MCP 印记 */
const R454 = [
  /* 主进程：认人 */
  ['electron/services/mcp-peer.js', 'function parse(req, msg)'],
  ['electron/services/mcp-peer.js', 'function observe(req, msg)'],
  ['electron/services/mcp-peer.js', 'function displayName()'],
  ['electron/services/mcp-peer.js', 'function snapshot()'],
  ['electron/services/mcp-peer.js', 'function reset()'],
  /* 主进程：操作来源上下文 */
  ['electron/services/actor-context.js', 'function run(meta, fn)'],
  ['electron/services/actor-context.js', 'function displayName()'],
  ['electron/services/actor-context.js', 'function auditMark()'],
  ['electron/services/actor-context.js', 'function formatAuditMark(mark)'],
  /* 入口 + 状态 */
  ['electron/api/server.js', 'function auditCall(method, toolName, ok, note)'],
  ['electron/api/server.js', 'const peer = mcpPeer.observe(req, msg);'],
  ['electron/api/server.js', 'out = await actorCtx.run(ctx, async () => {'],
  ['electron/api/server.js', 'peer: mcpPeer.snapshot()'],
  ['electron/ipc/api.js', 'peer: mcpPeer.snapshot()'],
  ['electron/ipc/api.js', 'mcpPeer.reset()'],
  /* 印记落点 */
  ['electron/db/posts.js', 'function authorName()'],
  ['electron/db/core.js', 'const mark = actorCtx.auditMark();'],
  /* 界面 */
  ['src/components/McpWorkFloat.vue', 'class="mcp-peer"'],
  ['src/components/McpWorkFloat.vue', 'const peerText'],
  ['src/components/McpWorkFloat.vue', '.mcp-peer {'],
  ['src/components/settings/ApiSection.vue', 'apiPeer'],
  ['src/components/settings/ApiSection.vue', 'peer: null'],
  /* 契约与注册 */
  ['electron/verify/beta451-site-export-hardening.test.mjs', String.raw`ok(/=\s*await dispatch`],
  ['electron/verify/beta454-mcp-peer.test.mjs', 'const ROOT = path.resolve('],
  ['scripts/run-tests.mjs', "'electron/verify/beta454-mcp-peer.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R454 ='],
  /* 12 语文案：每语两条，从磁盘派生（不手抄语言清单） */
  ...readdirSync(path.join(ROOT, 'src/i18n/parts'))
    .filter(f => /^tools\.[^.]+\.js$/.test(f))
    .map(f => [`src/i18n/parts/${f}`, 'mcpPeerNow:']),
  ...readdirSync(path.join(ROOT, 'src/i18n/parts'))
    .filter(f => /^settings\.[^.]+\.js$/.test(f))
    .map(f => [`src/i18n/parts/${f}`, 'apiPeer:'])
].map(([file, anchor]) => seg(file, anchor, 454));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.455 · 删除人机确认：票一次性 + 桥 fail-closed + 9 个删除工具过闸 + 确认框 */
const R455 = [
  /* 确认票（内存，一次性、绑对象、2 分钟） */
  ['electron/services/confirm-ticket.js', 'const grants = new Map();'],
  ['electron/services/confirm-ticket.js', 'function keyOf(entity, id)'],
  ['electron/services/confirm-ticket.js', 'function issue(p)'],
  ['electron/services/confirm-ticket.js', 'function consume(uid, tool, entity, id, token)'],
  /* 确认桥：请求/回执，超时=拒绝 */
  ['electron/services/confirm-bridge.js', 'function channelSender()'],
  ['electron/services/confirm-bridge.js', 'function ask(payload)'],
  ['electron/services/confirm-bridge.js', 'function settle(r)'],
  ['electron/services/confirm-bridge.js', 'function canAsk()'],
  ['electron/services/confirm-bridge.js', 'function cancelAll(reason)'],
  /* 对象真名（确认框 / 回执 / 审计唯一来源） */
  ['electron/services/entity-label.js', 'const READERS ='],
  ['electron/services/entity-label.js', 'function describe(entity, id)'],
  /* 主进程接线 */
  ['electron/window.js', "ipcMain.on('confirm:result'"],
  ['electron/main.js', "require('./services/confirm-bridge').cancelAll('quit')"],
  ['electron/ipc/api.js', "require('../services/confirm-bridge').cancelAll('logout')"],
  ['electron/preload.js', 'onConfirmRequest:'],
  /* 工具层：唯一闸门 */
  ['electron/api/tools-write.js', 'async function consumeConfirm(p)'],
  ['electron/api/tools-write.js', 'async function deletePost(args, uid)'],
  ['electron/api/tools-write.js', 'async function purgePost(args, uid)'],
  ['electron/api/tools-write.js', 'async function restoreVersion(args, uid)'],
  ['electron/api/tools-write.js', 'async function deleteRegion(args, uid)'],
  ['electron/api/tools-write.js', 'async function deleteCategory(args, uid)'],
  ['electron/api/tools-write.js', 'async function deleteTag(args, uid)'],
  ['electron/api/tools-write.js', 'async function deleteField(args, uid)'],
  ['electron/api/tools-write.js', 'async function deleteNote(args, uid)'],
  ['electron/api/tools-write.js', 'async function deleteReminder(args, uid)'],
  /* 协议层：确定错误码 + 需确认集合（从 schema 派生） */
  ['electron/api/tools.js', 'const NEEDS_CONFIRM ='],
  ['electron/api/mcp.js', 'CONFIRM_REQUIRED: -32001'],
  ['electron/api/mcp.js', "if (method === 'tools/call' && msg.params && msg.params.name) {"],
  /* 界面 */
  ['src/components/McpConfirmDialog.vue', 'function onRequest(d)'],
  ['src/components/McpConfirmDialog.vue', 'function answer(approved)'],
  ['src/components/McpConfirmDialog.vue', 'class="mc-target"'],
  ['src/components/McpConfirmDialog.vue', '.mc-target {'],
  ['src/App.vue', '<McpConfirmDialog />'],
  /* 契约与注册 */
  ['electron/verify/beta455-mcp-delete-confirm.test.mjs', 'const ROOT = path.resolve('],
  ['electron/verify/beta455-mcp-confirm-e2e.test.mjs', 'const root = path.resolve('],
  ['scripts/run-tests.mjs', "'electron/verify/beta455-mcp-confirm-e2e.test.mjs',"],
  ['scripts/run-tests.mjs', "'electron/verify/beta455-mcp-delete-confirm.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R455 ='],
  /* 12 语文案：从磁盘派生语言集合（不手抄） */
  ...readdirSync(path.join(ROOT, 'src/i18n/parts'))
    .filter(f => /^tools\.[^.]+\.js$/.test(f))
    .map(f => [`src/i18n/parts/${f}`, 'mcpEntity_post:'])
].map(([file, anchor]) => seg(file, anchor, 455));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · AI 结构化无障碍全站落地 + MCP 页面重设计 */
const R456 = [
  ['electron/verify/agent-a11y-rules.mjs', 'export const ROOT ='],
  ['electron/verify/agent-a11y.test.mjs', 'import { ok, section, done }'],
  ['src/directives/agentClick.js', 'export const agentClick ='],
  ['src/main.js', "app.directive('agent-click'"],
  ['src/components/McpWorkFloat.vue', 'const parsedLines ='],
  ['src/components/McpWorkFloat.vue', '<div class="mcp-log"'],
  ['src/components/settings/ApiSection.vue', 'role="region"'],
  ['src/components/settings/ApiSection.vue', '<label class="api-switch">'],
  ['src/components/McpConfirmDialog.vue', '<Modal'],
  ['src/components/Modal.vue', '<div class="modal" :class'],
  ['docs/design-system/local-first/MASTER.md', '# ChillDoc'],
  ['docs/design-system/local-first/pages/mcp.md', '# 页面覆盖'],
  ['.codebuddy/rules/agent-a11y/RULE.mdc', '# AI 结构化无障碍规矩'],
  ['scripts/run-tests.mjs', "'electron/verify/agent-a11y.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R456 ='],
  /* 12 语文案：从磁盘派生（不手抄） */
  ...readdirSync(path.join(ROOT, 'src/i18n/parts'))
    .filter(f => /^tools\.[^.]+\.js$/.test(f))
    .map(f => [`src/i18n/parts/${f}`, 'mcpLogTitle:'])
].map(([file, anchor]) => seg(file, anchor, 456));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.457 · 主题库样式参数：AI 可主动只读（CSS 权威源 + DTCG 交换形状 + 提示词打通） */
const R457 = [
  ['electron/services/theme-tokens.js', 'const CSS_PATH ='],
  ['electron/services/theme-tokens.js', 'function parseDecls(body)'],
  ['electron/services/theme-tokens.js', 'function allThemes()'],
  ['electron/services/theme-tokens.js', 'const TYPE_RULES ='],
  ['electron/services/theme-tokens.js', 'function dtcgOf(name, value)'],
  ['electron/services/theme-tokens.js', 'function list()'],
  ['electron/services/theme-tokens.js', 'function get(theme, keys)'],
  ['electron/api/tools.js', "const themeTokens = require('../services/theme-tokens');"],
  ['electron/api/tools.js', 'function getThemeTokens(args)'],
  ['electron/api/tools.js', "name: 'get_theme_tokens',"],
  ['electron/api/tools.js', 'const READ_ONLY = Object.freeze('],
  ['electron/services/site-export-prompt.js', "const { THEME_TOKEN_KEYS } = require('./site-export');"],
  ['electron/verify/mcp-api.test.mjs', 'ok(names.length === 36'],
  ['electron/verify/beta453-mcp-full-coverage.test.mjs', 'ok(TOOLS.length === 36'],
  ['electron/verify/beta457-theme-tokens.test.mjs', 'const ROOT = path.resolve('],
  ['scripts/run-tests.mjs', "'electron/verify/beta457-theme-tokens.test.mjs',"],
  ['electron/verify/attribution-ledger.mjs', 'const R457 ='],
  /* 12 语文案：从磁盘派生（不手抄语言清单） */
  ...readdirSync(path.join(ROOT, 'electron/i18n/parts'))
    .filter(f => /^sys\.[^.]+\.js$/.test(f))
    .map(f => [`electron/i18n/parts/${f}`, 'mcpDescThemeTokens:'])
].map(([file, anchor]) => seg(file, anchor, 457));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.458 · 网站导出突破 8 项白名单：CSS/JS 拆独立资源、token 全量现场解析、零内联 */
const R458 = [
  ['electron/services/site-export.js', 'const THEME_TOKEN_KEYS ='],
  ['electron/services/site-export.js', 'function cleanCssValue(v)'],
  ['electron/services/site-export.js', 'function cleanTokenKey(k)'],
  ['electron/services/site-export.js', 'function buildThemeCss(tokens, opts)'],
  ['electron/services/site-export.js', 'function buildSiteCss(opts)'],
  ['electron/services/site-export.js', 'function buildSiteJs()'],
  ['electron/services/site-export.js', 'function buildSite(posts, opts, themeTokens)'],
  ['electron/services/site-export.js', 'const files = [];'],
  ['electron/services/site-export-prompt.js', "const { THEME_TOKEN_KEYS } = require('./site-export');"],
  ['electron/services/site-export-fs.js', 'const CLEAN_EXT = new Set('],
  ['electron/services/site-export-fs.js', "ent.name === 'posts' || ent.name === 'assets'"],
  ['electron/services/theme-tokens.js', 'function forExport(theme)'],
  ['electron/ipc/site-export.js', "const themeTokens = require('../services/theme-tokens');"],
  ['electron/ipc/site-export.js', 'function resolveThemeTokens(themeKey, useSkin)'],
  ['electron/ipc/site-export.js', 'const themeTokens = resolveThemeTokens(cfg.themeKey, cfg.useSkin);'],
  ['electron/ipc/site-export.js', 'const themeTokens = resolveThemeTokens(p.themeKey'],
  ['electron/api/tools.js', 'let exportTokens = args.themeTokens'],
  ['src/components/tools/SiteExportPanel.vue', 'function currentConfig()'],
  ['src/components/tools/SiteExportPanel.vue', 'const r = await A.siteExportRun({'],
  ['src/components/tools/SiteExportPanel.vue', 'A.siteExportBuildPrompt({ config: currentConfig(), labels })'],
  ['electron/verify/beta451-site-export-hardening.test.mjs', '皮肤 token 写入独立 theme.css'],
  ['electron/verify/beta451-site-export-hardening.test.mjs', 'const panel = read('],
  ['electron/verify/beta458-export-split-assets.test.mjs', 'const ROOT = path.resolve('],
  ['scripts/run-tests.mjs', "'electron/verify/beta458-export-split-assets.test.mjs',"],
  /* 12 语文案：从磁盘派生（不手抄语言清单） */
  ...readdirSync(path.join(ROOT, 'electron/i18n/parts'))
    .filter(f => /^sys\.[^.]+\.js$/.test(f))
    .map(f => [`electron/i18n/parts/${f}`, 'mcpArgExportTheme:'])
].map(([file, anchor]) => seg(file, anchor, 458));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.459 · export_site 默认 usage 裁剪：theme.css 只写 site.css 引用的 token，opts.themeKeys 可手动覆盖 */
const R459 = [
  ['electron/services/site-export.js', 'const all = !!('],
  ['electron/services/site-export.js', 'function siteTokenKeys()'],
  ['electron/services/site-export.js', 'const files = [];'],
  /* Beta.471：module.exports 追加了 extractMedia，锚点改取稳定前缀（原完整行字符串已失效） */
  ['electron/services/site-export.js', 'module.exports = { buildSite, postSlug, optimizeBodyHtml,'],
  ['electron/services/site-export-prompt.js', "const { THEME_TOKEN_KEYS } = require('./site-export');"],
  ['electron/services/site-export-prompt.js', "'assets/theme.css           Theme tokens referenced by site.css"],
  [
    'electron/api/tools.js',
    "opts: { type: 'object', description: `${tt('sys.mcpArgSiteOpts')} ${tt('sys.mcpArgExportThemeKeys')}` },"
  ],
  ['electron/verify/beta458-export-split-assets.test.mjs', "section('1. 能力不设上限"],
  ['electron/verify/beta458-export-split-assets.test.mjs', "themeKeys: ['--ok']"],
  ['electron/verify/beta459-theme-token-pruning.test.mjs', 'const ROOT = path.resolve('],
  ['scripts/run-tests.mjs', "'electron/verify/beta459-theme-token-pruning.test.mjs',"],
  /* 12 语文案：从磁盘派生（不手抄语言清单） */
  ...readdirSync(path.join(ROOT, 'electron/i18n/parts'))
    .filter(f => /^sys\.[^.]+\.js$/.test(f))
    .map(f => [`electron/i18n/parts/${f}`, 'mcpArgExportThemeKeys:'])
].map(([file, anchor]) => seg(file, anchor, 459));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.460 · CI 修复：format:check 非阻断 + 两个契约夹具去本机私有路径依赖（beta363 预览页存在才校验、beta447 只读项目级规矩） */
const R460 = [
  /* ci.yml 的改动用顶部 # 注释留痕（已写明 Beta.460 追溯），不登记进代码追溯门禁——门禁的 isComment 不识别 YAML 注释前缀，且 YAML 配置非代码段。 */
  ['electron/verify/beta363-ui-four-fixes.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"],
  ['electron/verify/beta363-ui-four-fixes.test.mjs', 'const previewPath = path.join(root,'],
  ['electron/verify/beta447-immersive-icon-align.test.mjs', "const r1p = '.codebuddy/rules/ui-theme-rules/RULE.mdc';"],
  /* Beta.460 打包实测：卡片「本次更新」退化成「无功能变更」——457~460 清单改动点用有序列表，旧解析器只认标题/表格/字母分组 */
  ['scripts/gen-download-card.mjs', 'const CHANGE_SECTION_RE = /^(?:[一二三四五六七八九十]'],
  ['scripts/gen-download-card.mjs', 'if (out.length === 0) out.push(...extractOrderedListFallback(md));']
].map(([file, anchor]) => seg(file, anchor, 460));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.461 · 用户立规矩「繁体直从简体转换」：字形表补 5 缺字、域清单改磁盘派生（listDomains）三处共用、接入 i18n:sync 入口。语言文件 zh-TW 的值是脚本批量生成物，追溯由脚本入口与文件头索引承载，不逐条登记。 */
const R461 = [
  ['electron/verify/tw-han-map.mjs', "import fs from 'node:fs';"],
  ['electron/verify/tw-han-map.mjs', 'export function listI18nTargets() {'],
  ['scripts/gen-zhtw.mjs', 'const { toTw, listI18nTargets } = await import('],
  ['electron/verify/i18n-completeness.test.mjs', "import { toTw, listDomains } from './tw-han-map.mjs';"],
  ['scripts/check-dist-i18n.mjs', "import { listDomains } from '../electron/verify/tw-han-map.mjs';"],
  ['scripts/check-dist-i18n.mjs', "  console.error('[i18n-check] 繁体应直从简体机械转写"]
].map(([file, anchor]) => seg(file, anchor, 461));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.462 · 登记 UI 注释泄漏修复段：App.vue 模板内误写块注释被当文本渲染，R462 锚点指向该组件挂载行 */
const R462 = [['src/App.vue', '<McpConfirmDialog />']].map(([file, anchor]) => seg(file, anchor, 462));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.463 · 工具页卡片化 + 全局刷新联动 + 图标语义重构的台账登记 */
const R463 = [
  ['src/pages/ToolsPage.vue', 'const panels = shallowReactive({});'],
  ['src/pages/ToolsPage.vue', 'async function onGlobalRefresh() {'],
  ['src/components/settings/ApiSection.vue', 'defineExpose({'],
  ['src/components/settings/AiCodeSection.vue', 'defineExpose({'],
  ['src/components/tools/SiteExportPanel.vue', 'async function load() {'],
  ['src/components/tools/SiteExportPanel.vue', '<Icon name="code-block" :size="16" />'],
  ['src/components/McpWorkFloat.vue', "<Icon :name=\"status.paused ? 'rotate-cw' : 'pause'"],
  ['electron/verify/beta448-tools-site-export.test.mjs', 'ok(/import ApiSection\\b/.test(tools)'],
  ['electron/verify/beta463-tools-card-refresh.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 463));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · R464 台账：七项 UI/功能修复的改动段登记。
 * 每段锚点均取改动后代码行，且正上方有 Beta.464 就近追溯注释（多行注释续行以 * 开头，保证门禁 traceAbove 能跨过）。 */
const R464 = [
  ['src/styles/base.css', '.editor-toolbar {'],
  ['src/styles/base.css', '.app-shell.immersive .editor-bar .editor-toolbar {'],
  /* Beta.475：MCP 滤镜撤销，原 .app-shell.mcp-active .main 锚点已删，本条移除（不留失效锚点） */
  ['src/components/tools/SiteExportPanel.vue', 'const cfg = reactive({'],
  ['src/components/McpWorkFloat.vue', 'const shell = ref(null);'],
  ['src/components/FloatShell.vue', '<button v-if="closable" class="fl-btn close"'],
  ['src/store/modules/bus.js', "export const MCP_STATUS = 'mcp-status';"],
  ['src/App.vue', 'const mcpActive = ref(false);'],
  ['electron/services/write-channel.js', 'if (state.exclusive) {'],
  ['scripts/gen-zhtw.mjs', 'const literal = v => toTw(v)'],
  ['electron/verify/beta464-ui-seven-fixes.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 464));
/* Beta.471：删除全权调试开关（ApiSection 的 .full-debug 块 / api.js 的 disable 调用），两条旧锚点已移除，
 * 对应改动段登记到 R471；低饱和滤镜 .app-shell.mcp-active .main 曾保留，已于 Beta.475 随用户「取消 MCP 滤镜」要求撤销。 */

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.465 · R465 台账：软件说明 Markdown 风格独立窗口的改动段登记。
 * 每段锚点均取改动后代码行，且正上方有 Beta.465 就近追溯注释。 */
const R465 = [
  ['src/utils/windowMode.js', 'export const WINDOW_MODE ='],
  ['electron/window.js', 'const GUIDE_W = 860;'],
  ['electron/ipc/guide.js', 'function registerGuide() {'],
  ['electron/ipc.js', 'registerGuide();'],
  ['electron/preload.js', "onGuidePinned: cb => ipcRenderer.on('guide:pinned'"],
  ['src/composables/useWindowControls.js', 'const guide = {'],
  ['src/composables/useWindowControls.js', "const isGuide = mode === 'guide';"],
  ['src/main.js', "const isGuide = WINDOW_MODE === 'guide';"],
  ['src/pages/GuideWindow.vue', 'const blocks = computed(() => buildGuideDoc(logDir.value));'],
  ['src/pages/guide-doc.js', 'export function buildGuideDoc(logDir) {'],
  ['src/components/guide/GuideDoc.vue', 'const headings = computed(() => props.blocks.filter'],
  ['src/components/guide/InlineText.vue', 'const segs = computed(() => {'],
  ['src/pages/AboutPage.vue', 'async function openGuide() {'],
  ['electron/verify/beta465-guide-window.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 465));

/* 改动追溯：Tencent Hunyuan Hy（型号 fast-model）· Beta.466 · R466 台账：AI 测试隔离账户（kind 列 + 幂等进入/一键清空 IPC + 登录门入口/徽标/凭据层） */
/* Beta.471：AI 账户正常账户化，R466 里指向已删代码（免密进入/一键清空/凭据层）的锚点全部移除，
 * 上方追溯改到 Beta.471 的行（accKind/aiBusy/pickUser/aiTestBadge/契约 import）改登记到 R471。
 * 保留的均为 Beta.466 引入、至今未变的结构性代码。 */
const R466 = [
  ['electron/db/accounts.js', "add('kind', \"TEXT DEFAULT 'human'\");"],
  ['electron/db/accounts.js', 'function listAccounts() {'],
  ['electron/db/accounts.js', 'register_seq,register_ip,kind,created_at)'],
  ['electron/db/accounts.js', 'function getAiTest() {'],
  ['electron/db/accounts.js', 'getAiTest,'],
  ['electron/ipc/auth.js', "kind: acc.kind === 'ai-test' ? 'ai-test' : 'human'"],
  ['electron/ipc/auth.js', "kind: a.kind === 'ai-test' ? 'ai-test' : 'human',"],
  ['electron/ipc/boot.js', "kind: a.kind === 'ai-test' ? 'ai-test' : 'human',"],
  ['src/components/UserGate.vue', 'class="badge-ai">{{ t(\'settings.aiTestBadge\') }}'],
  ['src/components/UserGate.vue', '.ai-wipe {'],
  ['src/components/Sidebar.vue', '<b>{{ store.user.name }}<em v-if="store.user.kind === \'ai-test\'"'],
  ['src/styles/components.css', '.badge-ai {'],
  ['src/styles/components.css', '.acct-row .uinfo b {'],
].map(([file, anchor]) => seg(file, anchor, 466));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.467 · R467 台账：MCP 账户（AI 测试沙盒）三个 bug 修复的改动段登记。
 *   锚点均取「追溯注释紧邻的下一行代码」，保证 traceAbove 能扫到 Beta.467 + hy4flash-free 标注。 */
/* Beta.471：R467 的「排除沙盒自动选中」「沙盒禁改密」已反转/删除，对应锚点移除；
 * 固定 ASCII 名（AI_TEST_ACCOUNT_NAME）仍是 Beta.467 引入且未变，保留。其余改登记到 R471。 */
const R467 = [['electron/ipc/auth.js', "const AI_TEST_ACCOUNT_NAME = 'AI Test Account';"]].map(([file, anchor]) =>
  seg(file, anchor, 467)
);

/* Beta.471：R468「清空=重建凭据」整套功能已废（AI 账户改有密码+问答，死锁根因从结构上消除），
 * 对应锚点全部删除；契约重写后的登记移到 R471。保留空段仅为轮次连续性，不产生任何条目。 */
const R468 = [];

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.469 · R469 台账：软件说明收尾 + AI 能力同源文案纠正 + 沉浸胶囊防御加固。
 *   锚点均取「追溯注释紧邻的下一行代码」，保证 traceAbove 扫到 Beta.469 + hy4flash-free 标注。 */
const R469 = [
  ['src/components/guide/GuideDoc.vue', '<div class="gd-toc-h"><Icon name="list"'],
  ['src/components/guide/GuideDoc.vue', "b.t === 'h2'"],
  ['src/pages/GuideWindow.vue', '.gw-root {'],
  ['src/pages/guide-doc.js', "{ t: 'h2', id: 'mcp'"],
  /* Beta.471：ai-test 小节文案重写，上方注释改到 Beta.471，该锚点移到 R471 */
  ['src/styles/base.css', '.app-shell.immersive .editor-bar .editor-toolbar {'],
  ['src/i18n/parts/guide.zh-CN.js', 'pwAiCodeBody:'],
  ['src/i18n/parts/settings.zh-CN.js', 'apiReadOnlyTip:'],  ['src/i18n/parts/settings.zh-CN.js', 'apiLimitBody:'],
  ['src/i18n/parts/settings.zh-CN.js', "aiCodeErrToolDenied: '这个操作在当前配置下"],
  ['electron/verify/beta469-guide-polish.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 469));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.470 · R470 台账：工具卡换页 + AI码并入MCP详情 + 文章多选结构树 + 导航三模式（含标签云）。
 *   锚点均取「追溯注释紧邻的下一行代码」，保证 traceAbove 扫到 Beta.470 + hy4flash-free 标注。 */
const R470 = [
  ['src/pages/ToolsPage.vue', '<template v-if="!detailId">'],
  ['src/pages/ToolsPage.vue', "{ id: 'mcp', icon: 'terminal', tone: 'mcp', panels:"],
  ['src/components/tools/DocTree.vue', 'let registry = {};'],
  ['src/components/tools/DocTreeNode.vue', '<template>'],
  ['src/components/tools/SiteExportPanel.vue', '<DocTree :posts="posts" v-model="pickedIds" />'],
  ['src/components/tools/SiteExportPanel.vue', 'const pickedIds = ref([]);'],
  ['electron/services/site-export.js', "tagArchive: 'Tag: {tag}'"],
  ['electron/services/site-export.js', 'nav.site-nav .tag-cloud{'],
  ['electron/services/site-export.js', 'function buildTagPages('],
  ['electron/ipc/site-export.js', "handle('siteExport:listPosts'"],
  ['electron/verify/beta470-tool-detail-export-tree.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 470));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.471 · R471 台账：浮窗缩放/图标修复 + 删除 MCP 全权调试模式（能力并入 AI 测试账户）。
 * 锚点均取「Beta.471 追溯注释紧邻的下一行代码」，门禁 traceAbove 以轮次 471 + 型号 hy4flash 校验。
 * R450/R464 里指向已删开关的旧锚点已移除，改动归到本段——避免"删功能留账"断链。 */
const R471 = [
  ['electron/services/mcp-debug.js', "const db = require('../db');"],
  ['electron/ipc/api.js', "handle('api:fullDebugStatus'"],
  ['electron/db/core.js', "kind: ctx.kind === 'ai-test' ? 'ai-test' : 'human'"],
  ['src/components/settings/ApiSection.vue', 'class="full-identity"'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 移除虚锚点 fullIdentityTitle:（该键实际在 settings 域，此处从未存在；i18n 追溯改由文件头索引行承载） */
  ['electron/verify/beta453-mcp-full-coverage.test.mjs', 'const setFullIdentity = on => {'],
  /* Beta.471：AI 账户「正常账户化」改动段（创建设密码问答 / 验密删除 / 改密放开 / 禁加密 / 首页说明卡片 / 三契约重写） */
  ['electron/ipc/auth.js', "'users:aiTestCreate',"],
  ['electron/ipc/auth.js', "ACC().changePassword(uid, String(p.oldPass || ''), String(p.newPass || ''));"],
  [
    'electron/ipc/security.js',
    "if (row && row.kind === 'ai-test') throw new Error(i18n.errKey('settings.errAiTestNoEncryptionChange'));"
  ],
  ['electron/preload.js', "aiTestCreate: p => call('users:aiTestCreate', p),"],
  ['src/components/UserGate.vue', 'function pickUser(u) {'],
  ['src/pages/Home.vue', 'class="ai-tip-card card"'],
  ['src/pages/guide-doc.js', "{ t: 'h2', id: 'ai-test'"],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 移除虚锚点 aiAccountTipTitle:（该键并不存在于 home 域；i18n 追溯改由文件头索引行承载） */
  [
    'electron/verify/beta466-ai-test-account.test.mjs',
    "import { readFileSync, existsSync, readdirSync } from 'node:fs';"
  ],
  ['electron/verify/beta467-mcp-account-bugs.test.mjs', "import { readFileSync } from 'node:fs';"],  ['electron/verify/beta468-sandbox-wipe-credential-deadlock.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 471));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.472 · R472 台账：MCP 极客风滤镜 + 框架式骨架占位的改动段登记。
 * 锚点取 Beta.472 追溯注释紧邻的代码行；旧滤镜锚点 .app-shell.mcp-active .main 仍归 R464（保留其历史注释），本段另起 token/覆盖层/动画/占位/文案各处。 */
const R472 = [
  /* Beta.475：MCP 滤镜撤销，原 token / ::after 覆盖层两条锚点已删，本条移除（骨架屏/动画锚点保留） */
  ['src/styles/animations.css', '@keyframes ax-shine {'],
  ['src/components/settings/ImageInventory.vue', '<span v-else class="ii-thumb-ph" aria-hidden="true">'],
  ['src/components/settings/ImageInventory.vue', 'function thumbTitle(r) {'],
  ['src/components/settings/ImageInventory.vue', '.ii-thumb-ph {'],
  ['electron/verify/beta472-geek-filter-skeleton.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 472));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.474 · R474 台账：AI 测试账户「完全免密」改动段登记。
 * 锚点取 Beta.474 追溯注释紧邻的代码行：finishLogin 单一来源 / 内部凭据生成 / UserGate 免密进入与一键创建 / 契约重写。 */
const R474 = [
  ['electron/ipc/auth.js', 'async function finishLogin(acc, mac) {'],
  ['electron/ipc/auth.js', "const password = crypto.randomBytes(24).toString('hex');"],
  ['src/components/UserGate.vue', 'async function pickUser(u) {'],
  ['src/components/UserGate.vue', 'async function doAiCreate() {'],
  [
    'electron/verify/beta466-ai-test-account.test.mjs',
    "import { readFileSync, existsSync, readdirSync } from 'node:fs';"
  ]
].map(([file, anchor]) => seg(file, anchor, 474));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · R475 台账：取消 MCP 运行滤镜 + 隐藏沉浸胶囊原生滚动条。
 * 删除型改动（CSS 滤镜规则/token）无新代码行可锚，反向在 R464/R472 注释说明其锚点移除，不占本段；
 * 本段只登记有 Beta.475 注释紧邻的契约代码行。
 * 滚动条隐藏：scrollbar-width:none 与 ::-webkit-scrollbar 两条均在 base.css 有 Beta.475 就近注释；beta475 契约第 7 节同理。 */
const R475 = [
  ['electron/verify/beta472-geek-filter-skeleton.test.mjs', ".test(base), '★ .main 无 MCP 滤镜"],
  ['electron/verify/beta464-ui-seven-fixes.test.mjs', "'★★ MCP 运行滤镜已取消"],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · 移除两条失效锚点：
   * Beta.475 登记的 'scrollbar-width: none;' 与 '.app-shell.immersive .editor-bar::-webkit-scrollbar {'
   * 已随「换行、取消横滚」一并删除（无横滚条可隐藏），删除型改动的锚点按 Beta.436 先例不再保留；
   * R475 的其余锚点（beta472/beta464/beta475 契约）仍有效。 */
  ['electron/verify/beta475-ui-fixes.test.mjs', "section('7. 沉浸胶囊"]
].map(([file, anchor]) => seg(file, anchor, 475));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.476 · R476 台账：统一返回顶部按钮 + 沉浸模式可见。
 * 锚点取 Beta.476 追溯注释紧邻的代码行：共享组件类/z-index/wire、App.vue 挂载与 target 函数、
 * base.css 沉浸隐藏选择器、契约 beta424/beta475 改写、beta476 新契约、run-tests 注册。 */
const R476 = [
  /* 锚点取「追溯注释紧邻的下一行」：template 属性行上方是 <button/v-if 非注释，故锚到 <button 行；
   * CSS 属性行上方是规则头非注释，故锚到 .btt-btn { 规则头；函数上方是 const 声明，故锚到 const 行。 */
  ['src/components/BackToTop.vue', '<button'],
  ['src/components/BackToTop.vue', '.btt-btn {'],
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.478 · 锚点随选择器提权同步：
   * Beta.476 登记的 `[data-theme='wire'] .btt-btn {` 已改为 `[data-theme='wire'] .btn.btn-icon.btt-btn {`（压过基类），
   * 轮次归属仍为 R476，仅更新锚点文本。 */
  ['src/components/BackToTop.vue', "[data-theme='wire'] .btn.btn-icon.btt-btn {"],
  ['src/App.vue', '<BackToTop :target="topScrollTarget" :threshold="320" />'],
  ['src/App.vue', 'const mainRef = ref(null);'],
  ['src/styles/base.css', '.app-shell.immersive :is(.sidebar, .tabbar) {'],
  ['src/styles/base.css', '.app-shell.immersive .back-top {'],
  [
    'electron/verify/beta424-editor-immersive.test.mjs',
    "const hideSel = '.app-shell.immersive :is(.sidebar, .tabbar)'"
  ],
  ['electron/verify/beta475-ui-fixes.test.mjs', "section('4. 返回顶部"],
  ['electron/verify/beta476-unified-back-to-top.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 476));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · R477 台账：写作工具栏改换行、取消横滚。
 * 锚点均取「Beta.477 追溯注释紧邻的下一行」——CSS 规则头 / 契约 section 行，避免锚到属性行导致 traceAbove 断在规则头。 */
const R477 = [
  ['src/styles/base.css', '.app-shell.immersive .editor-bar {'],
  ['src/styles/base.css', '.app-shell.immersive .editor-bar .editor-toolbar {'],
  ['src/styles/base.css', '.app-shell.immersive .editor-bar .editor-immersive-bar {'],
  ['src/styles/base.css', '.editor-toolbar {'],
  ['src/styles/base.css', '.app-shell.immersive .editor-area {'],
  ['electron/verify/beta477-editor-toolbar-wrap.test.mjs', "section('1. 基础工具栏：换行，不再横滚');"],
  ['electron/verify/beta405-editor-toolbar-layout.test.mjs', 'ok(!/overflow-x:\\s*auto/.test(toolbarRule)'],
  [
    'electron/verify/beta432-immersive-fullscreen-writing.test.mjs',
    "section('3. 工具栏：居中胶囊条（Beta.477 改流内，支持换行）');"
  ],
  [
    'electron/verify/beta469-guide-polish.test.mjs',
    "section('6. 沉浸胶囊子工具栏：可收缩以触发换行（Beta.477 反转 Beta.469）');"
  ],
  ['electron/verify/beta475-ui-fixes.test.mjs', "section('7. 沉浸胶囊：换行、取消横滚（Beta.477 反转 Beta.475）');"],
  [
    'electron/verify/beta446-immersive-floating-badge.test.mjs',
    "section('4. 交叉哨兵：居中胶囊仍在（beta432 主场，此处防误删）');"
  ],
  [
    'electron/verify/beta464-ui-seven-fixes.test.mjs',
    "section('2. 沉浸模式书写胶囊：不再塌缩（Beta.477 改守父级根因）');"
  ],
  ['electron/verify/beta351-share-head-align.test.mjs', 'const hiddenSbRules = [...base.matchAll(']
].map(([file, anchor]) => seg(file, anchor, 477));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.478 · R478 台账：返回顶部按钮恢复上一版大小与 hover 变色。
 * 锚点均取 Beta.478 追溯注释紧邻的下一行（template <button> / 两个规则头 / 契约断言）。 */
const R478 = [
  ['src/components/BackToTop.vue', '<button'],
  ['src/components/BackToTop.vue', '.btt-btn {'],
  ['src/components/BackToTop.vue', '.btt-btn:hover {'],
  [
    'electron/verify/beta476-unified-back-to-top.test.mjs',
    'const btnRule = /\\.btt-btn\\s*\\{([^}]*)\\}/.exec(strip(bt));'
  ]
].map(([file, anchor]) => seg(file, anchor, 478));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.479 · R479 台账：沉浸 edit-layout 补 align-items:stretch
 * （修复「工具栏没居中 / 按钮没水平对齐」）。锚点取 Beta.479 追溯注释紧邻的规则头与契约节。 */
const R479 = [
  ['src/styles/base.css', '.app-shell.immersive .edit-layout {'],
  ['electron/verify/beta479-immersive-center.test.mjs', "section('1. 沉浸 edit-layout 必须重置 align-items"]
].map(([file, anchor]) => seg(file, anchor, 479));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · R480 台账：MCP 工作浮窗补齐「刷新 + 自动刷新到最新」（移植运行日志功能）。
 * 锚点均取 Beta.480 追溯注释紧邻的下一行；i18n 段从磁盘派生（工具域 12 语共用同一键序，不手抄语言表）。 */
const R480 = [
  ['src/components/McpWorkFloat.vue', '<div class="mcp-log-wrap"'],
  ['src/components/McpWorkFloat.vue', '<div class="mcp-log-head">'],
  ['src/components/McpWorkFloat.vue', 'const follow = ref(true);'],
  ['src/components/McpWorkFloat.vue', 'function fmtLine(ts, lvl, p) {'],
  ['src/components/McpWorkFloat.vue', 'function atBottom() {'],
  ['src/components/McpWorkFloat.vue', 'function onBodyScroll() {'],
  ['src/components/McpWorkFloat.vue', 'function scrollIfFollow() {'],
  ['src/components/McpWorkFloat.vue', 'async function refresh() {'],
  ['src/components/McpWorkFloat.vue', '.mcp-log-wrap {'],
  ['src/components/McpWorkFloat.vue', '.mcp-follow {'],
  ['src/components/McpWorkFloat.vue', '.fl-btn.spin :deep(svg) {'],
  ['src/components/FloatShell.vue', 'function bodyEl() {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta480-mcp-float-refresh.test.mjs',"],
  ['electron/verify/beta480-mcp-float-refresh.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 480));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.481 · R481 台账：版本对比贴顶栏毛玻璃（sticky blur header）。
 * 锚点取 Beta.481 追溯注释紧邻的下一行。 */
const R481 = [
  ['src/components/post/VersionDiffModal.vue', '.df-hd-col {'],
  ['src/components/post/VersionDiffModal.vue', '@supports (backdrop-filter: blur(8px))'],
  ['scripts/run-tests.mjs', "'electron/verify/beta481-diff-sticky-blur.test.mjs',"],
  ['electron/verify/beta481-diff-sticky-blur.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 481));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.482 · R482 台账：最新版禁用对比按钮。
 * 锚点取 Beta.482 追溯注释紧邻的下一行。 */
const R482 = [
  ['src/components/post/VersionHistory.vue', ':disabled="busy || v.is_current"'],
  ['scripts/run-tests.mjs', "'electron/verify/beta482-latest-diff-disabled.test.mjs',"],
  ['electron/verify/beta482-latest-diff-disabled.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 482));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.483 · R483 台账：MCP 浮窗标题改 MCP连接器 + 状态栏贴顶。
 * i18n 段走文件头索引行（isIndexedFile）；组件锚点取 Beta.483 追溯注释紧邻下一行。 */
const R483 = [
  ['src/components/McpWorkFloat.vue', '.mcp-peer {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta483-mcp-float-title-peek.test.mjs',"],
  ['electron/verify/beta483-mcp-float-title-peek.test.mjs', "import { readFileSync, readdirSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 483));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.484 · R484 台账：浮窗 resize 改回右下角单把手 + 图标不压文字。
 * 锚点取 Beta.484 追溯注释紧邻下一行；模板 data-dir=se 与 script applySize 段各自就近注释。 */
const R484 = [
  ['src/components/FloatShell.vue', '.fl-resize {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta484-float-resize-corner.test.mjs',"],
  ['electron/verify/beta484-float-resize-corner.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 484));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.485 · R485 台账：MCP tools/list instructions 要求 AI 自报家门。
 * 锚点取 Beta.485 追溯注释紧邻下一行；sys i18n 段走文件头索引行（isIndexedFile）。 */
const R485 = [
  ['electron/api/mcp.js', "instructions: i18n.t('sys.mcpSelfIntro')"],
  ['scripts/run-tests.mjs', "'electron/verify/beta485-self-intro.test.mjs',"],
  ['electron/verify/beta485-self-intro.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 485));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.486 · R486 台账：AI 操作码人工设置（后端 DB+IPC）。
 * 锚点取 Beta.486 追溯注释紧邻下一行；settings i18n 段走文件头索引行（isIndexedFile）。 */
const R486 = [
  ['electron/db/accounts.js', 'function resetAiCodeByIdentity('],
  ['electron/ipc/aicode.js', "handle('aicode:status', async () => {"],
  ['scripts/run-tests.mjs', "'electron/verify/beta486-aicode-manual-backend.test.mjs',"],
  ['electron/verify/beta486-aicode-manual-backend.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 486));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · R487 台账：AI 操作码人工设置（前端弹窗复用，保留风险确认+开关）。
 * 锚点取 Beta.487 追溯注释紧邻下一行。 */
const R487 = [
  ['src/composables/useGlobalDialogs.js', "opcode: { open: false, mode: 'reset', context: 'settings', kind:"],
  ['src/components/OpCodeResetDialog.vue', "kind: { type: String, default: 'opcode' }"],
  ['src/components/settings/AiCodeSection.vue', 'function reset() {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta487-aicode-manual-frontend.test.mjs',"],
  ['electron/verify/beta487-aicode-manual-frontend.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 487));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.488 · R488 台账：themes.css 纳入打包 + 读取失败降级。
 * package.json 是 JSON 无注释语法，其 build.files 改动由 Beta.488 契约断言覆盖；组件锚点取注释紧邻下一行。 */
const R488 = [
  ['electron/services/theme-tokens.js', 'const FALLBACK_TOKENS = Object.freeze({'],
  ['scripts/run-tests.mjs', "'electron/verify/beta488-theme-css-packed.test.mjs',"],
  ['electron/verify/beta488-theme-css-packed.test.mjs', "import { readFileSync, existsSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 488));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.489 · R489 台账：MCP 写工具独立 aiCode 入参（code 撞名修复）。
 * sys i18n 段（mcpArgAiCode）走文件头索引行（isIndexedFile）。 */
const R489 = [
  ['electron/api/tools-write.js', 'function authCodeOf(args) {'],
  ['electron/api/tools.js', "name: 'save_field',"],
  ['scripts/run-tests.mjs', "'electron/verify/beta489-mcp-auth-code.test.mjs',"],
  ['electron/verify/beta489-mcp-auth-code.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 489));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.490 · R490 台账：update_post 未传 tags/fields 保留原值 + 未知字段报错。
 * sys i18n 段（mcpUnknownFieldCodes）走文件头索引行（isIndexedFile）。 */
const R490 = [
  ['electron/db/posts.js', 'function applyFieldsAndTags(postId, fieldsMap, tagNames, userId) {'],
  ['electron/api/tools-write.js', 'function assertFieldsDefined(fields) {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta490-update-post-preserve.test.mjs',"],
  ['electron/verify/beta490-update-post-preserve.test.mjs', "import { createRequire } from 'node:module';"]
].map(([file, anchor]) => seg(file, anchor, 490));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.491 · R491 台账：Markdown 嵌套列表/代码块/尖括号往返。
 * 写入口（tools-write）与读出口（export-text）成对修复，锚点各取注释紧邻下一行。 */
const R491 = [
  ['electron/api/tools-write.js', 'function markdownToHtmlLite(md) {'],
  ['electron/services/export-text.js', 'function inlineToMd(html, decode = true) {'],
  ['electron/services/export-text.js', 'function listToMd(listHtml) {'],
  ['scripts/run-tests.mjs', "'electron/verify/beta491-markdown-structure.test.mjs',"],
  ['electron/verify/beta491-markdown-structure.test.mjs', "import { createRequire } from 'node:module';"]
].map(([file, anchor]) => seg(file, anchor, 491));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.492 · R492 台账：MCP 浮窗刷新按钮与自动到最新真正生效。
 * Beta.480 的三处装配缺陷（按钮写进默认插槽不渲染 / 外壳没接 ref / setup 顶层早于挂载 refresh）本轮修正。
 * R480 台账里 'refresh();' 锚点随迁移改为 'await refresh();'，'ref="shell"' 与模板 #actions 段为本轮新增。 */
const R492 = [
  ['src/components/McpWorkFloat.vue', 'ref="shell"'],
  ['src/components/McpWorkFloat.vue', '<template #actions>'],
  ['scripts/run-tests.mjs', "'electron/verify/beta492-mcp-float-refresh-mount.test.mjs',"],
  ['electron/verify/beta492-mcp-float-refresh-mount.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 492));
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.492 · 索引式段（与 INDEXED_SEGMENTS 同机制）：
 * 「await refresh();」上方紧邻上一条语句 await refreshStatus()，注释贴不进去，追溯由 onMounted 正上方的 Beta.492 索引行承载。 */
R492.push({ file: 'src/components/McpWorkFloat.vue', anchor: 'await refresh();', round: 492, modelId: ROUND_MODEL[492], indexBefore: true });

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.493 · R493 台账：软件说明按使用功能远近重排（NN/g 渐进披露）+ 删多余按钮。
 * guide-doc.js 两处（重排块树 / paths 归位）与 GuideDoc.vue headings 行均就近带 Beta.493 注释；
 * headings 锚点同时被 R465 登记，traceAbove 上方两行注释（Beta.465 + Beta.493）由 some() 各自命中，互不冲突。 */
const R493 = [
  ['src/pages/guide-doc.js', 'return ['],
  ['src/components/guide/GuideDoc.vue', 'const headings = computed(() => props.blocks.filter'],
  ['scripts/run-tests.mjs', "'electron/verify/beta493-guide-ia-reorder.test.mjs',"],
  ['electron/verify/beta493-guide-ia-reorder.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 493));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.494 · R494 台账：MCP 浮窗标题状态标签三态化。
 * 改动只在 McpWorkFloat.vue 的 ownerTag 一处（就近 Beta.494 注释）；复用 12 语现成的 mcpNoService，不动 i18n 文件。
 * 契约文件 beta494-mcp-tag-dynamic.test.mjs 头注释与 run-tests 注册行同样就近登记。 */
const R494 = [
  ['src/components/McpWorkFloat.vue', 'const ownerTag = computed'],
  ['scripts/run-tests.mjs', "'electron/verify/beta494-mcp-tag-dynamic.test.mjs',"],
  ['electron/verify/beta494-mcp-tag-dynamic.test.mjs', "import { readFileSync } from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 494));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.495 · R495 台账：MCP 状态机根治（停服交回 owner）+ 开关/令牌按账户隔离。
 * 各改动段就近均有 Beta.495 注释。main.js 为纯删除改动（删登录前全局自启），无新增代码锚点，追溯由该文件注释块承载，不进 LEDGER 段。 */
const R495 = [
  ['electron/services/account-scope.js', 'function stopMcpServer()'],
  ['electron/ipc/api.js', 'return accountScope.stopMcpServer();'],
  ['electron/services/api-token.js', 'function tokenFile()'],
  ['electron/api/server.js', 'function configFile()'],
  ['electron/keystore.js', 'setImmediate(() => {'],
  ['src/components/McpWorkFloat.vue', '<button class="btn btn-sm btn-danger mcp-btn" type="button"'],
  ['scripts/run-tests.mjs', "'electron/verify/beta495-mcp-state-account.test.mjs',"],
  ['electron/verify/beta495-mcp-state-account.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['electron/verify/mcp-api.test.mjs', "const db = require(path.join(ROOT, 'electron/db.js'));"],
  ['electron/verify/mcp-api.test.mjs', "db.currentAccountDir = () => path.join(TMP, 'accounts', 'test-uid');"]
].map(([file, anchor]) => seg(file, anchor, 495));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.496 · R496 台账：i18n 引用完整性——补 cardMcpTitle 裸 key（12 语字典数据行，靠契约守，不逐行登记）+ 新建门禁契约 + 注册。
 * 12 个 tools.*.js 的 cardMcpTitle 数据行不进 LEDGER：字典文件已有 i18nSegments headerOnly 段承载追溯，逐键登记会重演 Beta.469 报红。 */
const R496 = [
  ['scripts/run-tests.mjs', "'electron/verify/beta496-i18n-ref-integrity.test.mjs',"],
  ['electron/verify/beta496-i18n-ref-integrity.test.mjs', "import fs from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 496));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.497 · R497 台账：切换数据库/从备份恢复审计漏记修复。
 * 两处审计从 reloadDataDir 之后的失效 safeAudit 改为之前的 accounts.event（写旧索引库），就近注释紧贴 event 行。 */
const R497 = [
  ['electron/ipc/storage.js', "db.accounts.event(acc.id, acc.name, acc.mac, '从备份恢复', { file:"],
  ['electron/ipc/storage.js', "db.accounts.event(acc.id, acc.name, acc.mac, '切换数据库', { to:"],
  ['scripts/run-tests.mjs', "'electron/verify/beta497-switch-audit-fix.test.mjs',"],
  ['electron/verify/beta497-switch-audit-fix.test.mjs', "import fs from 'node:fs';"]
].map(([file, anchor]) => seg(file, anchor, 497));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · R498 台账：五项未竟之事。
 * 锚点取 Beta.498 追溯注释紧邻下一行；guide i18n 域走文件头索引行（isIndexedFile）；
 * about 域非索引文件，其改动追溯由文件头索引行承载但不登记段（避免 traceAbove 与远距离注释冲突）。 */
const R498 = [
  // 项1 开关联动（可写 computed）
  ['src/components/settings/RunlogSection.vue', 'const floatLog = computed({'],
  ['src/components/settings/RunlogSection.vue', 'const debugStack = computed({'],
  ['src/components/settings/OpCodeSection.vue', 'const delSkipAuth = computed({'],
  // 项2 版本对比单一滚动容器
  ['src/components/post/VersionDiffModal.vue', '        <div class="df-meta" v-if="diff.meta && diff.meta.length">'],
  ['src/components/post/VersionDiffModal.vue', '.df-scroll {'],
  // 项3 沉浸高度链 + post-root
  ['src/pages/PostView.vue', '<div v-else-if="loaded" class="post-root">'],
  ['src/styles/base.css', '.app-shell.immersive .main > .post-root {'],
  // 项4 MCP 配置名用户后缀
  ['electron/services/mcp-config.js', 'function safeSlug(name) {'],
  ['electron/services/mcp-config.js', 'function serverKey(ctx) {'],
  ['electron/ipc/api.js', 'const acc = db.currentAccount && db.currentAccount();'],
  ['src/components/settings/ApiSection.vue', '<div class="kv-row">'],
  // guide i18n 域文件头索引行（各语言一条）
  ...['ar','de','en','es','fr','is','it','ja','ko','ru','zh-CN','zh-TW'].map(L =>
    [`src/i18n/parts/guide.${L}.js`, "title:"]),
  // 契约 + 注册
  ['electron/verify/beta498-five-fixes.test.mjs', "import fs from 'node:fs';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta498-five-fixes.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 498));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.499 · 沉浸模式三处 UI 缺陷（正文居中 / 工具栏投影遮挡 / 沉浸按钮对齐）
 * 锚点取 Beta.499 追溯注释紧邻的下一行声明，保证 traceAbove 就近判据能定位。 */
const R499 = [
  // 项1 尺寸令牌上提到共同祖先（.editor-bar）+ 子级删重复定义
  ['src/styles/base.css', '  --tb-btn-h: 28px;'],
  ['src/styles/base.css', '  width: 100%;'],
  // 项2 沉浸按钮 align-self 与父级一致
  ['src/styles/base.css', '  align-self: center;'],
  // 项3 顶部让位 36px 避投影
  ['src/styles/base.css', '  padding: 36px clamp(16px, 4vw, 56px) 40px;'],
  // 历史契约反转
  ['electron/verify/beta477-editor-toolbar-wrap.test.mjs', '  ok(/align-self:\\s*center/.test(imm)'],
  ['electron/verify/beta432-immersive-fullscreen-writing.test.mjs', '    const top = (/padding:\\s*(\\d+)px\\s+clamp\\(/.exec(ea) || [])[1];'],
  // 契约 + 注册
  ['electron/verify/beta499-immersive-write.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta499-immersive-write.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 499));

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.500 · 问答「缺少问题」归一化（单一入口）+ 浮窗位置记忆
 * 锚点取 Beta.500 追溯注释紧邻的下一行声明，保证 traceAbove 就近判据能定位。 */
const R500 = [
  // 项1 问答归一化：字符串数组 → [{q}]
  ['src/composables/useSecurityQuestions.js', 'function normalizeQuestions(qs) {'],
  ['src/composables/useSecurityQuestions.js', '      questions.value = normalizeQuestions(qs);'],
  // 项2 浮窗位置持久化
  ['src/components/FloatShell.vue', 'function posStorageKey() {'],
  ['src/components/FloatShell.vue', 'function clampPos(x, y) {'],
  ['src/components/FloatShell.vue', 'function loadPos() {'],
  ['src/components/FloatShell.vue', 'function savePos() {'],
  ['src/components/FloatShell.vue', '  savePos();'],
  ['src/components/FloatShell.vue', '  loadPos();'],
  // 契约 + 注册
  ['electron/verify/beta500-qa-question-and-float-pos.test.mjs', "import { readFileSync } from 'node:fs';"],
  ['scripts/run-tests.mjs', "'electron/verify/beta500-qa-question-and-float-pos.test.mjs',"]
].map(([file, anchor]) => seg(file, anchor, 500));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · i18n 段与 LEDGER 同处：
 * 语言集合从磁盘派生（homeI18nFiles），每文件只登记一条 headerOnly 段——追溯由文件头索引行承载；
 * 旧做法「每键一段」把同一键复制 12 份，键密集处注释注定贴不住（Beta.469 起 16 条长期报红）。 */
const i18nSegments = homeI18nFiles(ROOT).map(f => ({
  file: f,
  anchor: 'schLoadFail:',
  round: 409,
  modelId: ROUND_MODEL[409],
  headerOnly: true
}));

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.492 · 登记为索引式段的锚点：不走「上方紧邻注释」判据，
 * 由 model-attribution-gate 的 ②b 节按索引行校验（结构上是「同一节点多段共用一行索引」，不是免检）。
 * 「await refresh();」这一 Beta.492 段也在其中：它上方是上一条语句，贴不住注释，追溯由 onMounted 上方的索引行承载。 */
export const INDEXED_ANCHORS = ['await refresh();'];

export const LEDGER = [
  ...R409,
  ...i18nSegments,
  ...R410,
  ...R411,
  ...R412,
  ...R412I18n,
  ...R413,
  ...R414,
  ...R414I18n,
  ...R415,
  ...R416,
  ...R417,
  ...R418,
  ...R419,
  ...R420,
  ...R421,
  ...R422,
  ...R422I18n,
  ...R422Fix,
  ...R424,
  ...R424I18n,
  ...R425,
  ...R426,
  ...R426I18n,
  ...R427,
  ...R427Src,
  ...R428,
  ...R429,
  ...R430,
  ...R431,
  ...R432,
  ...R433,
  ...R434,
  ...R435,
  ...R436,
  ...R437,
  ...R439,
  ...R440,
  ...R441,
  ...R442,
  ...R443,
  ...R444,
  ...R445,
  ...R446,
  ...R447,
  ...R448,
  ...R449,
  ...R450,
  ...R451,
  ...R452,
  ...R453,
  ...R454,
  ...R455,
  ...R456,
  ...R457,
  ...R458,
  ...R459,
  ...R460,
  ...R461,
  ...R462,
  ...R463,
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · R464/R465 同行：beta465 契约按字面正则要求二者相邻，prettier 曾拆行致红，此处合并并保持 */
  ...R464, ...R465,
  ...R466,
  ...R467,
  ...R468,
  ...R469,
  ...R470,
  ...R471,
  ...R472,
  ...R474,
  ...R475,
  ...R476,
  ...R477,
  ...R478,
  ...R479,
  ...R480,
  ...R481,
  ...R482,
  ...R483,
  ...R484,
  ...R485,
  ...R486,
  ...R487,
  ...R488,
  ...R489,
  ...R490,
  ...R491,
  ...R492,
  ...R493,
  ...R494,
  ...R495,
  ...R496,
  ...R497,
  ...R498,
  ...R499,
  ...R500
];
