/**
 * Beta.371 「MCP 增加对 DeepSeek Harness 的支持」契约
 * （先红后绿，需经活性变异验证）
 *
 * 【用户需求（原话）】
 *   「MCP增加对DeepSeek Harness的支持」
 *
 * 【规格拍板（AskUserQuestion，不得自行改动）】
 *   q-0 令牌 = **明文内嵌** `Authorization: Bearer <token>`：与既有 12 个客户端一致、
 *        复制粘贴即用；专属 note 里明确警告 cordis.patch.yml 勿入库。
 *        （官方 handbook 建议 process.env，但那要用户额外设环境变量且破坏「粘贴即用」，
 *         用户选择保持项目一致性。）
 *   q-1 配置落点 = **家目录级** `~/.dsh/cordis.patch.yml`：对 Desktop / dsh web 所有
 *        profile 生效，官方 crosswalk 教程用的就是它；note 强调保留已有内容、只追加这一段。
 *
 * 【源码级摸底结论（已核实，不是猜测）】
 *   ① 项目内置 MCP server：127.0.0.1:<port>/mcp，只暴露 tools（8 个），Bearer 鉴权。
 *      设置页「本地接口」下拉从 A.apiClients() 取清单 → ipc/api.js:60 直接
 *      mcpConfig.CLIENTS.map(...)，故 **前端不需要为 dsh 特判**。
 *   ② 既有 12 个客户端全部产出 JSON / TOML 片段、令牌明文内嵌；
 *      mcp-config.test.mjs §2 硬断言「全部非 gui 客户端含 URL 与令牌」。
 *   ③ DeepSeek Harness（dsh）经 @deepseek-ai/dsh-mcp-client 接 MCP，配置是 **YAML
 *      cordis.patch.yml**，形状（deepseek-harness-handbook / crosswalk 官方教程）：
 *        - insert:
 *            - id: mcp-web
 *              name: '@deepseek-ai/dsh-mcp-client'
 *              config:
 *                serverName: web
 *                transport: streamable-http
 *                url: http://localhost:3000/mcp
 *                headers:
 *                  Authorization: Bearer <...>
 *      · `- insert:` 行缺了会被**静默跳过、工具不出现**（官方明确警告）；
 *      · transport 是连字符 `streamable-http`，不是驼峰 streamableHttp、也不是 http；
 *      · serverName 决定模型可见工具名 mcp__<server>__<tool>，必须稳定；
 *      · dsh 只桥接 MCP tools（resources/prompts 无消费者）—— 与本服务恰好吻合。
 *   ④ i18n：12 语 settings.apiClient* / apiNote*；standardize 有两条硬约束：
 *      · §8 繁体 = 简体逐字转字形（toTwHan），用词不得变；
 *      · §①c 非英文/非中文语言的值不得等于英文原文，品牌名需登记 TRANSLATION_EXEMPT。
 *   ⑤ README.md:105 写死「一键生成 12 种客户端配置」，加客户端后必须同步（公开仓库 §5）。
 *
 * 【断言活性】正向锁跑 **真实 build() 输出**（不是只正则读源码）；负向锁跑剥注释文本。
 *
 * 运行：node electron/verify/beta371-dsh-mcp-client.test.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';
import { toTw as toTwHan } from './tw-han-map.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => {
  try {
    return readFileSync(path.join(ROOT, p), 'utf8');
  } catch {
    return '';
  }
};
/** 只剥 JS 注释（.js / .mjs 契约与源码的元断言用） */
const stripJs = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
/** 剥块注释 + HTML 注释 + 行注释（.vue 组件用） */
const strip = s =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^[ \t]*\/\/.*$/gm, '');

const require = createRequire(import.meta.url);
const cfg = require(path.join(ROOT, 'electron/services/mcp-config.js'));
const CTX = { url: 'http://127.0.0.1:45871/mcp', token: 'deadbeef', port: 45871 };
const dsh = cfg.build('dsh', CTX);

const cfgSrc = stripJs(read('electron/services/mcp-config.js'));
const ipcSrc = stripJs(read('electron/ipc/api.js'));
const apiVue = strip(read('src/components/settings/ApiSection.vue'));
const stdSrc = read('electron/verify/standardize.test.mjs');
const runTests = read('scripts/run-tests.mjs');
const readme = read('README.md');

const partsDir = path.join(ROOT, 'src/i18n/parts');
const LANGS = readdirSync(partsDir)
  .filter(f => /^settings\..+\.js$/.test(f))
  .map(f => f.replace(/^settings\.|\.js$/g, ''));
