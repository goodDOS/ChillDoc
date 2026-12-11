/**
 * Beta.377：清除「内容构成」panel 的孤儿 i18n 键（CloseBook.376 的已知限制 #4）。
 *
 * 背景：Beta.376 删除了首页「内容构成」panel（模板 + d.compose 数据一并删除），
 *       但当时为不牵动 12 语与 standardize 抽检清单，暂留了 7 个 compose* 文案键：
 *         composeTitle / composeRegion / composeCategory / composeTag
 *         composeField / composeNote / composeUser
 *       这 7 个键自此成为「定义了但永不渲染」的孤儿键。Beta.377 把它们从全部
 *       12 个 home.<lang>.js 删除，并从 standardize 的英文残留抽检数组里移除 composeTag。
 *
 * 本契约是反向锁：断言这些键已彻底消失，防止后续有人（或 i18n 补全脚本）静默回潮。
 *
 * 运行：node electron/verify/beta377-compose-keys-removed.test.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const { ok, done } = createHarness();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PARTS = path.join(ROOT, 'src/i18n/parts');

// 被删除的 7 个孤儿键（内容构成 panel 专用，panel 删除后零引用）
const REMOVED = [
  'composeTitle', 'composeRegion', 'composeCategory', 'composeTag',
  'composeField', 'composeNote', 'composeUser'
];
const REMOVED_RE = new RegExp('^\\s*(?:' + REMOVED.join('|') + '):');

const homeFiles = readdirSync(PARTS)
  .filter(f => /^home\.[a-zA-Z-]+\.js$/.test(f))
  .sort();

let removedCount = 0;
for (const f of homeFiles) {
  const src = readFileSync(path.join(PARTS, f), 'utf8');
  const hits = src.split('\n').filter(l => REMOVED_RE.test(l));
  ok(hits.length === 0, `★ ${f} 已无 compose* 孤儿键（命中 ${hits.length}：${hits.join(',') || '无'}）`);
  if (hits.length === 0) removedCount++;
}

ok(removedCount === homeFiles.length, `★ 全部 ${homeFiles.length} 个 home.<lang>.js 均清除了 compose* 键`);

// 业务代码层（src / electron，排除本契约与 standardize）不得再 t('home.compose*')
const BUSINESS = ['src', 'electron'].map(d => path.join(ROOT, d));
let bizHits = [];
for (const base of BUSINESS) {
  const walk = dir => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (ent.name === 'verify') continue; // 契约目录本身不扫
        walk(p);
      } else if (/\.(vue|js|mjs|cjs)$/.test(ent.name)) {
        const s = readFileSync(p, 'utf8');
        for (const k of REMOVED) {
          if (new RegExp(`home\\.${k}\\b`).test(s)) bizHits.push(`${path.relative(ROOT, p)}: home.${k}`);
        }
      }
    }
  };
  walk(base);
}
ok(bizHits.length === 0, `★ 业务代码无 home.compose* 引用（命中 ${bizHits.length}：${bizHits.slice(0, 6).join(',') || '无'}）`);

// standardize 的英文残留抽检数组不得再列 composeTag（键已删，留着是悬空引用）
const std = readFileSync(path.join(ROOT, 'electron/verify/standardize.test.mjs'), 'utf8');
ok(!/^\s*'composeTag',/m.test(std), '★ standardize 英文残留抽检数组已移除 composeTag');

done();
