'use strict';
/**
 * 局域共享 · 浏览器阅读页资源（Beta.544）。
 *
 * 【为什么单独一个模块】
 *   浏览器阅读页的 HTML / CSS / JS 是给外部设备浏览器用的独立前端，和主程序渲染层无关：
 *   不能 require Vue、不能用 DOMPurify（浏览器里没有打包产物），也不能把整段页面塞进
 *   lan-share.js（那会让只读 API 服务膨胀成一个网页应用）。按职责拆出本模块，
 *   lan-share.js 只负责「要不要发这个页面」和路由分发。
 *
 * 【安全约束】
 *   1. 本页只读：只调 GET /api/*，页面脚本与样式走独立静态路由，不内联（沿用说明页
 *      「不写内联 style/script」口径）。
 *   2. 令牌只在 URL 查询串里由页面脚本读取（分享链接本身携带 token），绝不写进
 *      HTML 模板或静态 JS 源码——否则「没开浏览器读取」时源码也会泄露令牌。
 *   3. 标签文案全部来自 sys 域 i18n（随当前界面语言），代码中不写死任何用户可见中文。
 *   4. 正文渲染走本页自带的**保守白名单净化**：主库保存时已由 sanitize-html 清洗过，
 *      这里在浏览器端再做一层纵深防御（外部浏览器没有主程序的净化链路）。
 */
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash） · Beta.544 · 新建浏览器阅读页资源模块（HTML/CSS/JS 独立，文案走 sys i18n，令牌不写进页面/静态脚本） */
const i18n = require('../i18n');

