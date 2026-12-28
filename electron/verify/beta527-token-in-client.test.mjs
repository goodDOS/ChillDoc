/**
 * Beta.527 契约：MCP 访问令牌整合进目标客户端（去掉独立令牌展示）
 *
 * 用户原话（2026-12-18）：「把 mcp 的访问令牌整合到目标客户端里，功能上来讲无需单独展示，你想想」。
 *
 * 概念对齐（concept-web-align，NN/g Progressive Disclosure）：
 *   「Initially, show users only a few of the most important options. Offer a larger set of
 *    specialized options upon request.」/「Defer advanced or rarely used features to a secondary
 *    screen... place the advanced features button in a clearly visible spot.」
 *   据此：客户端配置本身已含 Authorization: Bearer <token>，主路径只保留「选择目标客户端 → 复制配置」，
 *   令牌字段查看与「重置令牌」归入该步骤的折叠详情，消除同一凭据的重复展示。
 *
 * 验证点：
 *   1. ApiSection 主路径只剩 1 个步骤编号（目标客户端），无独立 TokenField 令牌块
 *   2. 折叠详情内含 Bearer 字段、重置令牌按钮（common.refreshToken）与 apiTokenTip 后果说明
 *   3. resetToken() 成功后同步 genConfig()，保证配置片段中的 Bearer 不落后于新令牌
 *   4. 唯一 btn-primary 仍是 copyConfig；TokenField 单一来源在 SharePanel / OpCodeResetDialog 未受损
 *   5. R527 台账并入 LEDGER；规格/验收清单存在
 *
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 用户「mcp 工具面板设计向静态站源看齐，除目录工具外其它折叠取消」：
 *   原「折叠详情内」断言改为「配置区块直出」断言：Bearer / 配置片段 / 重置令牌 / apiTokenTip 仍在同一配置区块内（`api-config`），
 *   折叠容器 `<details class="api-disclosure">` 已不存在，诊断区同样直出（`api-group api-diag`），仅保留 `<details class="api-catalog">`。
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => existsSync(path.join(ROOT, p));
const strip = s =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const tplOf = s => s.slice(s.indexOf('<template>'), s.lastIndexOf('</template>') + '</template>'.length);
const { ok, section, done } = createHarness();

const raw = read('src/components/settings/ApiSection.vue');
const code = strip(raw);
const tpl = tplOf(raw);
const ledger = read('electron/verify/attribution-ledger.mjs');

section('1. 主路径：单步骤「目标客户端」，无独立令牌块');

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.531 · 用户「1 字标是多余的」：步骤编号圆标删除，主路径只留「目标客户端」标签 */
ok((code.match(/class="api-step-num"/g) || []).length === 0 && /apiClientLabel/.test(tpl), '★ 主路径无步骤编号圆标，只保留目标客户端标签');
ok(!/import TokenField/.test(code) && !/<TokenField/.test(tpl), '★ ApiSection 不再单独渲染 TokenField 令牌块');
ok(/apiCopyConfig/.test(tpl), '步骤 1 主 CTA 仍是「复制客户端配置」');
ok((code.match(/btn btn-primary/g) || []).length === 1, '★ 主路径仍只有 1 个 btn-primary');
ok(/api-cfg-row field-inline/.test(tpl), '保留 .field-inline 锚点（beta402）');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · MCP 重排：状态卡改两列网格（class="kv api-overview api-stats"），连接概况仍独立成区 */
ok(/class="kv api-overview api-stats"/.test(tpl), '连接概况独立成区不变');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 用户「除目录工具外，其它折叠取消」：诊断区不再折叠（原 api-disclosure api-diag → api-group api-diag 直出） */
ok(/class="api-group api-diag"/.test(tpl) && !/api-disclosure/.test(tpl.replace(/<!--[\s\S]*?-->/g, '')), '★ 诊断区直出（api-group api-diag），不再有 api-disclosure 折叠');
ok(/role="region"/.test(code) && /role="status"/.test(code) && /role="switch"/.test(code), '无障碍语义保留');

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 标题改「配置区块直出」：折叠取消后同一组断言直接作用于直出区块（渐进披露口径由 Beta.540 改为常驻展示） */
section('2. 令牌整合进目标客户端配置区块（直出）');

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.540 · 「配置内容与令牌」折叠取消改为直出区块 .api-config；截取范围由 details 改为 api-config 容器 */
const cfgDisclosure = tpl.slice(
  tpl.indexOf('class="api-config"'),
  tpl.indexOf('<!-- 3 运行诊断')
);

