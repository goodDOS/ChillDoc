/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · AI 结构化无障碍判据：
 * 全站扫描与门禁测试共用这一份实现，禁止在别处重写第二套。
 *
 * 不变量：可交互元素必须在可访问性树里有 role + accessible name +（需要时）state。
 * 合规路径只有两条：
 *   ① 原生语义（button / a[href] / input + label）
 *   ② 显式声明 v-agent-click（唯一实现在 src/directives/agentClick.js），并提供可访问名称
 */

import fs from 'fs';
import path from 'path';

// 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.456 · 判据模块：全站扫描与门禁共用这一份实现
export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');

/** 从磁盘派生待扫文件，不手抄清单（新增页面自动纳入） */
export function vueFiles() {
  const out = [];
  const walk = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.vue')) out.push(path.relative(ROOT, p));
    }
  };
  walk(path.join(ROOT, 'src/pages'));
  walk(path.join(ROOT, 'src/components'));
  return out.sort();
}

/* 注释替换成等长空白而不是删除：删除会压缩行号，报告就指不到真实代码行。 */
const stripHtmlComment = s => s.replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ' '));

/** 去掉 Vue 注释后，只取 template 段（script 里的字符串不是 DOM，不该扫） */
export function templateOf(src) {
  const a = src.indexOf('<template>');
  const b = src.lastIndexOf('</template>');
  if (a < 0 || b < a) return '';
  return stripHtmlComment(src.slice(a, b + 11));
}

/** template 段之前的行数：报告必须给文件的真实行号，不能给段内相对行号（否则定位不到） */
export function templateLineOffset(src) {
  const a = src.indexOf('<template>');
  return a < 0 ? 0 : src.slice(0, a).split('\n').length - 1;
}

/** @click 是否真的是「动作」：@click.stop 单独出现只是阻止冒泡 */
function isAction(attrs) {
  const m = attrs.match(/@click(?:\.[a-z]+)*\s*=\s*"([^"]*)"/) || attrs.match(/@click(?:\.[a-z]+)*\s*=\s*'([^']*)'/);
  if (!m) return false;
  const handler = m[1].trim();
  return handler.length > 0 && !/^\.stop$/.test(handler);
}

