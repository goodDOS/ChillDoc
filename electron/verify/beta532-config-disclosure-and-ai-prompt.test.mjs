/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.532 · 契约：MCP 配置折叠去掉「配置文件位置」（改名 配置内容与令牌、删重复项）+ AI 说明复制按钮移入方框
 *   §1 配置折叠结构  §2 复制按钮入框  §3 i18n 12 语键改名（apiConfigPath → apiConfigDetail）  §4 台账/注册/文档 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = f => readFileSync(path.join(ROOT, f), 'utf8');
const stripComments = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const { ok, section, done } = createHarness();

const apiRaw = read('src/components/settings/ApiSection.vue');
const apiTpl = stripComments(apiRaw.slice(apiRaw.indexOf('<template>'), apiRaw.lastIndexOf('</template>')));
const apiCss = stripComments(apiRaw.slice(apiRaw.indexOf('<style scoped>'), apiRaw.indexOf('</style>')));
const aiRaw = read('src/components/settings/AiCodeSection.vue');
const aiTpl = stripComments(aiRaw.slice(aiRaw.indexOf('<template>'), aiRaw.lastIndexOf('</template>')));
const aiCss = stripComments(aiRaw.slice(aiRaw.indexOf('<style scoped>'), aiRaw.indexOf('</style>')));

section('1. MCP 配置区块：去掉「配置文件位置」并改名（表述正确、不重复；Beta.540 起直出）');
{
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 用户「除目录工具外，其它折叠取消」：原 <summary> 折叠标题改为直出小标题 .api-subtitle（同用 apiConfigDetail），断言随口径更新 */
  ok(/<span class="api-subtitle">\{\{ t\('settings\.apiConfigDetail'\) \}\}<\/span>/.test(apiTpl) && !/<summary>\{\{ t\('settings\.apiConfigDetail'\)/.test(apiTpl), '★ 配置区块标题改用 apiConfigDetail 并直出（api-subtitle），不再叫 apiConfigPath、不再折叠');
  ok(!/apiConfigPath/.test(apiRaw), '★ ApiSection 不再引用 apiConfigPath');
  ok(!/api-cfg-file/.test(apiTpl) && !/\.api-cfg-file\s*\{/.test(apiCss), '删除 api-cfg-file 展示与样式（不再把文件名当位置挂标题右侧）');
  ok(!/cfg\.file/.test(apiTpl), '模板不再展示 cfg.file（折叠内重复的「配置文件位置 / mcp.json」行已删）');
  ok(/<pre class="tool-code api-code"[^>]*>\{\{ cfg\.text \}\}<\/pre>/.test(apiTpl), '配置文件型客户端仍展示配置片段（cfg.text）');
  ok(/<div class="kv api-gui" v-if="cfg && cfg\.gui">/.test(apiTpl) && /apiFieldUrl/.test(apiTpl), 'GUI 型客户端仍展示逐项字段');
  ok(/<div class="api-token-inline">/.test(apiTpl) && /common\.refreshToken/.test(apiTpl), '令牌重置与说明仍在折叠内（beta527 契约）');
}

section('2. 「可粘贴给 AI 的说明」复制按钮移入方框内');
{
  ok(!/ai-prompt-head/.test(aiRaw), '★ 旧标题行 .ai-prompt-head 已删（不再把按钮放在标题右侧外部）');
  ok(/<b class="ai-prompt-title">\{\{ t\('settings\.aiCodePromptHint'\) \}\}<\/b>/.test(aiTpl), '标题独立成行（ai-prompt-title）');
  ok(/<div class="ai-prompt-box">\s*<code class="ai-prompt-body">\{\{ promptText \}\}<\/code>\s*<button class="btn btn-icon ai-prompt-copy" type="button" @click="copyPrompt" :aria-label="t\('common\.copy'\)" :title="t\('common\.copy'\)">/.test(aiTpl), '★ 复制按钮在 .ai-prompt-box 内、紧邻说明文本（方框里）');
  ok(/class="btn btn-icon ai-prompt-copy"/.test(aiTpl) && /:aria-label="t\('common\.copy'\)"/.test(aiTpl) && /:title="t\('common\.copy'\)"/.test(aiTpl), '纯图标按钮保留 aria-label + title（无障碍底线）');
  ok(/\.ai-prompt-box \{\s*position: relative;\s*\}/.test(aiCss), '方框容器 position:relative 作为按钮定位基准');
  ok(/\.ai-prompt-copy \{\s*position: absolute;\s*top: 4px;\s*right: 4px;\s*\}/.test(aiCss), '★ 按钮绝对定位于方框内右上角');
  ok(/\.ai-prompt-body \{[\s\S]{0,400}padding: 8px 42px 8px 10px;/.test(aiCss), '说明文本右侧留 42px 避让按钮（不压字）');
  ok(/\.ai-prompt-title \{[\s\S]{0,160}font-weight: var\(--fw-semibold\)/.test(aiCss), '标题字重走 token（无字面量）');
}

section('3. i18n 12 语：apiConfigPath → apiConfigDetail');
{
  const langs = ['zh-CN', 'zh-TW', 'en', 'ja', 'de', 'fr', 'es', 'it', 'ko', 'ru', 'ar', 'is'];
  const vals = {};
  for (const l of langs) {
    const f = read(`src/i18n/parts/settings.${l}.js`);
    const m = f.match(/\n {2}apiConfigDetail: '([^']+)',/);
    ok(!!m && m[1].trim().length > 0, `settings.${l}.js 有非空 apiConfigDetail`);
    ok(!/\bapiConfigPath:/.test(f), `settings.${l}.js 已无 apiConfigPath 键`);
    ok(/Beta\.532/.test(f.slice(0, 400)), `settings.${l}.js 文件头有 Beta.532 索引追溯`);
    vals[l] = m ? m[1] : '';
  }
  const { toTw } = await import(pathToFileURL(path.join(ROOT, 'electron/verify/tw-han-map.mjs')).href);
  ok(vals['zh-TW'] === toTw(vals['zh-CN']), 'zh-TW = zh-CN 机械转写（配置內容與令牌）');
  ok(vals.en !== vals.fr && vals.de !== vals.en && vals.es !== vals.en, '非英语种不与英文雷同（standardize 底线）');
}

section('4. 台账 / 注册 / 文档');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/532:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 532');
  ok(/const R532 = \[/.test(ledger) && /\.\.\.R532\b/.test(ledger), 'R532 并入 LEDGER');
  ok(/const R532I18n = homeI18nFiles\(ROOT\)[\s\S]{0,200}settings\.[\s\S]{0,120}apiConfigDetail:/.test(ledger), 'R532I18n：settings 12 语索引段锚点 apiConfigDetail');
  ok(read('scripts/run-tests.mjs').includes('beta532-config-disclosure-and-ai-prompt.test.mjs'), 'run-tests 注册本契约');
  ok(existsSync(path.join(ROOT, 'docs/规格-CloseBook.532-配置折叠文案与说明复制按钮.md')), '规格文档存在');
  ok(existsSync(path.join(ROOT, '验收清单-CloseBook.532-配置折叠文案与说明复制按钮.md')), '验收清单存在');
}

done();
