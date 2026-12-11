/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 新建：渲染层执行 MCP 界面操作
 *
 * 【与 ui-bridge.js 的分工】
 *   主进程（ui-bridge）负责「允许什么」与「等回执」；
 *   本文件负责「在页面里怎么执行」。白名单在主进程判定过一次，这里再做一次结构校验 ——
 *   不是不信任，而是这两段代码可能在以后的改动里分叉：只要有一侧还守着，就不会破。
 *
 * 【为什么 click 只认 data-mcp-id / ref】
 *   传 CSS 选择器等于让外部进程描述任意 DOM 查询；传 JS 表达式更糟。
 *   约定「可被 AI 点的按钮在模板里标 data-mcp-id="名字"」，这是一个**显式勾选**：
 *   没标的东西，普通模式点不到。全权调试模式则允许按 ui_controls 返回的 ref 点当前
 *   界面上任意可见按钮 —— 两档能力的边界由主进程传下来的 any 决定，不靠调用方自觉。
 *
 * 【为什么 ref 要带标签哈希】
 *   只给序号的话，列表与点击之间界面一变（提示条消失、列表重排），同一个序号会落到
 *   另一个按钮上 —— 那是「点错」而不是「点不到」。ref = 序号 + 标签哈希，点击时重算并
 *   比对，对不上就返回 STALE 让 AI 重新列一遍，绝不猜。
 */

/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 可点面从 3 个硬编码名字
 * 改为「模板标注即授权」：data-mcp-id 是唯一声明处，删掉第二份 JS 白名单（避免两处不同步）。
 * 全权调试下再放开到当前界面所有可见按钮，用 ref 定位。 */

/** 单次最多列多少个按钮：防止超长页面把 AI 上下文撑爆 */
const MAX_CONTROLS = 200;

/** 标签归一：优先读屏名，其次悬停提示，最后可见文字；压空白、截断 */
function labelOf(el) {
  const raw = el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '';
  return String(raw).replace(/\s+/g, ' ').trim().slice(0, 60);
}

/** djb2 → base36：只用于「同序号下标签有没有变」，不承担安全职责 */
function hashOf(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** 稳定引用：序号 + 标签哈希（序号按 DOM 顺序，跳过的元素也占位，保证两次枚举一致） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 新增 ref 生成（序号 + 标签哈希），供全权调试定位任意按钮 */
export function controlRef(index, label) {
  return `${index}-${hashOf(label)}`;
}

/** 可见性：display:none / 隐藏属性 / 零尺寸都不算「能点」 */
function isVisible(el) {
  if (el.hidden) return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;
  if (typeof el.getClientRects === 'function') return el.getClientRects().length > 0;
  return true;
}

/** 把一个按钮压成对 AI 有用的形状：ref / 显式 id / 可读标签 / 是否破坏性 */
function shapeOf(el, index) {
  const id = el.getAttribute('data-mcp-id') || '';
  const label = labelOf(el);
  const danger = el.getAttribute('data-mcp-danger') === '1' || (el.classList && el.classList.contains('btn-danger')) === true;
  return { ref: controlRef(index, label), id, label, danger };
}

/**
 * 列出当前界面上可点的按钮。
 * 普通模式（any=false）只列带 data-mcp-id 的；全权调试（any=true）列全部可见可用按钮。
 * 导出成独立函数是为了能在测试里喂假 DOM 跑行为断言，而不是只 grep 源码。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 新增：按两档枚举可点按钮（safe=仅 data-mcp-id，full=全部可见可用） */
export function collectControls(root, opts = {}) {
  const any = !!opts.any;
  const nodes = root && typeof root.querySelectorAll === 'function' ? Array.from(root.querySelectorAll('button')) : [];
  const controls = [];
  for (let i = 0; i < nodes.length; i++) {
    if (controls.length >= MAX_CONTROLS) break;
    const el = nodes[i];
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
    if (!isVisible(el)) continue;
    const c = shapeOf(el, i);
    if (!any && !c.id) continue;
    controls.push(c);
  }
  return { mode: any ? 'full' : 'safe', count: controls.length, controls };
}

/**
 * 按 ref 点一个按钮。
 * 重新枚举一遍再比对 ref：界面变了就 STALE，绝不在「序号对得上但标签变了」时硬点。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 新增：按 ref 点击，重算比对，界面变了返回 STALE */
export function clickControl(root, ref, opts = {}) {
  const any = !!opts.any;
  const nodes = root && typeof root.querySelectorAll === 'function' ? Array.from(root.querySelectorAll('button')) : [];
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i];
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
    if (!isVisible(el)) continue;
    const c = shapeOf(el, i);
    if (!any && !c.id) continue;
    if (c.ref !== ref) continue;
    el.click();
    return { ok: true, ref: c.ref, id: c.id, label: c.label, danger: c.danger };
  }
  return { ok: false, error: 'STALE' };
}