/** 取字典里某个 key 的单行字符串值（文案内刻意不用单引号，便于安全提取） */
const valOf = (lng, key) => {
  const m = new RegExp(`\\b${key}:\\s*'([^']*)'`).exec(stripJs(read(`src/i18n/parts/settings.${lng}.js`)));
  return m ? m[1] : null;
};

/* ═════════════ 0. 依据：源码与字典真实读到（防空文件把反向锁骗绿） ═════════════ */
section('0. 依据：源码与字典真实读到');
{
  ok(cfgSrc.length > 1000, '（依据）mcp-config.js 真实读到且非空');
  ok(!!dsh && typeof dsh.text === 'string', '（依据）build("dsh") 返回真实对象');
  ok(LANGS.length === 12, `（依据）settings 域共 ${LANGS.length} 语字典`);
  ok(stdSrc.length > 5000 && readme.length > 1000, '（依据）standardize / README 真实读到');
}

/* ═════════════ 1. 客户端清单：dsh 在册、非 gui、家目录级落点 ═════════════ */
section('1. CLIENTS 登记 dsh');
{
  ok(cfg.IDS.includes('dsh'), '★ 客户端清单包含 dsh');
  ok(new Set(cfg.IDS).size === cfg.IDS.length, '★ 清单无重复 id');
  ok(cfg.IDS.length === 13, `★ 客户端数量 12 → 13（实得 ${cfg.IDS.length}）`);
  const meta = cfg.CLIENTS.find(c => c.id === 'dsh');
  ok(!!meta && meta.gui === false, '★ dsh 非界面填写型（有可粘贴的 YAML 片段）');
  ok(!!meta && meta.file === '~/.dsh/cordis.patch.yml', '★ file 指向家目录级 ~/.dsh/cordis.patch.yml（规格 q-1）');
  const gui = cfg.CLIENTS.filter(c => c.gui).map(c => c.id);
  ok(gui.length === 2 && gui.includes('qwen') && gui.includes('doubao'), '★ 边界锁：仍只有千问与豆包是 gui（mcp-config.test.mjs §6 不破）');
  ok(dsh.id === 'dsh' && dsh.gui === false, '★ build("dsh") 回传自身 id 与非 gui 标记');
  ok(dsh.note === 'Dsh', '★ noteOf("dsh") = Dsh（前端拼 settings.apiNoteDsh）');
}

/* ═════════════ 2. YAML 形状：真跑 build()，逐字段锁官方口径 ═════════════ */
section('2. build("dsh") 产出 DeepSeek Harness 官方 YAML');
{
  const t = dsh.text;
  // insert 行：官方明确警告缺了会被静默跳过、工具不出现
  ok(/^- insert:\s*$/m.test(t), '★ 顶层有 `- insert:` 行（缺了会被静默跳过、工具不出现）');
  ok(/id:\s*mcp-chilldoc/.test(t), '★ plugin row 的 id 为 mcp-chilldoc');
  ok(/name:\s*'@deepseek-ai\/dsh-mcp-client'/.test(t), "★ name 是官方客户端包 @deepseek-ai/dsh-mcp-client");
  ok(/^\s*config:\s*$/m.test(t), '★ 有 config: 段（serverName/transport/url/headers 都在其下）');
  ok(/serverName:\s*chilldoc/.test(t), '★ serverName = chilldoc（决定 mcp__chilldoc__* 工具名前缀）');
  ok(/transport:\s*streamable-http/.test(t), '★ transport 是连字符 streamable-http（不是驼峰、不是 http）');
  ok(/url:\s*http:\/\/127\.0\.0\.1:45871\/mcp/.test(t), '★ url 写入真实本机端点');
  ok(/^\s*headers:\s*$/m.test(t), '★ 有 headers: 段');
  // q-0 明文内嵌：真实令牌必须出现在片段里，粘贴即用
  ok(/Authorization:\s*Bearer deadbeef/.test(t), '★ Authorization 明文内嵌真实令牌（规格 q-0：粘贴即用）');
  ok(t.includes(CTX.token), '★ build 输出含 CTX.token（mcp-config.test.mjs §2 对 dsh 同样成立）');
  ok(t.includes(CTX.url), '★ build 输出含 CTX.url');
}

