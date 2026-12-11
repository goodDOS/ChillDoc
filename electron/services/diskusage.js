'use strict';
/**
 * 磁盘与数据库体积统计（「数据存储」页顶部统计块的数据来源）。
 *
 * 【为什么单独一个 service 而不是写进 ipc/storage.js】
 *   storage.js 是「动作」域（换目录、备份、还原、打开 DB），本文件是「测量」域。
 *   动作与测量混在一个文件里，以后任何一处要读体积都得把整个 IPC 注册链路带进来
 *   （它 require 了 db / keystore / dialog，连 UI 上下文都拉起来了），既重又不可测。
 *   纯函数化之后，verify 里可以直接 require 它跑真实目录。
 *
 * 【两个口径必须分开，不能混成一个"占比"】
 *   · volume —— 数据目录所在**磁盘分区**的总量/可用量（statfs）
 *   · dbFiles —— 数据目录里**所有 .db 文件**的字节（主库 + 共享副本 + 备份库）
 *   用户要的"占比"其实是两级：数据库在磁盘里占多少、数据库在数据目录里占多少。
 *   合成一个数会失真两个数量级（磁盘 500 GB、数据库 12 MB，占比 0.002%），
 *   界面上给两级百分比 + 明细，才能同时回答"我占了多少盘"和"哪些文件占了"。
 *
 * 【为什么用 fs.statfs 而不是第三方包】
 *   Node 18.15+ 内置 statfs（Electron 30 带的是 Node 20），跨平台（Win 走
 *   uv_fs_statfs，取的是卷的可用簇数）。为一次只读查询引入 native 依赖不值当。
 *
 * 【bavail 而不是 bfree】
 *   两者差在"留给 root 的保留块"。Windows 上二者相同，Linux 上 bavail 更贴近
 *   用户实际能写入的量。界面说的是"还能存多少"，用 bavail 才是诚实的那个数。
 */
const fs = require('fs');
const path = require('path');
const { dirSize, formatBytes } = require('./fs-utils');

/** 遍历时跳过的临时探针（与 fs-utils 同源口径，见 datadir.PROBE_NAMES） */
const SKIP_NAMES = new Set(['.write_test', '.write_probe']);

/**
 * 查询某个路径所在分区的容量。
 * 目录不存在 / 平台不支持时返回 ok:false 与全 0，绝不抛错 ——
 * 统计块坏掉不该让整个「数据存储」页打不开。
 * @param {string} dir 绝对路径
 * @returns {{ok:boolean, totalBytes:number, freeBytes:number, usedBytes:number, error?:string}}
 */
function volumeOf(dir) {
  try {
    const st = fs.statfsSync(dir);
    const total = st.blocks * st.bsize;
    // bavail = 非特权用户可用块；个别平台给 -1，回落到 bfree
    const avail = st.bavail >= 0 ? st.bavail : st.bfree;
    const free = Math.max(0, avail * st.bsize);
    return { ok: true, totalBytes: total, freeBytes: free, usedBytes: Math.max(0, total - free) };
  } catch (e) {
    return { ok: false, totalBytes: 0, freeBytes: 0, usedBytes: 0, error: String((e && e.message) || e) };
  }
}

/**
 * 递归收集数据目录下所有 .db 文件（含 backup/ 子目录）。
 *
 * 【为什么按扩展名扫而不是只 stat 那几个已知文件名】
 *   备份库的文件名带时间戳（archive-20261028-1530.db）、共享副本是 share.db、
 *   将来还可能有其它。硬编码清单漏一个，用户就会看到"所有数据库 12 MB"里
 *   少算一部分，而那条横条恰恰是用来解释"盘为什么少了"的。
 *   扫描范围限定在数据目录内（不越界到用户其它目录），代价是一次浅层递归。
 *
 * @param {string} dir 数据目录
 * @returns {Array<{rel:string, name:string, bytes:number}>} 按体积降序
 */
function dbFilesOf(dir) {
  const out = [];
  const stack = [['', dir]];
  while (stack.length) {
    const [rel, cur] = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (SKIP_NAMES.has(e.name)) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      const fp = path.join(cur, e.name);
      if (e.isDirectory()) {
        stack.push([r, fp]);
        continue;
      }
      if (!e.isFile()) continue;
      if (!e.name.toLowerCase().endsWith('.db')) continue;
      try {
        out.push({ rel: r, name: e.name, bytes: fs.statSync(fp).size });
      } catch {
        /* 单文件不可读时跳过，不影响整体 */
      }
    }
  }
  out.sort((a, b) => b.bytes - a.bytes);
  return out;
}

/**
 * 组装统计块所需的全部数字（含文本与占比）。
 * @param {string} dataDir 数据目录绝对路径
 * @returns {object} 见返回值字段
 */
function storageStats(dataDir) {
  const dir = String(dataDir || '');
  const vol = volumeOf(dir);
  const dbs = dirFilesSafe(dir);

  const dbBytes = dbs.reduce((s, f) => s + f.bytes, 0);
  const dirBytes = dirSizeSafe(dir);
  const otherBytes = Math.max(0, dirBytes - dbBytes);

  /* 占比：分母为 0 时给 0 而不是 NaN —— 前端要拿它做宽度，NaN 会让整条变空 */
  const ratio = (a, b) => (b > 0 ? Math.min(1, Math.max(0, a / b)) : 0);

  return {
    dataDir: dir,
    // 分区根（Windows 是 "D:\"、POSIX 是 "/"）：界面用它标"本盘"
    drive: dir ? path.parse(dir).root : '',
    volumeOk: vol.ok,
    totalBytes: vol.totalBytes,
    freeBytes: vol.freeBytes,
    usedBytes: vol.usedBytes,
    totalText: formatBytes(vol.totalBytes),
    freeText: formatBytes(vol.freeBytes),
    usedText: formatBytes(vol.usedBytes),
    // 所有数据库合计
    dbBytes,
    dbText: formatBytes(dbBytes),
    dbFiles: dbs.map(f => ({ ...f, bytesText: formatBytes(f.bytes) })),
    dbCount: dbs.length,
    // 数据目录合计（数据库 + 其它文件）
    dirBytes,
    dirText: formatBytes(dirBytes),
    otherBytes,
    otherText: formatBytes(otherBytes),
    // 两级占比（0..1）
    dbOfVolume: ratio(dbBytes, vol.totalBytes),
    usedOfVolume: ratio(vol.usedBytes, vol.totalBytes),
    dbOfDir: ratio(dbBytes, dirBytes)
  };
}

/** 包装：目录不可读时给空数组，不让统计块整体失败 */
function dirFilesSafe(dir) {
  try {
    return dbFilesOf(dir);
  } catch {
    return [];
  }
}

/** 包装：同上 */
function dirSizeSafe(dir) {
  try {
    return dirSize(dir);
  } catch {
    return 0;
  }
}

module.exports = { volumeOf, dbFilesOf, storageStats };
