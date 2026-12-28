import DOMPurify from 'dompurify';
import { t } from '../i18n';
import { normalizeSize, parseSize } from './imageSize';

/**
 * 渲染侧二次净化（纵深防御）：
 * 主进程保存时已用 sanitize-html 白名单清洗，此处展示前再净化一次，
 * 并放行内联图片协议 data:（文章图片已 base64 内联）。
 * ★ Beta.404：正文样式已收敛到 Markdown 子集，style 只放行图片宽高，
 *   颜色/高亮/对齐/字号一律剥除（与主进程 core.js 同口径）。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 外链恢复：URI 正则放行 mailto:（与主进程 core.js allowedSchemesByTag 同口径）；data: 仍只给图片用，a[href] 另见下方 hook 拦截 */
const URI_RE = /^(?:(?:https?|mailto|data):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i;

/**
 * style 属性的 CSS 属性白名单。
 * ★ Beta.404：编辑器样式收敛到 Markdown 子集 —— 颜色 / 高亮 / 对齐 / 字号无 Markdown
 *   对应，已从编辑器根除，这里同步清零（与主进程 core.js 的 allowedStyles 同口径）。
 *   现在文本样式一个都不放行，仅保留图片宽高（独立特性，走下方 normalizeSize）。
 *   任一层被绕过另一层仍兜底；url()/expression() 等注入向量一律剥除。
 *
 * ★ Beta.322：图片宽高由 utils/imageSize.js 的 normalizeSize 判定，不写死正则 ★
 */
const STYLE_PROPS = {};

/** 逐条过滤 style 值：只留白名单 CSS 属性且值合法；全被剥则返回空串（调用方删属性） */
function filterStyleValue(value) {
  const kept = [];
  for (const decl of String(value || '').split(';')) {
    const idx = decl.indexOf(':');
    if (idx < 0) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const val = decl.slice(idx + 1).trim();
    // 图片宽高走统一判定（像素 + 百分比两套单位并存）
    if (prop === 'width' || prop === 'height') {
      const norm = normalizeSize(val);
      if (norm) kept.push(`${prop}: ${norm}`);
      continue;
    }
    const re = STYLE_PROPS[prop];
    if (re && re.test(val)) kept.push(`${prop}: ${val}`);
  }
  return kept.join('; ');
}

export function safeHtml(html) {
  // style 属性局部过滤 hook：只在本次 sanitize 内存活，用完即摘（DOMPurify.removeHook 按事件名全摘，
  // 本项目无其他同名 hook，成对摘除不影响全局）。Beta.404 起 style 只用于承载图片宽高，
  // 文本样式已被 STYLE_PROPS（空对象）全部剥除。
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · hook 扩为属性守卫：新恢复的 <a href> 只认 http/https/mailto/#（与主进程白名单同口径，data:/javascript:/协议相对地址一律剥掉），其余逻辑仍只管 style */
  const attrHook = (node, data) => {
    if (data.attrName === 'href') {
      const href = String(data.attrValue || '').trim();
      if (!/^(https?:|mailto:|#)/i.test(href)) data.keepAttr = false;
      return;
    }
    if (data.attrName !== 'style') return;
    const filtered = filterStyleValue(data.attrValue);
    if (filtered) data.attrValue = filtered;
    else data.keepAttr = false;
  };
  DOMPurify.addHook('uponSanitizeAttribute', attrHook);
  try {
    return DOMPurify.sanitize(html || '', {
      ALLOWED_URI_REGEXP: URI_RE,
      FORBID_ATTR: ['onerror', 'onload', 'onclick'],
      /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.503 · GFM 任务列表放行 input/checkbox 展示，与主进程 core.js 同口径、绝不接事件属性 */
      ADD_TAGS: ['input'],
      ADD_ATTR: ['target', 'data-type', 'data-checked', 'checked', 'disabled']
    });
  } finally {
    DOMPurify.removeHook('uponSanitizeAttribute', attrHook);
  }
}

/**
 * Beta.169 需求 3：「图片可右键复制」的注册器。
 *
 * 需求原文要求「媒体文件应当可选择并右键复制」。右键菜单本身在主进程（原生 Menu.popup），
 * 但有一条链路得在渲染层补：**只读态下的正文图片**。
 *
 * ---------- 为什么必须补这一步 ----------
 * 正文查看用的是 `v-html` + DOMPurify，净化后的 <img> 是**真实 DOM 节点**
 * （不是 canvas、不是背景图），所以右键的 target 就是 IMG 本身，
 * 主进程按 src 取 data: URI 那条路本来是通的。
 *
 * 但有两处会断：
 *   1. DOMPurify 的 FORBID_ATTR 没"禁止"draggable，浏览器默认给 <img> 发出
 *      draggable=true —— 拖图会在 Electron 里起一个原生拖拽会话，拖着费劲、还容易误操作。
 *      base.css 已用 -webkit-user-drag:none 处理，这里再显式落属性，双保险（老内核兜底）。
 *   2. 更实际的：用户**根本不知道**图能右键复制。右键菜单里那一项要主动去发现。
 *      这里给图片打上 draggable=false 与 title 提示，让能力"可见"。
 *
 * ---------- 为什么用 DOM 遍历而不是正则改 HTML 字符串 ----------
 * 正则改 HTML 是本项目踩过的坑（正则会误伤属性值与注释里的同名片段）。
 * 用 detached DOM 解析 → 改属性 → 读 outerHTML，交给浏览器自己的解析器，
 * 不会有"正则匹配到一半"的问题。且容器是 detached 的，图片不会因此发起加载。
 *
 * @param {string} html 已净化的 HTML
 * @returns {string} 图片已可右键复制/可另存的 HTML
 */
export function markSelectableMedia(html) {
  const src = String(html || '');
  // 没图就别付解析成本（列表/首页滚动时这条会被频繁调用）
  if (!/<img[\s>]/i.test(src)) return src;
  try {
    const box = document.createElement('div');
    box.innerHTML = src;
    box.querySelectorAll('img').forEach(img => {
      img.setAttribute('draggable', 'false');
      // ★ Beta.316：给图片打「可点击放大」的可读线索（用户需求 4：点击浮窗显示原尺寸）。
      //   点击行为由 PostView 的图片浮层委托监听实现（正文是 v-html，事件只能挂在容器上）；
      //   这里只负责让能力「看得见」：光标变放大镜由 base.css 的 .post-content img 规则给。
      img.setAttribute('data-img-zoom', '1');
      // 右键菜单是主进程的原生菜单，提示文案必须在这里写明，否则用户无从发现。
      // 文案走 i18n：每次净化时求值，切换语言后新渲染的正文即用新语言。
      if (!img.getAttribute('title')) {
        img.setAttribute('title', t('post.imgTitleTip'));
      }
      // data: URI 之外的远程图片（导入的旧文档包可能残留 http 图）：不接管，避免误判
      if (!/^data:image\//i.test(img.getAttribute('src') || '')) {
        img.removeAttribute('title');
      }
      // 显示宽度：属性与内联 style 双写（属性给旧内容兜底，style 供当前渲染直接生效）。
      // ★ Beta.322：这里原先只「校验」属性、从不写回 style ★
      //   而 base.css 的 .post-content img 只有 max-width:100%，
      //   于是 <img width="25"> 会被浏览器当成 25 *像素* —— 图直接缩成一条，
      //   这正是用户报的「文档发布后，图片变得很小」。
      //   现在把合法值同步进 style，并把非法值从两处都清掉。
      const w = normalizeSize(img.getAttribute('width'));
      if (w) {
        img.setAttribute('width', String(parseSize(w).n));
        const rest = stripSizeDecls(img.style && img.style.cssText);
        img.setAttribute('style', rest ? `${rest}; width: ${w}` : `width: ${w}`);
      } else {
        img.removeAttribute('width');
        const rest = stripSizeDecls(img.style && img.style.cssText);
        if (rest) img.setAttribute('style', rest);
        else img.removeAttribute('style');
      }
    });
    return box.innerHTML;
  } catch (e) {
    // 解析失败不能把正文弄丢 —— 退回原样（图仍能显示，只是少了 title 提示）
    return src;
  }
}

/**
 * 从一串 CSS 文本里摘掉 width / height 声明，其余原样保留。
 * 用于「只改图片尺寸这两项、不碰颜色/对齐等其它内联样式」。
 */
function stripSizeDecls(cssText) {
  return String(cssText || '')
    .split(';')
    .map(s => s.trim())
    .filter(Boolean)
    .filter(s => {
      const p = s.slice(0, s.indexOf(':')).trim().toLowerCase();
      return s.indexOf(':') > 0 && p !== 'width' && p !== 'height';
    })
    .join('; ');
}
