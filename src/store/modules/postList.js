import { store } from './state';
import { A } from '../../api';

/**
 * 浏览记录 + 收藏夹（Beta.386）—— 两者的唯一数据入口。
 *
 * 【为什么合成一个模块，而不是 history.js / favorites.js 两份】
 *   两者的数据形状完全一致（{ id, title, at }）、持久化通道一致（账户 settings）、
 *   去重与非文档过滤规则一致，差别只有「上限」和「谁往里写」。
 *   拆成两个文件就等于把 normalize / schedule / flush 各写一遍 ——
 *   将来修一个「id 被写成字符串」的 bug 得改两处，必然漏一处。
 *
 * 【为什么不用 localStorage】
 *   file:// 协议下被浏览器沙盒禁用，持久化静默失败、重启即丢
 *   （searchHistory 在 Beta.335 踩过同一个坑）。这里与它同口径：
 *   落当前账户的 settings 表，换账户物理上看不到别人的记录。
 *
 * 【为什么不做成「删除即验密」】
 *   收藏夹的「移除」删的是**引用**，不是文档本身；文档仍在库里、仍可从列表打开。
 *   按「删除任何内容都要验证密码」的口径，验密针对的是内容实体（文档/分区/草稿）。
 *   给「取消收藏」也弹密码框，会让批量整理变成一连串密码输入，用户只会不用它。
 *
 * 【上限为什么是这两个数】
 *   浏览记录 50：够回溯一周的量级，再长就与「搜索」重复，且数组每次整体重写。
 *   收藏夹 300：单账户的收藏本该是「精选」，超过这个量说明该用分类而不是收藏夹。
 *   两个上限都是**裁剪**而非拒绝：到了上限后最早的一条被挤掉，用户不需感知。
 */

/** 浏览记录条数上限（最新在前，超出裁掉最旧） */
export const HISTORY_LIMIT = 50;

/** 收藏夹条数上限 */
export const FAVORITES_LIMIT = 300;

/** settings 表的 key —— 与 electron/db/settings.js 的 SETTING_KEYS 白名单必须一致 */
export const KEY_HISTORY = 'browseHistory';
export const KEY_FAVORITES = 'favorites';

/**
 * 清洗一份持久化数据。
 *
 * 三件事：① 丢掉 id 不是正整数 / 重复的条目（手改库、旧版本残留都会造出这种）；
 * ② 补齐缺字段（title / at 缺失时回落空串与 0，模板不需要到处判 undefined）；
 * ③ 按上限截断（旧版本上限更大时，读回来的数组可能超长）。
 *
 * ★ 不用 filter + map 两趟：一趟就能同时去重与截断，且能在达到上限时提前退出 ——
 *   持久化数据被写坏成十万条时，第二趟 map 会把整个数组走完才开始截。
 */
function normalize(list, limit) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const id = Number(raw && raw.id);
    if (!Number.isInteger(id) || id <= 0 || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, title: String((raw && raw.title) || ''), at: Number(raw.at) || 0 });
    if (out.length >= limit) break;
  }
  return out;
}

/** 登录 / 切库后从 settings 载入。旧数据一律不兼容（见 delivery-process 第 6 条）。 */
export function loadPostLists() {
  const s = store.settings || {};
  store.browseHistory = normalize(s[KEY_HISTORY], HISTORY_LIMIT);
  store.favorites = normalize(s[KEY_FAVORITES], FAVORITES_LIMIT);
}

/** 登出 / 切库前清空内存态：否则下一个账户会先看到上一个人的记录闪一下。 */
export function clearPostLists() {
  store.browseHistory = [];
  store.favorites = [];
  clearTimeout(timerH);
  clearTimeout(timerF);
  timerH = 0;
  timerF = 0;
}

/* ───────── 持久化 ─────────
 * 浏览记录每打开一篇文档就变一次，直接写会每次翻页一次 IPC + 一次全表重写。
 * 用 400ms 合并：连续点开三篇只写一次，用户感知不到延迟（记录本来就是事后查看）。
 * ★ 合并窗口必须有上限语义：flushPostLists() 供登出/切库时立即落盘，
 *   否则「打开文档后 0.4 秒内登出」会丢掉最后一条。 */
const FLUSH_DELAY = 400;
let timerH = 0;
let timerF = 0;

function timerOf(key) {
  return key === KEY_HISTORY ? timerH : timerF;
}
function setTimer(key, id) {
  if (key === KEY_HISTORY) timerH = id;
  else timerF = id;
}

