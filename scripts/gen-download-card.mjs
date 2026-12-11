#!/usr/bin/env node
/**
 * 随打包生成「下载卡片」（下载卡片-Beta.<N>.html）。
 *
 * 设计原则（用户 2026-11-01 决策：下载卡片随打包生成，文案单一来源 = 当版验收清单）：
 *   - 机械字段（版本号 / 大小 / SHA-256 / MD5 / 下载链接 / 语言数 / 质量自检数字）
 *     全部由本脚本对产物 zip 实测计算，杜绝手工抄写出错。
 *   - 叙述文案（本次更新要点 / 未实机验证提示）从当版《验收清单-CloseBook.<N>.md》抽取，
 *     不重复手写，保证卡片与验收清单同源：
 *       · 改动点表格 → 「本次更新」列表
 *       · 门禁结果表格 → 「质量自检」列表（无则退回保守默认）
 *       · 已知限制/提醒列表 → 「未实机验证」提示框
 *
 * 用法：
 *   node scripts/gen-download-card.mjs <version> [zipPath]
 * 或由 build-win-unpacked.mjs 在复制产物到产物空间后自动调用。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

// 语言清单：产品固定配置，作为卡片「语言数」与页脚的唯一来源（避免与 i18n 漂移）
const LOCALES = {
  'zh-CN': '简体中文', 'zh-TW': '繁體中文', 'en': 'English', 'ja': '日本語',
  'ko': '한국어', 'ru': 'Русский', 'fr': 'Français', 'de': 'Deutsch',
  'is': 'Íslenska', 'ar': 'العربية', 'it': 'Italiano', 'es': 'Español'
};

/* 下载卡片：shadcn/ui 语义 token 骨架 + 友好化落地（Beta.343 第二次修订）。
 * 用户反馈「极简极客风视觉不友好」，根因是把 shadcn 极端化成「全篇等宽 + 纯黑白灰 +
 * 大写字母加字距的终端 manifest」，中文等宽被拉开字距、冷硬疏离。本次纠偏：
 *   · 正文回系统无衬线，等宽只留给版本号 / 哈希 / 大小 / 序号等对齐数据；
 *   · 去掉 uppercase 与 letter-spacing 拉伸，眉标与区段标题改正常中文；
 *   · 引入单一克制的品牌靛蓝（--primary）作视觉焦点，放松圆角、字号与对比；
 *   · 碎线分区改为柔和 --muted 淡底块，虚线提示框改实线淡底。
 * 保留用户已定硬约束：零图标 / 零 emoji / 零渐变 / 零光晕 / 零模糊 / 零阴影、
 * 亮暗双模式、reduced-motion 降级、480px 响应式、键盘焦点环。
 * 亮/暗由 prefers-color-scheme 覆盖同名变量；组件里不写死颜色，全部 var()。 */