/* ═════════════ 3. 反向锁：不是 JSON、不套别的客户端写法、不走环境变量 ═════════════ */
section('3. 反向锁：YAML 不被「统一成 JSON」或换成环境变量写法');
{
  const t = dsh.text;
  ok(!/^\s*\{/m.test(t), '★ 片段不是 JSON 对象（dsh 只认 YAML patch）');
  ok(!/"\w+"\s*:/.test(t), '★ 不含 JSON 风格带引号的键');
  ok(!/mcpServers/.test(t), '★ 不含 mcpServers（那是其它客户端的键，dsh 用 insert）');
  ok(!/streamableHttp/.test(t), '★ 不含驼峰 streamableHttp（dsh 要连字符 streamable-http）');
  ok(!/"type"\s*:/.test(t), '★ 不含 JSON 的 type 字段');
  ok(!/!!js|process\.env|\$\{/.test(t), '★ 不含环境变量/JS 表达式写法（规格 q-0 是明文，不是官方 process.env 建议）');
  // 复用既有 pick()，不另写一份 url/token 拼接
  ok(/function pick\s*\(/.test(cfgSrc) && /const \{ url, token \} = pick\(ctx\)/.test(cfgSrc), '★ 仍复用 pick(ctx) 取 url/token，不另写一份');
  ok(/case 'dsh':/.test(cfgSrc), '★ build() 里有独立的 dsh 分支（不混进 default 的 JSON 口径）');
}

/* ═════════════ 4. 12 语 i18n：品牌名不译、说明真译、繁体逐字转字形 ═════════════ */
section('4. 12 语 apiClientDsh / apiNoteDsh');
{
  const missClient = [];
  const missNote = [];
  for (const l of LANGS) {
    if (!valOf(l, 'apiClientDsh')) missClient.push(l);
    if (!valOf(l, 'apiNoteDsh')) missNote.push(l);
  }
  ok(missClient.length === 0, `★ 12 语 apiClientDsh 齐全${missClient.length ? ' → 缺：' + missClient.join('、') : ''}`);
  ok(missNote.length === 0, `★ 12 语 apiNoteDsh 齐全${missNote.length ? ' → 缺：' + missNote.join('、') : ''}`);
  const brandBad = LANGS.filter(l => valOf(l, 'apiClientDsh') !== 'DeepSeek Harness');
  ok(brandBad.length === 0, `★ 12 语客户端名一律用品牌原名 DeepSeek Harness（不翻译）${brandBad.length ? ' → ' + brandBad.join('、') : ''}`);

  const enNote = valOf('en', 'apiNoteDsh');
  const untranslated = LANGS.filter(l => l !== 'en' && valOf(l, 'apiNoteDsh') === enNote);
  ok(!!enNote && untranslated.length === 0, `★ 11 个非英语语言的说明都真翻译（不等于英文原文）${untranslated.length ? ' → ' + untranslated.join('、') : ''}`);

  const cnNote = valOf('zh-CN', 'apiNoteDsh');
  const twNote = valOf('zh-TW', 'apiNoteDsh');
  ok(!!cnNote && !!twNote && twNote === toTwHan(cnNote), '★ 繁体 apiNoteDsh = 简体逐字转字形（standardize §8 口径）');
  // note 必须把三个真坑讲清，否则用户必然踩：insert 行、连字符 transport、明文令牌勿入库
  ok(!!cnNote && /insert/.test(cnNote), '★ 说明提到 - insert: 行（静默跳过的坑）');
  ok(!!cnNote && /streamable-http/.test(cnNote), '★ 说明提到连字符 transport 写法');
  ok(!!cnNote && /明文|令牌|仓库/.test(cnNote), '★ 说明警告明文令牌与勿提交仓库');
}

/* ═════════════ 5. 边界锁：豁免登记、注册、文档数字、前端零特判 ═════════════ */
section('5. 边界锁：standardize 豁免 / 注册 / README 数字 / 前端零重复');
{
  ok(/'apiClientDsh'/.test(stdSrc), '★ standardize 的 TRANSLATION_EXEMPT 已登记 apiClientDsh（否则 9 种语言原样品牌名会被判未翻译）');
  ok(/beta371-dsh-mcp-client\.test\.mjs/.test(runTests), '★ scripts/run-tests.mjs 已注册本契约');
  ok(/13 种客户端配置/.test(readme) && /DeepSeek Harness/.test(readme), '★ README 同步为 13 种客户端配置并列出 DeepSeek Harness（公开仓库 §5）');
  ok(/mcpConfig\.CLIENTS\.map/.test(ipcSrc), '★ ipc/api.js 仍直接映射 CLIENTS（新增客户端零 IPC 改动）');
  ok(!/dsh/i.test(apiVue), '★ 反向锁：ApiSection.vue 不为 dsh 写任何特判（下拉与 note 走通用通道，零重复）');
}

done();