/** HTML 文本/属性转义（仅用于 i18n 文案插入模板，防字典里的引号破坏标签） */
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 浏览器阅读页样式（独立静态资源，允许内嵌 media query；不含任何令牌/分享主机信息） */
const PAGE_CSS = `
:root {
  color-scheme: light dark;
  --lw-bg: #f5f6f8;
  --lw-card: #ffffff;
  --lw-text: #1c1f24;
  --lw-muted: #5f6672;
  --lw-line: #e3e6ec;
  --lw-accent: #3a6df0;
  --lw-accent-weak: #eaf0ff;
  --lw-hover: #f2f4f8;
  --lw-fw-semibold: 600;
}
@media (prefers-color-scheme: dark) {
  :root {
    --lw-bg: #16181c;
    --lw-card: #1f2228;
    --lw-text: #e8eaee;
    --lw-muted: #9aa2ae;
    --lw-line: #2e323a;
    --lw-accent: #7d9bff;
    --lw-accent-weak: #232b40;
    --lw-hover: #262a32;
  }
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  background: var(--lw-bg);
  color: var(--lw-text);
  font: 15px/1.65 -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", sans-serif;
  -webkit-font-smoothing: antialiased;
}
.lw-top {
  position: sticky; top: 0; z-index: 5;
  display: flex; align-items: center; gap: 16px; flex-wrap: wrap;
  padding: 12px 20px;
  background: var(--lw-card);
  border-bottom: 1px solid var(--lw-line);
}
.lw-brand { display: flex; align-items: center; gap: 8px; font-size: 15px; white-space: nowrap; }
.lw-dot { width: 9px; height: 9px; border-radius: 50%; background: var(--lw-accent); display: inline-block; }
.lw-search { display: flex; gap: 8px; margin-left: auto; flex: 1 1 260px; max-width: 520px; }
.lw-search input {
  flex: 1; min-width: 0; height: 36px; padding: 0 12px;
  border: 1px solid var(--lw-line); border-radius: 8px;
  background: var(--lw-bg); color: var(--lw-text); font: inherit; font-size: 14px;
}
.lw-search input:focus { outline: 2px solid var(--lw-accent); outline-offset: 1px; border-color: transparent; }
.lw-search button,
.lw-btn {
  height: 36px; padding: 0 14px; border-radius: 8px; border: 1px solid var(--lw-line);
  background: var(--lw-card); color: var(--lw-text); font: inherit; font-size: 14px; cursor: pointer;
}
.lw-search button:hover, .lw-btn:hover { background: var(--lw-hover); }
.lw-btn:focus-visible, .lw-search button:focus-visible, .lw-item:focus-visible, .lw-region:focus-visible {
  outline: 2px solid var(--lw-accent); outline-offset: 2px;
}
.lw-btn[disabled] { opacity: .45; cursor: default; }
.lw-btn-primary { background: var(--lw-accent); border-color: var(--lw-accent); color: #fff; }
.lw-layout {
  display: flex; gap: 20px; align-items: flex-start;
  max-width: 1120px; margin: 0 auto; padding: 20px;
}
.lw-side {
  flex: 0 0 220px; position: sticky; top: 72px;
  background: var(--lw-card); border: 1px solid var(--lw-line); border-radius: 12px; padding: 10px;
}
.lw-side h2, .lw-sec-title {
  margin: 4px 8px 8px; font-size: 12px; font-weight: var(--lw-fw-semibold); letter-spacing: .02em; color: var(--lw-muted);
}
.lw-side ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.lw-region {
  width: 100%; display: flex; align-items: center; gap: 8px;
  padding: 8px 10px; border: 0; border-radius: 8px;
  background: transparent; color: var(--lw-text); font: inherit; font-size: 14px; text-align: left; cursor: pointer;
}
.lw-region:hover { background: var(--lw-hover); }
.lw-region[aria-current="true"] { background: var(--lw-accent-weak); color: var(--lw-accent); font-weight: var(--lw-fw-semibold); }
.lw-region .lw-rdot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.lw-main { flex: 1; min-width: 0; }
.lw-card {
  background: var(--lw-card); border: 1px solid var(--lw-line); border-radius: 12px; padding: 18px 20px;
}
.lw-list-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
.lw-list-head h2 { margin: 0; font-size: 17px; }
.lw-count { color: var(--lw-muted); font-size: 13px; white-space: nowrap; }
.lw-items { list-style: none; margin: 0; padding: 0; }
.lw-item {
  width: 100%; display: block; text-align: left; cursor: pointer;
  padding: 12px 10px; border: 0; border-bottom: 1px solid var(--lw-line);
  background: transparent; color: inherit; font: inherit;
}
.lw-item:last-child { border-bottom: 0; }
.lw-item:hover { background: var(--lw-hover); }
.lw-item-title { display: block; font-size: 15px; font-weight: var(--lw-fw-semibold); }
.lw-item-meta { display: block; margin-top: 2px; font-size: 12.5px; color: var(--lw-muted); }
.lw-pager { display: flex; align-items: center; justify-content: center; gap: 12px; margin-top: 14px; }
.lw-pager span { font-size: 13px; color: var(--lw-muted); }
.lw-article h1 { margin: 12px 0 6px; font-size: 22px; line-height: 1.35; }
.lw-article .lw-meta { color: var(--lw-muted); font-size: 13px; margin-bottom: 14px; }
.lw-content { font-size: 15.5px; }
.lw-content h1, .lw-content h2, .lw-content h3 { line-height: 1.4; margin: 1.2em 0 .5em; }
.lw-content p { margin: .7em 0; }
.lw-content img { max-width: 100%; height: auto; border-radius: 6px; }
.lw-content pre { overflow-x: auto; padding: 12px; border-radius: 8px; background: var(--lw-bg); }
.lw-content code { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: .92em; }
.lw-content blockquote { margin: .8em 0; padding: 4px 14px; border-left: 3px solid var(--lw-line); color: var(--lw-muted); }
.lw-content table { border-collapse: collapse; max-width: 100%; display: block; overflow-x: auto; }
.lw-content th, .lw-content td { border: 1px solid var(--lw-line); padding: 6px 10px; }
.lw-content a { color: var(--lw-accent); }
.lw-muted { color: var(--lw-muted); }
.lw-msg { padding: 26px 10px; text-align: center; color: var(--lw-muted); }
.lw-msg b { display: block; color: var(--lw-text); margin-bottom: 6px; font-weight: var(--lw-fw-semibold); }
.lw-msg .lw-btn { margin-top: 12px; }
.lw-back { display: inline-flex; align-items: center; gap: 4px; }
@media (max-width: 760px) {
  .lw-layout { flex-direction: column; padding: 12px; }
  .lw-side { position: static; flex: none; width: 100%; }
  .lw-side ul { flex-direction: row; flex-wrap: wrap; }
  .lw-region { width: auto; }
  .lw-card { padding: 14px; }
}
`;

