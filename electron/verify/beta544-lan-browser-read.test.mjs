/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 新建契约：
 *   局域共享新增「允许他人通过浏览器读取」开关 + 分享链接 + 浏览器阅读页。
 *
 * 概念对齐（concept-web-align）：
 *   · 既有口径（Beta.232）：局域共享是纯只读 JSON API，浏览器打开根路径只看到说明页；
 *     本次不是推翻该安全模型，而是把"是否提供网页前端"做成**显式、默认关闭**的能力开关：
 *     关闭 = 原说明页（既有 e2e 契约保持），开启 = 根路径发只读阅读页 + 下发带令牌的分享链接。
 *   · 分享链接带 token（持链即可读）是用户明确要求的便利形态；令牌仍可由「重新生成」轮换，
 *     旧链接随之失效；开关关闭后 / 回到说明页、/lan-web.js 与 /lan-web.css 也 404。
 *
 * 运行：node electron/verify/beta544-lan-browser-read.test.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Module from 'node:module';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash） · Beta.544 · 新建契约：局域共享浏览器读取开关 + 分享链接 + 浏览器阅读页 */
const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const require = createRequire(import.meta.url);

const CFG = fs.mkdtempSync(path.join(os.tmpdir(), 'beta544-cfg-'));
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'beta544-data-'));
const PORT = 47461;
const TOKEN = 'TK-BROWSER-READ-544';

const stubPath = path.join(os.tmpdir(), '_beta544-stub-' + process.pid + '.js');
fs.writeFileSync(
  stubPath,
  `
const path = require('path')
const CFG = ${JSON.stringify(CFG)}
const DATA = ${JSON.stringify(DATA)}
global.__IPC__ = {}
module.exports = {
  app: {
    getPath: (k) => path.join(CFG, k),
    getName: () => 'ChillDoc',
    getVersion: () => 'test',
    isPackaged: false,
    whenReady: () => Promise.resolve(),
    on: () => {}, quit: () => {}
  },
  safeStorage: { isEncryptionAvailable: () => false, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() },
  dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }), showSaveDialog: async () => ({ canceled: true, filePath: '' }) },
  shell: { openPath: async () => '' },
  BrowserWindow: function () {},
  ipcMain: { handle: (ch, fn) => { global.__IPC__[ch] = fn }, on: () => {} }
}
`
);
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  if (req === 'electron') return stubPath;
  return origResolve.call(this, req, ...rest);
};

