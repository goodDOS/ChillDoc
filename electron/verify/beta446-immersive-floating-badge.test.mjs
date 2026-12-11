/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.446 · 新建契约：沉浸模式重构 + 分区 badge 实时更新
 *
 * 【用户反馈 2026-12-03】三点（附两张截图 + @UI设计系统）：
 *   ① 「新建文档旁边的分区 badge 要实时更新」—— 切分区下拉后 badge 不变；
 *   ② 「沉浸模式应当只保留悬浮写作工具栏与写作板，不要有其它模块」—— 截图里字段卡还在；
 *   ③ 「写作背景色应与非沉浸模式一致」—— 截图里沉浸态是彩色渐变，非沉浸是纸色卡片。
 *
 * 【联网对齐「沉浸模式」定义】（MarginNote / WPS 官方手册一致）：
 *   隐藏一切与当前内容无关的界面元素，仅保留核心编辑区与工具栏，消除视觉干扰、
 *   最大化屏幕利用。故字段卡、元信息卡在沉浸态必须消失，工具栏悬浮、写作板铺满。
 *
 * 【根因】
 *   badge：regionName 取 post.region_id / tabParams.regionId，与下拉绑的 form.regionId 脱钩。
 *   字段卡：隐藏选择器 .card-stack + .card-stack 选不中 FieldRenderer（其根是 .card），落空。
 *   背景：沉浸 .editor-area 是 transparent，露出 body 的 --bg-gradient 彩色渐变。
 *
 * 【修复】
 *   1. regionName 改读 draftRegionId（= form.regionId），下拉切换即重算。
 *   2. FieldRenderer 根加语义类 .fields-side，沉浸态用它隐藏。
 *   3. .app-shell.immersive 背景 var(--surface) 盖掉渐变；.editor-area 用 var(--surface)。
 *   4. 工具栏 .editor-bar 改悬浮胶囊（详见 beta432 第 3 节）。
 *
 * 【本契约守什么（结构化判据，非关键词假绿）】
 *   1. regionName 函数体读 draftRegionId，不再读 post.region_id / tabParams.regionId 决定区域名。
 *   2. FieldRenderer 模板根带 fields-side 语义类；base.css 沉浸隐藏规则用 .fields-side。
 *   3. .app-shell.immersive 规则体有 background: var(--surface)（整窗纸色盖渐变）。
 *   4. 沉浸 .editor-area 背景 var(--surface)（与非沉浸一致，非 transparent）。
 *
 * 运行：node electron/verify/beta446-immersive-floating-badge.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const pv = stripComments(read('src/pages/PostView.vue'));
const fr = stripComments(read('src/components/post/FieldRenderer.vue'));
const base = stripComments(read('src/styles/base.css'));

/* 取某选择器规则体（行首锚定，避免命中沉浸派生块） */
const rule = (sel, css = base) => {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp('^' + esc + '\\s*\\{([\\s\\S]*?)\\}', 'm').exec(css);
  return m ? m[1] : '';
};

section('1. 分区 badge 实时更新：regionName 读 form.regionId 权威源');
{
  /* 抓 regionName 的 computed 函数体 */
  const m = /const\s+regionName\s*=\s*computed\(\s*\(\)\s*=>\s*\{([\s\S]*?)\}\s*\)/.exec(pv);
  ok(!!m, '★ 能定位 regionName = computed(() => {...}) 函数体');
  const body = m ? m[1] : '';
  ok(/draftRegionId\.value/.test(body), '★★ 区域名读 draftRegionId.value（= form.regionId，下拉切换即重算）');
  ok(!/post\.value\.region_id/.test(body), '★ 不再从 post.region_id 取（编辑态切下拉不更新）');
  ok(!/tabParams\.regionId/.test(body), '★ 不再从 tabParams.regionId 取（新建态切下拉不更新）');
  /* 下拉 v-model 仍绑 form.regionId —— 单一权威源 */
  ok(/v-model="form\.regionId"/.test(pv), '★ 分区下拉 v-model 绑 form.regionId（与 badge 同源）');
}

section('2. 字段卡沉浸态真正隐藏：语义类 .fields-side');
{
  ok(/class="card fields-side"/.test(fr), '★★ FieldRenderer 根带 fields-side 语义类');
  /* 抓「选择器 + 规则体」完整片段（含 .fields-side 选择器文本） */
  const at = base.indexOf('.app-shell.immersive .edit-layout > .card-stack > .meta-card');
  const hideRaw = base.slice(at, at + 230);
  ok(/display:\s*none/.test(hideRaw), '★ 隐藏规则体含 display:none');
  ok(/\.fields-side\s*\{[^}]*display:\s*none/.test(hideRaw), '★★ 隐藏规则用 .fields-side 语义类（旧 .card-stack + .card-stack 选不中 .card 根）');
  /* 回归守卫：旧脆弱选择器不得回来 */
  ok(!/\.card-stack \+ \.card-stack\s*\{[^}]*display:\s*none/.test(base), '★ 旧「.card-stack + .card-stack」隐藏选择器已移除（防回归）');
}

section('3. 整窗纸色：沉浸窗口盖掉 body 渐变');
{
  const shell = rule('.app-shell.immersive');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.446 · 整窗纸色判据：沉浸窗口背景 var(--surface) 盖掉 body 彩色渐变（台账锚点） */
  ok(/background:\s*var\(--surface\)/.test(shell), '★★ .app-shell.immersive 背景 var(--surface)（纯色纸底盖掉 body 彩色渐变）');
  const ea = rule('.app-shell.immersive .editor-area');
  ok(/background:\s*var\(--surface\)/.test(ea), '★★ 沉浸写作区背景 var(--surface)，与非沉浸 .editor-area 同色');
  const normalEa = rule('.editor-area');
  const normalBg = /background:\s*(var\(--surface\))/.exec(normalEa);
  ok(!!normalBg, '★ 非沉浸 .editor-area 底色也是 var(--surface)（两态同源，用户要的「一致」）');
  ok(!/background:\s*transparent/.test(ea), '★ 沉浸写作区不再 transparent（否则露渐变）');
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.477 · 哨兵判据随「胶囊改流内 + 支持换行」更新：
 * 本节意图是「胶囊视觉主体没被误删」，不应锁具体定位方式（absolute 已改流内）与圆角数值（999px 已改 --radius-lg）；
 * 改判「阴影令牌 + 圆角令牌」两个视觉特征，误删胶囊仍会报红。 */
section('4. 交叉哨兵：居中胶囊仍在（beta432 主场，此处防误删）');
{
  const bar = rule('.app-shell.immersive .editor-bar');
  ok(/box-shadow:\s*var\(--shadow-lg\)/.test(bar), '胶囊阴影仍在（视觉主体未丢）');
  ok(/border-radius:\s*var\(--radius-lg\)/.test(bar), '胶囊圆角仍在（Beta.477 改 --radius-lg，仍是圆角）');
}

done();