/** 浏览器阅读页 HTML 外壳（静态标签走 i18n；令牌不在其中） */
function pageHtml() {
  const title = esc(i18n.t('sys.lanWebTitle'));
  return `<!doctype html>
<html lang="${esc(i18n.currentLang())}">
<head>
<meta charset=utf-8>
<title>${title}</title>
<meta name=viewport content="width=device-width,initial-scale=1">
<meta name=robots content="noindex">
<link rel="stylesheet" href="/lan-web.css">
</head>
<body>
<header class="lw-top">
  <div class="lw-brand"><span class="lw-dot" aria-hidden="true"></span><b>${title}</b></div>
  <form id="lw-search" class="lw-search" role="search">
    <input id="lw-q" type="search" autocomplete="off" placeholder="${esc(i18n.t('sys.lanWebSearchPh'))}" aria-label="${esc(i18n.t('sys.lanWebSearchPh'))}">
    <button type="submit">${esc(i18n.t('sys.lanWebSearch'))}</button>
  </form>
</header>
<div class="lw-layout">
  <nav class="lw-side" aria-label="${esc(i18n.t('sys.lanWebRegions'))}">
    <h2>${esc(i18n.t('sys.lanWebRegions'))}</h2>
    <ul id="lw-regions"></ul>
  </nav>
  <main id="lw-main" class="lw-main"><p class="lw-msg">${esc(i18n.t('sys.lanWebLoading'))}</p></main>
</div>
<script src="/lan-web.js" defer></script>
</body>
</html>`;
}

/** 页面脚本的文案表（渲染成 JSON 注入，`<` 转义防止提前闭合 script） */
function texts() {
  return {
    loading: i18n.t('sys.lanWebLoading'),
    back: i18n.t('sys.lanWebBack'),
    empty: i18n.t('sys.lanWebEmpty'),
    needToken: i18n.t('sys.lanWebNeedToken'),
    err: i18n.t('sys.lanWebErr'),
    retry: i18n.t('sys.lanWebRetry'),
    author: i18n.t('sys.lanWebAuthor'),
    updated: i18n.t('sys.lanWebUpdated'),
    count: i18n.t('sys.lanWebCount'),
    page: i18n.t('sys.lanWebPage'),
    prev: i18n.t('sys.lanWebPrev'),
    next: i18n.t('sys.lanWebNext')
  };
}