async function get(pathname) {
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}${pathname}`);
    const t = await r.text();
    let j = null;
    try {
      j = JSON.parse(t);
    } catch (e) {}
    return { status: r.status, type: r.headers.get('content-type') || '', text: t, json: j };
  } catch (e) {
    return { status: 0, type: '', text: '', json: null, err: String(e && e.message) };
  }
}

async function main() {
  const db = require(path.join(ROOT, 'electron/db'));
  const keystore = require(path.join(ROOT, 'electron/keystore'));
  const core = require(path.join(ROOT, 'electron/db/core'));
  const share = require(path.join(ROOT, 'electron/db/share'));
  const lanShare = require(path.join(ROOT, 'electron/services/lan-share'));
  const lanWeb = require(path.join(ROOT, 'electron/services/lan-web'));

  await db.init(DATA);
  db.seed();
  keystore.writeDataDir(DATA);
  const rid = core.insert('INSERT INTO regions(name,code,color,sort,created_at,updated_at) VALUES(?,?,?,?,?,?)', [
    '浏览器测试分区',
    'WEB',
    '#3a6df0',
    1,
    core.nowIso(),
    core.nowIso()
  ]);
  db.setSetting('lan.enabled', '1');
  db.setSetting('lan.port', String(PORT));
  db.setSetting('lan.token', TOKEN);
  db.setSetting('lan.auth', '1');
  db.setSetting('lan.sharedRegions', JSON.stringify([rid]));
  await share.initShare(DATA);
  share.rebuild([rid]);

  section('1. 默认关闭：根路径仍是原说明页，静态资源不暴露');
  lanShare.startShare({ port: PORT, token: TOKEN, name: '测试主机', authEnabled: true, allowCopy: false });
  await new Promise(r => setTimeout(r, 500));
  ok(lanShare.isBrowserRead() === false, '默认 browserRead 能力位为 false');
  let root = await get('/');
  ok(root.status === 200 && /text\/html/.test(root.type), '关闭态根路径 200 text/html');
  ok(/服务是正常的/.test(root.text), '关闭态仍是说明页（既有契约不变）');
  ok(!/lan-web\.js/.test(root.text), '关闭态说明页不引用阅读页脚本');
  let js0 = await get('/lan-web.js');
  ok(js0.status === 404 && js0.json && js0.json.error === 'not found', '关闭态 /lan-web.js → 404 JSON（不扩大探测面）');
  let css0 = await get('/lan-web.css');
  ok(css0.status === 404, '关闭态 /lan-web.css → 404');
  const v0 = await get(`/api/version?token=${TOKEN}`);
  ok(v0.json && v0.json.data && v0.json.data.browserRead === false, '/api/version 能力位 browserRead=false');
  ok(v0.json && v0.json.allowCopy === false && v0.json.data.allowCopy === false, '既有 allowCopy 能力位不受影响');

  section('2. 开启：根路径发只读阅读页；资源路由可用且不含令牌');
  lanShare.setBrowserRead(true);
  ok(lanShare.isBrowserRead() === true, 'setBrowserRead(true) 即时生效');
  root = await get('/');
  ok(root.status === 200 && /text\/html/.test(root.type), '开启态根路径 200 text/html');
  ok(/<div class="lw-layout">/.test(root.text), '★ 返回文档阅读页外壳');
  ok(/<link rel="stylesheet" href="\/lan-web\.css">/.test(root.text), '阅读页样式走独立静态路由（不内联 style）');
  ok(/<script src="\/lan-web\.js" defer><\/script>/.test(root.text), '阅读页脚本走独立静态路由');
  ok(!/TK-BROWSER-READ-544/.test(root.text), '★ 阅读页 HTML 内不含访问令牌（令牌只由分享链接查询串带入）');
  ok(!/<style[\s>]/i.test(root.text), '阅读页不含内联 <style>（沿用说明页的 CSP 口径）');
  ok(!/style\s*=\s*['"]/i.test(root.text), '阅读页 HTML 不含行内 style 属性');

  const js = await get('/lan-web.js');
  ok(js.status === 200 && /application\/javascript/.test(js.type), '★ /lan-web.js → 200 JS');
  ok(!js.text.includes(TOKEN), '★ 静态脚本源码不含令牌');
  ok(/URLSearchParams\(location\.search\)/.test(js.text), '脚本从地址查询串读取 token（分享链接携带）');
  ok(/\/api\/regions/.test(js.text) && /\/api\/posts/.test(js.text), '脚本调用只读 API（regions/posts）');
  ok(/function cleanNode/.test(js.text) && /ALLOW_TAGS/.test(js.text), '★ 正文渲染走白名单净化（浏览器端第二层兜底）');
  let jsParsed = true;
  try {
    new Function(js.text);
  } catch (e) {
    jsParsed = false;
  }
  ok(jsParsed, '★ 生成的阅读页脚本语法合法（new Function 可解析）');

  const css = await get('/lan-web.css');
  ok(css.status === 200 && /text\/css/.test(css.type), '★ /lan-web.css → 200 CSS');
  ok(/prefers-color-scheme/.test(css.text), '样式含深色模式适配');
  ok(!css.text.includes(TOKEN), '样式不含令牌');

  const v1 = await get(`/api/version?token=${TOKEN}`);
  ok(v1.json && v1.json.data && v1.json.data.browserRead === true, '/api/version 能力位 browserRead=true');

  section('3. 阅读页数据仍受令牌保护（开启浏览器读取≠放开鉴权）');
  let noTok = await get('/api/regions');
  ok(noTok.status === 401, '★ 无令牌 /api/regions 仍 401');
  let withTok = await get(`/api/regions?token=${TOKEN}`);
  ok(
    withTok.status === 200 && withTok.json && withTok.json.ok === true && withTok.json.data.some(r => r.name === '浏览器测试分区'),
    '★ 带令牌 /api/regions 正常返回共享分区（与阅读页同一数据源）'
  );
  let posts = await get(`/api/posts?token=${TOKEN}`);
  ok(posts.status === 200 && posts.json && posts.json.ok === true && Array.isArray(posts.json.data.list), '带令牌 /api/posts 返回列表信封');
  ok((await get('/api/regions')).status === 401, '再次确认无令牌仍 401（未因页面放行）');
  ok((await get('/index.html')).status === 404, '未知路径仍 404 JSON');
  ok((await get('/api/regions?token=WRONG')).status === 401, '错误令牌 401');

  section('4. 关闭：回到说明页，静态资源重新 404');
  lanShare.setBrowserRead(false);
  root = await get('/');
  ok(/服务是正常的/.test(root.text) && !/lan-web\.js/.test(root.text), '★ 关闭后根路径回到说明页');
  ok((await get('/lan-web.js')).status === 404, '关闭后 /lan-web.js 再次 404');
  ok((await get('/lan-web.css')).status === 404, '关闭后 /lan-web.css 再次 404');
  const v2 = await get(`/api/version?token=${TOKEN}`);
  ok(v2.json && v2.json.data && v2.json.data.browserRead === false, '关闭后能力位回到 false');

  section('5. HTML 出口与页面文案来源（单一来源约束）');
  const lanSvc = read('electron/services/lan-share.js');
  const htmlWriters = lanSvc.split('\n').filter(l => /text\/html/.test(l) && !/^\s*(\/\/|\*|\/\*)/.test(l));
  ok(htmlWriters.length === 1 && /function sendHtml/.test(lanSvc), '★ text/html 仅在 sendHtml 一处声明（说明页/阅读页共用出口）');
  ok(/require\('\.\/lan-web'\)/.test(lanSvc), 'lan-share 复用独立 lan-web 资源模块');
  ok(/browserRead = false/.test(lanSvc), 'startShare 的 browserRead 默认关闭');
  ok(/if \(browserReadRuntime\) return sendBrowserPage\(res\);/.test(lanSvc), '根路径入口内部分流（关闭优先说明页）');
  const lanWebSrc = read('electron/services/lan-web.js');
  ok(/i18n\.t\('sys\.lanWebTitle'\)/.test(lanWebSrc), '阅读页文案经 sys 域 i18n 取词，不写死中文');
  ok(/pageHtml/.test(lanWebSrc) && /clientJs/.test(lanWebSrc) && /PAGE_CSS/.test(lanWebSrc), 'lan-web 导出 HTML/JS/CSS 三件');

  section('6. IPC / 预加载 / UI 映射（开关 + 分享链接）');
  const ipc = read('electron/ipc/lanshare.js');
  ok(/function isBrowserRead\(\)/.test(ipc) && /db\.getSetting\('lan\.browserRead'\) === '1'/.test(ipc), '★ isBrowserRead 默认关（=== \'1\'）');
  ok(/browserRead: isBrowserRead\(\)/.test(ipc), 'restartShare 传入 browserRead（对齐单一启动入口）');
  ok(/'lan:setBrowserRead'/.test(ipc), '★ 新增 lan:setBrowserRead 通道');
  ok(/return \{ browserRead: on, browserLinks: browserLinks\(\) \}/.test(ipc), '通道回执带 browserRead 与 browserLinks');
  ok(/function browserLinks\(\)/.test(ipc) && /encodeURIComponent\(tk\)/.test(ipc), '★ browserLinks 单一口径生成带令牌的分享链接');
  ok(/browserRead: isBrowserRead\(\),\s*browserLinks: browserLinks\(\)/.test(ipc), 'getStatus 下发 browserRead + browserLinks（UI 有据可映射）');
  ok(/browserLinks: browserLinks\(\)/.test(ipc), 'setEnabled / setAuth / regenToken 回执同步刷新链接');
  const preload = read('electron/preload.js');
  ok(/lanSetBrowserRead: p => call\('lan:setBrowserRead', p\)/.test(preload), '★ preload 暴露 lanSetBrowserRead');

  const panel = read('src/components/SharePanel.vue');
  ok(/t\('lanshare\.webReadSwitch'\)/.test(panel), '★ 面板有「允许他人通过浏览器读取」开关文案');
  ok(/ref="webSwitchEl"[\s\S]{0,200}toggleBrowserRead/.test(panel), '开关 change 绑到 toggleBrowserRead');
  ok(/v-if="status\.browserRead" class="sp-token-block sp-weblink"/.test(panel), '★ 分享链接块仅在开关开启时显示（UI 映射状态）');
  ok(/status\.browserLinks/.test(panel), '链接块遍历 status.browserLinks（后端单一来源）');
  ok(/t\('lanshare\.copyLink'\)/.test(panel) && /@copied="toastOk\(t\('lanshare\.linkCopied'\)\)"/.test(panel), '复制链接复用 TokenField 并给 toast 回执');
  ok(/const r = await A\.lanSetBrowserRead\(\{ enabled: v \}\);/.test(panel), 'toggleBrowserRead 调 lan:setBrowserRead');
  ok(/const ok = await confirm\(t\('lanshare\.confirmWebReadOn'\), \{ danger: true \}\);/.test(panel), '开启前显式确认（新增暴露面，danger 样式）');
  ok(/const rollback = \(\) => \{\s*const el = webSwitchEl\.value;/.test(panel), '取消确认时把受控开关按回真实状态（同 auth/copy 开关）');
  ok(/status\.browserLinks = \(r && r\.browserLinks\) \|\| \[\]/.test(panel), '重生令牌 / 换发令牌后刷新分享链接');

  section('7. i18n 12 语齐备（磁盘派生语言集合，不手抄清单）');
  const lanDir = path.join(ROOT, 'src/i18n/parts');
  const lanFiles = fs.readdirSync(lanDir).filter(f => /^lanshare\..+\.js$/.test(f));
  ok(lanFiles.length >= 12, `lanshare 域文件 ≥12（实得 ${lanFiles.length}）`);
  const lanKeys = ['webReadSwitch', 'webReadDesc', 'confirmWebReadOn', 'webReadOn', 'webReadOff', 'webLinkTitle', 'webLinkHint', 'copyLink', 'linkCopied', 'copyLinkFailed'];
  for (const f of lanFiles) {
    const src = fs.readFileSync(path.join(lanDir, f), 'utf8');
    const miss = lanKeys.filter(k => !new RegExp(`\\b${k}\\s*:`).test(src));
    ok(miss.length === 0, `${f} 含全部浏览器读取键` + (miss.length ? ' 缺 ' + miss.join(',') : ''));
  }
  const sysDir = path.join(ROOT, 'electron/i18n/parts');
  const sysFiles = fs.readdirSync(sysDir).filter(f => /^sys\..+\.js$/.test(f));
  ok(sysFiles.length >= 12, `sys 域文件 ≥12（实得 ${sysFiles.length}）`);
  const sysKeys = ['lanWebTitle', 'lanWebSearchPh', 'lanWebSearch', 'lanWebRegions', 'lanWebLoading', 'lanWebBack', 'lanWebEmpty', 'lanWebNeedToken', 'lanWebErr', 'lanWebRetry', 'lanWebAuthor', 'lanWebUpdated', 'lanWebCount', 'lanWebPage', 'lanWebPrev', 'lanWebNext', 'lanPageBrowserHint'];
  for (const f of sysFiles) {
    const src = fs.readFileSync(path.join(sysDir, f), 'utf8');
    const miss = sysKeys.filter(k => !new RegExp(`\\b${k}\\s*:`).test(src));
    ok(miss.length === 0, `${f} 含全部阅读页键` + (miss.length ? ' 缺 ' + miss.join(',') : ''));
  }
  const zh = read('src/i18n/parts/lanshare.zh-CN.js');
  ok(/webReadSwitch: '允许他人通过浏览器读取'/.test(zh), '简体开关文案与用户原话一致');
  const guideZh = read('src/i18n/parts/guide.zh-CN.js');
  ok(/默认不提供网页界面/.test(guideZh) && /允许他人通过浏览器读取/.test(guideZh), '说明文档同步「默认说明页、可开启浏览器读取」新口径');

  lanShare.stopShare();
  try {
    fs.unlinkSync(stubPath);
  } catch (e) {}
  done();
  process.exit(process.exitCode || 0);
}

main().catch(e => {
  console.error('崩溃:', (e && e.stack) || e);
  process.exit(2);
});
