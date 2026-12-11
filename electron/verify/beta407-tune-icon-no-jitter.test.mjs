/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.407 · 修复「更多」浮层里自定义导航的 tune 图标抖动
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 需求反转：用户实测更认可旧形状，tune 换回 lucide settings-2；本契约判据如实改写，不静默绕过
 *
 * 【历史真相（Beta.407）】
 *   同浮层三图标渲染类型不同，tune 是 lucide stroke 4 图元，在 scale 动画中抖；
 *   曾改用 antd 填充 SlidersOutlined（fill 单 path）求稳。
 *
 * 【需求反转（Beta.412）】
 *   用户实测仍轻微移动，且明确「把图标形状换回上一版」，并拍板「不删缩放」。
 *   故 tune 换回 lucide settings-2 旧形状，缩放动画保留。
 *   本契约原判据（必须 antd fill）已与当前产品真相相反，故如实改写为守护当前形状；
 *   「换回旧形状」的完整判据由 beta412-nav-icon-restore.test.mjs 单一守护，本契约不再重复图形细节，
 *   只保留仍然有效的「调用方键名不变」守护 + 反假绿（不再是 Beta.407 那版 antd）。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');

const genSrc = stripComments(read('scripts/gen-icons.mjs'));
const navMoreSrc = stripComments(read('src/components/NavMoreMenu.vue'));

section('Beta.412 反转后：tune 形状真相');
{
  const tuneReg = /tune:\s*\[\s*'([^']+)'\s*,\s*'([^']+)'\s*\]/.exec(genSrc);
  ok(!!tuneReg, '找到 gen-icons.mjs 的 tune 登记');
  ok(tuneReg?.[1] === 'lucide' && tuneReg?.[2] === 'settings-2',
    `★ tune 已按 Beta.412 换回 lucide settings-2（实得 ${tuneReg?.[1]}/${tuneReg?.[2]}）`);
  ok(!/tune:\s*\[\s*'antd'\s*,\s*'SlidersOutlined'/.test(genSrc),
    '★ 不再是 Beta.407 的 antd SlidersOutlined');
}

section('仍有效守护：NavMoreMenu 自定义导航项用键名 tune（调用方零改动）');
{
  ok(/key:\s*'customNav'[^\n]*icon:\s*'tune'/.test(navMoreSrc),
    '★ 自定义导航项仍用 icon:"tune"（键名不变，只换背后图形）');
}

done();
