/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 新建契约（TDD 先红后绿）：
 *   发展方案 CloseBook.544 第 3 阶段——
 *   3.1 文档级双链与反链（[[标题]] 解析 + 反链 + 改标题联动 + 重名 ID 兜底）；
 *   3.2 局域共享安全小修（分享链接撤销/过期、访问日志聚合、阅读页图片 /api/img 白名单）；
 *   3.3 按触发条件决定（本轮不切 MCP 2026-07-28 信封、不虚假广告 Tasks）。
 *
 * 概念对齐（concept-web-align）：
 *   · Obsidian wikilink：[[name]] / [[name|alias]] / [[name#heading]]，重命名时仓库内引用自动更新；
 *   · 分享链接过期/撤销 + 访问聚合 + 图片白名单：均沿用项目既有的只读共享安全模型（令牌 + 副本库隔离）；
 *   · MCP Tasks（2026-07-28 扩展）：需显式广告 capabilities.extensions 且实现 tasks/get 等，未实现不得广告。
 *
 * 功能联动点（feature-linkage）：
 *   标题产出（savePost/restoreVersion）→ 全库 [[ ]] 引用正文 + post_links 饱和更新 → 反链查询 / 查看态链接；
 *   共享图片产出（副本库 post_images + 正文短链）→ /api/img 路由 → 阅读页 <img src> / 本机 LanShare 取图。
 *
 * 运行：node electron/verify/beta550-stage3-wikilink-share-security.test.mjs
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 新建：第 3 阶段契约（双链/共享安全/条件项判定） */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Module from 'node:module';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 契约测试驱动：createHarness ok/section/done */
import { createHarness } from './_harness.mjs';
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 真库夹具：一账户一库 setupAccount */
import { setupAccount } from './_acct-fixture.mjs';

const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = rel => fs.existsSync(path.join(ROOT, rel));
const strip = s =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/<!--[\s\S]*?-->/g, '');

/* ---------------- 夹具：fake electron，其余全走真实源码 ---------------- */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chilldoc-b550-'));
const FAKE = path.join(TMP, 'fake-electron.js');
fs.writeFileSync(
  FAKE,
  `const path = require('path');
module.exports = {
  app: { getPath: () => ${JSON.stringify(TMP)}, getName: () => 'ChillDoc', getVersion: () => '0.9.0-TEST', isPackaged: false, whenReady: () => Promise.resolve(), on: () => {}, quit: () => {} },
  safeStorage: { isEncryptionAvailable: () => false, encryptString: s => Buffer.from(s), decryptString: b => b.toString() },
  ipcMain: { handle(ch, fn) { global.__IPC__ = global.__IPC__ || {}; global.__IPC__[ch] = fn; }, on() {} },
  dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }), showSaveDialog: async () => ({ canceled: true, filePath: '' }) },
  shell: { openPath: async () => '' },
  BrowserWindow: function () {}
};`
);
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  if (req === 'electron') return FAKE;
  return origResolve.call(this, req, ...rest);
};

