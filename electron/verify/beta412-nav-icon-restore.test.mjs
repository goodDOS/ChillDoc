/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.412 · 导航图标换回 lucide settings-2 旧形状（保留浮层缩放动画）
 *
 * 用户反馈（附截图）：「自定义导航的图标还是会轻微移动，还是把图标形状换回上一版形状设计」。
 * 用户本轮拍板（二选一语义澄清后）：**仍换回旧形状**，但**保留缩放动画**（原话「不删缩放，算了」）。
 *
 * 因此本契约只守护一件事：tune 回到上一版 lucide settings-2（stroke 多图元 path+circle）。
 * 与 Beta.407 的关系：Beta.407 曾把它从 settings-2 换成 antd SlidersOutlined 试图去抖，
 * 用户实测仍轻微移动且更认可旧形状，本轮按用户意愿回退形状；浮层 ax-slide 的 scale 动画
 * **不动**（Beta.412 明确不删缩放），故本契约不检查 animations.css。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');

const genSrc = stripComments(read('scripts/gen-icons.mjs'));
const iconsSrc = stripComments(read('src/components/icon-antd.js'));
const navMoreSrc = stripComments(read('src/components/NavMoreMenu.vue'));

section('1. tune 换回 lucide 旧形状（settings-2）');
{
  const tuneReg = /tune:\s*\[\s*'([^']+)'\s*,\s*'([^']+)'\s*\]/.exec(genSrc);
  ok(!!tuneReg, '找到 gen-icons.mjs 的 tune 登记');
  ok(tuneReg?.[1] === 'lucide', `★ tune 用 lucide 库（实得：${tuneReg?.[1]}）`);
  ok(tuneReg?.[2] === 'settings-2', `★ tune 回到 settings-2 旧形状（实得：${tuneReg?.[2]}）`);
}

section('2. icon-antd.js：tune 为 stroke 多图元（旧形状 path+circle）');
{
  const block = (/tune:\s*\{([\s\S]*?)\n\s{2}\}/.exec(iconsSrc) || ['', ''])[1];
  ok(block !== '', '找到 icon-antd.js 的 tune 定义');
  ok(/s:\s*'stroke'/.test(block), '★ tune 为 stroke 线条形（旧形状）');
  const circleCount = (block.match(/t:\s*'circle'/g) || []).length;
  const pathCount = (block.match(/t:\s*'path'/g) || []).length;
  ok(circleCount >= 2, `★ tune 含 ≥2 个 circle（settings-2 的 2 个小圆；实得 ${circleCount}）`);
  ok(pathCount >= 2, `★ tune 含 ≥2 条 path（settings-2 的 2 条线；实得 ${pathCount}）`);
}

section('3. NavMoreMenu 调用方零改动 + 反假绿');
{
  ok(/key:\s*'customNav'[^\n]*icon:\s*'tune'/.test(navMoreSrc),
    '★ 自定义导航项仍用 icon:"tune"（键名不变，只换背后图形）');
  ok(!/tune:\s*\[\s*'antd'\s*,\s*'SlidersOutlined'/.test(genSrc),
    '★ tune 不再是 antd SlidersOutlined（Beta.407 形状已回退）');
}

done();
