/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.429 · 新建契约：
 *   浮层必须挂在 body 层（遮罩 Teleport），否则 fixed 的包含块会被祖先 backdrop-filter 改写
 *
 * 用户报「导出文档包的弹窗位置有问题」（截图：弹窗贴左上、标题被视口顶边切掉）。
 *
 * 根因不是 top/left 数值，而是一条 CSS 规则：
 *   `filter` / `backdrop-filter` 不为 none 的元素，会成为其后代 **position: fixed**
 *   元素的包含块（CSS Filter Effects）。本项目的毛玻璃模式恰好给
 *   `.page-head.sticky-head`（吸顶页头，43px 高）与 `.card` 挂了 backdrop-filter，
 *   而导出弹窗是从页头里的 `<ShareMenu>` 打开的 ——
 *   于是 `.mask { position: fixed; inset: 0 }` 量的不是视口，而是那条 43px 的页头：
 *   遮罩只有一条横带，弹窗在带子里装不下 → 溢出到视口上方，表现为「贴左上 + 顶部被切」。
 *
 * 结构性修法只有一条：浮层不留在任何可能带滤镜的祖先里。
 *   Mask.vue 是全部五类浮层（通用弹窗 / 看图器 / 共享抽屉 / 自定义导航弹窗 /
 *   首页日程全列表）的唯一遮罩来源，在那里 Teleport 到 body 一次即全覆盖。
 *
 * 为什么必须用契约守住：
 *   这个 bug 在**关闭毛玻璃时完全不复现**（祖先没有滤镜 → fixed 正常）。
 *   也就是说「本地看着没问题」是假阴性，只有开了毛玻璃 + 从页头/卡片里开弹窗才炸。
 *   靠人眼回归几乎抓不到，只能靠结构断言。
 */
import path from 'node:path';
import fs from 'node:fs';
import { readFileSync } from 'node:fs';
import { createHarness } from './_harness.mjs';
import { stripCmt } from './_attribution.mjs';

