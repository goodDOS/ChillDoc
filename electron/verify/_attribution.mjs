/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.410 · 追溯判据单一来源：所有格式/就近/扫描判据只在此定义一次，杜绝各契约重复实现
 *
 * 【单一来源准则】
 *   任何"什么算合规追溯"的判断都只在本文件出现一次。契约不得自己写注释前缀判断、
 *   不得自己拼正则、不得自己数清单——一律调这里的导出。先前 beta405/beta408 各写
 *   一套弱校验、薄壳契约第⑤节又手写一遍 isComment，都是违反本准则的补丁。
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

export const MODEL_NAME = 'Tencent Hunyuan Hy';
/** 详细型号每轮从环境变量现取；缺省回退到立规矩时的值（历史标注不追溯改写） */
export const MODEL_ID = process.env.CODEBUDDY_CURRENT_MODEL_ID || 'hy4flash-free';

/** 合规追溯行：<任意前缀>改动追溯：模型名（型号 详细型号）· Beta.N · 非空说明 */
export const TRACE_RE = /改动追溯：\s*([^（]+)（型号\s*([^）]+)）\s*·\s*Beta\.(\d+)\s*·\s*(\S.*)$/;

/** 唯一支持的注释前缀集合（数据驱动，新增注释风格只改这里） */
const COMMENT_PREFIXES = ['//', '/*', '*', '<!--', '-->'];
export const isComment = t => COMMENT_PREFIXES.some(p => t.startsWith(p));

/** 判定一条注释行是否为合规追溯，且模型名/型号/轮次与期望一致 */
export function validTrace(line, expect) {
  const m = line.match(TRACE_RE);
  if (!m) return false;
  const [, name, id, round, note] = m;
  return (
    name.trim() === expect.model &&
    id.trim() === expect.modelId &&
    Number(round) === expect.round &&
    note.trim().length > 0
  );
}

/** 只校验格式齐全（不比对期望值），供"写了但写错"扫描复用 */
export function traceFormatOk(line) {
  const m = line.match(TRACE_RE);
  return Boolean(
    m &&
    m[1].trim().length > 0 &&
    /^\S+$/.test(m[2].trim()) &&
    /^\d+$/.test(m[3].trim()) &&
    m[4].trim().length > 0
  );
}

/**
 * 从行数组里挑出"真实追溯标注行"：既以注释前缀开头，又匹配追溯格式。
 * 契约做全局格式扫描时调本函数，不再自己写前缀判断——判据只此一份。
 */
export function scanTraceLines(lines, { include = () => true } = {}) {
  const out = [];
  lines.forEach((line, i) => {
    const t = line.trim();
    if (!isComment(t)) return;
    if (!t.includes('改动追溯：')) return;
    if (!include(i, t)) return;
    out.push({ lineNo: i + 1, text: line, formatOk: traceFormatOk(line) });
  });
  return out;
}

/**
 * 判定 lines[anchorIdx] 上方紧邻注释块内是否有合规追溯。
 * 从锚点行向上扫：空行/注释行纳入候选，遇非注释代码行即停。
 * 该口径排除两种假绿：文件顶部集中标注冒充就近、隔了旧代码的追溯。
 */
export function traceAbove(lines, anchorIdx, expect) {
  const notes = [];
  for (let j = anchorIdx - 1; j >= 0; j--) {
    const t = lines[j].trim();
    if (t === '') continue;
    if (isComment(t)) {
      notes.push(t);
      continue;
    }
    break;
  }
  return notes.some(n => validTrace(n, expect));
}

/** 去掉整行/行尾注释后的代码文本，用于锚点定位（锚点必须落在真实代码里） */
export function stripCmt(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');
}

/** 在源码里定位锚点所在行号（非注释行）；找不到返回 -1 */
export function findAnchorLine(lines, anchor) {
  return lines.findIndex(l => l.includes(anchor) && !isComment(l.trim()));
}

export function readLines(root, rel) {
  return readFileSync(path.join(root, rel), 'utf8').split('\n');
}

/**
 * 列出 src/i18n/parts 下所有 home.<lang>.js 的相对路径。
 * 直接读磁盘 = 语言事实的单一来源是"实际存在的文件"，不再手抄 12 语清单。
 */
export function homeI18nFiles(root) {
  const dir = path.join(root, 'src/i18n/parts');
  return readdirSync(dir)
    .filter(f => /^home\.[^.]+\.js$/.test(f))
    .map(f => `src/i18n/parts/${f}`);
}

/**
 * 活性自测：同一套判定函数跑正例与反例，证明判定逻辑不是恒真。
 * 返回 {name, ok}[]，由调用方喂给 harness 的 ok()。
 */
export function selfCases(expect) {
  const good = `// 改动追溯：${expect.model}（型号 ${expect.modelId}）· Beta.${expect.round} · 正例说明`;
  const judge = line => validTrace(line, expect);
  return [
    { name: '正例：合规追溯判通过', ok: judge(good) },
    { name: '反例1：无追溯 → 拒绝', ok: !judge('// 普通功能注释，没有追溯') },
    { name: '反例2：错模型名 → 拒绝', ok: !judge(`// 改动追溯：Other Model（型号 ${expect.modelId}）· Beta.${expect.round} · 说明`) },
    { name: '反例3：无详细型号/错型号 → 拒绝', ok: !judge(`// 改动追溯：${expect.model}（型号 hy999）· Beta.${expect.round} · 说明`) },
    { name: '反例4：错轮次 → 拒绝', ok: !judge(`// 改动追溯：${expect.model}（型号 ${expect.modelId}）· Beta.400 · 说明`) },
    { name: '反例5：空说明 → 拒绝', ok: !judge(`// 改动追溯：${expect.model}（型号 ${expect.modelId}）· Beta.${expect.round} · `) },
    {
      name: '反例6：标注与锚点之间隔代码行 → 拒绝（顶部集中标注不算就近）',
      ok: !traceAbove([good, 'const prev = 1;', 'const target = 2;'], 2, expect)
    },
    { name: '反例7：格式扫描能识别注释行里的追溯', ok: scanTraceLines([good]).length === 1 },
    { name: '反例8：格式扫描不把代码字符串当追溯', ok: scanTraceLines([`const s = '${good}';`]).length === 0 }
  ];
}
