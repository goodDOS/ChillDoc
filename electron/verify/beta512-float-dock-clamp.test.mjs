/**
 * Beta.512 契约：浮窗「默认停靠」视口钳制（用户反馈「运行浮窗跑出画面外」+ 截图 MCP 浮窗顶部被裁）。
 * 按 Superpowers TDD：本契约先于实现写，RED 后 GREEN。
 *
 * 根因：FloatShell 默认停靠用 CSS right/bottom（pos=null），视口高度不足时 bottom+height 顶出画面上缘。
 *   onViewportResize 的 clamp 只在 pos.x != null（拖过）时执行，默认停靠毫无钳制。
 *   MCP 浮窗 default-bottom 340 + 高 300 → 视口高 < 640 即越顶（截图即此）。
 *
 * 方案：默认停靠也解析为视口内显式坐标（resolveDockPos 纯函数单一来源），与拖拽共用 clampPos 口径；
 *   每次开启仍重置到默认停靠（Beta.505 不持久化不变）。
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { ok, section, done } = createHarness();

let floatPos;
try {
  floatPos = require(ROOT + '/src/utils/floatPos.js');
} catch (e) {
  floatPos = {};
}
if (typeof floatPos.resolveDockPos !== 'function') {
  floatPos = { ...floatPos, resolveDockPos: () => ({ x: NaN, y: NaN }), parsePx: v => parseFloat(v) || 0 };
}

section('① resolveDockPos 纯函数：常规视口');
{
  /* 1600×1050 视口，MCP 默认停靠 right20 bottom340，尺寸 440×300 → 左上 (1140, 410) */
  const p = floatPos.resolveDockPos({ vw: 1600, vh: 1050, w: 440, h: 300, right: '20px', bottom: '340px' });
  ok(p.x === 1140, 'x = vw - right - w = 1140（实得 ' + p.x + '）');
  ok(p.y === 410, 'y = vh - bottom - h = 410（实得 ' + p.y + '）');
  ok(p.y >= 0 && p.y + 300 <= 1050, '整体落在视口内');

  /* 运行浮窗：right20 bottom20，440×300 → (1140, 730) */
  const p2 = floatPos.resolveDockPos({ vw: 1600, vh: 1050, w: 440, h: 300, right: '20px', bottom: '20px' });
  ok(p2.x === 1140 && p2.y === 730, '运行浮窗默认停靠 (1140, 730)');
}

section('② resolveDockPos 核心：视口高度不足时钳到视口内（截图根因）');
{
  /* 视口高 600：MCP 340+300=640 > 600 → 原 CSS bottom 会顶出画面上缘 y=-40。
     钳制后 y 应为 edge(4)，不越顶。 */
  const p = floatPos.resolveDockPos({ vw: 1600, vh: 600, w: 440, h: 300, right: '20px', bottom: '340px' });
  ok(p.y === 4, '视口 600 高：y 被钳到 4，不越顶（实得 ' + p.y + '）');
  ok(p.y >= 0 && p.y + 300 <= 600, '顶边与底边都在视口内');

  /* 视口很矮（高 200 < 浮窗高 300）：至少贴顶，仍不出现负坐标 */
  const tiny = floatPos.resolveDockPos({ vw: 1600, vh: 200, w: 440, h: 300, right: '20px', bottom: '340px' });
  ok(tiny.y >= 4, '极矮视口：y 不为负（实得 ' + tiny.y + '）');
  ok(tiny.x >= 4, 'x 仍合法（实得 ' + tiny.x + '）');
}

section('③ 视口宽度不足时同样钳到左侧，不越右');
{
  /* 视口宽 400，浮窗 440 → x 原为 -60，钳到 4 */
  const p = floatPos.resolveDockPos({ vw: 400, vh: 800, w: 440, h: 300, right: '20px', bottom: '20px' });
  ok(p.x === 4, '视口宽 400：x 钳到 4（实得 ' + p.x + '）');
}

section('④ parsePx 兼容数字与字符串');
{
  ok(floatPos.parsePx('20px') === 20, "parsePx('20px')===20");
  ok(floatPos.parsePx(340) === 340, 'parsePx(340)===340');
  ok(floatPos.parsePx(undefined) === 0, 'parsePx(undefined)===0（无解析结果兜底 0）');
  ok(floatPos.parsePx('') === 0, "parsePx('')===0");
}

section('⑤ FloatShell 接入：默认停靠也走钳制（不是只在拖拽后）');
{
  const src = read('src/components/FloatShell.vue');
  ok(/from '\.\.\/utils\/floatPos'/.test(src) || /from "\.\.\/utils\/floatPos"/.test(src), '★ FloatShell 引入 floatPos 单一来源');
  ok(/resolveDockPos\(/.test(src), '★★ 调用 resolveDockPos 解析默认停靠');
  /* 视口变化时，默认停靠（pos 为 null）也要重新钳制：onViewportResize 里 must 无条件调 dockToViewport（在 if(pos.x!=null) 之前/之外） */
  const ovr = /function onViewportResize\(\)\s*\{([\s\S]*?)\n\}/.exec(src);
  ok(!!ovr, '★ onViewportResize 存在');
  ok(!!ovr && /dockToViewport\(\)/.test(ovr[1]), '★★ onViewportResize 内调用 dockToViewport（默认停靠也钳）');
  ok(!!ovr && !/if \(pos\.x != null\) \{[^}]*dockToViewport/.test(ovr[1]), '★★ dockToViewport 在 if(pos.x!=null) 之外无条件调用（不是只拖过才钳）');
  /* onMounted 挂载即 dock：默认停靠一开始就在视口内 */
  const om = /onMounted\(\(\) => \{([\s\S]*?)\n\}\);/.exec(src);
  ok(!!om && /dockToViewport\(\)/.test(om[1]), '★★ onMounted 内调用 dockToViewport（挂载即钳）');
  /* 每次开启仍重置到默认停靠（不引入位置持久化，Beta.505 不回退） */
  ok(!/localStorage\.setItem\([^)]*float-pos/.test(src), '★ 不引入位置持久化（每次开启重置仍成立）');
  ok(/function clampPos/.test(src), '★ clampPos 仍存在（拖拽/缩放的边界判据不变）');
  /* 默认停靠不再只靠 CSS right/bottom 裸定位：挂载后把默认停靠解析为视口内坐标 */
  ok(/function dockToViewport|function applyDock|resolveDockPos\(/.test(src), '★ 有把默认停靠落到视口内的函数');
}

section('⑥ 台账 + 注册');
{
  const ledger = read('electron/verify/attribution-ledger.mjs');
  ok(/512:\s*'hy4flash-free'/.test(ledger), 'ROUND_MODEL[512] 已登记');
  ok(/beta512-float-dock-clamp\.test\.mjs/.test(ledger), 'R512 段注册');
  ok(/beta512-float-dock-clamp\.test\.mjs/.test(read('scripts/run-tests.mjs')), 'run-tests 注册契约');
}

done();
