/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · 新建契约：导航元数据单一来源（根治「拖进更多却不显示」）
 *
 * 【用户报障】「一级导航按钮能移到更多，但没在更多里显示」（附自定义导航弹窗截图：
 *   一级导航只剩 首页/聚合管理/所有文档；更多里只剩 回收站/局域共享/收藏夹 ——
 *   而「局域共享」同时出现在两组之外的语义冲突里，实际是拖完就没了）
 *
 * 【根因：三份元数据表，缺项处各自静默丢弃】
 *   · `CustomNavModal.vue` 一份 NAV_META（7 项，全）
 *   · `Sidebar.vue` 一份 NAV_META（6 项，无 more）
 *   · `NavMoreMenu.vue` 一份 META（**只有 favorites / trash 两项**）
 *   拖动只改 `navPrefs` 的 `{primary, more}`，三个渲染器各自按自己那份表 `filter`。
 *   于是把「局域共享」拖进 more 组后：
 *     侧栏按 primary 渲染 → 它不在 primary 了，消失（这是对的）；
 *     浮层按 more 渲染 → `META[id]` 未登记 → `filter` 静默丢弃，**也不显示**。
 *   项既不在 A 也不在 B，凭空蒸发，且**没有任何报错** —— 这正是「静默丢弃」的可怕之处。
 *   `NavMoreMenu` 原注释还写着「两份都只有三四行，拆成共享常量反而要多一个文件」，
 *   那句判断本身就是这个 bug 的成因：more 组一旦出现第三项，那张表必然漏项。
 *
 * 【本轮的结构性修法（不是把漏项补上就完事）】
 *   ① 元数据抽成单一来源 `src/store/modules/navMeta.js`，三个渲染器只 import，不再各持一份；
 *   ② 加**覆盖性自检**：`NAV_IDS` 里每一项都必须在元数据里登记，缺一个就**加载即抛错**。
 *      这就把「静默消失」变成了「启动就炸」—— 宁可吵，也不许悄悄丢项（结构性不变量，
 *      不用「登记了 N 项就断言 N 项」这类自证式计数）；
 *   ③ 反向也自检：元数据里不许出现 `NAV_IDS` 之外的多余 id（防两处漂移）。
 *
 * 【守护意图】谁把元数据再抄回某个组件 → 报红；谁删掉覆盖性自检 → 报红；
 *   谁让浮层再按「自己那份表」过滤（而不是 navMeta 派生）→ 报红。
 *
 * 运行：node electron/verify/beta433-nav-meta-single-source.test.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const scriptOf = (s) => (/<script setup>([\s\S]*)<\/script>/.exec(s) || ['', ''])[1];

const META_FILE = 'src/store/modules/navMeta.js';
const PREFS_FILE = 'src/store/modules/navPrefs.js';
const metaSrc = read(META_FILE);
const metaCode = stripComments(metaSrc);
const prefsCode = stripComments(read(PREFS_FILE));

/* 渲染器：本轮必须全部改为读 navMeta，不得再各自持表 */
const RENDERERS = [
  'src/components/Sidebar.vue',
  'src/components/NavMoreMenu.vue',
  'src/components/CustomNavModal.vue'
];

/* ── 从 navPrefs 里取合法 id 集合（权威来源，不手抄）── */
const navIds = (() => {
  const m = /export const NAV_IDS\s*=\s*\[([^\]]*)\]/.exec(prefsCode);
  return m ? m[1].split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean) : [];
})();

