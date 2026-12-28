/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 新建契约：MCP 面板向静态站源面板看齐（细线分区/无框）+ 除「工具目录」外两处折叠取消 */
/**
 * Beta.540 契约：MCP 工具面板向静态站源面板看齐
 *
 * 用户原话：「静态站源的红框内的内容还有实际作用吗？mcp工具面板设计向静态站源看齐，除目录工具外，其它折叠取消」
 *
 * 概念对齐（concept-web-align / Progressive Disclosure → Static Site Source visual system）：
 *   · 静态站源面板参考样式（SiteSourcePanel.vue）：
 *     - 分区 .ss-sec / .ss-sec + .ss-sec { padding-top:16px; border-top:1px solid var(--border) }（细线分区、无卡片框）
 *     - 分区标题 .ss-sec-title { font-size:12px; font-weight:600; color:var(--text-2) }
 *     - 不包边框卡片，不使用装饰性底色
 *   · NN/g 渐进披露：「默认只展示最常用的选项，进阶选项按需展开」——本轮用户明确要求「除目录工具外，其它折叠取消」：
 *     只保留「工具目录」（长清单）这一处折叠，其余内容（配置内容与令牌、连接自检、最近调用等）直出可见。
 *
 * 验证点：
 *   1. ApiSection 折叠只剩 1 处 <details>（工具目录 api-catalog）；不再有 api-disclosure（配置折叠、诊断折叠均取消）
 *   2. API 面板细线分区：.api-group 相邻分区 16px + 1px border-top；无 '.tool-row' 卡片框残留；连接概况 .api-stats 去框
 *   3. 共享 .tool-sec-title 样式在 components.css 中定义（12px / semibold / text-2，与 .ss-sec-title 同口径）
 *   4. AiCodeSection 标题改共享 .tool-sec-title 纯标题（原 <h3 class="tool-head"> 带 Icon）；启用行 .ai-switch-row 去卡片框
 *   5. i18n 12 语新增 settings.apiOverview / settings.apiDiagTitle，繁体由简体转写（zh-TW 含 連接概況 / 運行診斷）
 *   6. 唯一主 CTA（btn-primary）唯一、令牌重置仍保留（不损失 Beta.527 安全语义）
 *   7. 台账 ROUND_MODEL[540] / R540 / run-tests 注册 / 规格与验收文档
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => existsSync(path.join(ROOT, p));
const stripComments = s =>
  s
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const { ok, section, done } = createHarness();

const apiRaw = read('src/components/settings/ApiSection.vue');
const apiTpl = stripComments(apiRaw.slice(apiRaw.indexOf('<template>'), apiRaw.lastIndexOf('</template>')));
const apiCss = stripComments(apiRaw.slice(apiRaw.indexOf('<style scoped>'), apiRaw.indexOf('</style>')));
const aiRaw = read('src/components/settings/AiCodeSection.vue');
const aiTpl = stripComments(aiRaw.slice(aiRaw.indexOf('<template>'), aiRaw.lastIndexOf('</template>')));
const aiCss = stripComments(aiRaw.slice(aiRaw.indexOf('<style scoped>'), aiRaw.indexOf('</style>')));
const compCss = read('src/styles/components.css');

section('1. ApiSection 折叠只剩 1 处：工具目录（除目录工具外其它折叠全取消）');
{
  ok((apiTpl.match(/<details\b/g) || []).length === 1, '★ ApiSection 全模板只剩 1 个 <details>（实得 ' + (apiTpl.match(/<details\b/g) || []).length + '）');
  ok(/<details class="api-catalog"/.test(apiTpl), '★ 唯一保留的折叠是工具目录 api-catalog');
  ok(/<summary>\{\{ t\('settings\.apiCatalogTitle'/.test(apiTpl), '工具目录折叠标题正常渲染（apiCatalogTitle）');
  ok(!/api-disclosure/.test(apiTpl), '★ 配置折叠 api-disclosure 已从模板删除');
  ok(!/api-disclosure api-diag/.test(apiTpl), '★ 诊断折叠 api-disclosure api-diag 已从模板删除');
  ok(/class="api-group api-diag"/.test(apiTpl), '★ 诊断区改为 .api-group api-diag 直出');
  ok(/<span class="api-subtitle">\{\{ t\('settings\.apiConfigDetail'\) \}\}<\/span>/.test(apiTpl), '★ 「配置内容与令牌」折叠取消，改小标题 .api-subtitle 直出');
  ok(/<div class="api-token-inline">/.test(apiTpl) && /common\.refreshToken/.test(apiTpl), '令牌重置与说明仍存在（不损失安全语义）');
  ok(/@click="resetToken"/.test(apiTpl) && /apiTokenTip/.test(apiTpl), '重置令牌入口与后果提示保留');
  ok((apiTpl.match(/btn btn-primary/g) || []).length === 1, '★ 全模板仍只有 1 个 btn-primary（复制客户端配置）');
}

section('2. 细线分区、无卡片框（向静态站源 .ss-sec / .ss-sec-title 看齐）');
{
  ok(/\.api-group \{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;[^}]*gap:\s*10px;/s.test(apiCss), '.api-group 竖排 flex，gap 10px（与 .ss-sec 同口径）');
  ok(/\.api-group \+ \.api-group,\s*\n\.api-group \+ \.api-step,\s*\n\.api-step \+ \.api-group \{[\s\S]{0,140}padding-top:\s*16px;[\s\S]{0,120}border-top:\s*1px solid var\(--border\);/.test(apiCss), '★ 相邻分区 16px + 1px 细线分隔（同 .ss-sec + .ss-sec）');
  ok(/\.api-stats \{[^}]*border:\s*none;[^}]*border-radius:\s*0;[^}]*background:\s*transparent;/s.test(apiCss), '★ 连接概况 .api-stats 去框（无边框/圆角/底色，仅行间细线）');
  ok(/\.api-gui \{[^}]*border:\s*none;[^}]*border-radius:\s*0;[^}]*background:\s*transparent;/s.test(apiCss), '★ GUI 字段表 .api-gui 去框');
  ok(!/\.api-disclosure/.test(apiCss), '★ 删除 api-disclosure 折叠样式（边框/圆角/底色/箭头）');
  ok(!/\.api-enable-row\b[\s\S]{0,120}border:\s*1px solid var\(--border\)/.test(apiCss), '启用开关行不再带 1px 边框卡片');
  ok(/\.api-subtitle \{[^}]*font-size:\s*12px;[^}]*font-weight:\s*var\(--fw-semibold\);[^}]*color:\s*var\(--text-2\);/s.test(apiCss), '★ .api-subtitle 12px semibold text-2（同 .ss-sec-title）');
  ok(/\.api-step-head \.field-label,\s*\n\.api-subhead \.field-label \{[\s\S]{0,120}font-size:\s*12px;[\s\S]{0,80}font-weight:\s*var\(--fw-semibold\);[\s\S]{0,80}color:\s*var\(--text-2\);/.test(apiCss), '★ span.field-label（步骤头/子标题）也统一 12px semibold text-2（原先全局 .field-label 只对 label 生效）');
}

section('3. 共享 .tool-sec-title（components.css 唯一来源）');
{
  ok(/\.tool-sec-title \{\s*\n\s*font-size:\s*12px;\s*\n\s*font-weight:\s*var\(--fw-semibold\);\s*\n\s*color:\s*var\(--text-2\);/.test(compCss), '★ components.css 定义共享 .tool-sec-title（12px / semibold / text-2）');
  ok(/Beta\.540/.test(compCss.slice(compCss.indexOf('.tool-sec-title') - 300, compCss.indexOf('.tool-sec-title') + 50)), '.tool-sec-title 上方有 Beta.540 追溯注释');
  ok(/<div class="tool-sec-title">\{\{ t\('settings\.apiOverview'\) \}\}<\/div>/.test(apiTpl), '★ 连接概况分区标题用共享 .tool-sec-title');
  ok(/<div class="tool-sec-title">\{\{ t\('settings\.apiDiagTitle'\) \}\}<\/div>/.test(apiTpl), '★ 运行诊断分区标题用共享 .tool-sec-title');
  ok(/<h3 class="tool-sec-title ai-title">/.test(aiTpl), '★ AiCodeSection 标题用共享 .tool-sec-title');
}

section('4. AiCodeSection 去卡片框 + 纯标题（向静态站源看齐）');
{
  ok(!/class="tool-head"/.test(aiTpl), '★ AiCodeSection 不再用旧 .tool-head 标题结构（含 key 图标）');
  ok(!/<Icon name="key"/.test(aiTpl), '★ 标题里的 key 图标已移除（纯文字小标题）');
  ok(/<div class="ai-switch-row">/.test(aiTpl) && !/<div class="tool-row"/.test(aiTpl), '★ 启用开关行从 .tool-row 卡片框改为 .ai-switch-row 扁平行');
  ok(/\.ai-switch-row \{[^}]*display:\s*flex;[^}]*justify-content:\s*space-between;/s.test(aiCss), '.ai-switch-row 左文右开关布局');
  ok(/\.ai-switch-title \{[^}]*font-size:\s*12px;[^}]*font-weight:\s*var\(--fw-semibold\);[^}]*color:\s*var\(--text-2\);/s.test(aiCss), '.ai-switch-title 12px semibold text-2（同 .tool-sec-title 口径）');
  ok(/\.ai-title \{/.test(aiCss), '.ai-title 局部规则存在（h3 reset margin）');
  ok(/class="ai-prompt-box"/.test(aiTpl) && /class="btn btn-icon ai-prompt-copy"/.test(aiTpl), 'AI 提示词方框与复制按钮保留（beta532 契约）');
  ok(/ai-warn/.test(aiTpl) && /aiCodeWarnTitle/.test(aiTpl), '风险提示块保留（beta487 契约）');
}

section('5. i18n 12 语新增 apiOverview / apiDiagTitle，繁体由简体转写');
{
  const LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'de', 'fr', 'es', 'it', 'ko', 'ru', 'ar', 'is'];
  for (const l of LANGS) {
    const txt = read(`src/i18n/parts/settings.${l}.js`);
    ok(new RegExp('\\bapiOverview:\\s*\\S').test(txt), `${l} 含 apiOverview`);
    ok(new RegExp('\\bapiDiagTitle:\\s*\\S').test(txt), `${l} 含 apiDiagTitle`);
    ok(/Beta\.540/.test(txt.slice(0, 800)), `${l} 文件头含 Beta.540 索引追溯`);
  }
  ok(/apiOverview: '连接概况'/.test(read('src/i18n/parts/settings.zh-CN.js')) && /apiDiagTitle: '运行诊断'/.test(read('src/i18n/parts/settings.zh-CN.js')), 'zh-CN 值正确');
  const tw = read('src/i18n/parts/settings.zh-TW.js');
  ok(/apiOverview: '連接概況'/.test(tw), '★ zh-TW 由简体转写：連接概況（况→況 字形补齐）');
  ok(/apiDiagTitle: '運行診斷'/.test(tw), 'zh-TW 由简体转写：運行診斷');
  ok(/apiOverview: 'Overview'/.test(read('src/i18n/parts/settings.en.js')), 'en 值');
  ok(/apiOverview: '接続概要'/.test(read('src/i18n/parts/settings.ja.js')), 'ja 值');
}

section('6. 台账 / 注册 / 文档');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/540:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 540 型号');
  ok(/const R540 = \[/.test(ledger) && /\.\.\.R540,/.test(ledger), 'R540 段并入 LEDGER');
  ok(/const R540SettingsI18n = homeI18nFiles\(ROOT\)[\s\S]{0,200}settings\.[\s\S]{0,80}apiOverview:/.test(ledger), 'R540SettingsI18n：settings 12 语索引段锚点 apiOverview');
  ok(read('scripts/run-tests.mjs').includes("'electron/verify/beta540-mcp-panel-align-site-source.test.mjs',"), 'run-tests 注册本契约');
  ok(exists('docs/规格-CloseBook.540-MCP面板对齐静态站源.md'), '规格文档存在');
  ok(exists('验收清单-CloseBook.540-MCP面板对齐静态站源.md'), '验收清单存在');
}

done();
