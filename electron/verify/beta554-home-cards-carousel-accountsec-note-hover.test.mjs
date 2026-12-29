/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 新建契约：
 *   1. 首页状态卡最多两排 + 轮播（超出第 7 张进第 2 页，只多一列/卡）+ 底部轮播按钮（当前页高亮）+ 拖拽排序（持久化 home.cardOrder）
 *   2. 账户安全卡片（第 7 张）：账户 / 绑定本机 / 安全问答 / 操作码 / 最近登录
 *   3. 便签创建日期显示 + 色选收进展开面板（.note-color-btn + .color-pop）
 *   4. 全站 hover 阴影统一 --hover-shadow（浅色浅阴影 / 深色高对比 / wire 为 none），可点卡片统一消费
 *
 * 概念对齐（concept-web-align）：
 *   触控① Carousel 轮播：下一页/上一页 + 页码点 + aria-current 当前页。
 *   拖拽排序：HTML5 DnD，settings 持久化（同 nav.layout 先例）。
 *   Hover elevation：可点卡片一致 hover 阴影，主题变量化，wire 例外。
 *
 * 运行：node electron/verify/beta554-home-cards-carousel-accountsec-note-hover.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.554 · 断言夹具（ok/section/done） */
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const statCards = read('src/components/home/StatCards.vue');
const themes = read('src/styles/themes.css');
const components = read('src/styles/components.css');
const notesBoard = read('src/components/home/NotesBoard.vue');