/** 按 data-mcp-id 找按钮（普通模式的稳定入口；不再有第二份名字白名单） */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 去掉第二份名字白名单：data-mcp-id 标注即授权，另加可见性校验 */
function findClickable(name) {
  const key = String(name || '');
  if (!key) return { el: null, reason: 'NOT_ALLOWED' };
  const escaped = key.replace(/["\\]/g, '\\$&');
  const el = document.querySelector(`[data-mcp-id="${escaped}"]`);
  if (!el) return { el: null, reason: 'NOT_FOUND' };
  /* 只点按钮：允许点 div 会让「点一下」变成任意元素的事件触发面 */
  const btn = el.closest('button');
  if (!btn) return { el: null, reason: 'NOT_A_BUTTON' };
  if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') return { el: null, reason: 'DISABLED' };
  if (!isVisible(btn)) return { el: null, reason: 'HIDDEN' };
  return { el: btn, reason: '' };
}

/**
 * 在渲染层执行一个界面动作。
 * @param {object} act   来自主进程 { act, any, ... }
 * @param {object} ctx   { goto, requestNewPost, pages }
 * @returns {Promise<{ok:boolean, error?:string, [k:string]:any}>}
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 新增 controls 分支；click 分 name（普通）/ref（全权）两条路径 */
export async function runUiAct(act, ctx) {
  const a = act || {};
  try {
    if (a.act === 'navigate') {
      const page = String(a.page || '');
      if (!ctx.pages[page]) return { ok: false, error: 'BAD_PAGE' };
      /* 搜索页支持带关键字：这是唯一需要参数的页面，其余页面不接受任何参数 */
      if (page === 'search' && a.q) ctx.goto('search', { q: String(a.q).slice(0, 200), auto: true });
      else ctx.goto(ctx.pages[page], {});
      return { ok: true, url: page };
    }

    if (a.act === 'open_post') {
      const id = parseInt(a.id, 10);
      if (!id) return { ok: false, error: 'BAD_ID' };
      ctx.goto('post', { id });
      return { ok: true, id };
    }

    if (a.act === 'new_post') {
      /* 走既有入口：无分区时会弹「先建分区」，与用户自己点新建完全同一条路径 */
      ctx.requestNewPost({ regionId: parseInt(a.regionId, 10) || null });
      return { ok: true };
    }

    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 列按钮：
     * 全权调试下才把整个界面摊开给 AI 看（普通模式只给显式标注的入口） */
    if (a.act === 'controls') {
      return { ok: true, ...collectControls(document, { any: !!a.any }) };
    }

    if (a.act === 'click') {
      /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · ref 点击只在全权调试下放行；
       * 普通模式仍只认 data-mcp-id（显式勾选），渲染层再挡一次，主进程改坏了也点不到任意按钮 */
      if (a.ref) {
        if (!a.any) return { ok: false, error: 'FULL_ONLY' };
        return clickControl(document, String(a.ref), { any: true });
      }
      const { el, reason } = findClickable(a.name);
      if (!el) return { ok: false, error: reason };
      el.click();
      return { ok: true, name: String(a.name), label: labelOf(el) };
    }

    return { ok: false, error: 'UNKNOWN_ACT' };
  } catch (e) {
    console.warn('ui act', e);
    return { ok: false, error: 'EXEC_FAILED' };
  }
}
