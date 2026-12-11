/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.482 · 本契约文件：最新版禁用对比按钮 */
/**
 * Beta.482 · 最新版（is_current）禁用「对比」按钮。
 *
 * 根因（用户实测反馈）：saveVersion 在 UPDATE 之后调用 ⇒ 每个版本存的是【改动后】状态，
 *   最新版本恒等于当前内容。用户改了字段后点对比最新版本，「vN vs 当前」两边完全相同，
 *   必然显示「正文与标题、标签、字段完全一致」——这个对比永远无意义。
 *
 * 用户拍板方案：不改成「对比前一版」（复杂度高、改对比语义），直接【禁用最新版的对比按钮】。
 *   这与「恢复」按钮已有的禁用逻辑完全一致（最新版本=当前内容，恢复/对比都是空操作）。
 *
 * 单一来源：禁用判据就是 v.is_current（后端 listVersions 按 MAX(version_no) 判定），
 *   前端不另写一份「是不是最新版」的判断；禁用提示复用 post.curVerTip（该版本就是文档当前内容），
 *   不新增 i18n key。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => readFileSync(path.join(ROOT, rel), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');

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

const vh = strip(read('src/components/post/VersionHistory.vue'));

section('1. 对比按钮禁用最新版（核心）');
const cmp = /<button[^>]*@click="\$emit\('compare', v\)"[^>]*>/.exec(vh);
ok(Boolean(cmp), '找到对比按钮');
ok(cmp && /:disabled="[^"]*v\.is_current/.test(cmp[0]), '★ 对比按钮 disabled 含 v.is_current（最新版禁用）');
ok(cmp && /:disabled="busy \|\| v\.is_current/.test(cmp[0]), '禁用条件 = busy || v.is_current（与恢复按钮同口径）');

section('2. 禁用提示复用已有文案（单一来源，不新增 key）');
ok(
  cmp && /v\.is_current\s*\?\s*t\('post\.curVerTip'\)/.test(cmp[0]),
  '★ 最新版 title 用 post.curVerTip 说明「该版本就是当前内容」'
);
ok(cmp && /t\('post\.compareTip'\)/.test(cmp[0]), '非最新版 title 仍是 post.compareTip');

section('3. 举一反三：相邻按钮不受破坏');
const restore = /<button[^>]*@click="\$emit\('restore', v\)"[^>]*>/.exec(vh);
ok(restore && /v\.is_current/.test(restore[0]), '恢复按钮仍禁用最新版（一致性未被破坏）');
const preview = /<button[^>]*@click="\$emit\('preview', v\)"[^>]*>/.exec(vh);
ok(preview && /:disabled="busy"/.test(preview[0]) && !/is_current/.test(preview[0]), '预览按钮不禁用（本次未误伤）');

section('4. 禁用判据单一来源：is_current 由后端派生');
const posts = read('electron/db/posts.js');
ok(
  /is_current:\s*r\.version_no\s*===\s*maxNo/.test(posts),
  '★ is_current 由后端按 MAX(version_no) 派生（前端不另写判据）'
);

section('5. 台账与编排');
const ledger = strip(read('electron/verify/attribution-ledger.mjs'));
ok(/const R482 = \[/.test(ledger), 'R482 段清单存在');
ok(/\.\.\.R481,\s*\.\.\.R482/.test(ledger), 'R482 并入 LEDGER');
ok(/beta482-latest-diff-disabled\.test\.mjs/.test(read('scripts/run-tests.mjs')), '本契约注册进 run-tests.mjs');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