function hasName(attrs, tagText) {
  if (/aria-label\s*=|:aria-label\s*=/.test(attrs) || /aria-labelledby\s*=/.test(attrs)) return true;
  /* 可见文本：标签闭合前若有插值或中文/字母，算名称内容 */
  const after = tagText.slice(tagText.indexOf('>') + 1);
  return /([\u4e00-\u9fa5A-Za-z0-9]|\{\{)/.test(after);
}

function labeledByWrapper(src, index) {
  /* 向前找最近的 label 开合：处在未闭合的 <label> 区间内即已被原生 label 关联 */
  const before = src.slice(0, index);
  const opens = before.match(/<label\b/g) || [];
  const closes = before.match(/<\/label>/g) || [];
  return opens.length > closes.length;
}

function labeledById(src, attrs) {
  const m = attrs.match(/\bid\s*=\s*["']([^"']+)["']/);
  if (!m) return false;
  return new RegExp(`<label[^>]*\\bfor\\s*=\\s*["']${m[1]}["']`).test(src);
}

const INPUT_SKIP = /\btype\s*=\s*["'](hidden|file|checkbox|radio|submit|button|reset|color)["']/;

/**
 * 扫描单个 Vue 模板，返回违规清单。
 * @returns {{kind:string,line:number,tag:string,detail:string}[]}
 */
export function scanVue(src) {
  const tpl = templateOf(src);
  const lineOffset = templateLineOffset(src);
  const issues = [];
  /* 不能用 [^>]* 抓属性：属性表达式里可能有 `>=`（分页/上限判断），
   * 那样会在引号内的 > 处截断，导致后面加的 aria-label 看不见。 */
  const re = /<(div|span|a|li|tr|td|section|p|input|textarea|select)\b/g;
  let m;
  while ((m = re.exec(tpl))) {
    let quote = null;
    let end = -1;
    for (let k = m.index + m[0].length; k < tpl.length; k++) {
      const ch = tpl[k];
      if (quote) {
        if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") { quote = ch; continue; }
      if (ch === '>') { end = k; break; }
    }
    if (end < 0) continue;
    const whole = tpl.slice(m.index, end + 1);
    const tag = m[1];
    const attrs = tpl.slice(m.index + m[0].length, end);
    re.lastIndex = end + 1;
    const line = lineOffset + tpl.slice(0, m.index).split('\n').length;
    const actionable = isAction(attrs);
    const generic = ['div', 'span', 'li', 'tr', 'td', 'section', 'p'].includes(tag);
    const fakeLink = tag === 'a' && !/\bhref\b|:href\s*=/.test(attrs);

    if ((generic || fakeLink) && actionable) {
      const declared = /\bv-agent-click\b/.test(attrs);
      const roleOk = /\brole\s*=|:role\s*=/.test(attrs);
      const tabOk = /tabindex\s*=|:tabindex\s*=/.test(attrs);
      const keyOk = /@keydown(?:\.[a-z]+)*\s*=/.test(attrs);
      if (!declared && !(roleOk && tabOk && keyOk)) {
        issues.push({ kind: 'generic-clickable', line, tag, detail: `${tag} 可点但无 role/tabindex/键盘等价（也没有 v-agent-click）` });
      }
      if (!hasName(attrs, whole)) {
        issues.push({ kind: 'unnamed-control', line, tag, detail: `${tag} 可点但无可访问名称` });
      }
    }

    if (['input', 'textarea', 'select'].includes(tag) && !INPUT_SKIP.test(attrs)) {
      const named = hasName(attrs, whole) || labeledByWrapper(tpl, m.index) || labeledById(tpl, attrs);
      if (!named) issues.push({ kind: 'unnamed-field', line, tag, detail: `${tag} 无 label / aria-label` });
    }

    const role = (attrs.match(/\brole\s*=\s*["']([^"']+)["']/) || [])[1];
    if (role === 'combobox' || role === 'menu') {
      if (!/aria-expanded\s*=|:aria-expanded\s*=/.test(attrs)) {
        issues.push({ kind: 'missing-state', line, tag, detail: `${role} 缺 aria-expanded` });
      }
    }
    if (role === 'switch' || role === 'checkbox') {
      if (!/aria-checked\s*=|:aria-checked\s*=/.test(attrs)) {
        issues.push({ kind: 'missing-state', line, tag, detail: `${role} 缺 aria-checked` });
      }
    }
    if (/\baria-hidden\s*=\s*["']true["']/.test(attrs) && actionable) {
      issues.push({ kind: 'hidden-interactive', line, tag, detail: `可点元素被 aria-hidden 隐藏` });
    }
  }
  /* 结构性不变量：aria-labelledby 必须指向同一模板里真实存在的 id。
   * 断链的名称等于没有名称 —— 而且比没有更难发现（看起来"写了 ARIA"）。 */
  for (const r of tpl.matchAll(/\baria-labelledby="([^"]+)"/g)) {
    if (!new RegExp(`\\bid="${r[1]}"`).test(tpl)) {
      issues.push({ kind: 'broken-labelledby', line: lineOffset + tpl.slice(0, r.index).split('\n').length, tag: 'label', detail: `aria-labelledby 指向不存在的 id: ${r[1]}` });
    }
  }
  return issues;
}

/** 全站扫描：返回 {file, issues}[]，只含真有问题的文件 */
export function scanAll() {
  return vueFiles()
    .map(file => ({ file, issues: scanVue(fs.readFileSync(path.join(ROOT, file), 'utf8')) }))
    .filter(x => x.issues.length);
}