function flush(key) {
  clearTimeout(timerOf(key));
  setTimer(key, 0);
  if (!store.user) return;
  const list = key === KEY_HISTORY ? store.browseHistory : store.favorites;
  /* ★ 必须转成普通对象再送 IPC：reactive 代理过不了结构化克隆，
   *   直接传会抛「An object could not be cloned」——而且是在 catch 里被静默吞掉，
   *   表现为「当时看着有、重启就没了」。 */
  const plain = list.map(x => ({ id: x.id, title: x.title, at: x.at }));
  // 同步回 settings：同一会话内若再次 loadPostLists（换库再换回），读到的必须是新值
  store.settings[key] = plain;
  try {
    const p = A.setSetting({ k: key, v: plain });
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (e) {
    /* 库关闭中 / 只读：内存态仍可用，不打断用户操作 */
  }
}

function schedule(key) {
  clearTimeout(timerOf(key));
  setTimer(
    key,
    setTimeout(() => flush(key), FLUSH_DELAY)
  );
}

/** 立即落盘（登出、切库前调用）。 */
export function flushPostLists() {
  flush(KEY_HISTORY);
  flush(KEY_FAVORITES);
}

/* ───────── 浏览记录 ───────── */

/**
 * 记一次访问（只该由文档页调用 —— 其余页面不是「文档」，记了也没法回跳）。
 *
 * 去重语义与浏览器一致：已存在的条目移到最前并刷新时间，不叠第二条。
 * 标题允许为空（导航时文档还没加载完），随后由 syncPostTitle 回填。
 */
export function recordVisit(id, title) {
  const pid = Number(id);
  if (!Number.isInteger(pid) || pid <= 0) return;
  const name = String(title == null ? '' : title);
  const list = store.browseHistory;
  const i = list.findIndex(x => x.id === pid);
  if (i >= 0) {
    const hit = list.splice(i, 1)[0];
    hit.at = Date.now();
    if (name) hit.title = name;
    list.unshift(hit);
  } else {
    list.unshift({ id: pid, title: name, at: Date.now() });
    if (list.length > HISTORY_LIMIT) list.length = HISTORY_LIMIT;
  }
  schedule(KEY_HISTORY);
}

/** 移除一条浏览记录（文档已被删除时的清理入口）。 */
export function removeVisit(id) {
  const pid = Number(id);
  const i = store.browseHistory.findIndex(x => x.id === pid);
  if (i < 0) return;
  store.browseHistory.splice(i, 1);
  schedule(KEY_HISTORY);
}

export function clearHistory() {
  if (!store.browseHistory.length) return;
  store.browseHistory.length = 0;
  schedule(KEY_HISTORY);
}

/* ───────── 收藏夹 ───────── */

export function isFavorite(id) {
  const pid = Number(id);
  if (!Number.isInteger(pid) || pid <= 0) return false;
  return store.favorites.some(x => x.id === pid);
}

/**
 * 收藏 / 取消收藏，返回切换后的状态（true=已收藏）。
 * 新增放在最前：刚收藏的那篇是用户此刻最关心的。
 */
export function toggleFavorite(id, title) {
  const pid = Number(id);
  if (!Number.isInteger(pid) || pid <= 0) return false;
  const i = store.favorites.findIndex(x => x.id === pid);
  if (i >= 0) {
    store.favorites.splice(i, 1);
    schedule(KEY_FAVORITES);
    return false;
  }
  store.favorites.unshift({ id: pid, title: String(title == null ? '' : title), at: Date.now() });
  if (store.favorites.length > FAVORITES_LIMIT) store.favorites.length = FAVORITES_LIMIT;
  schedule(KEY_FAVORITES);
  return true;
}

/** 批量移除，返回实际移除条数（浮层据此决定是否提示「已移除 n 项」）。 */
export function removeFavorites(ids) {
  const drop = new Set();
  for (const id of ids || []) {
    const pid = Number(id);
    if (Number.isInteger(pid) && pid > 0) drop.add(pid);
  }
  if (!drop.size) return 0;
  const before = store.favorites.length;
  // 倒序删：正序 splice 会让后续下标整体前移，漏删一半
  for (let i = store.favorites.length - 1; i >= 0; i--) {
    if (drop.has(store.favorites[i].id)) store.favorites.splice(i, 1);
  }
  const removed = before - store.favorites.length;
  if (removed) schedule(KEY_FAVORITES);
  return removed;
}

/* ───────── 两者共用 ───────── */

/**
 * 回填文档标题（文档加载完 / 用户改名后调用）。
 *
 * 浏览记录与收藏夹都存了标题快照 —— 不存的话，列表里只能显示「文档 #12」。
 * 快照会过期，故每次真正打开这篇文档时刷新一次即可，不需要后台轮询。
 * ★ 不调整顺序、不改 at：标题变更是「补信息」，不是一次新的访问。
 */
export function syncPostTitle(id, title) {
  const pid = Number(id);
  const name = String(title == null ? '' : title);
  if (!Number.isInteger(pid) || pid <= 0 || !name) return;
  let dirtyH = false;
  let dirtyF = false;
  const h = store.browseHistory.find(x => x.id === pid);
  if (h && h.title !== name) {
    h.title = name;
    dirtyH = true;
  }
  const f = store.favorites.find(x => x.id === pid);
  if (f && f.title !== name) {
    f.title = name;
    dirtyF = true;
  }
  if (dirtyH) schedule(KEY_HISTORY);
  if (dirtyF) schedule(KEY_FAVORITES);
}