/* ── 从 navMeta 里取已登记的 id（解析对象字面量，不靠手抄清单）── */
const metaIds = [...metaCode.matchAll(/^\s{2}([a-zA-Z][\w-]*):\s*\{\s*icon:\s*'[^']+',\s*key:\s*'[^']+',\s*page:\s*'[^']*'\s*\}/gm)].map(
  (m) => m[1]
);

// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.433 · §1 断言：三个渲染器不得再自持元数据表，且都必须从 navMeta 引入
section('① 单一来源：元数据只存在于 navMeta.js');
ok(metaIds.length > 0, `★ 能从 navMeta.js 解析出元数据项（实得 ${metaIds.length} 项）`);
for (const f of RENDERERS) {
  const code = stripComments(scriptOf(read(f)));
  /* 判据是「本文件里不再定义整张表」——允许出现单个 id 字符串（如 home 的 fixed 判断），
     但不允许再出现 `xxx: { icon: '...', key: '...' }` 这种成表的写法。 */
  const tableLike = /[a-zA-Z]+:\s*\{\s*icon:\s*'[^']+',\s*(?:key|label):/.test(code);
  ok(!tableLike, `★ ${f} 不再自持元数据表（表只在 ${META_FILE}）`);
  ok(/from '\.\.\/store\/modules\/navMeta'|from '\.\/navMeta'/.test(code), `★ ${f} 从 navMeta 引入（不各写一套）`);
}

section('② 覆盖性自检：NAV_IDS 每一项都必须有元数据（缺失即抛错，不许静默消失）');
ok(navIds.length > 0, `能从 navPrefs 解析 NAV_IDS（实得 ${navIds.length} 项）`);
const missing = navIds.filter((id) => !metaIds.includes(id));
ok(missing.length === 0, `★ 每个 NAV_IDS 都有元数据（缺：${missing.length ? missing.join(', ') : '无'}）`);
const extra = metaIds.filter((id) => !navIds.includes(id));
ok(extra.length === 0, `★ 元数据里没有多余 id（多出：${extra.length ? extra.join(', ') : '无'}）`);
/* 判据必须锁进**循环体内部**：只查「文件里出现过 throw new Error」会被
   「把 throw 改成 console.warn 但保留别处一个 throw」的变异骗过去（本轮实测 M2 假绿）。
   故按块抽取：`for (const id of NAV_IDS) { ... }` 的大括号内容整段断言。 */
const blockOf = (code, header) => {
  const i = code.indexOf(header);
  if (i < 0) return '';
  const s0 = code.indexOf('{', i);
  let d = 0;
  for (let k = s0; k < code.length; k++) {
    if (code[k] === '{') d++;
    else if (code[k] === '}' && --d === 0) return code.slice(s0 + 1, k);
  }
  return '';
};
const forwardBody = blockOf(metaCode, 'for (const id of NAV_IDS)');
const reverseBody = blockOf(metaCode, 'for (const id of META_IDS)');
ok(forwardBody !== '', '能找到「遍历 NAV_IDS」的循环体（否则下面两条是空转）');
ok(/!META\[id\]/.test(forwardBody), '★ 正向自检：NAV_IDS 里缺元数据要被发现');
ok(/throw new Error\(/.test(forwardBody), '★ 缺登记时循环体内直接抛错（不是 console.warn 后继续）');
ok(reverseBody !== '' && /!NAV_IDS\.includes\(id\)/.test(reverseBody), '★ 反向自检：元数据里的 id 必须在 NAV_IDS 里');
ok(/throw new Error\(/.test(reverseBody), '★ 反向自检同样抛错');

section('③ 浮层按布局派生：more 组里有什么就显示什么');
{
  const menuCode = stripComments(scriptOf(read('src/components/NavMoreMenu.vue')));
  ok(/moreIds\.value/.test(menuCode), '★ 项集来自 navPrefs 的 more 分组（不是写死数组）');
  ok(/isNavPage\(id\)|navMetaOf\(id\)/.test(menuCode), '★ 每项经 navMeta 派生（图标 / 文案 / 页面名）');
  ok(/newTabPage:\s*meta\.page|newTabPage:\s*navMetaOf\(id\)\.page/.test(menuCode), '★ page → newTabPage 的映射仍在渲染处（右键新标签可直达）');
  /* 反向：不许再出现「按本文件的私有表过滤」那种写法 */
  ok(!/\.filter\(\s*id\s*=>\s*META\[id\]\s*\)/.test(menuCode), '★ 不再按本地 META 过滤（那正是静默丢项的出处）');
  /* 判据再收紧一档：moreIds 后面紧跟的必须是「从元数据派生」，而不是任何写死的 id 白名单。
     （本轮 M1 变异写成 `.filter(id => id === 'favorites' || id === 'trash')`，
       旧判据查不到 → 假绿。白名单写法与原来的本地表是同一类错误：more 组里多一项就丢。） */
  const chain = (/\.filter\(([\s\S]{0,120}?)\)\s*\.map\(/.exec(menuCode) || ['', ''])[1];
  ok(!/id\s*===\s*'/.test(chain), `★ 浮层过滤不得用写死的 id 白名单（实得 filter 片段：${chain.trim().slice(0, 80)}）`);
}

section('④ 侧栏：页名与跳转取元数据的 page（不是拿 id 冒充页名）');
{
  const sbCode = stripComments(scriptOf(read('src/components/Sidebar.vue')));
  ok(/navMetaOf\(id\)/.test(sbCode), '★ 侧栏经 navMetaOf 派生行');
  ok(/rowsOf\(/.test(sbCode), '★ before / after 两段共用同一个 rowsOf（原先各写一遍 map+filter）');
  const sbTpl = stripComments((/<template>([\s\S]*)<\/template>/.exec(read('src/components/Sidebar.vue')) || ['', ''])[1]);
  ok(/:data-newtab-page="item\.page"/.test(sbTpl), '★ data-newtab-page 取 item.page（非页面项不会指向空路由）');
  ok(/@click="goto\(item\.page\)"/.test(sbTpl), '★ 跳转目标取 item.page');
}

section('⑤ 行为验证：把「局域共享」拖进 more，浮层项集必须真的多出它');
{
  /* 用真实 navPrefs 的纯函数 + 真实 navMeta 的元数据，模拟一次跨组拖动。
   * 这一步是本节的重点：前面全是静态结构，这里验证「用户操作 → 可见结果」。 */
  const fnOf = (src, name) => {
    const i = src.indexOf('function ' + name + '(');
    if (i < 0) return '';
    const pre = src.lastIndexOf('\n', i) + 1;
    let d = 0;
    let k = pre;
    let seen = false;
    for (; k < src.length; k++) {
      const c = src[k];
      if (c === '{') {
        d++;
        seen = true;
      } else if (c === '}') {
        d--;
        if (seen && d === 0) {
          k++;
          break;
        }
      }
    }
    return src.slice(pre, k).replace('export ', '');
  };
  const constOf = (src, name) => {
    const m = new RegExp(`(?:export )?const ${name}\\s*=\\s*([^;]+);`).exec(src);
    return m ? m[1].trim() : '';
  };
  try {
    const parts = [
      `const LOCKED_FIRST = ${constOf(prefsCode, 'LOCKED_FIRST')};`,
      `const MORE_ID = ${constOf(prefsCode, 'MORE_ID')};`,
      `const NAV_IDS = ${constOf(prefsCode, 'NAV_IDS')};`,
      `const DEFAULT_GROUP = ${constOf(prefsCode, 'DEFAULT_GROUP')};`,
      fnOf(prefsCode, 'defaultLayout'),
      fnOf(prefsCode, 'normalizeLayout'),
      fnOf(prefsCode, 'moveToSlot')
    ];
    const prefs = new Function(parts.join('\n') + '\nreturn { defaultLayout, moveToSlot };')();

    /* 元数据表按「{ id: {page} }」形态还原，只取本断言要用的字段 */
    const metaPages = Object.fromEntries(
      metaIds.map((id) => {
        const m = new RegExp(`${id}:\\s*\\{[^}]*page:\\s*'([^']*)'`).exec(metaCode);
        return [id, m ? m[1] : ''];
      })
    );
    /* 浮层的渲染规则（与 NavMoreMenu 的 items 同构：more 组 → 只要有 page 就显示） */
    const moreItemsOf = (layout) => layout.more.filter((id) => Boolean(metaPages[id]));

    const before = prefs.defaultLayout();
    ok(!before.more.includes('lanshare'), '前提：默认布局里「局域共享」在 primary（不在 more）');
    ok(moreItemsOf(before).length === before.more.length, '前提：默认布局下 more 组每一项都能显示（无静默丢弃）');

    /* 拖到 more 组末尾：slot = 原 more 长度（插到末尾） */
    const afterLayout = prefs.moveToSlot(before, 'lanshare', 'more', before.more.length);
    ok(afterLayout.more.includes('lanshare'), '★ 拖动生效：「局域共享」进入 more 组（navPrefs 层）');
    ok(!afterLayout.primary.includes('lanshare'), '★ 同时离开 primary（侧栏不再显示它，符合跨组语义）');

    const shown = moreItemsOf(afterLayout);
    ok(shown.includes('lanshare'), `★★ 关键：「局域共享」必须出现在「更多」浮层里（实得 [${shown.join(', ')}]）—— 本轮的 bug 正是它在这里被静默丢弃`);
    ok(shown.length === afterLayout.more.length, '★ more 组里没有任何一项被静默丢弃（项数 = 可见项数）');
  } catch (e) {
    ok(false, '行为验证执行失败（抽取 navPrefs 纯函数出错）：' + e.message);
  }
}

section('⑥ 反向哨兵：元数据不得在别处再被抄一份');
{
  /* 全仓扫描：除 navMeta.js 外，任何模块不得再出现「多个导航 id → 图标」的映射块。
     判据用「同一文件里出现 ≥3 个导航 id 后紧跟图标」的结构，而不是手抄文件清单。 */
  const walk = (dir) => {
    const out = [];
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) out.push(...walk(p));
      else if (/\.(vue|js)$/.test(e.name)) out.push(p);
    }
    return out;
  };
  const files = walk(path.join(ROOT, 'src')).filter((f) => !f.endsWith(path.join('modules', 'navMeta.js')));
  const offenders = [];
  for (const f of files) {
    const code = stripComments(readFileSync(f, 'utf8'));
    const hits = navIds.filter((id) => new RegExp(`\\b${id}:\\s*\\{\\s*icon:`).test(code));
    if (hits.length >= 3) offenders.push(`${path.relative(ROOT, f)}（${hits.length} 项）`);
  }
  ok(offenders.length === 0, `★ 除 navMeta.js 外没有第二份导航元数据表（命中：${offenders.length ? offenders.join('; ') : '无'}）`);
}

done();
