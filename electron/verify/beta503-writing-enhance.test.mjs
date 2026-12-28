/**
 * Beta.503 契约：写作增强六项功能（打字机 / 字数统计 / 大纲侧栏 / 任务列表 / 表格 / Markdown 快捷输入）。
 * 按 Superpowers TDD：本契约先于实现写，RED 后 GREEN。
 *
 * 口径：格式与 Markdown 对齐贯穿全轮——任务列表必须全链路（编辑器→落库白名单→导出→渲染）齐备，
 * 表格复用既有 tableToMd，打字机/字数/大纲为只读视图不改文档。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(import.meta.url);
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const readSafe = p => fs.existsSync(path.join(ROOT, p)) ? read(p) : '';
const { ok, section, done } = createHarness();

const PV = 'src/pages/PostView.vue';
const CORE = 'electron/db/core.js';
const EXPORT = 'electron/services/export-text.js';
const SANITIZE = 'src/utils/sanitize.js';
const GENICONS = 'scripts/gen-icons.mjs';
const LEDGER = 'electron/verify/attribution-ledger.mjs';
const RUNNER = 'scripts/run-tests.mjs';
const WS = 'src/components/settings/WritingSection.vue';
const LANGS = ['zh-CN', 'zh-TW', 'en', 'de', 'es', 'fr', 'is', 'it', 'ja', 'ko', 'ru', 'ar'];

section('0. 依赖与编辑器扩展注册');
{
  const pkg = JSON.parse(read('package.json'));
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  for (const name of ['@tiptap/extension-task-list', '@tiptap/extension-task-item', '@tiptap/extension-table', '@tiptap/extension-table-row', '@tiptap/extension-table-cell', '@tiptap/extension-table-header']) {
    ok(!!deps[name], `★★ package.json 声明依赖 ${name}`);
  }
  const pv = read(PV);
  ok(/TaskList/.test(pv) && /TaskItem/.test(pv), '★★ 编辑器注册 TaskList + TaskItem 扩展');
  ok(/Table\.configure|Table\.extend|extension-table|TableRow|TableCell|TableHeader/.test(pv), '★★ 编辑器注册表格扩展');
  /* 运行时守卫：@tiptap/extension-table v3 无 default 导出，误用 default import 会运行时崩溃 */
  ok(/import\s*\{\s*Table\s*\}\s*from\s*['"]@tiptap\/extension-table['"]/.test(pv), '★★ 表格扩展用命名导入 Table（v3 无 default，误用会崩）');
}

section('1. 任务列表：类型 + 落库白名单 + 导出 + 渲染 全链路（feature-linkage）');
{
  const pv = read(PV);
  const core = read(CORE);
  const exp = read(EXPORT);
  const sanitize = read(SANITIZE);

  // ① 编辑器命令
  ok(/taskList\s*:/.test(pv) || /toggleTaskList/.test(pv), '★★ TB 有 taskList 命令入口');
  // ② 落库白名单放行 data 属性与 checkbox
  const coreCfg = core.slice(core.indexOf('const HTML_CFG'), core.indexOf('function cleanHtml'));
  ok(/data-type/.test(coreCfg), '★★ 落库白名单放行 data-type（taskList 结构标记）');
  ok(/data-checked/.test(coreCfg), '★★ 落库白名单放行 data-checked（勾选状态）');
  ok(/input/.test(coreCfg), '★★ 落库白名单放行 input（复选框）');
  ok(/checked/.test(coreCfg) && /disabled/.test(coreCfg), '★★ 落库白名单放行 checked/disabled 属性');
  // ③ 导出 - [ ] / - [x]
  ok(/data-type=["']?taskList/.test(exp) || /taskList/.test(exp), '★★ 导出层识别 taskList');
  ok(/\[ \]|\[x\]/.test(exp), '★★ 导出层输出 GFM 任务 marker - [ ] / - [x]');
  ok(/data-checked/.test(exp), '★★ 导出层读 data-checked 决定勾选态');
  /* 联动守卫：taskItem 的 label 副本与 div 正文重复，导出须只取 div（实测曾出现「完成项完成项」） */
  ok(/<div\\b[^>]*>/.test(exp) && /match\(\/<div/.test(exp), '★★ 导出对 task 项只取 div 正文，剥掉 label 副本（防文字重复）');
  // ④ 渲染层同源
  ok(/data-type/.test(sanitize) && /data-checked/.test(sanitize), '★★ 渲染层放行任务列表 data 属性');
  ok(/input/.test(sanitize) || /checkbox/.test(sanitize), '★★ 渲染层放行复选框');
}

section('2. 表格：按钮 + 图标库 + 导出复用');
{
  const pv = read(PV);
  const exp = read(EXPORT);
  const gi = read(GENICONS);
  ok(/table\s*:/.test(pv) || /toggleTable|insertTable/.test(pv), '★★ TB 有表格插入命令');
  ok(/['"]?table['"]?\s*:/.test(gi), '★★ 图标库新增 table 图标（gen-icons，禁手搓 SVG）');
  ok(/function tableToMd/.test(exp), '（既有）导出复用 tableToMd，不重写');
  ok(/\| --- \|/.test(exp) || /'---'/.test(exp), '（既有）导出输出 GFM 分隔行');
}

section('3. Markdown 快捷输入：既有确认 + 任务列表新增');
{
  const pv = read(PV);
  // StarterKit 内置快捷输入：契约确认编辑器未禁用 input rules（没有把 heading/blockquote/hr 的 input rule 关掉）
  ok(!/heading:\s*false/.test(pv), '（既有）heading 未被禁用（# 快捷输入可用）');
  ok(!/blockquote:\s*false/.test(pv), '（既有）blockquote 未被禁用（> 快捷输入可用）');
  // 任务列表快捷输入 - [ ] 自定义
  ok(/\[\s\]|\[ \]|inputRule|InputRule|inputRules/.test(pv), '★★ 有 - [ ] → 任务列表的快捷输入规则');
}

section('4. 打字机模式（可开关）+ 字数统计 + 大纲侧栏');
{
  const pv = read(PV);
  const ws = read(WS);
  // 打字机：composable + 开关 + 写入 settings
  ok(fs.existsSync(path.join(ROOT, 'src/composables/useTypewriter.js')), '★★ 存在 useTypewriter composable');
  const tw = readSafe('src/composables/useTypewriter.js');
  ok(/coordsAtPos|scrollTop|scrollIntoView/.test(tw), '★★ 打字机用光标坐标调整滚动使行居中');
  ok(/writing\.typewriter/.test(ws + pv), '★★ 打字机开关写 writing.typewriter');
  ok(/writingTypewriter|typewriterLabel|typewriter/.test(read('src/i18n/parts/settings.zh-CN.js')), '★★ 打字机开关有中文文案 key');
  // 字数统计
  ok(fs.existsSync(path.join(ROOT, 'src/composables/useWritingStats.js')), '★★ 存在 useWritingStats composable');
  const st = readSafe('src/composables/useWritingStats.js');
  ok(/getText\(\)/.test(st), '★★ 字数统计读 editor.getText()（只读，不写回）');
  ok(/段落|paragraph|split\(/.test(st), '★★ 统计含段落数');
  ok(/editor-status|字数|\b字\b/.test(pv), '★★ 编辑区展示字数/段落状态条');
  // 大纲
  ok(fs.existsSync(path.join(ROOT, 'src/composables/useOutline.js')), '★★ 存在 useOutline composable');
  const ol = readSafe('src/composables/useOutline.js');
  ok(/descendants/.test(ol), '★★ 大纲从 doc.descendants 派生 heading');
  ok(/setTextSelection/.test(pv), '★★ 大纲点击跳转用 setTextSelection');
  ok(/outline|大纲|目录/.test(pv), '★★ 编辑态渲染大纲侧栏');
}

section('5. i18n 12 语 key 集合一致 + 繁体机械转写');
{
  const ZH = read('src/i18n/parts/settings.zh-CN.js');
  const requireKeys = ['writingTypewriter', 'writingTypewriterTip', 'writingWordCount', 'writingParagraphs', 'writingOutline', 'tbTaskList', 'tbTable'];
  // post 域的按钮 key 在 post.*.js，settings 域的在 settings.*.js
  const postZH = read('src/i18n/parts/post.zh-CN.js');
  for (const k of requireKeys) {
    const inSettings = new RegExp(`\\b${k}\\s*:`).test(ZH);
    const inPost = new RegExp(`\\b${k}\\s*:`).test(postZH);
    ok(inSettings || inPost, `★★ zh-CN 有 key ${k}`);
  }
  for (const l of LANGS) {
    for (const [dir, keys] of [['settings', ['writingTypewriter', 'writingTypewriterTip', 'writingWordCount', 'writingParagraphs', 'writingOutline']], ['post', ['tbTaskList', 'tbTable']]]) {
      const f = `src/i18n/parts/${dir}.${l}.js`;
      if (!fs.existsSync(path.join(ROOT, f))) { ok(false, `${f} 存在`); continue; }
      const dict = read(f);
      for (const k of keys) ok(new RegExp(`\\b${k}\\s*:`).test(dict), `★★ ${dir}.${l} 有 key ${k}`);
    }
  }
}

section('6. 图标无障碍 + 不回归既有结论');
{
  const pv = read(PV);
  // 新增纯图标按钮（任务列表/表格）必须有 title + aria-label（ui-theme-rules §8）
  const iconBtns = [...pv.matchAll(/<button[\s\S]*?class="tb-btn"[\s\S]*?<\/button>/g)].map(m => m[0]);
  ok(iconBtns.length > 0, '（依据）扫到 tb-btn 按钮');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 工具栏改数据驱动（tbItems 单一来源）：
   *   双线索由统一模板按钮绑定 :title + :aria-label 提供；任务列表/表格的文案 key 在 tbItems 登记即可被双线索覆盖。 */
  const tbBlock = pv.slice(pv.indexOf('const tbItems = ['), pv.indexOf('function tbItemDisabled'));
  ok(/class="tb-btn"[\s\S]{0,600}:title="t\(it\.title\)"[\s\S]{0,200}:aria-label="t\(it\.title\)"/.test(pv), '★★ 数据驱动工具按钮统一 title + aria-label 双线索');
  for (const tk of ['post.tbTaskList', 'post.tbTable']) {
    ok(tbBlock.includes(tk), `★★ tbItems 登记 ${tk}（任务列表/表格按钮走同一双线索模板）`);
  }
  ok(/id: 'taskList'/.test(tbBlock) && /id: 'table'/.test(tbBlock), '★★ 任务列表/表格按钮仍在 tbItems');
  // 不回归：Beta.501 渐隐 mask、Beta.502 自动保存、Beta.499 居中仍在
  ok(/mask-image/.test(read('src/styles/base.css')), '不回归：Beta.501 渐隐 mask 仍在');
  ok(/async function autoSave\(\)/.test(pv), '不回归：Beta.502 autoSave 仍在');
  ok(/margin-inline:\s*auto/.test(read('src/styles/base.css')), '不回归：Beta.499 沉浸正文居中仍在');
}

section('7. 台账 R503 + 契约注册');
{
  const ledger = read(LEDGER);
  ok(/const R503 = \[/.test(ledger), 'R503 段清单存在');
  ok(/\.\.\.R502,\s*\.\.\.R503/.test(ledger), 'R503 并入 LEDGER');
  ok(/503:\s*'hy4flash-free'/.test(ledger), 'ROUND_MODEL 登记 503 型号');
  ok(/beta503-writing-enhance\.test\.mjs/.test(read(RUNNER)), '本契约注册进 run-tests.mjs');
}

done();
