/**
 * Beta.390：收藏夹页面结构对齐大区页。
 *
 * 用户原话：「收藏夹的页面结构应当与大区页面一致」。
 *
 * 差异不是皮肤，而是**信息模型**：大区页把文档当卡片（标题 + 摘要 + 分区/分类 +
 * 作者 + 时间），收藏夹却把文档当设置项（一行标题 + 一个时间）。同一份内容在同
 * 一个应用里要有同一套扫读方式，否则用户得为每个页面各记一套。
 *
 * ★ 本文件不全是静态匹配：buildWhere 是纯函数（不触库），直接喂参数断言 SQL 与
 *   绑定值。收藏夹这条链路最危险的退化是「ids 全非法 → 丢掉 IN 条件 → 返回整库」，
 *   这种 bug 只 grep 关键字是看不出来的（条件确实"提到了 ids"）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();
const require = createRequire(import.meta.url);

/* 剥注释再断言：负向断言（「不要再出现 fav-row」）会被解释用的注释打成假红。 */
function stripComments(src) {
  return src.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/* 取某个选择器的规则体（花括号配对），用于断言 .empty.card 的内边距只有一个来源。 */
function ruleBody(src, header) {
  const i = src.indexOf(header);
  if (i < 0) return '';
  let start = src.indexOf('{', i);
  if (start < 0) return '';
  let depth = 0;
  for (let j = start; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') {
      depth--;
      if (depth === 0) return src.slice(start + 1, j);
    }
  }
  return '';
}

const fav = stripComments(read('src/pages/FavoritesPage.vue'));
const region = stripComments(read('src/pages/RegionView.vue'));
const dbPosts = read('electron/db/posts.js');
const ipcPosts = read('electron/ipc/posts.js');
const baseCss = read('src/styles/base.css');
const { buildWhere } = require('../../electron/db/posts.js');