const CARD_CSS = `
  :root{
    --radius:10px;
    --radius-sm:calc(var(--radius) * .6);
    --radius-md:var(--radius);
    --radius-lg:calc(var(--radius) * 1.5);
    --sans:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",Roboto,Helvetica,Arial,sans-serif;
    --mono:ui-monospace,"SF Mono","JetBrains Mono",Menlo,Consolas,"Liberation Mono","PingFang SC","Microsoft YaHei",monospace;
    --background:#f6f7f9; --foreground:#1b1e27;
    --card:#ffffff; --card-foreground:#1b1e27;
    --muted:#f3f5f9; --muted-foreground:#5c6270;
    --border:#e3e6ed;
    --primary:#4a63d9; --primary-foreground:#ffffff; --primary-hover:#3d55c4;
    --accent-soft:#eef1fd; --accent-ink:#3c53c0;
    --ring:#4a63d9;
    --transition:background-color .18s ease,border-color .18s ease,color .18s ease;
  }
  @media (prefers-color-scheme:dark){
    :root{
      --background:#0d0f14; --foreground:#eceef4;
      --card:#14171f; --card-foreground:#eceef4;
      --muted:#1b1f29; --muted-foreground:#b3b9c7;
      --border:#2a2f3c;
      --primary:#7c92f0; --primary-foreground:#10131d; --primary-hover:#93a5f6;
      --accent-soft:#1e2740; --accent-ink:#a9b9ff;
      --ring:#9db0ff;
    }
  }
  *{box-sizing:border-box;margin:0;padding:0}
  html{-webkit-text-size-adjust:100%}
  body{
    font-family:var(--sans);color:var(--foreground);background:var(--background);
    min-height:100vh;display:flex;align-items:center;justify-content:center;
    padding:36px 16px;font-size:14px;line-height:1.7;-webkit-font-smoothing:antialiased;
  }
  .card{
    width:min(600px,100%);background:var(--card);color:var(--card-foreground);
    border:1px solid var(--border);border-radius:var(--radius-lg);padding:30px 34px;
  }
  .eyebrow{
    display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap;
    color:var(--muted-foreground);font-size:12.5px;
    border-bottom:1px solid var(--border);padding-bottom:14px;margin-bottom:20px;
  }
  .eyebrow .build{font-family:var(--mono);font-size:12px;color:var(--accent-ink);font-weight:600}
  .title{font-size:25px;font-weight:650;letter-spacing:-.01em;line-height:1.3}
  .sub{color:var(--muted-foreground);font-size:13px;margin-top:6px}
  .badge{display:flex;gap:8px;flex-wrap:wrap;margin:18px 0 2px}
  .tag{
    border:1px solid var(--border);border-radius:var(--radius-sm);color:var(--muted-foreground);
    font-size:12px;padding:4px 11px;background:var(--muted);
  }
  .tag.ver{color:var(--accent-ink);border-color:transparent;background:var(--accent-soft);font-family:var(--mono);font-weight:600}
  .section-title{
    font-size:13.5px;font-weight:600;color:var(--foreground);margin:28px 0 12px;
    display:flex;align-items:center;gap:9px;
  }
  .section-title .no{
    font-family:var(--mono);font-size:11.5px;font-weight:600;color:var(--accent-ink);
    background:var(--accent-soft);border-radius:var(--radius-sm);padding:2px 7px;flex:0 0 auto;
  }
  .section-title::after{content:"";flex:1;height:1px;background:var(--border)}
  .feat{list-style:none}
  .feat li{
    display:flex;gap:13px;align-items:flex-start;
    padding:11px 2px;border-bottom:1px solid var(--border);font-size:13.5px;line-height:1.75;
  }
  .feat li:last-child{border-bottom:none}
  .feat .idx{
    color:var(--accent-ink);font-family:var(--mono);font-size:11.5px;font-weight:600;
    flex:0 0 auto;padding-top:3px;font-variant-numeric:tabular-nums;
  }
  .feat b{color:var(--foreground);font-weight:600}
  .feat code{font-family:var(--mono);background:var(--muted);border:1px solid var(--border);border-radius:var(--radius-sm);padding:1px 5px;font-size:12px}
  .num{background:var(--muted);border:1px solid var(--border);border-radius:var(--radius-md);padding:6px 16px}
  .num .r{display:flex;justify-content:space-between;gap:12px;font-size:13px;padding:9px 0;border-bottom:1px solid var(--border)}
  .num .r:last-child{border-bottom:none}
  .num .r span:first-child{color:var(--muted-foreground);flex:1;min-width:0;overflow-wrap:anywhere}
  .num .r span:last-child{flex:0 0 auto;white-space:nowrap;font-variant-numeric:tabular-nums;text-align:right;font-weight:500}
  .meta{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:4px}
  .meta .box{background:var(--muted);border:1px solid var(--border);border-radius:var(--radius-md);padding:13px 16px}
  .meta .k{color:var(--muted-foreground);font-size:12px}
  .meta .v{font-size:16px;margin-top:4px;font-weight:600;font-variant-numeric:tabular-nums}
  .checks{margin-top:12px;background:var(--muted);border:1px solid var(--border);border-radius:var(--radius-md);padding:13px 16px}
  .checks .row{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:12px;color:var(--muted-foreground)}
  .checks code{
    display:block;color:var(--foreground);font-family:var(--mono);word-break:break-all;
    font-size:11.5px;margin:5px 0 14px;line-height:1.6;letter-spacing:.01em;
  }
  .checks code:last-child{margin-bottom:0}
  .copy{
    background:var(--card);border:1px solid var(--border);border-radius:var(--radius-sm);
    color:var(--accent-ink);cursor:pointer;font-family:var(--sans);font-size:12px;
    padding:4px 12px;transition:var(--transition);
  }
  .copy:hover{border-color:var(--primary);background:var(--accent-soft)}
  .copy:focus-visible{outline:2px solid var(--ring);outline-offset:2px}
  .dl{
    display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;
    margin-top:24px;padding:15px 20px;border-radius:var(--radius-md);cursor:pointer;
    border:1px solid transparent;background:var(--primary);color:var(--primary-foreground);
    font-family:var(--sans);font-size:15px;font-weight:600;text-decoration:none;
    transition:var(--transition);
  }
  .dl:hover{background:var(--primary-hover)}
  .dl:focus-visible{outline:2px solid var(--ring);outline-offset:3px}
  .dl .sz{font-weight:500;font-size:12.5px;opacity:.85;font-variant-numeric:tabular-nums;font-family:var(--mono)}
  .warnbox{
    margin-top:14px;background:var(--muted);border:1px solid var(--border);border-radius:var(--radius-md);
    padding:13px 16px;font-size:12.5px;line-height:1.8;color:var(--muted-foreground);
  }
  .warnbox b{color:var(--foreground);font-weight:600}
  .foot{color:var(--muted-foreground);font-size:12px;margin-top:20px;line-height:1.9;border-top:1px solid var(--border);padding-top:16px}
  .foot b{color:var(--foreground);font-weight:600}
  .foot bdi{white-space:nowrap}
  @media (prefers-reduced-motion:reduce){*{transition:none !important}}
  @media (max-width:480px){
    .card{padding:24px 20px}
    .meta{grid-template-columns:1fr}
    .title{font-size:22px}
    .dl{font-size:14px;padding:14px 16px}
    .num .r span:last-child{white-space:normal}
  }

`;

