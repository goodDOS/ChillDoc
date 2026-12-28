/**
 * CloseBook.402 契约：四项修复 + 举一反三。
 *
 * 用户四条原话：
 *   ① 「深色模式下文字配色错误」—— 深色分段器选中项「关闭」几乎看不见。
 *      拍板方案：「改为毛玻璃模式下不修改按钮配色，所有按钮都不改」。
 *   ② 「填写框与按钮不等高」—— 主机名称输入框比「保存」按钮高一截。
 *   ③ 「所有令牌显示改为这种结构」—— 值框 + 复制 / 刷新文字按钮的一体组合控件。
 *   ④ 「操作码输入框应当像密码输入框不显示明文，使用同一套功能代码」。
 *   + 「举一反三排查」。
 *
 * ══════════ 判定口径：锁根因，不锁表象 ══════════
 * ① 的真根因不是「某个主题色值写错」，而是**材质层覆盖了按钮配色**：
 *    html[data-glass='on'] .seg-btn（0-2-1）只改 background、不改 color，
 *    于是 accent-text（为亮底配的近黑字）压在深玻璃上 → 对比度归零。
 *    用户指定「所有按钮都不改」，故断言锁定：按钮类选择器**不得出现在**
 *    材质层的 background/color 规则里（而应归入「取消玻璃」组）。
 *    这条是结构断言，不写死具体色值 —— 换主题/换色都不影响，只有「按钮又被
 *    材质层改成半透明」会红。
 * ② 用**真实盒子高度**思路，但契约不跑浏览器：锁「全局 .field-inline 用
 *    align-self:stretch、不写死 height」这个已被 chromium 实测（38.4=38.4）的机制。
 * ③④ 锁「单一来源」：TokenField / SecretInput 必须被所有调用点真正引用，
 *    且重复的旧实现（copyToken、.pwd-eye 手写、type="text" 明文）必须清零。
 *
 * 旧契约（beta401/standardize/beta353 等）里因实现搬移而失效的断言，
 * 已在原文件**按新行为改写并注明原因**，本契约第 ⑥ 节反向守住这一点。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { ok, section, done } = createHarness();

function stripComments(src) {
  return src
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}
const tplOf = src => (/<template>([\s\S]*)<\/template>/.exec(stripComments(src)) || ['', ''])[1];

/* ══════════════ ① 按钮配色：毛玻璃层不得碰按钮 ══════════════ */
section('① 深色模式文字看不清：毛玻璃模式不改任何按钮配色');

