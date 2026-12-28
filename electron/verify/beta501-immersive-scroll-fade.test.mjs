/**
 * 改动追溯：Tencent Hunyuan Hy（型号 kimi-k3.1-pro）· Beta.501 · 沉浸写作区顶部滚动渐隐（修「画面裁切不是渐变式」）
 *
 * 【用户报障（附截图）】
 *   「为什么阴影的画面裁切不是渐变式的」——正文滚到工具栏胶囊下方时，被一条水平直线**硬切**，
 *   上半截文字突然消失、切口锐利，而不是逐渐淡出。
 *
 * 【根因】
 *   Beta.499 修「工具栏背面有多余遮挡」时，只把 .editor-area 顶部 padding 从 8px 加到 36px
 *   （≥ --shadow-lg 投影半径 32px），让正文首行不被阴影压住。但让位只解决「压字」，
 *   滚动容器 overflow-y:auto 的**裁切边仍是硬的**：文字越过 padding 带后在容器顶被一刀切。
 *   本轮补「渐隐」这一层 —— 让位（padding）与淡出（mask）是两个独立语义，缺一不可。
 *
 * 【联网对齐（concept-web-align）】
 *   Chrome 官方《Soft Edge Content Fade》：对容器边缘施加透明度渐变，用 **CSS mask-image + linear-gradient**，
 *   让内容本身淡出、背景自然透出，**优于半透明覆盖层**（覆盖层需知背景色、且会干扰文本选择与指针事件）。
 *   必须带 -webkit- 前缀（Chrome/Safari 需要）；不支持的浏览器退化为清晰边（渐进增强，不影响可读性）。
 *   → 正解 = 在滚动容器 .editor-area 上加 mask-image 顶部渐隐，不是加伪元素覆盖层。
 *
 * 【守护意图】
 *   · 谁把 mask-image 删掉、或改用伪元素覆盖层 → 报红；
 *   · 谁把渐隐带改成百分比（随内容高度漂移、忽浓忽淡）→ 报红（须固定 px）；
 *   · 谁把 overflow-y:auto 去掉 → 报红（渐隐不替代滚动）。
 *
 * 运行：node electron/verify/beta501-immersive-scroll-fade.test.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');
const base = strip(read('src/styles/base.css'));
const rule = sel => {
  const m = new RegExp('^\\' + sel + '\\s*\\{([\\s\\S]*?)\\}', 'm').exec(base);
  return m ? m[1] : '';
};

section('1. 沉浸写作区：顶部 mask 渐隐（核心修复）');
{
  const ea = rule('.app-shell.immersive .editor-area');
  ok(!!ea, '★ 沉浸写作区规则存在');
  ok(/(^|\s)-webkit-mask-image:\s*linear-gradient/.test(ea), '★★ -webkit-mask-image 渐隐（Chrome/Safari 需要前缀）');
  ok(/(^|\s)mask-image:\s*linear-gradient/.test(ea), '★★ 标准 mask-image 渐隐');
  /* 渐隐方向：从容器顶 transparent → black，正文向上滚出时逐渐淡出 */
  ok(/mask-image:\s*linear-gradient\(to bottom,\s*transparent/.test(ea), '★★ 渐变 to bottom、起点 transparent（顶部淡出）');
  ok(/mask-image:\s*linear-gradient\([^)]*black\s+\d+px/.test(ea), '★★ 渐隐带用固定 px（black <N>px），不随内容高度漂移');
  ok(!/mask-image:\s*linear-gradient\([^)]*black\s+\d+%/.test(ea), '★★ 渐隐带不用百分比（% 随内容高度变化，淡出忽浓忽淡）');
  ok(/overflow-y:\s*auto/.test(ea), '★ 仍自己滚（渐隐不替代滚动）');
}

section('2. 渐隐带与让位带独立、且保留让位（Beta.499 不被回退）');
{
  const ea = rule('.app-shell.immersive .editor-area');
  const top = (/padding:\s*(\d+)px\s+clamp\(/.exec(ea) || [])[1];
  ok(top !== undefined && Number(top) >= 32, `★ 顶部让位 ${top}px ≥ 投影半径 32px 仍保留（Beta.499 防压字）`);
  /* 渐隐带终点 ≤ 让位带，保证正文首行（从 padding 之下开始）落在完全不透明区 */
  const fade = (/mask-image:\s*linear-gradient\([^)]*black\s+(\d+)px/.exec(ea) || [])[1];
  ok(fade !== undefined, '★ 能解析出渐隐带 px 值');
  ok(fade !== undefined && top !== undefined && Number(fade) <= Number(top), `★★ 渐隐带 ${fade}px ≤ 让位带 ${top}px（正文首行不被自己的渐隐弄淡）`);
}

section('3. 不用伪元素覆盖层方案（Chrome 官方次选，会干扰选择/指针）');
{
  const ea = rule('.app-shell.immersive .editor-area');
  ok(!/::before|::after/.test(ea), '★ 不在本规则里塞伪元素覆盖层');
  const pm = rule('.app-shell.immersive .editor-area > .ProseMirror');
  ok(!!pm && /margin-inline:\s*auto/.test(pm), '★ 正文居中（Beta.499）仍在，未被本轮改动破坏');
}

section('4. 常态（非沉浸）编辑器不受影响');
{
  const normal = rule('.editor-area');
  ok(!!normal, '★ 常态 .editor-area 规则存在');
  ok(!/mask-image/.test(normal), '★★ 常态不加 mask（渐隐是沉浸态专属，不改变默认编辑体验）');
}

section('5. 台账与编排');
{
  const ledger = strip(read('electron/verify/attribution-ledger.mjs'));
  ok(/const R501 = \[/.test(ledger), 'R501 段清单存在');
  ok(/\.\.\.R500,\s*\.\.\.R501/.test(ledger), 'R501 并入 LEDGER');
  ok(/beta501-immersive-scroll-fade\.test\.mjs/.test(read('scripts/run-tests.mjs')), '本契约注册进 run-tests.mjs');
}

done();