ok(/Bearer \{\{ token \}\}/.test(cfgDisclosure), '★ GUI 客户端字段明细保留 Bearer {{ token }}');
ok(/<pre class="tool-code api-code"/.test(cfgDisclosure), 'JSON 客户端配置片段保留（内含 Bearer）');
ok(/@click="resetToken"/.test(cfgDisclosure) && /common\.refreshToken/.test(cfgDisclosure),
  '★ 「重置令牌」次要按钮整合在目标客户端折叠详情内（复用 common.refreshToken）');
ok(/apiTokenTip/.test(cfgDisclosure), '★ 令牌重置后果提示紧邻重置按钮（不丢失安全语义）');
ok(!/btn btn-primary/.test(cfgDisclosure), '折叠详情内不新增强调色主按钮（主 CTA 唯一）');

section('3. 联动点：重置令牌后刷新配置，单一来源未受损');

const resetFn = code.slice(code.indexOf('async function resetToken()'), code.indexOf('async function copyConfig()'));
ok(/A\.apiResetToken\(\)/.test(resetFn), '★ 重置仍走 A.apiResetToken() 单一通道');
ok(/genConfig\(\)/.test(resetFn), '★ 重置成功后重新生成 cfg，配置片段与复制内容同步为新令牌');
ok(/token\.value\s*=\s*r\.token/.test(resetFn), 'token ref 同步最新值供 cfg.gui 渲染');
ok(/A\.apiClientConfig\(\{ client: client\.value \}\)/.test(code), '配置仍走 A.apiClientConfig 单一来源');
ok(/A\.copyText\(\{ text \}\)/.test(code), '复制配置仍走主进程剪贴板单一来源');

const mcpCfg = read('electron/services/mcp-config.js');
ok(/Bearer \$\{token\}/.test(mcpCfg), '★ 主进程生成的客户端配置本身含 Bearer 令牌（证明独立展示冗余）');

const tf = strip(read('src/components/TokenField.vue'));
const share = strip(read('src/components/SharePanel.vue'));
const opReset = strip(read('src/components/OpCodeResetDialog.vue'));
ok(/class="token-field"/.test(tf), 'TokenField 组件保持完整（其它调用方继续复用）');
ok(/import TokenField/.test(share) && /<TokenField/.test(share), 'SharePanel 令牌单一来源未受影响');
ok(/import TokenField/.test(opReset) && /<TokenField/.test(opReset), 'OpCodeResetDialog 令牌单一来源未受影响');

section('4. 台账与文档');

ok(/527:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 527');
ok(/const R527 = \[/.test(ledger), 'R527 段存在');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.528 · LEDGER 尾部在 R527 后追加 ...R528 / ...R528I18n → 断言改为 R526→R527 相邻且 R527 已展开并入（不锁死尾行） */
ok(/\.\.\.R526,\s*\n\s*\.\.\.R527,/.test(ledger) && /\.\.\.R527,?[\s\S]{0,80}\];|\.\.\.R527,?[\s\S]{0,80}\.\.\.R528/.test(ledger), 'R527 并入 LEDGER（Beta.528 在尾部继续展开）');
ok(
  exists('docs/规格-CloseBook.527-访问令牌整合进目标客户端.md') &&
    exists('验收清单-CloseBook.527-访问令牌整合进目标客户端.md'),
  '规格与验收清单齐备'
);

done();
