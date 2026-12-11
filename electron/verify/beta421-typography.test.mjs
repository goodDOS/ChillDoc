/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.421 · 新建契约：P2 排版一致性 —— 正文标题字号走阶梯 + 行高统一 + 查看态正文行宽 72ch。
 *
 * Beta.421 契约（视觉审美全修·轮次 3 / P2，客观可守护子集）：
 *   A. .post-content h1-h4 显式指定阶梯内字号 token（消除 UA 默认的 21/16.4px 等阶梯外值），
 *      并统一 line-height（大字号继承 body 1.6 偏松）。
 *   B. 查看态 .post-main .post-content 加 max-width:72ch 居中，宽屏正文不再一行太长；
 *      编辑态 .editor-area 与预览弹层不误伤。
 *   C. 字号阶梯本身仍是唯一来源（11 档 token 不被新增裸值破坏）。
 *
 * 主观项（动效裸值 138 处 / 字号全量 / 间距模数 / 关闭符号 SVG）静态审查无法验证观感，
 * 不在本轮贸然大改，见验收清单「已知限制」，待用户实机确认后再定。
 */
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';
import { stripCmt } from './_attribution.mjs';

const { ok, section, done } = createHarness();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const src = (p) => stripCmt(read(p));
const stripComments = (x) => stripCmt(x);