const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.429 · 第 1 节：遮罩是否真的在 Teleport 内（结构锚定，不是「文件里出现 Teleport」）
section('1. Mask.vue：整块遮罩在 Teleport 内（fixed 的包含块恒为视口）');
{
  const src = stripCmt(read('src/components/Mask.vue'));
  const tpl = (/<template>([\s\S]*?)<\/template>/.exec(src) || ['', ''])[1];

  const tIdx = tpl.indexOf('<Teleport to="body">');
  const mIdx = tpl.indexOf('class="mask"');
  const cIdx = tpl.indexOf('</Teleport>');
  ok(tIdx >= 0, '★ 遮罩根节点包在 <Teleport to="body"> 里（这是本轮唯一的结构性修法）');
  ok(tIdx >= 0 && mIdx > tIdx, '★ .mask 在 Teleport **内部**（不是把 Teleport 挂在遮罩里面）');
  ok(cIdx > mIdx, '★ Teleport 在 .mask 之后闭合（包住了整个遮罩与插槽内容）');
  ok(/ref="rootEl"/.test(tpl), '★ ref="rootEl" 仍挂在 .mask 上（退场动画要读它的 computedStyle）');
  ok(
    !/position:\s*fixed[^}]*contain/.test(tpl),
    '★ 没有试图用 contain/其他属性「抵消」包含块 —— 只能靠脱离祖先，不能靠改定位属性'
  );
}

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.429 · 第 2 节：全屏遮罩唯一来源（从磁盘派生扫描，不放白名单）
section('2. 全屏遮罩只能有一个来源：不得在页面/卡片里自绘 fixed + inset:0');
{
  /* 判据从磁盘派生：扫 src 下全部 .vue，剥注释后按规则块找「同一条规则里同时有
     position:fixed 与 inset:0」—— 那是「铺满视口」的遮罩。这类层若留在页头/卡片里，
     一定会被祖先的 backdrop-filter 改掉包含块。
     合法出口只有两个：① Mask.vue 自己（已 Teleport）；② 组件经 <Mask> 挂载
     （样式可以写在本地，DOM 由 Mask 渲染到 body）。 */
  const walk = (dir, out = []) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, out);
      else if (p.endsWith('.vue')) out.push(p);
    }
    return out;
  };

  const offenders = [];
  let scanned = 0;
  let fullScreenMasks = 0;
  for (const abs of walk(path.join(ROOT, 'src'))) {
    scanned++;
    const raw = readFileSync(abs, 'utf8');
    const src = stripCmt(raw);
    const styles = [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
    if (!styles) continue;
    /* 注释必须先剥：SkinPopup 的说明里就写着「为什么必须贴身而非 inset:0」，
       不剥注释会把那句说明误判成一条真实规则（已实测）。 */
    const hitRule = styles.split('}').some((r) => /position:\s*fixed/.test(r) && /inset:\s*0/.test(r));
    if (!hitRule) continue;
    fullScreenMasks++;
    const base = path.basename(abs);
    const usesMask = /<Mask\b/.test(src) || base === 'Mask.vue';
    if (!usesMask) offenders.push(path.relative(ROOT, abs));
  }

  ok(scanned > 50, `★ 真的扫到了 Vue 组件（${scanned} 个），不是空跑`);
  ok(fullScreenMasks > 0, `★ 扫到了全屏遮罩（${fullScreenMasks} 个来源），判据没有失配`);
  ok(
    offenders.length === 0,
    offenders.length
      ? `★ 以下组件自绘了全屏 fixed 遮罩却未经 Mask（会被祖先滤镜改写包含块）：${offenders.join('、')}`
      : '★ 全屏遮罩全部经 Mask.vue 渲染（唯一来源，一处 Teleport 全覆盖）'
  );
}

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.429 · 第 3 节：根因前提（页头/卡片带滤镜 → fixed 被改包含块）
section('3. 根因前提仍在：毛玻璃档给页头/卡片挂 backdrop-filter —— 所以遮罩必须脱离祖先');
{
  const css = stripCmt(read('src/styles/themes.css'));
  /* 取「含 html[data-glass='on'] .page-head.sticky-head 的那一组」规则块正文 */
  const blockOf = (marker) => {
    const at = css.indexOf(marker);
    if (at < 0) return '';
    const open = css.indexOf('{', at);
    const close = css.indexOf('}', open);
    return open < 0 || close < 0 ? '' : css.slice(open + 1, close);
  };

  const headBlock = blockOf("html[data-glass='on'] .page-head.sticky-head");
  const cardBlock = blockOf("html[data-glass='on'] .card,");
  ok(!!headBlock, '★ 能定位到毛玻璃页头规则（祖先链上的第一个包含块来源）');
  ok(
    /backdrop-filter/.test(headBlock) && /backdrop-filter/.test(cardBlock),
    '★ 页头与卡片在毛玻璃档确实带 backdrop-filter（这条不成立，本契约就失去意义）'
  );
  /* 反向锁：leaf 上不得再给 .mask 自己写 filter —— 遮罩已脱离祖先，
     但它自身若带 backdrop-filter 会变成 Backdrop Root，压死内部浮层的模糊。 */
  const base = stripCmt(read('src/styles/base.css'));
  const maskRule = (() => {
    const at = base.indexOf('.modal-mask::before');
    if (at < 0) return '';
    const open = base.indexOf('{', at);
    const close = base.indexOf('}', open);
    return base.slice(open + 1, close);
  })();
  ok(/backdrop-filter/.test(maskRule), '遮罩的压暗/轻糊仍挂在 ::before 上（不占用遮罩自身的滤镜）');
}

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.429 · 第 4 节：五个浮层来源逐一断言仍经 Mask
section('4. 五类浮层都经 Mask：Teleport 一处即全覆盖');
{
  /* 本轮审计结论：全站有五个浮层来源，逐个断言都还在用 <Mask>。
     任何一个改回自绘遮罩，都会重新掉进「祖先过滤器改写 fixed 包含块」的坑。 */
  const consumers = {
    'src/components/Modal.vue': '通用弹窗（导出文档包口令框、提醒、确认、操作码…全部经它）',
    'src/components/post/ImageLightbox.vue': '看图器（设置页图片清单里就挂在 .card 内）',
    'src/components/SharePanel.vue': '局域共享抽屉',
    'src/components/CustomNavModal.vue': '自定义导航弹窗',
    'src/components/home/ScheduleCard.vue': '首页日程「全部」浮层（挂在 .r-item 卡片里）'
  };
  for (const [file, what] of Object.entries(consumers)) {
    const src = stripCmt(read(file));
    ok(/<Mask\b/.test(src), `★ ${what}：${path.basename(file)} 仍经 <Mask> 渲染（自动获得 body 层）`);
  }
  /* Modal 是绝大多数弹窗的入口：它的模板根必须直接是 Mask，
     否则「用 Modal」就不再等于「弹窗在 body 层」。 */
  const modal = stripCmt(read('src/components/Modal.vue'));
  const modalTpl = (/<template>([\s\S]*?)<\/template>/.exec(modal) || ['', ''])[1].trim();
  ok(/^<Mask\b/.test(modalTpl), '★ Modal 的模板根直接是 <Mask>（不额外套一层自绘容器）');
}

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.429 · 第 5 节：遮罩根节点样式必须全局（Teleport 后父 scopeId 不再落到根节点）
section('5. 遮罩根节点的样式必须全局：Teleport 后使用方的 scopeId 不再落到根节点');
{
  /* Vue 的 scoped 样式只会把使用方 scopeId 写到「子组件根元素」上。
     Mask 的根一旦是 <Teleport>，它内部的 .mask 就再也拿不到使用方的 scopeId ——
     于是 `.sp-mask { position: fixed }` 这类写在 scoped 里的规则会整条失效
     （抽屉掉回文档流、遮罩不铺满）。实测验证：无 Teleport 时根节点带 data-v-parent，
     有 Teleport 时不带。
     本节的判据：任何 scoped 规则块，若它的**收尾选择器**就是遮罩类本身，即视为违规；
     以 .sp-drawer / .modal 等内部元素收尾的规则不受影响（插槽内容仍在使用方作用域）。 */
  const maskClassRe = /\.(mask|sp-mask|iv-mask|modal-mask)(\.[\w-]+|:[:\w-]+)*$/;
  const offenders = [];
  const walkVue = (dir, out = []) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walkVue(p, out);
      else if (p.endsWith('.vue')) out.push(p);
    }
    return out;
  };
  for (const abs of walkVue(path.join(ROOT, 'src'))) {
    const raw = readFileSync(abs, 'utf8');
    const scoped = [...raw.matchAll(/<style[^>]*\bscoped\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
    if (!scoped) continue;
    const css = stripCmt(scoped);
    for (const rule of css.split('}')) {
      const sel = rule.split('{')[0];
      if (!sel || !sel.includes('.')) continue;
      const last = sel.split(',').map((x) => x.trim()).pop() || '';
      if (!maskClassRe.test(last)) continue;
      /* Mask.vue 自己的 .mask 是「自己作用域写自己模板」，不属违规 */
      if (path.basename(abs) === 'Mask.vue') continue;
      offenders.push(`${path.relative(ROOT, abs)} → ${last}`);
    }
  }
  ok(offenders.length === 0, offenders.length ? `★ 以下 scoped 规则写了遮罩根节点（Teleport 后必失效）：${offenders.join('；')}` : '★ 没有 scoped 规则依赖遮罩根节点的作用域');

  const base = stripCmt(read('src/styles/base.css'));
  const spAt = base.indexOf('.sp-mask {');
  ok(spAt >= 0, '★ .sp-mask 的布局规则在 base.css（全局，命中 body 层的遮罩节点）');
  ok(spAt >= 0 && /position:\s*fixed/.test(base.slice(spAt, base.indexOf('}', spAt))), '★ .sp-mask 仍是 position:fixed 铺满（迁移没丢语义）');
  const spPanel = stripCmt(read('src/components/SharePanel.vue'));
  ok(!/\.sp-mask\s*\{/.test(spPanel), '★ SharePanel 不再自己写 .sp-mask 规则（避免「全局一份 + scoped 一份」两套来源）');
}

done();