const require = createRequire(import.meta.url);
const db = require(path.join(ROOT, 'electron/db.js'));
const core = require(path.join(ROOT, 'electron/db/core.js'));
const share = require(path.join(ROOT, 'electron/db/share.js'));
const lanShare = require(path.join(ROOT, 'electron/services/lan-share.js'));
const PORT = 47462;
const TOKEN = 'TK-STAGE3-B550';
const PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function httpGet(pathname, raw) {
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}${pathname}`);
    if (raw) {
      const buf = Buffer.from(await r.arrayBuffer());
      return {
        status: r.status,
        type: r.headers.get('content-type') || '',
        nosniff: r.headers.get('x-content-type-options') || '',
        cache: r.headers.get('cache-control') || '',
        buf,
        len: r.headers.get('content-length') || ''
      };
    }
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
  const acct = await setupAccount(db, { name: '阶段三测试员', mac: 'A-FAKE-MAC-B550', prefix: 'chilldoc-b550-db-' });
  const uid = acct.uid;
  const now = core.nowIso();
  const rid = core.insert('INSERT INTO regions(name,code,color,sort,created_at,updated_at) VALUES(?,?,?,?,?,?)', [
    '双链分区',
    'WL',
    '#3a6df0',
    1,
    now,
    now
  ]);
  const cid = core.insert('INSERT INTO categories(region_id,name,code,sort,created_at,updated_at) VALUES(?,?,?,?,?,?)', [
    rid,
    '默认分类',
    'WL1',
    1,
    now,
    now
  ]);
  const save = (title, contentHtml, extra = {}) =>
    db.savePost(
      { title, contentHtml, regionId: rid, categoryId: cid, status: 'published', fields: {}, tags: [], ...extra },
      uid
    );

  /* ================= 1. 3.1 双链解析 / 反链 / 改名联动 / 重名 ID 兜底 ================= */
  section('1. 双链：[[标题]] 解析、反链列表、改标题联动不丢、重名用 ID 兜底');
  {
    const a = save('目标文档', '<p>这是目标正文</p>').id;
    const b = save('引用方', '<p>先看 [[目标文档]]，再看 [[目标文档|别名显示]]。</p>').id;
    const pa = db.getPost(a);
    ok(Array.isArray(pa.links), 'getPost 附带 links 数组');
    const pb = db.getPost(b);
    ok(Array.isArray(pb.links) && pb.links.length >= 2, '引用方 getPost.links 至少 2 条');
    ok(pb.links.every(l => Number(l.targetId) === Number(a)), '★ 链接均解析到目标文档 ID');
    ok(pb.links.some(l => l.alias === '别名显示'), '解析保留别名 alias');

    let bl = db.backlinks(a);
    ok(Array.isArray(bl) && bl.some(x => Number(x.id) === Number(b)), '★ 反链列表包含引用方');
    ok(bl[0].raw && /目标文档/.test(bl[0].raw), '反链带 raw（原始 [[…]]）供展示');

    /* 改标题：B 的正文被联动重写；反链不丢 */
    save('新标题', '<p>这是目标正文</p>', { id: a });
    const pa2 = db.getPost(a);
    ok(pa2.title === '新标题', '目标标题已改为「新标题」');
    const pbRaw = core.get('SELECT content_html FROM posts WHERE id=?', [b]).content_html;
    ok(/\[\[新标题\]\]/.test(pbRaw), '★ 引用方正文 [[旧标题]] → [[新标题]]（标题段被重写）');
    ok(/\[\[新标题\|别名显示\]\]/.test(pbRaw), '★ 带别名的引用同样重写且保留别名');
    ok(!/\[\[目标文档/.test(pbRaw), '旧标题形式的 [[…]] 不复存在');
    const pb2 = db.getPost(b);
    ok(pb2.links.every(l => Number(l.targetId) === Number(a)), '改名后引用方 links 仍指向同一 targetId');
    bl = db.backlinks(a);
    ok(bl.some(x => Number(x.id) === Number(b)), '★ 改标题后反链不丢');
    ok(bl.some(x => x.title === '引用方'), '反链条目带引用方标题');

    /* 重名消歧：ID 兜底（不靠标题唯一） */
    const x1 = save('同名文档', '<p>第一份同名</p>').id;
    const x2 = save('同名文档', '<p>第二份同名</p>').id;
    const c = save('消歧引用', `<p>按 ID：[[id:${x2}|指定的第二份]]；按标题：[[同名文档]]</p>`).id;
    const pc = db.getPost(c);
    const byId = pc.links.find(l => /^id:/.test(String(l.title || '')) || Number(l.targetId) === Number(x2));
    ok(pc.links.some(l => Number(l.targetId) === Number(x2) && l.alias === '指定的第二份'), '★ [[id:<n>|别名]] 精确指向指定 ID');
    ok(pc.links.some(l => l.targetId), '按标题的链接解析到某一篇同名文档（标题不唯一亦可解析）');
    ok(byId != null, 'ID 兜底链接可检索');

    /* 软删除引用方后反链不含它；彻底删除后无孤儿 */
    db.deletePost(b, uid, false, {});
    ok(!db.backlinks(a).some(x => Number(x.id) === Number(b)), '软删除引用方后反链不再列出它');
    db.restoreFromTrash(b, uid, {});
    ok(db.backlinks(a).some(x => Number(x.id) === Number(b)), '从回收站恢复后反链恢复');
    db.purgePost(b, uid, {});
    const orphan = core.get('SELECT COUNT(*) AS n FROM post_links WHERE source_id=?', [b]).n;
    ok(orphan === 0, '★ 彻底删除后不留下链孤儿行');
    ok(!db.backlinks(a).some(x => Number(x.id) === Number(b)), '彻底删除后反链不含它');
  }

  /* ================= 2. 3.1 前端：渲染、跳转、反链区、IPC / preload ================= */
  section('2. 双链前端消费：PostView 渲染链接 + 点击跳转 + 反链区 + IPC/preload 接线');
  {
    const ipcSrc = strip(read('electron/ipc/posts.js'));
    ok(/handle\(\s*'post:backlinks'/.test(ipcSrc), '★ ipc/posts 注册 post:backlinks');
    const pre = strip(read('electron/preload.js'));
    ok(/postBacklinks\s*:\s*p\s*=>\s*call\('post:backlinks',\s*p\)/.test(pre), '★ preload 暴露 postBacklinks');
    const pv = read('src/pages/PostView.vue');
    const pvs = strip(pv);
    ok(/applyWikilinks/.test(pvs), '★ PostView 定义并调用 applyWikilinks');
    ok(/data-wikilink=/.test(pvs), '生成 data-wikilink 属性承载目标 ID');
    ok(/safeHtml\(post\.value\.content_html\)/.test(pvs) && /applyWikilinks\(\s*safeHtml/.test(pvs), '先 safeHtml 净化，再 applyWikilinks 注入受控链接');
    ok(/closest\('\.post-content a\.wikilink'\)|closest\('a\.wikilink'\)/.test(pvs), '★ onContentClick 拦截 wikilink 点击');
    ok(/postBacklinks/.test(pvs), '★ 加载反链数据 postBacklinks');
    ok(/post\.backlinksTitle/.test(pv), '反链区标题走 i18n key post.backlinksTitle');
  }

  /* ================= 3. 3.2.1 分享链接过期 / 撤销 ================= */
  section('3. 分享链接过期 / 撤销：过期后 /api/* 403 明确文案；撤销轮换令牌');
  {
    db.setSetting('lan.enabled', '1');
    db.setSetting('lan.port', String(PORT));
    db.setSetting('lan.token', TOKEN);
    db.setSetting('lan.auth', '1');
    db.setSetting('lan.sharedRegions', JSON.stringify([rid]));
    await share.initShare(acct.dir);
    share.rebuild([rid]);

    lanShare.startShare({ port: PORT, token: TOKEN, name: '阶段三主机', authEnabled: true, allowCopy: false, browserRead: true, expireAt: 0 });
    await new Promise(r => setTimeout(r, 400));
    let r = await httpGet(`/api/regions?token=${TOKEN}`);
    ok(r.status === 200 && r.json && r.json.ok, '未设过期：/api/regions 正常 200');

    /* 过期：startShare 传过去时刻 */
    lanShare.startShare({ port: PORT, token: TOKEN, name: '阶段三主机', authEnabled: true, allowCopy: false, browserRead: true, expireAt: Date.now() - 1000 });
    await new Promise(r2 => setTimeout(r2, 400));
    r = await httpGet(`/api/regions?token=${TOKEN}`);
    ok(r.status === 403, '★ 链接过期后 /api/* 返回 403');
    ok(r.json && r.json.error === lanShare.ERR_LINK_EXPIRED, '★ 过期响应带明确文案 ERR_LINK_EXPIRED');
    ok(/过期/.test(String(r.json && r.json.error)), '过期文案含「过期」可读提示');

    /* 恢复不过期 + 撤销令牌：旧令牌立刻 401 */
    lanShare.startShare({ port: PORT, token: 'TK-NEW-B550', name: '阶段三主机', authEnabled: true, allowCopy: false, browserRead: true, expireAt: 0 });
    await new Promise(r3 => setTimeout(r3, 400));
    r = await httpGet(`/api/regions?token=${TOKEN}`);
    ok(r.status === 401, '★ 轮换令牌后旧链接立即 401');
    r = await httpGet(`/api/regions?token=TK-NEW-B550`);
    ok(r.status === 200, '新令牌可正常访问');

    /* 静态：IPC / preload / 状态字段 / UI */
    const ipcLs = strip(read('electron/ipc/lanshare.js'));
    ok(/handle\(\s*'lan:setLinkExpire'/.test(ipcLs), '★ ipc/lanshare 注册 lan:setLinkExpire');
    ok(/handle\(\s*'lan:revokeLink'/.test(ipcLs), '★ ipc/lanshare 注册 lan:revokeLink');
    ok(/lan\.linkExpireAt/.test(ipcLs), '过期时刻落 settings 键 lan.linkExpireAt');
    ok(/linkExpireAt\s*:/.test(ipcLs) && /linkExpired\s*:/.test(ipcLs), 'lan:getStatus 下发 linkExpireAt / linkExpired');
    ok(/expireAt/.test(ipcLs), 'restartShare 把 expireAt 传入 startShare');
    const pre = strip(read('electron/preload.js'));
    ok(/lanSetLinkExpire/.test(pre) && /lanRevokeLink/.test(pre), 'preload 暴露 lanSetLinkExpire / lanRevokeLink');
    const sp = strip(read('src/components/SharePanel.vue'));
    ok(/lanSetLinkExpire/.test(sp) && /lanRevokeLink/.test(sp), 'SharePanel 接入有效期选择与撤销按钮');
    const ls = strip(read('electron/services/lan-share.js'));
    ok(/ERR_LINK_EXPIRED/.test(ls) && /function isLinkExpired|linkExpireAt/.test(ls), 'lan-share 持有过期时刻与判定');
  }

  /* ================= 4. 3.2.3 浏览器阅读页图片走 /api/img 白名单 ================= */
  section('4. /api/img 白名单：副本正文短链、令牌与开关校验、mime 白名单、二进制响应');
  {
    const imgPost = save('带图文档', `<p>图：</p><p><img src="data:image/png;base64,${PNG_B64}"></p>`).id;
    share.rebuild([rid]);
    const shareRow = core.get('SELECT id FROM images ORDER BY id DESC LIMIT 1');
    ok(!!shareRow && shareRow.id > 0, '主库 images 有入库图片');
    const imgId = shareRow.id;
    const copyHtml = share
      .listPosts({ limit: 1000 })
      .find(p => Number(p.id) === Number(imgPost));
    ok(!!copyHtml, '副本库含带图文档');
    ok(new RegExp(`chilldoc-img://${imgId}`).test(String(copyHtml.content_html)), '★ 副本库正文保留 chilldoc-img:// 短链');
    ok(!/data:image\//.test(String(copyHtml.content_html)), '★ 副本库正文不再内联 data:image');

    /* 需要重启为已知令牌（browserRead=true） */
    lanShare.startShare({ port: PORT, token: TOKEN, name: '阶段三主机', authEnabled: true, allowCopy: false, browserRead: true, expireAt: 0 });
    await new Promise(rr => setTimeout(rr, 400));
    let r = await httpGet(`/api/img/${imgId}?token=${TOKEN}`, true);
    ok(r.status === 200, '★ /api/img/:id 有效令牌返回 200');
    ok(/^image\/png/.test(r.type), '★ Content-Type 为 image/png');
    ok(r.buf && r.buf.length > 0 && r.buf.equals(Buffer.from(PNG_B64, 'base64')), '返回的二进制与入库 PNG 一致');
    ok(r.nosniff === 'nosniff', '/api/img 响应带 X-Content-Type-Options: nosniff');
    ok(/private/.test(r.cache), '/api/img 响应带 private 缓存策略（不进共享缓存）');

    r = await httpGet(`/api/img/${imgId}`, true);
    ok(r.status === 401, '★ 无令牌访问 /api/img 被拒 401');
    r = await httpGet(`/api/img/not-a-number?token=${TOKEN}`, true);
    ok(r.status === 404 || r.status === 400, '非法图片 id 被拒（400/404）');
    r = await httpGet(`/api/img/999999?token=${TOKEN}`, true);
    ok(r.status === 404, '不存在的图片 id 返回 404');

    /* browserRead 关闭时 /api/img 不暴露（404） */
    lanShare.startShare({ port: PORT, token: TOKEN, name: '阶段三主机', authEnabled: true, allowCopy: false, browserRead: false, expireAt: 0 });
    await new Promise(r5 => setTimeout(r5, 400));
    r = await httpGet(`/api/img/${imgId}?token=${TOKEN}`, true);
    ok(r.status === 404, '★ browserRead 关闭时 /api/img 返回 404（不扩大探测面）');
    lanShare.startShare({ port: PORT, token: TOKEN, name: '阶段三主机', authEnabled: true, allowCopy: false, browserRead: true, expireAt: 0 });
    await new Promise(r6 => setTimeout(r6, 400));

    /* 静态：副本库 schema / 阅读页短链改写 / 本机取图桥 */
    const sh = strip(read('electron/db/share.js'));
    ok(/CREATE TABLE IF NOT EXISTS post_images/.test(sh), '副本库建 post_images 表');
    ok(/function getImage\(/.test(sh), '副本库导出 getImage(id)');
    ok(/'image\/png'/.test(sh) && /'image\/webp'/.test(sh), '副本库侧有图片 mime 白名单');
    const web = read('electron/services/lan-web.js');
    ok(/chilldoc-img:\\\/\\\/(\\d\+)|chilldoc-img:\/\//.test(web), '阅读页 JS 处理 chilldoc-img:// 短链');
    ok(/\/api\/img\//.test(web), '阅读页 JS 把短链改写成 /api/img/<id>?token=');
    const ipcLs = strip(read('electron/ipc/lanshare.js'));
    ok(/handle\(\s*'lan:fetchImage'/.test(ipcLs), 'ipc 提供 lan:fetchImage（本机阅读短链图取数）');
    ok(/lanFetchImage/.test(strip(read('electron/preload.js'))), 'preload 暴露 lanFetchImage');
    ok(/lanFetchImage/.test(strip(read('src/pages/LanShare.vue'))), 'LanShare.vue 用 lanFetchImage 还原远端短链图');
  }

  /* ================= 5. 3.2.2 访问日志聚合 ================= */
  section('5. 访问日志聚合：visitorSummary 按日 / 按 IP / 按类别');
  {
    ok(typeof lanShare.visitorSummary === 'function', 'lan-share 导出 visitorSummary');
    lanShare.recordVisitor('192.0.2.55', true, '/api/post/1', new URL('http://x/api/post/1'), {});
    lanShare.recordVisitor('192.0.2.55', true, '/api/posts', new URL('http://x/api/posts'), {});
    lanShare.recordVisitor('192.0.2.66', false, '/api/posts', new URL('http://x/api/posts'), {});
    const sum = lanShare.visitorSummary(7);
    ok(sum && Array.isArray(sum.byDay) && sum.byDay.length >= 1, 'byDay 按日数组非空');
    ok(sum.total >= 2, 'total 汇总访问次数');
    ok(Array.isArray(sum.topIp) && sum.topIp.some(x => x.ip === '192.0.2.55' && x.count >= 2), '★ topIp 聚合到来源 IP 计数');
    const day = sum.byDay[0];
    ok(day && typeof day.total === 'number' && typeof day.ok === 'number' && typeof day.denied === 'number', 'byDay 条目含 day/total/ok/denied');
    ok(sum.byKind && typeof sum.byKind.post === 'number', 'byKind 按文档/接口分类计数');
    const ipcLs = strip(read('electron/ipc/lanshare.js'));
    ok(/handle\(\s*'lan:visitorSummary'/.test(ipcLs), 'ipc 注册 lan:visitorSummary');
    ok(/lanVisitorSummary/.test(strip(read('electron/preload.js'))), 'preload 暴露 lanVisitorSummary');
    ok(/lanVisitorSummary/.test(strip(read('src/components/SharePanel.vue'))), 'SharePanel 展示访问聚合');
  }

  /* ================= 6. 3.3 触发条件判断：不切信封、不虚假广告 Tasks ================= */
  section('6. 3.3 条件项结论：文档记判断 + 不广告未实现的 MCP Tasks 扩展');
  {
    const spec = read('docs/规格-CloseBook.550-第3阶段双链反链与共享安全小修.md');
    ok(/3\.3/.test(spec) && /Trigger|触发条件/.test(spec), '规格含 3.3 触发条件判断');
    ok(/本轮不做/.test(spec) && /Tasks/.test(spec), '规格明确本轮不做 Tasks / 信封切换');
    const mcp = strip(read('electron/api/mcp.js'));
    ok(!/io\.modelcontextprotocol\/tasks/.test(mcp), '★ mcp.js 未广告 io.modelcontextprotocol/tasks 扩展');
    const cap = mcp.match(/function capabilitiesOf\(\)[\s\S]*?\n}/);
    ok(!!cap && !/tasks\s*:/.test(cap[0]), '★ capabilitiesOf 不含 tasks 能力（未实现不广告）');
  }

  /* ================= 7. 台账 / i18n / 注册 / 文档 ================= */
  section('7. 台账 / i18n 12 语 / 注册 / 文档');
  {
    const ledger = read('electron/verify/attribution-ledger.mjs');
    ok(/550:\s*'deepseek-v4\.1-flash'/.test(ledger), 'ROUND_MODEL 登记 550 型号');
    ok(/const R550\s*=/.test(ledger), 'R550 台账段存在');
    ok(/\.\.\.R550,/.test(ledger), 'R550 挂入 LEDGER');
    const rt = read('scripts/run-tests.mjs');
    ok(rt.includes('beta550-stage3-wikilink-share-security.test.mjs'), '新契约注册进 run-tests');
    ok(exists('docs/规格-CloseBook.550-第3阶段双链反链与共享安全小修.md'), '规格 CloseBook.550 存在');
    ok(exists('验收清单-CloseBook.550-第3阶段双链反链与共享安全小修.md'), '验收清单 CloseBook.550 存在');

    const postParts = fs.readdirSync(path.join(ROOT, 'src/i18n/parts')).filter(f => /^post\.[^.]+\.js$/.test(f));
    ok(postParts.length === 12, `post 域 12 语齐备（${postParts.length}）`);
    for (const f of postParts) ok(/backlinksTitle\s*:/.test(read(`src/i18n/parts/${f}`)), `${f} 含 post.backlinksTitle`);

    const lanKeys = ['linkExpire', 'expireNever', 'expire1h', 'expire24h', 'expire7d', 'linkExpiredTip', 'revokeLink', 'linkRevoked', 'visitorSummaryTitle', 'summaryLine'];
    const lanParts = fs.readdirSync(path.join(ROOT, 'src/i18n/parts')).filter(f => /^lanshare\.[^.]+\.js$/.test(f));
    ok(lanParts.length === 12, `lanshare 域 12 语齐备（${lanParts.length}）`);
    for (const f of lanParts) {
      const s = read(`src/i18n/parts/${f}`);
      const miss = lanKeys.filter(k => !new RegExp(`\\b${k}\\s*:`).test(s));
      ok(miss.length === 0, `${f} 新 10 键齐备${miss.length ? '（缺 ' + miss.join(',') + '）' : ''}`);
    }
    const zhCN = read('src/i18n/parts/lanshare.zh-CN.js');
    ok(/linkExpire:\s*'链接有效期'/.test(zhCN), '简体 linkExpire 文案正确');
    ok(/linkExpiredTip:\s*'分享链接已过期'/.test(zhCN), '简体过期提示与 ERR_LINK_EXPIRED 同口径');
    const zhTW = read('src/i18n/parts/lanshare.zh-TW.js');
    ok(/linkExpire:\s*'鏈接有效期'|linkExpire:\s*'連結有效期'/.test(zhTW), '繁体由简体重算（字形转换而非意译）');
  }

  lanShare.stopShare();
  share.closeShare();
  db.closeDb();
}

main()
  .catch(e => {
    console.error('契约执行异常：', e && e.stack ? e.stack : e);
    ok(false, '契约脚本无异常');
  })
  .finally(() => {
    done();
    try {
      lanShare.stopShare();
    } catch (e) {}
    fs.rmSync(TMP, { recursive: true, force: true });
  });