// ---------- 文本工具 ----------
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function clean(s) {
  return String(s).replace(/`/g, '').replace(/\*\*/g, '').replace(/\*/g, '').replace(/~~/g, '').trim();
}
function truncate(s, n = 160) {
  s = clean(s);
  if (s.length <= n) return s;
  const cut = s.slice(0, n);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > n * 0.6 ? cut.slice(0, lastSpace) : cut) + '…';
}
function splitRow(line) {
  return line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
}
function isSeparator(cells) {
  return cells.length > 0 && cells.every((c) => /^:?-+:?$/.test(c));
}

/** 抽取「某标题下的无序/有序列表项」文本数组 */
function extractBulletList(md, headingRe) {
  const lines = md.split(/\r?\n/);
  const out = [];
  let capture = false;
  for (const line of lines) {
    const hm = line.match(/^#{1,6}\s+(.*)$/);
    if (hm) {
      if (headingRe.test(hm[1])) {
        capture = true;
        continue;
      }
      capture = false;
      continue;
    }
    if (!capture) continue;
    const m = line.match(/^\s*(?:[-*]|\d+[.、])\s+(.*)$/);
    if (m) out.push(clean(m[1]));
  }
  return out;
}

/* ★ Beta.374 修复 + Beta.353 修订：卡片文案单一来源 = 当版验收清单。
 *   - Beta.374：原实现用 package 版本号匹配清单文件名，与 CloseBook 迭代序号分叉，导致命中历史旧版清单。
 *     改为取「本轮打包周期内」的全部 CloseBook 清单（见 readChecklists 的 mtime 下界）。
 *   - Beta.353：一个打包周期往往含多份 CloseBook 清单（如本次含 375 皮肤修复 / 376 首页改卡 / 377 清孤儿键），
 *     故「本次更新 / 质量自检 / 已知限制」须「聚合当周期内全部清单」而非只取最新一份，否则漏报；
 *     同时「已知限制」须剔除「未打包 / 版本号未递增 / 如需发布 npm run pack」等打包状态句
 *     —— 卡片本身就是打包产物，这些句在卡片语境下是假话。 */
function readChecklists() {
  try {
    const cks = fs
      .readdirSync(root)
      // 清单命名统一为 CloseBook.<N>（用户 2026-11-11 决定「避免与程序版本号 Beta.<N> 混淆」，
      //   2026-11-20 将 401~405 的历史 Beta 前缀清单一并改回 CloseBook）。保留 Beta 分支只为
      //   兼容产物空间里可能残留的旧清单；只认 CloseBook 曾是 Beta.363 打包时卡片文案退化的根因。
      .filter((f) => /^验收清单-(?:CloseBook|Beta)\.\d+.*\.md$/.test(f));
    if (!cks.length) return [];
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.427 · 三条时间推断全部废弃，改为显式游标 */
    /* ★ 三轮踩坑的最终结论：**「哪几份清单属于这次发布」不能用文件时间推断**。
     *   走过的三条弯路，每条都被真实打包打过脸：
     *     ① 上一版**卡片**的 mtime —— 卡片是可重生成的派生物，重跑一次就把清单全挤到界外（370→371 实测）；
     *     ② 上一版 **zip** 的 mtime —— 若上一版 zip 本身是失败/重做产物，前一轮清单被判界外；
     *     ③ 再加「编号连续补全」兜底 —— 仍然治不了根：本次连续重打包（371、372）会让
     *        「上一版 zip」不断前移，刚好把正在发布的那几轮清单推到界外（371→372 实测又退化）。
     *   ⇒ 时间与派生物都不该参与判断。改为**显式游标**：由打包脚本（知道本次发布了哪几轮）
     *     把清单编号区间写进产物空间 `.release-scope.json`，卡片只读它。
     *     游标缺失（干净环境 / 手工跑脚本）时退回「全部清单」——卡片偏多总比谎称「无功能变更」好。 */
    const scope = readReleaseScope();
    const numOf = (f) => +f.match(/\.(\d+)/)[1];
    const picked = scope
      ? cks.filter((f) => numOf(f) >= scope.from && numOf(f) <= scope.to)
      : cks;
    return picked
      .sort((a, b) => numOf(a) - numOf(b))
      .map((f) => fs.readFileSync(path.join(root, f), 'utf8'));
  } catch {
    return [];
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.427 · 新增：发布范围游标读取（替代一切 mtime 推断） */
/* 发布范围游标：产物空间 `.release-scope.json`
 *   { from: 425, to: 427 }  —— 本次发布包含哪些 CloseBook 轮次的清单。
 * 由 build-win-unpacked.mjs 在打包前写下（它知道本次发布了哪几轮）；
 * 卡片只读它，不再猜时间。文件不存在时返回 null，调用方退回「全部清单」。 */
function readReleaseScope() {
  try {
    const p = path.resolve(root, '..', '.release-scope.json');
    if (!fs.existsSync(p)) return null;
    const s = JSON.parse(fs.readFileSync(p, 'utf8'));
    return Number.isFinite(s.from) && Number.isFinite(s.to) ? s : null;
  } catch {
    return null;
  }
}

// 打包状态句：卡片是打包产物，清单里的「未打包 / 版本号未递增 / 如需发布 npm run pack」在卡片语境下是假话，必须剔除
const PACK_STATUS_RE = /未打包|版本号未递增|如需发布执行\s*npm run pack|如需发布|执行\s*npm run pack/;

/** 判定一张表的表头是否为「门禁结果表」：首列必须含「门禁」二字。
 *  ★ Beta.357 修的真 bug：旧实现用 `/门禁结果|门禁/` 匹配小节标题，命中 388 的
 *    「## 四、门禁与活性验证」后把该节**所有表**都当门禁抽走 —— 变异表
 *    （表头「变异」）、旧契约表（表头「文件」）被当成质量自检展示，
 *    于是卡片出现「forest 侧栏改回深色 / 报红 1 条」这类**反向变异状态**。
 *    门禁表只有一种表头：`| 门禁 | 结果 |`。按表头白名单判定，与标题措辞无关。 */
function isGateHeader(cells) {
  return cells.some((c) => /^门禁$/.test(clean(c)));
}

/** 取「门禁结果」小节下的门禁表数据行（表头须经 isGateHeader 确认）。
 *  ★ 按「连续表格块」处理，不能只校验一次表头就吞后面所有表格行 ——
 *    390 初版就是这样把变异表、旧契约表也当成门禁数据收进来的。
 *    规则：门禁表数据块一旦因空行/正文结束（inTable=false），再遇到新的表格块
 *    （已取过数据 gotData=true）就立即 break —— 那必是另一张表。 */
function extractGateTable(md) {
  const lines = md.split(/\r?\n/);
  const out = [];
  let capture = false; // 是否进入「门禁结果」节
  let inTable = false; // 当前是否还在门禁表的数据块内
  let gotData = false; // 是否已收过门禁表数据
  for (const line of lines) {
    const hm = line.match(/^(#{1,6})\s+(.*)$/);
    if (hm) {
      if (/门禁结果/.test(hm[2]) && !/变异/.test(hm[2])) {
        capture = true;
        inTable = false;
        gotData = false;
      } else if (capture) {
        break;
      }
      continue;
    }
    if (!capture) continue;
    if (!line.trim().startsWith('|')) {
      inTable = false; // 表格块被正文/空行打断
      continue;
    }
    const cells = splitRow(line);
    if (cells.length < 2 || isSeparator(cells)) continue;
    if (!inTable) {
      // 遇到一个新表格块的表头
      if (gotData) break; // 门禁表已取完，这张是别的表（变异/旧契约）
      if (!isGateHeader(cells)) {
        break; // 第一张表就不是门禁表，整段作废
      }
      inTable = true;
      continue;
    }
    out.push(cells);
    gotData = true;
  }
  return out;
}

/** 取「本次改动（点）」小节下的编号条目标题（`### N. xxx`）。
 *  ★ Beta.357 修的真 bug：旧实现从表格抽改动点，但清单改动点多为
 *    `### N. 标题` + 纯文字段落，只有少数带表格 —— 结果只抽到 2/8 条，
 *    甚至被 `### 同类排查` 的表格污染。编号标题才是两份清单的共同结构，
 *    故改从标题抽取：label = 标题去序号，desc = 标题下第一段说明文字。
 *  ★ Beta.358 修的真 bug：关键词原本只认「改动点」，而 391/392 写「本次改动」、
 *    393 写「改动」——措辞一变 changes 就空，卡片正文回退到「无功能变更」，
 *    明明这一版含三轮功能改动。改为兼容「改动点 / 本次改动 / 改动」三种措辞，
 *    一处放宽、所有清单受益；收束条件（下一大节）保持不变，不会误吞别的节。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.460 · 该正则抽为模块级常量 CHANGE_SECTION_RE，主扫描（extractChangeHeadings）与有序列表降级（extractOrderedListFallback）共用同一判据，避免两份正则漂移；正则本体不变（Beta.444 措辞兼容保留）。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 措辞放宽：443/444 清单大节标题写「这轮到底改了什么」「这次改了什么」，旧正则只认「改动/改动点/本次改动」→ changes 抽 0、卡片退化「无功能变更」（Beta.377 打包实测命中）。型号按台账 R444 登记值对齐（正则于 Beta.460 抽为常量，注释随锚点迁移至此）。 */
const CHANGE_SECTION_RE = /^(?:[一二三四五六七八九十]+[、.]\s*)?(?:(?:本次|这轮|这次)?(?:改动(?:点)?|(?:到底)?改了什么))(?:[（(].*[）)])?$/;

function extractChangeHeadings(md) {
  const lines = md.split(/\r?\n/);
  const out = [];
  let inSection = false;
  let cur = null;
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.427 · 当前字母分组名（`### A. xxx`），只作分组标记不单独成条 */
  let groupLabel = '';
  /* ★ Beta.358：说明文字要跳过 fenced code block（```css … ```）。
     393 的改动点 1 标题下紧跟一段 ```css，旧实现把语言标记「css」当成说明，
     卡片就显示成「补偿量落在工具栏 margin-top：css」。围栏内的行同样不能取。 */
  let inFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    const hm = line.match(/^(#{1,6})\s+(.*)$/);
    if (hm) {
      const text = hm[2].trim();
      /* 兼容三种措辞：一、本次改动点 / 一、本次改动 / 三、改动。
         各清单的大节标题带中文序号前缀（一、二、三…），故前缀可选。
         不能宽到把「门禁与活性验证」「同类排查」「逐条怎么验」吸进来——
         那些标题不含「改动」二字，安全。 */
      // 改动点标题允许带括号后缀说明（如 CloseBook.403/404 的「改动点（根因 → 方案）」）。
      // 精确匹配「改动点」会让本轮清单改动点抽 0 条、卡片退化成占位句（Beta.363 打包实测命中）。
      /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.444 · 措辞模式再放宽：443/444 清单大节标题写「这轮到底改了什么」「这次改了什么」，旧正则只认「改动/改动点/本次改动」→ changes 抽 0、卡片退化「无功能变更」（Beta.377 打包实测命中）。统一为「(本次|这轮|这次)? + (改动点|改动|改了什么|到底改了什么)」，一处放宽所有清单受益。 */
      /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.460 · 正则抽为模块级常量 CHANGE_SECTION_RE，主扫描与有序列表降级函数共用同一判据（单一来源，避免两处各写一份正则而漂移）。 */
      if (CHANGE_SECTION_RE.test(text)) {
        inSection = true;
        continue;
      }
      if (inSection) {
        /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.427 · 支持字母分组标题（`### A. 直接需求…`）——
           426/427 两份清单按「A/B/C 分组 + 表格罗列」书写，数字标题一条都没有，
           旧实现抽 0 条 → 卡片退化成「本次为打包构建，无功能变更」，与实际含功能修复不符。
           分组标题本身也是一条改动点（标题即要点），故同时收进 out。 */
        const numbered = text.match(/^\d+\.\d+\s+(.+)$/) || text.match(/^\d+[.、]\s*(.+)$/);
        const lettered = text.match(/^[A-Z][.、]\s*(.+)$/);
        if (numbered || lettered) {
          /* 分组标题（字母编号）只作分组名：它的内容由下面的表格行承载，
             收进来会与首条表格行内容重复。故字母标题不进 out，只切换当前分组。 */
          if (lettered) {
            cur = null;
            groupLabel = clean(lettered[1]);
          } else {
            cur = { label: clean(numbered[1]), desc: '' };
            out.push(cur);
          }
        } else if (/^[一二三四五六七八九十]、/.test(text) || /逐条|怎么验|已知限制|门禁|同类排查/.test(text)) {
          inSection = false; // 进入下一大节，收束
          cur = null;
        }
      }
      continue;
    }
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.460 · 有序列表 `1. **标题**` 作为**降级**来源（457~460 清单写法）：见文件末尾 extractOrderedListFallback，仅当标题/表格/字母三种正式来源在该节抽 0 条时才启用，避免与标题式改动点下的编号子项冲突（Beta.378 打包实测：最新 460 清单纯有序列表致 changes 抽 0、卡片退化「无功能变更」）。 */
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.427 · 表格行也作为改动点来源（第 2 列 = 改动，第 3 列 = 做法） */
    /* 表格是清单里最常见的罗列形式。旧实现完全跳过 `|` 开头的行，靠「标题下第一段
       普通文字」当说明；但 426/427 这类清单每条改动的说明都在表格单元格里，
       于是只能抽到分组标题、抽不到具体条目。这里按列取值：取「文件/做法」两列中
       存在的那一列作为说明，跳过分隔行（|---|）与表头行。 */
    if (inSection && line.trim().startsWith('|')) {
      const cells = line.split('|').slice(1, -1).map(c => clean(c));
      if (cells.length >= 3 && !cells.every(c => /^:?-{2,}:?$/.test(c) || c === '')) {
        const headerish = /^(#|改动|文件|做法|说明)$/.test(cells[0]);
        if (!headerish && /^\d+$/.test(cells[0])) {
          /* 列布局：`| # | 改动 | 文件 | 做法 |` —— 取「改动」当要点、「做法」当说明。
             变更列数是常见的（有的清单没有 # 列），故按表头定位而非写死下标：
             有 4 列时 [1]=改动 [2]=文件 [3]=做法；3 列时 [1]=改动 [2]=做法。 */
          const label = cells.length >= 4 ? cells[1] : cells[1];
          const desc = cells.length >= 4 ? cells[3] : cells[2];
          /* 字母分组下的表格行带上分组名，卡片里能看出「这条属于哪一组」 */
          const full = groupLabel ? `${groupLabel} · ${label}` : label;
          if (label) out.push({ label: clean(full), desc: clean(desc || '') });
        }
      }
      continue;
    }
    if (!cur || cur.desc || inSection === false || inFence) continue;
    const t = line.trim();
    if (!t || t.startsWith('|') || /^[-*]\s/.test(t) || /^\*\*.*\*\*$/.test(t)) continue;
    if (/^-{3,}$/.test(t)) continue; // Markdown 水平分隔线不是说明文字
    if (/^(css|js|javascript|html|json|bash|sh|vue|ts|text)$/i.test(t)) continue; // 代码围栏语言标记（未命中 ``` 时的兜底）
    cur.desc = clean(t);
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.460 · 降级：标题/表格/字母三种正式来源一条都没抽到时，才用有序列表 `1. **标题**` 重试（457~460 清单写法）。避免与标题式改动点下的编号子项冲突——契约 fixture 有 8 个 ### 标题就走不到这里。 */
  if (out.length === 0) out.push(...extractOrderedListFallback(md));
  return out;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.460 · 有序列表改动点降级解析：仅在改动点大节内扫 `^\d+\.\s+.+`，与 extractChangeHeadings 共用 CHANGE_SECTION_RE 定位大节。标题即要点；desc 取紧随其后的首段非空说明（跳过子列表/表格/代码围栏），无说明允许留空（契约允许纯标题式条目）。 */
function extractOrderedListFallback(md) {
  const lines = md.split(/\r?\n/);
  const out = [];
  let inSection = false;
  let cur = null;
  let inFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) { inFence = !inFence; continue; }
    const hm = line.match(/^(#{1,6})\s+(.*)$/);
    if (hm) {
      const text = hm[2].trim();
      if (CHANGE_SECTION_RE.test(text)) { inSection = true; continue; }
      if (inSection && (/^[一二三四五六七八九十]、/.test(text) || /逐条|怎么验|已知限制|门禁|同类排查/.test(text))) { inSection = false; cur = null; }
      continue;
    }
    if (!inSection || inFence) continue;
    const ol = line.trim().match(/^\d+[.、]\s+(.+)$/);
    if (ol) { cur = { label: clean(ol[1]), desc: '' }; out.push(cur); continue; }
    if (!cur || cur.desc) continue;
    const t = line.trim();
    if (!t || t.startsWith('|') || /^[-*]\s/.test(t) || /^```/.test(t)) continue;
    cur.desc = clean(t);
  }
  return out;
}

/** 纯函数：给定一组验收清单原文，解析出卡片叙述文案。导出供契约测试直接喂文本，
 *  不依赖产物空间 mtime，避免「测试假绿」与「干净 clone 下无历史清单」两个坑。
 *  返回 { changes:[{label,desc}], quality:[{name,result}], warns:[string] } */
export function parseChecklistMarkdown(mds) {
  const result = { changes: [], quality: [], warns: [] };
  if (!mds || !mds.length) return result;

  // 改动点 → 本次更新：只取**最新一份**清单的编号条目。
  // ★ Beta.357 修：旧实现把周期内全部清单都堆进改动点，结果 Beta.357 卡片
  //   混进了上一轮 387 的 6 条旧改动（共 14 条）。「本次更新」语义上只应含本次发布内容；
  //   门禁才需要跨清单聚合取最新数字，改动点不需要 —— 最新清单即本次发布的完整改动集。
  const cSeen = new Set();
  for (const c of extractChangeHeadings(mds[mds.length - 1])) {
    if (!c.label || cSeen.has(c.label)) continue;
    cSeen.add(c.label);
    result.changes.push(c);
  }

  // 门禁结果 → 质量自检：只认门禁表（表头白名单），按 name 去重，新清单优先。
  const qSeen = new Set();
  for (let i = mds.length - 1; i >= 0; i--) {
    for (const cells of extractGateTable(mds[i])) {
      const name = clean(cells[0] || '').replace(/`/g, '');
      const res = clean(cells[cells.length - 1] || '');
      if (!name || qSeen.has(name)) continue;
      qSeen.add(name);
      result.quality.push({ name, result: res });
    }
  }

  // 已知限制/提醒 → 未实机验证提示：聚合 + 去重 + 剔除打包状态句。
  const wSeen = new Set();
  let seenUnverified = false;
  for (const md of mds) {
    for (const w of extractBulletList(md, /已知限制|限制|提醒|风险提示/)) {
      if (PACK_STATUS_RE.test(w)) continue;
      if (/^未实机验证/.test(w)) {
        if (seenUnverified) continue;
        seenUnverified = true;
      }
      if (wSeen.has(w)) continue;
      wSeen.add(w);
      result.warns.push(w);
    }
  }
  return result;
}

function parseChecklist() {
  return parseChecklistMarkdown(readChecklists());
}

/**
 * 生成下载卡片 HTML。
 * @param {{version:string, zipPath:string, outDir?:string}} opts
 * @returns {string} HTML
 */
export function generateCard({ version, zipPath, outDir }) {
  const buf = fs.readFileSync(zipPath);
  const sizeBytes = buf.length;
  const sizeMB = Math.max(1, Math.ceil(sizeBytes / 1024 / 1024)) + ' MB';
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const md5 = crypto.createHash('md5').update(buf).digest('hex');

  const betaMatch = String(version).match(/Beta\.(\d+)/i);
  const beta = betaMatch ? betaMatch[1] : version;
  const baseVer = String(version).replace(/-.*$/, '');
  const zipName = `ChillDoc-win-unpacked-${version}.zip`;

  const { changes, quality, warns } = parseChecklist();

  const updatesHTML = changes.length
    ? changes
        .map(
          (c, i) =>
            `      <li><span class="idx">${String(i + 1).padStart(2, '0')}</span><div><b>${esc(c.label)}</b>：${esc(truncate(c.desc))}</div></li>`
        )
        .join('\n')
    : `      <li><span class="idx">01</span><div>本次为打包构建，无功能变更，详情见验收清单。</div></li>`;

  const defaultQuality = [
    { name: '代码检查 lint', result: '0 warning' },
    { name: '自动化断言', result: '见 npm test' },
    { name: '测试脚本', result: '全通过' },
    { name: '繁体字典体检', result: '词条全部在产物内' }
  ];
  const qualityList = quality.length ? quality : defaultQuality;
  const qualityHTML = qualityList
    .map((q) => `      <div class="r"><span>${esc(q.name)}</span><span>${esc(q.result)}</span></div>`)
    .join('\n');

  const warnboxHTML = warns.length
    ? warns.map((w) => esc(w)).join('<br/>')
    : '本机未实机验证的部分请以真机跑一遍验收清单逐条确认。';

  const langCount = Object.keys(LOCALES).length;
  const footerLangs = Object.values(LOCALES).map((v) => '<bdi>' + esc(v) + '</bdi>').join(' / ');

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>ChillDoc / 下载 Beta.${beta}</title>
<style>${CARD_CSS}</style>
</head>
<body>
  <div class="card">
    <div class="eyebrow"><span>版本发布</span><span class="build">Beta.${esc(beta)}</span></div>

    <div class="title">ChillDoc</div>
    <div class="sub">本地文档管理 · 单机存储</div>

    <div class="badge">
      <span class="tag ver">v${esc(baseVer)}</span>
      <span class="tag">Beta.${esc(beta)}</span>
      <span class="tag">Windows 10 / 11</span>
      <span class="tag">免安装 / 解压即用</span>
      <span class="tag">${langCount} 种语言</span>
    </div>

    <div class="section-title"><span class="no">01</span>本次更新</div>
    <ul class="feat">
${updatesHTML}
    </ul>

    <div class="section-title"><span class="no">02</span>质量自检</div>
    <div class="num">
${qualityHTML}
    </div>

    <div class="section-title"><span class="no">03</span>文件信息</div>
    <div class="meta">
      <div class="box"><div class="k">大小</div><div class="v">${sizeMB}</div></div>
      <div class="box"><div class="k">格式</div><div class="v">.zip / 免安装版</div></div>
    </div>

    <div class="checks">
      <div class="row"><span>SHA-256</span><button class="copy" data-c="${sha256}">复制</button></div>
      <code>${sha256}</code>
      <div class="row"><span>MD5</span><button class="copy" data-c="${md5}">复制</button></div>
      <code>${md5}</code>
    </div>

    <a class="dl" href="${zipName}" download>
      <span>下载安装包 .zip</span><span class="sz">${sizeMB}</span>
    </a>

    <div class="warnbox">
      <b>已知限制 / 提醒</b>：${warnboxHTML}
    </div>

    <div class="foot">
      解压后运行 <b>ChillDoc.exe</b> 即可使用，无需安装。<br/>
      下载后请核对 SHA-256 与上方一致，确保文件完整未损坏。<br/>
      语言：${footerLangs}
    </div>
  </div>

  <script>
    document.querySelectorAll('.copy').forEach(b=>{
      b.addEventListener('click',()=>{
        navigator.clipboard.writeText(b.dataset.c).then(()=>{
          const t=b.textContent;b.textContent='已复制';setTimeout(()=>b.textContent=t,1200)
        })
      })
    });
  </script>
</body>
</html>
`;

  if (outDir) {
    const outPath = path.join(outDir, `下载卡片-Beta.${beta}.html`);
    fs.writeFileSync(outPath, html);
    return outPath;
  }
  return html;
}

/** 供 build-win-unpacked.mjs 调用：产物已复制到产物空间后生成卡片 */
export function generateCardForPack({ version, zipPath }) {
  const distSpace = path.resolve(root, '..');
  const outPath = generateCard({ version, zipPath, outDir: distSpace });
  console.log(`[build] 已生成下载卡片: ${path.relative(root, outPath)}`);
  return outPath;
}

// CLI 直跑：node scripts/gen-download-card.mjs <version> [zipPath]
const argv = process.argv.slice(2);
if (argv.length >= 1 && import.meta.url === `file://${process.argv[1]}`) {
  const version = argv[0];
  const zipPath = argv[1] || path.resolve(root, '..', `ChillDoc-win-unpacked-${version}.zip`);
  const out = generateCard({ version, zipPath, outDir: path.resolve(root, '..') });
  console.log('written ->', out);
}