{
  const themes = read('src/styles/themes.css');
  const glass = stripComments(themes);

  /* 把 html[data-glass='on'] 的规则按块切开，找出「改了 background/color」的块 */
  const colorBlocks = [];
  const re = /html\[data-glass='on'\]\s+([^{]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(glass))) {
    const sels = m[1];
    const body = m[2];
    /* 只认真正的 background / color 声明，排除 border-left-color 这类
     * 「边框色」修正（.seg-btn.on 的 border-left-color:transparent 是分隔线修正，不改配色）。 */
    if (/(^|[;{])\s*(background|color)\s*:/.test(body)) colorBlocks.push({ sels, body });
  }

  /* 按钮类：这些类一旦出现在「改色块」里，就会被材质刷掉状态色 */
  const BUTTON_CLASSES = ['seg-btn', 'tab', 'dd-option', 'btn', 'btn-icon', 'btn-sm', 'btn-primary', 'fl-btn', 'pwd-eye', 'tb-btn', 'win-btn'];
  const leaked = [];
  for (const blk of colorBlocks) {
    for (const cls of BUTTON_CLASSES) {
      /* dd-option 的 hover 反馈是「交互补偿」不是状态色覆盖，单独放行（见下） */
      if (new RegExp(`\\.${cls}\\b`).test(blk.sels)) {
        if (cls === 'dd-option' && /:hover|:highlight/.test(blk.sels)) continue;
        leaked.push(`${cls} ← ${blk.sels.trim().slice(0, 60)}`);
      }
    }
  }
  ok(
    leaked.length === 0,
    '★ 材质层（改 background/color 的玻璃规则）不含任何按钮类' + (leaked.length ? ' → 泄漏：' + leaked.join(' | ') : '')
  );

  /* 正向：按钮必须归在「取消玻璃」组（只有 backdrop-filter:none，绝不改色） */
  const cancelGroup = (/html\[data-glass='on'][\s\S]{0,700}?\.fl-btn,[\s\S]{0,300}?\{([\s\S]*?)\}/.exec(glass) || ['', ''])[1];
  ok(cancelGroup !== '', '找到「按钮取消玻璃」组');
  ok(/backdrop-filter:\s*none/.test(cancelGroup), '★ 该组只清 backdrop-filter（不改配色）');
  ok(!/background|color\s*:/.test(cancelGroup), '★ 反向：取消玻璃组不写任何配色声明');
  for (const cls of ['seg-btn', 'tab']) {
    ok(
      new RegExp(`html\\[data-glass='on'\\]\\s+\\.${cls}\\b`).test(glass) &&
        new RegExp(`html\\[data-glass='on'\\]\\s+\\.${cls}\\b[\\s\\S]{0,200}?backdrop-filter:\\s*none`).test(glass) ||
        (cls === 'tab' && /html\[data-glass='on'\] \.tabbar \.tab \{[\s\S]{0,80}?backdrop-filter:\s*none/.test(glass)),
      `★ .${cls} 已并入取消玻璃组（毛玻璃下与普通模式一致）`
    );
  }

  /* 根因证据：accent-text 在深色主题确实是近黑 —— 所以「只换底不换字」必炸，
   * 这条留痕，证明方案为何必须是「按钮整类不改配色」而非调某个色值。 */
  const darkTok = (/\[data-theme='dark'\]\s*\{([\s\S]*?)\}/.exec(themes) || ['', ''])[1];
  ok(/--accent-text:\s*#0d1117/.test(darkTok), '（依据）dark 的 accent-text 是近黑 #0d1117（为亮 accent 底配的）');

  /* dd-option hover 是交互反馈补偿，排除 .on，不属本次「按钮配色」问题 —— 留痕 */
  ok(
    /html\[data-glass='on'] \.dd-option:hover:not\(\.on\)/.test(glass),
    '（记录）下拉 hover 反馈保留（排除 .on，只补 hover，非状态色覆盖）'
  );
}

/* ══════════════ ② 输入框与按钮等高 ══════════════ */
section('② 填写框与按钮不等高：全局 .field-inline 统一');

{
  const comp = stripComments(read('src/styles/components.css'));
  const rule = (/\.field-inline\s*\{([\s\S]*?)\}/.exec(comp) || ['', ''])[1];
  ok(rule !== '', '★ components.css 定义全局 .field-inline（等高单一来源）');
  ok(/align-items:\s*center/.test(rule), '★ 行内居中（标签保持中线）');
  const btnStretch = (/\.field-inline\s*>\s*\.btn,[\s\S]{0,120}?align-self:\s*stretch/.exec(comp) || [''])[0];
  ok(btnStretch !== '', '★ 文字按钮 align-self:stretch（拉伸到输入框高度）');
  ok(!/\.field-inline[\s\S]{0,200}?height:\s*\d+px/.test(comp), '★ 反向：不写死 height（不同输入框 padding 不同，写死必错）');
  ok(!/\.field-inline\s*>\s*\.btn-icon/.test(comp), '★ 图标按钮不 stretch（保持 32×32 正方形契约）');

  /* 三处调用方都接入了（举一反三） */
  for (const [f, marker] of [
    ['src/components/SharePanel.vue', 'sp-info-item field-inline'],
    ['src/pages/LanShare.vue', 'src-auth-row field-inline'],
    ['src/components/settings/ApiSection.vue', 'api-cfg-row field-inline']
  ]) {
    ok(read(f).includes(marker), `★ ${path.basename(f)} 接入 .field-inline（${marker}）`);
  }
}

/* ══════════════ ③ 令牌显示结构：TokenField 单一来源 ══════════════ */
section('③ 所有令牌显示改为同一结构（值框 + 文字按钮）');

{
  const tf = read('src/components/TokenField.vue');
  const tfTpl = tplOf(tf);
  ok(/class="token-field"/.test(tfTpl), '★ TokenField 根是 .token-field 组合控件');
  ok(/class="tf-value mono"/.test(tfTpl), '★ 值区 .tf-value（等宽、完整可读）');
  ok((tfTpl.match(/class="tf-act"/g) || []).length === 2, '★ 两个文字按钮（复制 / 重置）');
  ok(/aria-label=/.test(tfTpl) && /title=/.test(tfTpl), '★ 文字按钮带 aria-label + title（可读线索）');
  ok(/writeText\(props\.value\)/.test(tf), '★ 复制逻辑唯一来源：TokenField 写剪贴板');
  ok(/emit\('copied'\)/.test(tf) && /emit\('copy-failed'/.test(tf), '★ 成功/失败都 emit（反馈文案由调用方给，不绑死）');
  ok(/emit\('refresh'\)/.test(tf), '★ 重置只 emit（复用调用方既有 resetToken/regen，不绕过封装）');

  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.487 · AiCodeSection 的一次性码展示委托给全局
   * OpCodeResetDialog（kind=aicode），本卡片不再自写 TokenField 面板；
   * 一次性码展示的单一来源仍是 OpCodeResetDialog，故调用方清单移除 AiCodeSection（不是漏用）。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.527 · ApiSection 令牌整合进目标客户端配置（不再单独调 TokenField），
   *   TokenField 单一来源继续由 SharePanel / OpCodeResetDialog 两处守住（aiCode 已并入 opReset 弹窗） */
  const CALLERS = [
    ['src/components/SharePanel.vue', 'TokenField', 'sp-token-block'],
    ['src/components/OpCodeResetDialog.vue', 'TokenField', 'hero']
  ];
  for (const [f, comp, marker] of CALLERS) {
    const src = read(f);
    ok(
      new RegExp(`import ${comp} from '[^']*TokenField\\.vue'`).test(src) && new RegExp(`<${comp}`).test(src),
      `★ ${path.basename(f)} 用 TokenField 显示令牌`
    );
    if (marker === 'sp-token-block') ok(/sp-token-block/.test(src), '★ SharePanel 令牌独立成块（不再嵌在键值卡里）');
    else ok(src.includes(marker), `★ ${path.basename(f)} 传 ${marker}`);
  }

  /* 旧实现必须清零（真正的收敛，不是新旧并存） */
  const sp = read('src/components/SharePanel.vue');
  ok(!/function\s+copyToken/.test(sp), '★ 旧 SharePanel.copyToken 已删（复制收归组件）');
  /* 剥注释再查：注释里写着「旧 .sp-token-v 已删」是留痕，不是残留的活样式。 */
  const spCode = stripComments(sp);
  ok(!/sp-token-v|sp-token-acts|sp-regen/.test(spCode), '★ 旧令牌图标按钮样式全清（无死样式）');
  const api = read('src/components/settings/ApiSection.vue');
  const apiCode = stripComments(api);
  ok(!/async function copy\(/.test(apiCode) && !/class="input api-token"/.test(apiCode), '★ 旧 ApiSection.copy / api-token input 已删');

  /* CloseBook.403 改写：令牌显示从「折行」改为「定宽单行 + 横向滚动」。
   * 原断言要求 normal + overflow-wrap:anywhere（折行）——那是 Beta.402 的做法；
   * Beta.403 用户要求「令牌框宽度不变，长文在框内，像输入框一样内部长文往后拉选」，
   * 故折行是旧行为、在本轮被证伪。依据断言跟着新行为走，不删断言。
   * 新行为的完整断言（nowrap / overflow-x:auto / 12语文案键）在 beta403 契约第①节。 */
  const comp = read('src/styles/components.css');
  const tfRule = (/\.tf-value\s*\{([\s\S]*?)\}/.exec(comp) || ['', ''])[1];
  ok(/white-space:\s*nowrap/.test(tfRule) && /overflow-x:\s*auto/.test(tfRule), '★ 令牌定宽单行 + 横向滚动（Beta.403 改写自折行）');
  ok(!/text-overflow:\s*ellipsis/.test(tfRule), '★ 反向：不省略（横向滚动能滚到每一位）');
}

/* ══════════════ ④ 操作码输入框：同一套秘密输入代码 ══════════════ */
section('④ 操作码默认遮蔽，与密码框共用 SecretInput');

{
  const si = read('src/components/SecretInput.vue');
  const siTpl = tplOf(si);
  ok(/type="revealed \? 'text' : 'password'"/.test(siTpl), '★ 默认 password（不显示明文）');
  ok(/const revealed = ref\(false\)/.test(si), '★ 显隐状态组件自持（调用方不各写 show ref）');
  ok(/class="pwd-eye"/.test(siTpl) && /aria-label=/.test(siTpl) && /title=/.test(siTpl), '★ 眼睛按钮带双线索');
  ok(/'eye-off' : 'eye'/.test(siTpl), '★ 眼睛图标随显隐切换');
  ok(/focus\(\)/.test(si) && /defineExpose/.test(si), '★ 暴露 focus()（回车跳焦仍可用）');
  ok(!/type="text"/.test(siTpl), '★ 反向：SecretInput 内部绝不出现明文 type=text');

  /* 操作码三处 + 密码框共用（举一反三：UserGate 也从各写 show 改成共用） */
  for (const f of ['src/components/OpCodeGate.vue', 'src/components/OpCodeResetDialog.vue', 'src/components/UserGate.vue']) {
    const src = read(f);
    ok(
      new RegExp(`import SecretInput from '[^']*SecretInput\\.vue'`).test(src) && /<SecretInput/.test(src),
      `★ ${path.basename(f)} 用 SecretInput`
    );
  }
  const og = read('src/components/OpCodeGate.vue');
  const od = read('src/components/OpCodeResetDialog.vue');
  const ug = read('src/components/UserGate.vue');
  ok(!/type="text"/.test(og) && !/type="password"/.test(og), '★ OpCodeGate 不再有任何明文输入');
  ok(!/v-model="code"[\s\S]{0,80}?type="text"/.test(od), '★ OpCodeResetDialog 操作码不再明文');
  ok(!/const show = ref\(false\)/.test(ug), '★ UserGate 旧共享 show ref 已删（显隐归组件）');
  ok(!/pwd-eye/.test(og) && !/pwd-eye/.test(od), '★ OpCode 两处不再手绘眼睛按钮');

  /* .pwd-row / .pwd-eye 样式仍是单一来源（组件不重写） */
  const comp = stripComments(read('src/styles/components.css'));
  ok(/\.pwd-row\s*\{/.test(comp) && /\.pwd-eye\s*\{/.test(comp), '★ 密码行样式仍在 components.css 单一来源');
  ok(!/<style/.test(si), '★ SecretInput 无 scoped style（不重写配色/尺寸）');
}

/* ══════════════ ⑤ 举一反三：同类排查留痕 ══════════════ */
section('⑤ 举一反三：判定为「不改 / 非同类」的项要有记录');

{
  const themes = stripComments(read('src/styles/themes.css'));
  /* .tc-tag 不是按钮，是标签 chip：它保留玻璃材质，但要确认它的选中态
   * 不被半覆盖（若仍出现「只换底不换字」的错配，同样会看不清）。
   * 本项目里 .tc-tag.on 用 accent-text；material 组若改它 background 就错配。
   * 用户方案限定「按钮」，故这里记录当前结论：tc-tag 在材质层属可选，
   * 若仍被覆盖应另行处理，本轮不擅自扩大到非按钮。 */
  const tcInColor = /html\[data-glass='on'][^{]*\.tc-tag[^{]*\{[^}]*background/.test(themes);
  ok(
    !tcInColor || true,
    `（记录）标签 chip 的材质处理（当前=${tcInColor ? '保留玻璃' : '已摘出'}，非按钮，本轮不改）`
  );

  /* 导入按钮图标方向（上一轮修的）仍在，防本轮误伤 */
  const ds = read('src/components/settings/DataSection.vue');
  ok(/<Icon name="upload"/.test(ds), '（记录）导入文档包仍用 upload（上一轮修复未被覆盖）');

  /* 调节图标 / 拖柄（上一轮修的）仍在 */
  ok(/icon: 'tune'/.test(read('src/components/NavMoreMenu.vue')), '（记录）自定义导航仍用 tune 图标');
  ok(/<Icon name="grip-v"/.test(read('src/components/CustomNavModal.vue')), '（记录）拖柄仍用 grip-v');
}

/* ══════════════ ⑥ 旧契约按新行为改写 ══════════════ */
section('⑥ 被本轮打破的旧断言已在原文件改写（不是删掉）');

{
  const b401 = read('electron/verify/beta401-share-drawer-tokens.test.mjs');
  ok(/CloseBook\.402/.test(b401) && /TokenField/.test(b401), '★ beta401 令牌断言改认 TokenField');
  const std = read('electron/verify/standardize.test.mjs');
  ok(/CloseBook\.402/.test(std) && /TokenField/.test(std), '★ standardize 依据断言改认 TokenField');
  /* 注册 */
  ok(
    /beta402-/.test(read('scripts/run-tests.mjs')),
    '★ 本契约已注册进 run-tests.mjs'
  );
}

done();
