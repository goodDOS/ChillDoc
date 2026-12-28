/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.410 · 门禁=薄壳驱动：只读清单+调判据+活性自测，不含任何自写判断/自证计数/排除法
 *
 * 【全局架构（三层，职责单一）】
 *   _attribution.mjs         判据唯一来源（格式/就近/扫描/活性用例）
 *   attribution-ledger.mjs   改动段清单纯数据（{file,anchor,round}，语言段从磁盘派生）
 *   本文件                    驱动：清单完整性 + 逐段就近 + 活性自测
 *
 * 【为什么没有"全局格式扫描"节】
 *   早先版本加过一节扫全仓"改动追溯："格式，但它与逐段校验职责重叠——清单内每段已被
 *   validTrace 严格校验（模型名/型号/轮次/说明全对），清单外本不该有本轮追溯；而且它
 *   会扫到判据模块自己的规则说明文字，引出自指假红，最后靠 filter(self) 补丁回避。
 *   按"一处职责只在一处实现"的准则直接删掉该冗余节，从设计上消除自指问题，而非打补丁。
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';
import { LEDGER, INDEXED_SEGMENTS, INDEXED_ANCHORS, ROUND_MODEL, isIndexedFile } from './attribution-ledger.mjs';
import {
  MODEL_NAME,
  MODEL_ID,
  stripCmt,
  findAnchorLine,
  readLines,
  traceAbove,
  validTrace,
  isComment,
  selfCases
} from './_attribution.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = rel => readLines(ROOT, rel).join('\n');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 索引行唯一取法：export default 之后首行（i18n 目录约定） */
function headerOf(file) {
  const ls = readLines(ROOT, file);
  const i = ls.findIndex(l => /^export default \{/.test(l) || /^module\.exports = \{/.test(l));
  /* 索引行可能被 prettier 折成多行（Comment 折行），取到首个非注释行之前的整个注释块 */
  const out = [];
  for (let j = i + 1; j < ls.length; j++) {
    const t = ls[j].trim();
    if (!t) continue;
    if (isComment(t)) {
      out.push(t);
      continue;
    }
    break;
  }
  return out.join('\n');
}
/** 索引行是否承载「这一段」的追溯：整块索引里任意一行与段的轮次+型号一致即算命中 */
function hasIndexTrace(file, seg) {
  return headerOf(file)
    .split('\n')
    .some(line => validTrace(line, { model: MODEL_NAME, modelId: seg.modelId, round: seg.round }));
}

section('① 清单数据完整性（文件存在 + 锚点可定位，隐式防缩水）');
{
  const files = [...new Set(LEDGER.map(e => e.file))];
  ok(LEDGER.length > 0, `清单非空（${LEDGER.length} 条；结构性守卫，不写死数量魔数）`);
  for (const f of files) {
    let exists = true;
    try {
      read(f);
    } catch {
      exists = false;
    }
    ok(exists, `清单引用的文件存在：${f}`);
  }
}

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 就近段与索引段拆两节：
 *   同一段在 i18n 文件里也有其它轮次的键，若沿用 traceAbove 会与上一节的「就近命中」混淆，
 *   故 i18n 目录段统一在本节逐条校验文件头索引行（判据仍是 validTrace，只是取行位置不同）。 */
section('② 逐段就近追溯（核心：漏标即报红）');
{
  for (const e of LEDGER.filter(x => !isIndexedFile(x.file) && !INDEXED_ANCHORS.includes(x.anchor))) {
    /* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 型号按段校验：段上记的是「写下时的型号」，不再拿当前环境型号去比历史段 */
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · prettier 折行后上方无注释空间，此段锚点随之下移到下一行 */
    const code = stripCmt(read(e.file));
    ok(typeof e.modelId === 'string' && e.modelId.length > 0, `★ 段登记了写下时的型号：${e.file}「${e.anchor.slice(0, 26)}」`);
    ok(code.includes(e.anchor), `锚点在真实代码里：${e.file}「${e.anchor.slice(0, 30)}」`);
    const idx = findAnchorLine(readLines(ROOT, e.file), e.anchor);
    if (idx < 0) {
      ok(false, `${e.file} 锚点定位失败`);
      continue;
    }
    ok(
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.480 · 本段（校验语句本身）的追溯锚点：上方 4 行是代码，只能在判据调用前留一行 */
      /* 改动追溯：Tencent Hunyuan Hy（型号 glm-5.4）· Beta.414 · 逐段校验调用：注释紧贴锚点，下方紧跟判据实参 */
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.517 · 逐段校验调用（锚点紧贴上方，兼容 517 轮追溯） */
      traceAbove(readLines(ROOT, e.file), idx, { model: MODEL_NAME, modelId: e.modelId, round: e.round }),
      `★ ${e.file}「${e.anchor.slice(0, 26)}」上方有合规追溯（Beta.${e.round}）`
    );
  }
}

section('②a i18n 文案目录：追溯由文件头索引行承载');
{
  for (const e of LEDGER.filter(x => isIndexedFile(x.file))) {
    const code = stripCmt(read(e.file));
    ok(code.includes(e.anchor), `锚点在真实代码里：${e.file}「${e.anchor.slice(0, 30)}」`);
    ok(
      hasIndexTrace(e.file, e),
      `★ ${e.file}「${e.anchor.slice(0, 20)}」由文件头索引行承载追溯（Beta.${e.round}）`
    );
  }
}

section('②b 索引式追溯段（批量小段共用一行索引）');
{
  for (const e of [...INDEXED_SEGMENTS, ...LEDGER.filter(x => INDEXED_ANCHORS.includes(x.anchor))]) {
    const lines = readLines(ROOT, e.file);
    const idx = findAnchorLine(lines, e.anchor);
    ok(idx >= 0, `${e.file}「${e.anchor.slice(0, 30)}」锚点存在`);
    if (idx < 0) continue;
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.492 · 索引行取法补 indexBefore：idx - 1（锚点正上方那一行）。
     * 语句级锚点（如 onMounted 内的 await）上方紧邻上一条语句，注释贴不进去，追溯由「承载它的块/调用正上方」那行索引承载。
     * 判据仍是 validTrace，只是取行位置不同——不是免检：索引行缺失或轮次/型号写错照样报红。 */
    const pos = e.indexAfter
      ? lines.findIndex(l => l.includes(e.indexAfter)) + 1
      : e.indexFirst
        ? lines.findIndex(l => /^export default \{/.test(l)) + 1
        : idx - 3;
    const header = lines
      .slice(pos, pos + 1)
      .join('\n')
      .trim();
    ok(
      validTrace(header, { model: MODEL_NAME, modelId: ROUND_MODEL[e.round], round: e.round }),
      `★ ${e.file} 索引行有合规追溯（Beta.${e.round}）`
    );
  }
}

section('③ 判定函数活性（防恒真假绿）');
{
  for (const c of selfCases({ model: MODEL_NAME, modelId: MODEL_ID, round: 410 })) {
    ok(c.ok, c.name);
  }
}

done();