/** 浏览器阅读页脚本（纯 ES5+Promise/fetch，无构建、无外部依赖） */
function clientJs() {
  const TXT = JSON.stringify(texts()).replace(/</g, '\\u003c');
  return `(function () {
  'use strict';
  var TXT = ${TXT};
  var TOKEN = new URLSearchParams(location.search).get('token') || '';
  var main = document.getElementById('lw-main');
  var regionList = document.getElementById('lw-regions');
  var searchForm = document.getElementById('lw-search');
  var qInput = document.getElementById('lw-q');
  var state = { regions: [], regionId: null, q: '', offset: 0, limit: 20 };
  var PAGE_LIMIT = 20;

  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function api(path) {
    var u = new URL(path, location.origin);
    if (TOKEN) u.searchParams.set('token', TOKEN);
    return fetch(u.toString(), { headers: { Accept: 'application/json' } }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) {
        if (r.status === 401) {
          var e = new Error(TXT.needToken);
          e.needToken = true;
          throw e;
        }
        if (!r.ok || !j || !j.ok) throw new Error((j && j.error) || ('HTTP ' + r.status));
        return j.data;
      });
    });
  }

  function msg(title, detail, retry) {
    main.replaceChildren();
    var box = h('div', 'lw-msg');
    box.appendChild(h('b', null, title));
    if (detail) box.appendChild(h('span', null, detail));
    if (retry) {
      var b = h('button', 'lw-btn', TXT.retry);
      b.type = 'button';
      b.addEventListener('click', retry);
      box.appendChild(document.createElement('br'));
      box.appendChild(b);
    }
    main.appendChild(box);
  }

  function fail(e, retry) {
    msg(e && e.needToken ? TXT.needToken : TXT.err.replace('{msg}', (e && e.message) || ''), '', retry);
  }

  /* 保守白名单净化：主库保存时已由 sanitize-html 清洗，这里是浏览器端第二层兜底。
     仅复制白名单标签/属性，脚本、事件属性、外链样式一律丢弃。 */
  var ALLOW_TAGS = { P: 1, BR: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, UL: 1, OL: 1, LI: 1, BLOCKQUOTE: 1, PRE: 1, CODE: 1, STRONG: 1, EM: 1, B: 1, I: 1, U: 1, S: 1, DEL: 1, TABLE: 1, THEAD: 1, TBODY: 1, TR: 1, TH: 1, TD: 1, HR: 1, IMG: 1, A: 1, SPAN: 1, FIGURE: 1, FIGCAPTION: 1, SUB: 1, SUP: 1, MARK: 1 };
  var DROP_TAGS = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, SVG: 1, MATH: 1, LINK: 1, META: 1, FORM: 1, INPUT: 1, BUTTON: 1, TEXTAREA: 1, SELECT: 1, BASE: 1 };

  function cleanNode(node) {
    var kids = Array.prototype.slice.call(node.childNodes);
    kids.forEach(function (n) {
      if (n.nodeType === 8) { n.remove(); return; }
      if (n.nodeType !== 1) return;
      var tag = n.tagName;
      if (DROP_TAGS[tag]) { n.remove(); return; }
      if (!ALLOW_TAGS[tag]) {
        cleanNode(n);
        while (n.firstChild) node.insertBefore(n.firstChild, n);
        n.remove();
        return;
      }
      Array.prototype.slice.call(n.attributes).forEach(function (a) {
        var name = a.name.toLowerCase();
        if (tag === 'A' && name === 'href') {
          var href = String(a.value || '').trim();
          if (/^(https?:|mailto:|#)/i.test(href)) {
            n.setAttribute('target', '_blank');
            n.setAttribute('rel', 'noopener noreferrer');
          } else n.removeAttribute(a.name);
          return;
        }
        if (tag === 'IMG' && name === 'src') {
          var src = String(a.value || '').trim();
          /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.550 · 共享正文图片短链 chilldoc-img://id 改写为 /api/img/<id>?token=（走白名单路由取图） */
          var sm = /^chilldoc-img:\\/\\/(\\d+)$/i.exec(src);
          if (sm) {
            n.setAttribute('src', '/api/img/' + sm[1] + (TOKEN ? '?token=' + encodeURIComponent(TOKEN) : ''));
            return;
          }
          if (!/^(https?:\\/\\/|data:image\\/)/i.test(src)) n.removeAttribute(a.name);
          return;
        }
        if (tag === 'IMG' && (name === 'alt' || name === 'width' || name === 'height')) return;
        if ((tag === 'TD' || tag === 'TH') && (name === 'colspan' || name === 'rowspan')) return;
        if (tag === 'A' && (name === 'title' || name === 'target' || name === 'rel')) return;
        n.removeAttribute(a.name);
      });
      cleanNode(n);
    });
  }

  function contentInto(host, html) {
    var tpl = document.createElement('template');
    tpl.innerHTML = String(html || '');
    cleanNode(tpl.content);
    host.replaceChildren(tpl.content);
  }

  function setRegions() {
    regionList.replaceChildren();
    state.regions.forEach(function (r) {
      var li = document.createElement('li');
      var b = h('button', 'lw-region');
      b.type = 'button';
      if (r.id === state.regionId) b.setAttribute('aria-current', 'true');
      if (r.color) {
        var dot = h('span', 'lw-rdot');
        dot.style.background = String(r.color);
        b.appendChild(dot);
      }
      b.appendChild(h('span', null, r.name));
      b.addEventListener('click', function () {
        state.regionId = r.id;
        state.offset = 0;
        setRegions();
        loadPosts();
      });
      li.appendChild(b);
      regionList.appendChild(li);
    });
  }

  function loadPosts() {
    msg(TXT.loading, '', null);
    var q = '/api/posts?limit=' + state.limit + '&offset=' + state.offset;
    if (state.regionId != null) q += '&regionId=' + encodeURIComponent(state.regionId);
    if (state.q) q += '&q=' + encodeURIComponent(state.q);
    api(q).then(function (data) {
      var list = (data && data.list) || [];
      var total = data && data.total != null ? data.total : list.length;
      renderPosts(list, total);
    }).catch(function (e) {
      fail(e, loadPosts);
    });
  }

  function renderPosts(list, total) {
    main.replaceChildren();
    var head = h('div', 'lw-list-head');
    var cur = state.regions.filter(function (r) { return r.id === state.regionId; })[0];
    head.appendChild(h('h2', null, cur ? cur.name : ''));
    head.appendChild(h('span', 'lw-count', TXT.count.replace('{n}', total)));
    var card = h('section', 'lw-card');
    card.appendChild(head);
    if (!list.length) {
      card.appendChild(h('p', 'lw-msg', TXT.empty));
      main.appendChild(card);
      return;
    }
    var ul = h('ul', 'lw-items');
    list.forEach(function (p) {
      var li = document.createElement('li');
      var b = h('button', 'lw-item');
      b.type = 'button';
      b.appendChild(h('span', 'lw-item-title', p.title || '#' + p.id));
      var meta = [];
      if (p.cname) meta.push(p.cname);
      if (p.updated_at) meta.push(TXT.updated + ' ' + p.updated_at);
      if (meta.length) b.appendChild(h('span', 'lw-item-meta', meta.join(' · ')));
      b.addEventListener('click', function () { openPost(p.id); });
      li.appendChild(b);
      ul.appendChild(li);
    });
    card.appendChild(ul);
    var pages = Math.max(1, Math.ceil(total / state.limit));
    if (pages > 1) {
      var pager = h('div', 'lw-pager');
      var prev = h('button', 'lw-btn', TXT.prev);
      prev.type = 'button';
      prev.disabled = state.offset <= 0;
      prev.addEventListener('click', function () {
        state.offset = Math.max(0, state.offset - state.limit);
        loadPosts();
      });
      var next = h('button', 'lw-btn', TXT.next);
      next.type = 'button';
      next.disabled = state.offset + state.limit >= total;
      next.addEventListener('click', function () {
        state.offset += state.limit;
        loadPosts();
      });
      var pageNo = Math.floor(state.offset / state.limit) + 1;
      pager.appendChild(prev);
      pager.appendChild(h('span', null, TXT.page.replace('{page}', pageNo).replace('{pages}', pages)));
      pager.appendChild(next);
      card.appendChild(pager);
    }
    main.appendChild(card);
  }

  function openPost(id) {
    msg(TXT.loading, '', null);
    api('/api/post/' + encodeURIComponent(id)).then(function (p) {
      if (!p) { throw new Error('404'); }
      main.replaceChildren();
      var card = h('article', 'lw-card lw-article');
      var back = h('button', 'lw-btn lw-back', TXT.back);
      back.type = 'button';
      back.addEventListener('click', function () { loadPosts(); });
      card.appendChild(back);
      card.appendChild(h('h1', null, p.title || '#' + p.id));
      var meta = [];
      if (p.author_name) meta.push(TXT.author + ' ' + p.author_name);
      if (p.rname) meta.push(p.rname);
      if (p.updated_at) meta.push(TXT.updated + ' ' + p.updated_at);
      if (meta.length) card.appendChild(h('div', 'lw-meta', meta.join(' · ')));
      var body = h('div', 'lw-content');
      contentInto(body, p.content_html);
      card.appendChild(body);
      main.appendChild(card);
      window.scrollTo(0, 0);
    }).catch(function (e) {
      fail(e, function () { openPost(id); });
    });
  }

  searchForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    state.q = qInput.value.trim();
    state.offset = 0;
    loadPosts();
  });

  api('/api/regions').then(function (list) {
    state.regions = Array.isArray(list) ? list : [];
    if (!state.regions.length) {
      msg(TXT.empty, '', null);
      return;
    }
    state.regionId = state.regions[0].id;
    setRegions();
    loadPosts();
  }).catch(function (e) {
    fail(e, function () { location.reload(); });
  });
})();`;
}

module.exports = { PAGE_CSS, pageHtml, clientJs };
