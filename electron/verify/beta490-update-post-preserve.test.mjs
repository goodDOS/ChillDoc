/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.490 · 本契约文件：update_post 未传 tags/fields 不再清空 */
/**
 * Beta.490 · 用户实测【高】：update_post 未传 tags → 已有标签被清空（数据丢失）。
 *
 * 根因链：
 *   tools-write.updatePost 对未传的 tags/fields 传 undefined（本意"沿用旧值"）；
 *   但 db.applyFieldsAndTags 无条件 DELETE + INSERT，undefined 被当空集 ⇒ 清空。
 *   同时 projectedSnapshot 把 undefined 归一成空 ⇒ 即便不写也先误判"有改动"。
 *
 * 修复（undefined = 不改，显式空值 = 清空）：
 *   · applyFieldsAndTags：fieldsMap/tagNames 为 undefined 时跳过该段（不 DELETE）；
 *   · projectedSnapshot：undefined 时取库里当前值（比对口径与落库一致，不误判改动）。
 * 另修【低】：写入未定义的字段 code 静默丢弃 → MCP 写入口校验并报错。
 */
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
const { setupAccount } = await import('./_acct-fixture.mjs');
const db = require(path.join(ROOT, 'electron/db.js'));

let pass = 0;
let fail = 0;
const ok = (cond, label) => {
  if (cond) {
    pass++;
    console.log('  ✓ ' + label);
  } else {
    fail++;
    console.log('  ✗ ' + label);
  }
};
const section = t => console.log('\n== ' + t + ' ==');

const acct = await setupAccount(db, { name: '更新保留', mac: 'A-FAKE-MAC-B490', prefix: 'b490-' });
const uid = acct.uid;
db.saveRegion({ name: '华东', code: 'HD', color: '#3b6df0' }, uid);
const rid = db.listRegions().find(r => r.name === '华东').id;
db.saveTag({ name: '前端' }, uid);
db.saveTag({ name: '性能' }, uid);
db.saveFieldDef({ code: 'NO', name: '编号', type: 'text' }, uid);

const base = {
  title: 'T',
  regionId: rid,
  categoryId: null,
  no: '',
  contentHtml: '<p>正文</p>',
  fields: { NO: 'A' },
  tags: ['前端', '性能']
};
const p = db.savePost(base, uid);
const id = p.id;

section('1. 未传 tags → 保留（核心）');
db.savePost({ ...base, id, contentHtml: '<p>正文改了</p>', fields: undefined, tags: undefined }, uid);
const after1 = db.getPost(id);
ok(JSON.stringify(after1.tags.sort()) === JSON.stringify(['前端', '性能'].sort()), `★ tags 保留：${JSON.stringify(after1.tags)}`);
ok(after1.fields.NO === 'A', `★ fields 保留：${JSON.stringify(after1.fields)}`);

section('2. 显式空数组/空对象 → 清空（区分「未传」与「清空」）');
db.savePost({ ...base, id, contentHtml: '<p>正文再改</p>', fields: {}, tags: [] }, uid);
const after2 = db.getPost(id);
ok(after2.tags.length === 0, '★ 显式 tags:[] → 清空');
ok(!after2.fields.NO, '★ 显式 fields:{} → 清空');

section('3. 只传 tags 不动 fields（与上对称）');
db.savePost({ ...base, id, contentHtml: '<p>第三次</p>', fields: undefined, tags: ['前端'] }, uid);
const after3 = db.getPost(id);
ok(JSON.stringify(after3.tags) === JSON.stringify(['前端']), '显式 tags 生效');
ok(!after3.fields.NO, '未传 fields → 保持上一步的清空态（没被误填回 A）');

section('4. 未传 tags 时不误判「有改动」（projectedSnapshot 口径）');
const before = db.listVersions(id).length;
db.savePost({ ...base, id, contentHtml: '<p>第三次</p>', fields: undefined, tags: undefined }, uid);
const r4 = db.savePost({ ...base, id, contentHtml: '<p>第三次</p>', fields: undefined, tags: undefined }, uid);
ok(r4.unchanged === true || db.listVersions(id).length === before, '★ 内容不变且 tags 未传 → 不新增版本（unchanged）');

section('5. 未知字段 code 报错（MCP 入口校验）');
const { strip: _s } = {};
const tw = (await import('node:fs')).readFileSync(path.join(ROOT, 'electron/api/tools-write.js'), 'utf8');
const twc = tw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
ok(/function assertFieldsDefined|assertFieldsDefined\(/.test(twc), '★ tools-write 有 assertFieldsDefined 校验单一来源');
ok(/assertFieldsDefined\(/.test(/function updatePost[\s\S]*?\n\}/.exec(twc)?.[0] || ''), 'updatePost 调用了字段定义校验');
const tj = (await import('node:fs')).readFileSync(path.join(ROOT, 'electron/api/tools.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
ok(/W\.assertFieldsDefined\(/.test(/function savePost[\s\S]*?\n\}/.exec(tj)?.[0] || ''), 'savePost（tools.js）调用了字段定义校验');

section('6. 台账与编排');
const ledger = (await import('node:fs')).readFileSync(path.join(ROOT, 'electron/verify/attribution-ledger.mjs'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
ok(/const R490 = \[/.test(ledger), 'R490 段清单存在');
ok(/\.\.\.R489,\s*\.\.\.R490/.test(ledger), 'R490 并入 LEDGER');
ok(/beta490-update-post-preserve\.test\.mjs/.test((await import('node:fs')).readFileSync(path.join(ROOT, 'scripts/run-tests.mjs'), 'utf8')), '本契约注册进 run-tests.mjs');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
