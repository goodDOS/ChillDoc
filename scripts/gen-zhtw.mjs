/**
 * 维护脚本：由 {域}.zh-CN.js 重算 {域}.zh-TW.js 的**字形**（不改用词）。
 *
 * 口径：繁体就是简体逐字转字形。「保存」在两种语言里都叫「保存」，不改成「儲存」；
 * 「数据」不改「資料」、「文档」不改「檔案」、「网络」不改「網路」。同一概念在两种
 * 语言下只有一个名字，用户切语言不必重学术语。
 *
 * 两级转换（缺一不可）：
 *   1. 词组表 —— 「复/注/并/钟」是一简对多繁的歧义字：
 *      复制→複製 但 恢复→恢復；合并→合併 但 并且→並且。按词定形，逐字切必然出错。
 *   2. 单字表 —— 其余字形一对一转（含台湾正字「為/啟」，不用大陆旧体「爲/啓」）。
 *
 * 实现要点：**不按行改写**。字典里有跨行字符串，逐行处理会把换行留在引号外破坏语法
 * （踩过：shell 的 integrityRebuildConfirmBody）。改为按字符串字面量边界扫描，
 * 只改值区间；键序、注释、空行、缩进原样保留，diff 只有值的变化。
 *
 * ★ 字形表与断言同源 ★
 *   映射表直接取自 electron/verify/tw-han-map.mjs —— 那是 standardize 断言
 *   （「繁体 = 简体逐字转字形」）实际使用的那一份。
 *   旧实现从 /tmp/twtable.json 读表，而那张表与断言用的不是同一份（650 对 vs 329 对），
 *   于是脚本能生成断言判不过的繁体：实测把「韓文」写成「韩文」、「西里尔」写成「西裡尔」。
 *   两张表各说各话 = 脚本自说自话。改成同源后，脚本产出的繁体必然过断言。
 *   之所以不把 opencc 装成开发依赖：它只为一次性维护表存在，装进项目会让 CI 多一份不确定性。
 *
 * 运行：node scripts/gen-zhtw.mjs          预演
 *       node scripts/gen-zhtw.mjs --write  落盘
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WRITE = process.argv.includes('--write');

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.461 · 同步目标从磁盘派生（listI18nTargets），删除手抄 16 域数组，且覆盖 src + electron 两侧 i18n 目录：新增语言域/新侧自动纳入，根治 tools 域与 electron sys 域漏同步。字形表与断言同源（见文件头）。 */
/* 字形表与断言同源（见文件头「★ 字形表与断言同源 ★」） */
const { toTw, listI18nTargets } = await import(`file://${path.join(ROOT, 'electron/verify/tw-han-map.mjs')}`);
const TARGETS = listI18nTargets();

let total = 0;
const skipped = [];

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 繁简值转写+转义抽成单一来源：既有值同步与新增 key 补齐共用同一口径，杜绝两条路径漂移。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.547 · 修正 literal() 转义顺序：先转义反斜杠再转义单引号，根治含引号简体文案生成双反斜杠 \\' 的漂移（Beta.461/546 反复手工修的根因） */
const literal = v => toTw(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n');

for (const { dir, domain } of TARGETS) {
  const zh = (await import(`file://${path.join(dir, `${domain}.zh-CN.js`)}`)).default;
  const twPath = path.join(dir, `${domain}.zh-TW.js`);
  let src = fs.readFileSync(twPath, 'utf8');
  const re = /(\n {2,4})([A-Za-z0-9_]+): '((?:[^'\\\n]|\\.)*)'/g;
  const edits = [];
  let m;
  while ((m = re.exec(src))) {
    const [, indent, key, raw] = m;
    const start = m.index + indent.length + key.length + 3;
    // ★ 输入取自 **zh-CN**，不是当前 zh-TW：繁体是「由简体生成」的结果，
    //   拿现有繁体当输入只会把它自己原地转一遍（儲存 → 儲存），永远改不掉旧译法。
    const simplified = zh[key];
    if (typeof simplified !== 'string') continue;
    // 换行在源码里写成 \n 两个字符，转字形前先还原成真实换行（换行本身不参与转换），
    // 转完再转义回去——否则带换行的条目只能跳过，永远停在旧译（踩过）。
    // 写回源码需按 JS 字面量规则重新转义：先转义反斜杠、再转义单引号、
    // 最后把真实换行压成 \\n（Beta.547 修正旧顺序「先 ' 再 \\」会把刚插入的
    // 转义反斜杠再翻倍，在含引号文案里生成 \\' 导致语法与门禁漂移）。
    // 反斜杠这一条踩过：路径「ChillDoc\data」在生成后变成了「ChillDocdata」，
    // 因为简体值里的 \\ 被当普通字符写出去，JS 解析时又把 \d 吃掉了。
    const want = literal(simplified);
    if (want === raw) continue;
    edits.push({ start, end: start + raw.length, v: want });
  }
  for (const e of edits.sort((a, b) => b.start - a.start)) {
    src = src.slice(0, e.start) + e.v + src.slice(e.end);
    total++;
  }
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.464 · 补齐简体新增而繁体缺失的 key：
   * 旧脚本只遍历繁体源码里已存在的键，新增文案永远不会进繁体 → 12 语 key 不一致。
   * 这里以简体对象为权威源比对，缺失的按同一 literal() 追到文件末尾，键序与注释不变。 */
  const missing = Object.keys(zh).filter(k => typeof zh[k] === 'string' && !new RegExp(`\\b${k}\\s*:`).test(src));
  if (missing.length) {
    const tailRe = /(\n {2,4}[A-Za-z0-9_]+: '(?:[^'\\\n]|\\.)*')(,?)\n\};\s*$/;
    const tail = tailRe.exec(src);
    if (!tail) skipped.push(`${domain}: 末尾定位失败，未补齐 ${missing.length} 键`);
    else {
      const add = missing.map(k => `  ${k}: '${literal(zh[k])}'`).join(',\n');
      src = src.slice(0, tail.index) + tail[1] + (tail[2] || ',') + '\n' + add + '\n};\n';
      total += missing.length;
    }
  }
  if (WRITE) fs.writeFileSync(twPath, src);
}

console.log(`共 ${total} 条` + (WRITE ? '（已写入）' : '（预演，加 --write 落盘）'));
if (skipped.length) console.log('含真实换行的条目未处理（需人工核对）:', skipped.join(', '));