/* ───────────────── ① 结构：文档卡片网格 ───────────────── */
section('① 收藏夹用文档卡片网格（与大区页同构）');
ok(/from '\.\.\/components\/PostCard\.vue'/.test(fav), 'FavoritesPage 复用 PostCard');
ok(/<div class="grid grid-2">/.test(fav), '列表容器是全局 .grid.grid-2（与大区页同一条栅格）');
ok(/<PostCard\b/.test(fav), '每条收藏用 PostCard 渲染（标题/摘要/分区/作者/时间）');
ok(!/class="fav-row/.test(fav) && !/class="fav-list"/.test(fav), '旧的细行清单（fav-row / fav-list）已退场');
ok(/class="section-title"/.test(fav) && /region\.docList/.test(fav), '分节标题复用它处同一条「文档列表（n）」文案，不另存一份');
ok(/class="empty card"/.test(fav), '空态与大区页同为 .empty.card');
ok(
  /\.fav-cell :deep\(\.card\)[\s\S]{0,40}?height:\s*100%/.test(fav),
  '卡片高度传下去（多包一层定位容器后仍与栅格等高，否则同行一高一矮）'
);

/* ───────────────── ② 数据：按 id 批量取 ───────────────── */
section('② 收藏夹按 id 批量取文档（不逐条拉详情）');
const postsCall = (/A\.posts\(\{[\s\S]{0,300}?\}\)/.exec(fav) || [''])[0];
ok(/ids/.test(postsCall), 'A.posts 传 ids 批量取');
ok(/anyStatus:\s*true/.test(postsCall), 'anyStatus: true —— 收藏夹允许收藏草稿');
ok(/limit:\s*ids\.length/.test(postsCall), 'limit 取 ids 长度（不拉整库）');
ok(!/A\.post\(\{/.test(fav), '不再逐条 A.post({ id })（N 次 IPC）');
ok(/postsById\[it\.id\]/.test(fav), '模板按收藏顺序取回文档（postsById[it.id]），不被 SQL 排序打乱');

/* ───────────────── ③ 查询：单一 SELECT + 兜底 ───────────────── */
section('③ 后端按 id 取文档（复用同一个 SELECT）');
ok(/f\.ids/.test(dbPosts), 'listPosts 的筛选条件支持 ids');
ok(/p\.id IN \(\$\{ids\.map\(\(\) => '\?'\)\.join\(','\)\}\)/.test(dbPosts), '用占位符拼 IN（id 不进 SQL 文本）');
ok(/slice\(0,\s*500\)/.test(dbPosts), 'ids 上限 500（与收藏上限同量级）');
ok(/where\.push\('1=0'\)/.test(dbPosts), '空/非法 ids 用 1=0 兜底（否则会退化成整库）');
ok(/anyStatus/.test(dbPosts), 'anyStatus 可跳过默认的 published 过滤');
ok(/ids:\s*p\.ids/.test(ipcPosts) && /anyStatus:\s*p\.anyStatus/.test(ipcPosts), 'post:list 透传 ids / anyStatus');

/* ───────────────── ④ 纯函数行为 ───────────────── */
section('④ buildWhere 行为（直接断言 SQL 与绑定值）');
ok(typeof buildWhere === 'function', 'buildWhere 已导出（纯函数，不触库）');
if (typeof buildWhere === 'function') {
  const empty = buildWhere({ ids: [] });
  ok(/1=0/.test(empty.sql) && empty.params.length === 0, 'ids 为空 → 1=0，不会返回整库');
  const dirty = buildWhere({ ids: ['abc', 0, -3, null] });
  ok(/1=0/.test(dirty.sql), 'ids 全非法 → 1=0（脏数据不等于「不过滤」）');
  const two = buildWhere({ ids: [12, '34'] });
  ok(/p\.id IN \(\?,\?\)/.test(two.sql), '两个合法 id → 两个占位符');
  ok(two.params.includes(12) && two.params.includes(34), 'id 被规整为数字后绑定');
  const pub = buildWhere({ ids: [1] });
  ok(/p\.status='published'/.test(pub.sql), '默认仍只取已发布（其它调用方语义不变）');
  const any = buildWhere({ ids: [1], anyStatus: true });
  ok(!/p\.status/.test(any.sql), 'anyStatus=true 不追加状态条件（草稿也能被收藏）');
  const draft = buildWhere({ ids: [1], status: 'draft' });
  ok(/p\.status=\?/.test(draft.sql) && draft.params.includes('draft'), '显式 status 仍然生效');
}

/* ───────────────── ⑤ 批量整理 ───────────────── */
section('⑤ 批量整理还在，只是长在卡片上');
ok(/function onOpen\(it\)[\s\S]{0,200}?selectMode\.value[\s\S]{0,100}?togglePick/.test(fav), '批量态点卡片 = 勾选（不跳转）');
ok(/<input type="checkbox"[\s\S]{0,220}?:aria-label="nameOf\(it\)"/.test(fav), '勾选框有可读名称（aria-label 取文档标题）');
ok(/allInPage/.test(fav) && /pageIds/.test(fav), '全选仍只针对当前页');
ok(/<Pager/.test(fav) && /usePageSize/.test(fav), '分页仍是共享 Pager + usePageSize');

/* ───────────────── ⑥ 大区页补分页 ───────────────── */
section('⑥ 大区页补上分页（同类列表同一规矩）');
ok(/from '\.\.\/components\/Pager\.vue'/.test(region), 'RegionView 引入共享 Pager');
ok(/usePageSize/.test(region), 'RegionView 复用 usePageSize');
ok(
  /limit:\s*pageSize\.value/.test(region) && /offset:\s*\(page\.value - 1\) \* pageSize\.value/.test(region),
  '列表请求带 limit/offset'
);
ok(/<Pager/.test(region) && /:pages="totalPages"/.test(region), 'Pager 绑定 totalPages');
ok(/region\.docList', \{ n: total \}/.test(region), '分节标题显示筛选后的总数（不是当页条数）');
ok(/function applyFilter\(\)[\s\S]{0,100}?page\.value = 1/.test(region), '筛选变化回到第 1 页');

/* ───────────────── ⑦ 空态样式单一来源 ───────────────── */
section('⑦ 空态卡片内边距单一来源');
ok(/padding:\s*34px/.test(ruleBody(baseCss, '.empty.card')), 'base.css 定义 .empty.card 的 34px 内边距');
ok(!/style="padding:\s*34px"/.test(region), 'RegionView 不再写行内 padding');

done();