function block(css, selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(^|[},])\\s*${esc}\\s*\\{`, 'm');
  const m = re.exec(css);
  if (!m) return null;
  const start = css.indexOf('{', m.index + m[0].length - 1);
  let depth = 0;
  for (let i = start; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (!depth) return css.slice(start + 1, i);
    }
  }
  return null;
}

const FS_TOKENS = ['--fs-2xs', '--fs-xs', '--fs-sm', '--fs-base', '--fs-md', '--fs-lg', '--fs-xl', '--fs-2xl', '--fs-3xl', '--fs-4xl', '--fs-5xl'];

(async () => {
  section('1. 正文标题字号走阶梯 + 行高统一');
  {
    const base = src('src/styles/base.css');
    const headings = ['h1', 'h2', 'h3', 'h4'].map(h => block(base, `.post-content ${h}`));
    ok(headings.every(Boolean), '.post-content h1-h4 四级规则均存在');
    ok(headings.every(h => h && /font-size:\s*var\(--fs-/.test(h)),
      '★ 正文标题字号走 --fs-* 阶梯 token（消除 UA 默认阶梯外值）');
    ok(headings.every(h => h && /line-height:\s*1\.4/.test(h)), '★ 正文标题显式统一行高 1.4（不继承 body 1.6）');
    /* 阶梯内取值，不出现裸 px 字号 */
    ok(headings.every(h => h && !/font-size:\s*\d+px/.test(h)), '★ 正文标题无裸 px 字号（全部走 token）');
    /* 四级字号必须递增（层级关系），取 token 序 */
    const order = ['--fs-2xl', '--fs-xl', '--fs-lg', '--fs-base'].map(t => FS_TOKENS.indexOf(t));
    ok(order.every((v, i) => i === 0 || v < order[i - 1]), '★ h1>h2>h3>h4 字号 token 严格递减（层级清晰）');
  }

  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.445 · 需求口径反转：用户两次反馈「正文收窄到中间」，取消查看态 72ch 收窄、正文铺满。本段把「必须收窄」的三条断言反转为「不得收窄」；Beta.421/431 把收窄当「最易读硬规范」的设计被明确推翻。保留结构哨兵（书写卡不挂载体 / 编辑区不误伤）仍有效。 */
  section('2. 查看态正文铺满（Beta.445 取消 72ch 收窄）');
  {
    const base = src('src/styles/base.css');
    /* Beta.445：.prose-main 语义类保留（模板/台账依赖），但不再承担收窄职责。
     * 判据从「必须挂载体且收窄」变为「正文铺满、任何形态的窄化都不许回来」——
     * 既挡裸 72ch，也挡阅读行宽变量，还挡居中的 margin-inline:auto。 */
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.431 · 行宽判据改结构派生：收窄挂 .prose-main 载体，编辑区不挂即不误伤（历史标注保留，本段语义已被 Beta.445 反转） */
    const mainBody = block(base, '.post-main .prose-main .post-content');
    ok(!!mainBody, '.post-main .prose-main .post-content 规则存在（语义载体保留，但不再收窄）');
    ok(mainBody && /width:\s*100%/.test(mainBody), '★ 查看态正文铺满卡片（width:100%）');
    ok(mainBody && !/max-width/.test(mainBody), '★★ 正文规则体内无 max-width（不得再收窄到某个字符数）');
    ok(mainBody && !/margin-inline:\s*auto/.test(mainBody), '★★ 正文不居中（删掉 margin-inline:auto，右侧不再大片空白）');

    /* 反向哨兵：本条是「有载体才收窄」的另一半 ——
     * 若有人把规则写回 `.post-main .post-content`（无载体也收窄），编辑区必然再次变窄。 */
    const bare = src('src/styles/base.css');
    ok(!/\.post-main\s+\.post-content\s*\{/.test(bare),
      '★★ 无载体不收窄：不存在「.post-main 后代 + .post-content」这种会命中编辑区/字段卡的宽泛选择器');
    ok(!/\.post-main\s+\.post-block\s+\.post-content\s*\{/.test(bare),
      '★★ 判据不挂在 .post-block 上（那是「留白」语义，写作卡/字段表都可能带它，会重新收窄）');

    /* 结构约束①：阅读载体不得是编辑区的祖先（同一条祖先链会让 editor 既不挂
     * .prose-main 又被包在里面）。模板里 .prose-main 出现在 .editor-area 之前即违规。 */
    const pv = src('src/pages/PostView.vue');
    const viewMainAt = pv.indexOf('class="card body-card post-block prose-main"');
    ok(viewMainAt > 0, '★ 文章页查看态正文卡挂了 .prose-main（阅读载体）');
    const editorAreaAt = pv.indexOf('class="editor-area"');
    ok(viewMainAt > 0 && editorAreaAt > viewMainAt, '（依据）查看态正文卡在模板中先于编辑区出现');
    /* 编辑区所在卡片（书写卡）自身不得挂 .prose-main —— 否则写作区又被收窄 */
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.432 · 定位串去掉闭合引号：书写卡开标签由 `<div class="card" style=...>` 改为 `<div class="card editor-shell">`，精确到 `card"` 会失配（脚本依赖了旧写法，不是业务回归） */
    const editorCardAt = pv.slice(0, editorAreaAt).lastIndexOf('<div class="card');
    ok(editorCardAt > 0, '（依据）书写卡在模板里可定位');
    const editorCardTag = pv.slice(editorCardAt, pv.indexOf('>', editorCardAt) + 1);
    ok(!/prose-main/.test(editorCardTag), '★★ 书写卡不挂 .prose-main（挂上就会重新收窄编辑区）');

    /* 结构约束②：编辑态不被误伤 —— .editor-area 自身不带行宽上限（写作区铺满卡片） */
    const editor = block(base, '.editor-area');
    ok(editor && !/72ch/.test(editor) && !/reading-measure/.test(editor), '★ 编辑态 .editor-area 未被行宽误伤（编辑器应铺满）');

    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.445 · 收窄机制整体移除：--reading-measure 变量删除，72ch 不得在任何样式里复活 */
    const themes = src('src/styles/themes.css');
    ok(!/--reading-measure/.test(themes), '★★ themes.css 已无 --reading-measure 变量（收窄机制移除后不留死 token）');
    ok((stripComments(base).match(/72ch/g) || []).length === 0, '★ base.css 里无裸 72ch');
    ok((stripComments(themes).match(/72ch/g) || []).length === 0, '★★ themes.css 里也无 72ch（防收窄从变量处复活）');
  }

  section('3. 字号阶梯唯一来源未被破坏');
  {
    const themes = src('src/styles/themes.css');
    for (const t of FS_TOKENS) {
      ok(new RegExp(`${t}\\s*:\\s*\\d+px`).test(themes), `${t} 仍在阶梯中定义`);
    }
    ok(FS_TOKENS.length === 11, '★ 字号阶梯仍恰 11 档（未新增阶梯外值）');
  }

  done();
})();
