'use strict';
/**
 * 账户旁路文件：落在**账户目录**下的轻量 JSON（当前单一来源）。
 *
 * ★ 为什么这些文件要进账户目录 ★
 *   Beta.335 一账户一库之后，「按用户隔离」有两种做法：
 *     ① 一个文件里塞 map，键是用户 id（旧的 search-history.json / view-history.json）
 *     ② 每个账户目录里各一份自己的文件
 *   旧做法的问题不只是"多一层 map"：
 *     · 它在 **userData 根**，不在数据目录里 —— 于是它既不随数据目录迁移，
 *       也不随全量备份走。换个机器/迁个目录，搜索历史与浏览记录就断了，
 *       而业务数据却好好地跟着走 —— 同一份"用户状态"被拆成两处。
 *     · 它是**整机一张表**，键是 userId。删账户不删文件 → 旧账户的浏览记录
 *       （含文档标题）留在盘上，下一个账户注册时若复用了同一个 id 就会看到。
 *   落进账户目录后，这三件事一起解决：跟着账户走、跟着备份走、随账户一起消失。
 *
 * ★ 为什么不用 core 的 db 表存这些 ★
 *   搜索历史是高频写的小数据（每次搜索都写），浏览历史同理。
 *   塞进业务库意味着每次写都触发一次 sql.js 全库导出 + 落盘 + 重签，
 *   代价与收益完全不成比例（这类数据丢了也不致命）。
 *   而 JSON 文件走 writeJson 的「临时文件 + rename」原子落盘，代价极低。
 *
 * ★ 文件名常量在哪 ★
 *   services/datadir.js 的 FILES.SEARCH_HISTORY / FILES.VIEW_HISTORY ——
 *   数据目录契约的单一来源（备份白名单、迁移白名单都从那里取）。
 */
const path = require('path');
const db = require('../db');
const { readJson, writeJson } = require('./userdata-store');

/**
 * 某个账户目录下的旁路文件绝对路径。
 *
 * @param {string} fileName 文件名（datadir.FILES 里的常量）
 * @returns {string|null} 未打开任何账户库时返回 null
 */
function accountFilePath(fileName) {
  try {
    const dir = db.currentAccountDir();
    if (!dir) return null;
    return path.join(dir, fileName);
  } catch (e) {
    return null;
  }
}

/**
 * 读当前账户的旁路文件。
 *
 * @param {string} fileName 文件名
 * @param {*} fallback 读不到时的默认值
 * @returns {*} 未打开任何账户库时返回 fallback
 */
function readAccountFile(fileName, fallback = null) {
  const f = accountFilePath(fileName);
  if (!f) return fallback;
  return readJson(f, fallback);
}

/**
 * 写当前账户的旁路文件。
 *
 * @param {string} fileName 文件名
 * @param {*} value 要写入的值
 * @returns {boolean} 是否写成功
 */
function writeAccountFile(fileName, value) {
  const f = accountFilePath(fileName);
  if (!f) return false;
  return writeJson(f, value);
}

module.exports = { accountFilePath, readAccountFile, writeAccountFile };