/* ============ 1. 首页状态卡：最多两排 + 轮播 + 拖拽排序 ============ */
section('1. 首页状态卡两排轮播 + 拖拽排序');
{
  ok(/\.dash-viewport\s*\{/.test(statCards), '★ 新增 .dash-viewport 裁切视窗（轮播）');
  ok(/\.dash-nav\s*\{/.test(statCards) && /\.dash-dot\s*\{/.test(statCards), '★ 底部轮播控制条 .dash-nav + 页码点 .dash-dot');
  ok(/\.dash-dot\.on\s*\{/.test(statCards), '★ 当前页点高亮 .dash-dot.on');
  ok(/:aria-current="page === i - 1 \? 'true' : undefined"/.test(statCards), '★ 页码点 aria-current 标注当前页');
  ok(/t\('home\.carouselPrev'\)/.test(statCards) && /t\('home\.carouselNext'\)/.test(statCards), '轮播上一页/下一页按钮');
  ok(/v-if="pageCount > 1"/.test(statCards), '仅当页数 > 1 时显示轮播控制');
  ok(/grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/.test(statCards), '★ 宽屏 3 列（每页 3×2=6 卡）');
  ok(/perPage = ref\(6\)/.test(statCards) && /perPage\.value = w <= 520 \? 2 : w <= 820 \? 4 : 6/.test(statCards), '★ 每页张数随断点：宽 6 / 中 4 / 小 2（最多两排）');
  ok(/isOnPage\(key\)\s*\{\s*const i = orderOf\(key\);\s*return i >= page\.value \* perPage\.value/.test(statCards), '★ isOnPage 按页偏移控制卡片显隐');

  // 拖拽排序
  ok(/draggable="true"/.test(statCards), '★ 卡片可拖拽（draggable=true）');
  ok(/@dragstart="onDragStart\(\$event, 'docs'\)"/.test(statCards), '卡片绑定 dragstart');
  ok(/@drop\.prevent="onDrop\(\$event, 'docs'\)"/.test(statCards), '卡片绑定 drop');
  ok(/function onDrop\(/.test(statCards) && /cardOrder\.value = arr/.test(statCards), '★ 放下即更新卡片顺序');
  ok(/A\.setSetting\(\{ k: 'home\.cardOrder', v: cardOrder\.value \}\)/.test(statCards), '★ 顺序持久化到设置 home.cardOrder');
  ok(/A\.settingsAll\(\)/.test(statCards) && /home\.cardOrder/.test(statCards), '挂载时读回顺序');
  const settings = read('electron/db/settings.js');
  ok(/'home\.cardOrder'/.test(settings), '★ SETTING_KEYS 登记 home.cardOrder（否则写入被拒→顺序丢）');
}

/* ============ 2. 账户安全卡片 ============ */
section('2. 账户安全卡片（第 7 张）');
{
  const meta = read('src/components/home/statMeta.js');
  ok(/accountSec:\s*\{\s*title:\s*'home\.accountSec',\s*icon:\s*'shield'\s*\}/.test(meta), '★ STAT_META 新增 accountSec（shield 图标）');
  const icons = read('src/components/icon-antd.js');
  ok(/\bshield:\s*\{/.test(icons), '图标库已含 shield（gen-icons 产物）');
  ok(/const CARD_KEYS = \['docs', 'usage', 'clean', 'login', 'security', 'lan', 'accountSec'\]/.test(statCards), '★ 默认卡片顺序含第 7 张 accountSec');
  ok(/class="panel acct"/.test(statCards), '模板新增账户安全卡 section');
  ok(/t\('home\.acctCurrent'\)/.test(statCards) && /t\('home\.acctMacBind'\)/.test(statCards), '卡内展示 当前账户 / 绑定本机');
  ok(/t\('home\.acctSecurityQa'\)/.test(statCards) && /t\('home\.acctOpCode'\)/.test(statCards), '卡内展示 安全问答 / 操作码');
  ok(/t\('home\.acctLastLogin'\)/.test(statCards), '卡内展示 最近登录');
  ok(/A\.opcodeStatus\(\)/.test(statCards) && /A\.hasSecurity\(/.test(statCards), '★ 账户安全数据来自 opcodeStatus + hasSecurity');
  const sd = read('src/components/home/StatDetail.vue');
  ok(/dk === 'accountSec'/.test(sd), '★ StatDetail 有 accountSec 详情分支');
}

/* ============ 3. 便签创建日期 + 色选面板 ============ */
section('3. 便签创建日期 + 色选收进展开面板');
{
  ok(/import \{[^}]*dateOnly[^}]*\} from '\.\.\/\.\.\/utils\/timefmt'/.test(notesBoard), '导入 dateOnly');
  ok(/class="note-date"/.test(notesBoard), '★ 便签卡渲染创建日期 .note-date');
  ok(/dateOnly\(n\.created_at\)/.test(notesBoard), '★ 日期取 n.created_at');
  ok(/\.note-date\s*\{/.test(notesBoard), '.note-date 样式存在');
  // 色点收进面板
  ok(/NOTE_COLORS = \[/.test(notesBoard), 'NOTE_COLORS 唯一来源保留');
  ok(/class="note-color-btn"/.test(notesBoard), '★ 色板按钮 .note-color-btn');
  ok(/class="color-pop"/.test(notesBoard), '★ 展开色板面板 .color-pop');
  ok(/colorOpenId/.test(notesBoard) && /toggleColor\(/.test(notesBoard) && /pickColor\(/.test(notesBoard), '色板开合 + 选色逻辑');
  ok(/\.color-pop\s*\{/.test(notesBoard) && /\.note-color-btn\s*\{/.test(notesBoard), '色板面板/按钮样式');
  // 不再常显 6 色点（.dots 已不再是常显色点组）
  ok(!/class="dots"/.test(notesBoard), '★ 反向锁：常显 .dots 色点组已移除（收进面板）');
}

/* ============ 4. 全站 hover 阴影统一 ============ */
section('4. 全站 hover 阴影统一 --hover-shadow');
{
  ok(/--hover-shadow:\s*0 6px 18px/.test(themes), '★ :root 浅色默认 --hover-shadow');
  ok(/\[data-theme='cs16'\][\s\S]*?--hover-shadow:/.test(themes), '★ cs16 深色块定义高对比 --hover-shadow');
  ok(/\[data-theme='dark'\][\s\S]*?--hover-shadow:/.test(themes), 'dark 定义 --hover-shadow');
  ok(/\[data-theme='halflife'\][\s\S]*?--hover-shadow:/.test(themes), 'halflife 定义 --hover-shadow');
  ok(/\[data-theme='dusk'\][\s\S]*?--hover-shadow:/.test(themes), 'dusk 定义 --hover-shadow');
  ok(/\[data-theme='wire'\][\s\S]*?--hover-shadow:\s*none/.test(themes), '★ wire 主题 --hover-shadow: none（用户明确除外）');
  // 消费统一
  ok(/\.panel:hover\s*\{[\s\S]*?box-shadow:\s*var\(--hover-shadow\)/.test(statCards), '★ 状态卡 hover 用 --hover-shadow');
  ok(/\.note-card:hover\s*\{[\s\S]*?box-shadow:\s*var\(--hover-shadow\)/.test(notesBoard), '★ 便签卡 hover 用 --hover-shadow');
  ok(/\.r-item:hover\s*\{[\s\S]*?box-shadow:\s*var\(--hover-shadow\)/.test(read('src/components/home/RecentPosts.vue')), '★ 最近文档 hover 用 --hover-shadow');
  ok(/\.lift:hover\s*\{[\s\S]*?box-shadow:\s*var\(--hover-shadow\)/.test(components), '★ 公共 .lift hover 统一 --hover-shadow');
}

/* ============ 5. i18n 12 语 ============ */
section('5. i18n 12 语新增键齐全');
{
  const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'es', 'it', 'ar', 'is'];
  const KEYS = ['accountSec', 'acctCurrent', 'acctMacBind', 'acctSecurityQa', 'acctOpCode', 'acctLastLogin', 'noteCreated', 'noteColorPick', 'carouselPrev', 'carouselNext', 'carouselPage'];
  for (const l of LANGS) {
    const src = read(`src/i18n/parts/home.${l}.js`);
    const missing = KEYS.filter(k => !new RegExp(`\\b${k}:\\s*['"]`).test(src));
    ok(missing.length === 0, `home.${l} 新增 11 键齐全${missing.length ? '（缺 ' + missing.join(',') + '）' : ''}`);
  }
  const cn = read('src/i18n/parts/home.zh-CN.js');
  ok(/accountSec:\s*'账户安全'/.test(cn), '★ zh-CN accountSec 文案');
  ok(/carouselPrev:\s*'上一页'/.test(cn), '★ zh-CN carouselPrev 文案');
  const tw = read('src/i18n/parts/home.zh-TW.js');
  ok(/accountSec:\s*'賬戶安全'/.test(tw), '★ zh-TW 繁体转写正确');
}

done();
