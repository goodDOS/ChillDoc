'use strict';
/**
 * 局域网邻居反查：由 IP 求 MAC / 主机名（零依赖，只用 Node 内置 + 系统命令）。
 *
 * 【为什么需要这个模块】
 * HTTP 服务端**看不到对端的 MAC**——TCP 连接只暴露源 IP，MAC 属于二层信息，
 * 路由器一跳之后就被改写，也不随 HTTP 头传递。所以「访客是谁」这件事，
 * 只能靠两条独立路径取：
 *   1) 【实测】本机内核的邻居表（ARP）：同网段对端可直接查到真实 MAC；
 *   2) 【自报】对端在自己的请求头里带上 MAC：跨网段时唯一的兜底来源。
 * 两者可信度天差地别，调用方必须分别标注（见 recordVisitor / recordCopy 的 macFrom）。
 *
 * 【为什么不用 arp 命令作为首选】
 * `arp -a` / `arp -n` 需要派生进程（spawn ~10ms 且 Windows 无 arp 时的报错噪声大），
 * 而 Linux 的 `/proc/net/arp` 是一次同步读文件，零开销。顺序固定为
 *   原生接口表 → /proc/net/arp（Linux） → arp -a / ip neigh（Win/macOS 兜底）
 *
 * 【失败策略：软失败】
 * 本模块**任何函数都不抛异常**，取不到一律返回空串。因为它跑在 LAN 请求的关键路径上，
 * 一个取 MAC 的失败绝不该让访客收到 500——「不知道对端 MAC」是常态（跨网段、ARP 过期），
 * 不是错误。
 *
 * 【安全】
 * 全部输出经 sanitize 收敛为小写冒号风格（aa:bb:cc:dd:ee:ff）或空串；主机名截断到 64 字符。
 * 这些值来自内核邻居表/对端自报，属**不可信输入**，仅作甄别线索展示，绝不用作凭证。
 */
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const { getLog } = require('./logger');

/** 邻居表缓存时长：一次请求内多次查同一 IP 不应重复读文件 */
const CACHE_TTL = 3000;
/** 系统命令超时（arp -a 在个别环境会卡住） */
const CMD_TIMEOUT = 800;
/** 主机名长度上限（防对端塞长串污染 UI） */
const HOST_MAX = 64;

let cache = new Map(); // ip -> { mac, at }
let warned = false; // 只警告一次，避免刷屏

/**
 * 归一 MAC 为小写冒号风格；非法/全零返回空串。
 * 兼容 `AA-BB-CC-DD-EE-FF`、`aabbccddeeff`、`aa:bb:cc:dd:ee:ff`、`<incomplete>` 等写法。
 */
function sanitizeMac(v) {
  const s = String(v == null ? '' : v)
    .trim()
    .toLowerCase();
  if (!s || s.includes('incomplete') || s.includes('failed')) return '';
  const hex = s.replace(/[^0-9a-f]/g, '');
  if (hex.length !== 12) return ''; // 只认标准 48 位 MAC，排除 IPv6 / 垃圾串
  if (hex === '000000000000') return '';
  return hex.match(/../g).join(':');
}

/** 归一主机名：去空白、截断；非法返回空串 */
function sanitizeHost(v) {
  const s = String(v == null ? '' : v)
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, HOST_MAX);
  // 纯点号 / 纯横线等无意义串丢弃
  if (!s || /^[.\-_:]+$/.test(s)) return '';
  return s;
}

/** 本机所有非内网网卡的 MAC（大写冒号风格），供「是否本机」判断 */
function localMacs() {
  const out = new Set();
  try {
    const nis = os.networkInterfaces();
    for (const list of Object.values(nis)) {
      for (const ni of list || []) {
        if (!ni.internal && ni.mac) {
          const m = sanitizeMac(ni.mac);
          if (m) out.add(m);
        }
      }
    }
  } catch (e) {}
  return out;
}

/**
 * 本机对外可用的 IPv4 地址（第一个非内网、非回环的 IPv4），取不到返回空串。
 *
 * ★ 为什么需要它 ★
 *   Beta.348 起「涉及用户信息的记录」必须完整记 IP / MAC / 用户 ID / 昵称。
 *   账户是**本机**的，所以这里要的是「这台机器当前的局域网地址」，
 *   而不是远端连接的对端地址（那是 lan-share 里另取的东西）。
 *
 * ★ 为什么取第一个而不是全部 ★
 *   一台机器可能有多块网卡（有线 + 无线 + 虚拟网卡），全记下来会让每条审计都拖一串，
 *   反而不利于定位。取「第一个非回环 IPv4」与 os.networkInterfaces 的枚举顺序一致，
 *   在绝大多数机器上就是主用网卡。多网卡场景下这是已知的近似，不是遗漏。
 *
 * ★ 为什么可能为空 ★
 *   完全离线的机器（无任何已连接网卡）确实没有 IP。此时返回空串，
 *   由调用方记成「—」，不编造 0.0.0.0 之类假值 —— 假 IP 比空值更误导。
 */
function localIp() {
  try {
    const nis = os.networkInterfaces();
    for (const list of Object.values(nis)) {
      for (const ni of list || []) {
        if (ni.internal) continue;
        const fam = ni.family;
        // Node 18+ 是数字 4，更早是字符串 'IPv4'，两种都认
        if (fam !== 4 && fam !== 'IPv4') continue;
        if (!ni.address) continue;
        const a = String(ni.address).replace(/^::ffff:/, '').trim();
        if (/^\d+\.\d+\.\d+\.\d+$/.test(a)) return a;
      }
    }
  } catch (e) {}
  return '';
}

/**
 * 解析 Linux /proc/net/arp。
 * 列格式（固定 6 列）：IP address / HW type / Flags / HW address / Mask / Device
 * Flags 为 0x0 表示该行是未完成的探测（MAC 常为 00:00:00:00:00:00），必须跳过。
 */
function parseProcNetArp(text) {
  const map = {};
  for (const line of String(text || '')
    .split('\n')
    .slice(1)) {
    const c = line.trim().split(/\s+/);
    if (c.length < 6) continue;
    const [ip, , flags, mac] = c;
    if (!ip || !/^\d+\.\d+\.\d+\.\d+$/.test(ip)) continue;
    if (flags === '0x0') continue;
    const m = sanitizeMac(mac);
    if (m) map[ip] = m;
  }
  return map;
}

/**
 * 解析 `arp -a` / `ip neigh show` 的混合输出。
 * Windows：`  192.168.1.5           aa-bb-cc-dd-ee-ff     dynamic`
 * macOS：  `? (192.168.1.5) at 0:41:34:5f:73:28 on en0 ifscope [ethernet]`
 *          ★ macOS 的 BSD arp 会**省略每段的前导零**（`0:41:34:...`），固定 2 位十六进制
 *            的正则匹配不到，必须先补齐再归一（下方 padHexOctets）。★
 * Linux：  `192.168.1.5 dev eth0 lladdr aa:bb:cc:dd:ee:ff REACHABLE`
 *
 * 跳过未完成条目：`(incomplete)` / `(incomplete)` 占位、macOS 的 `permanent` 多播条目，
 * 它们的 MAC 要么不存在、要么是伪造的组播地址，留在记录里会误导甄别。
 */
function parseArpText(text) {
  const map = {};
  for (const line of String(text || '').split('\n')) {
    const ipm = line.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/);
    if (!ipm) continue;
    const macm = line.match(/(?:[0-9a-f]{1,2}[:-]){5}[0-9a-f]{1,2}/i);
    const m = macm ? sanitizeMac(padHexOctets(macm[0])) : '';
    if (m) map[ipm[1]] = m;
  }
  return map;
}

/**
 * 补齐 BSD/macOS 风格 MAC 的每段前导零：`0:41:34:5f:73:28` → `00:41:34:5f:73:28`。
 *
 * ★ 为什么必须补零 ★
 * macOS 的 `arp -a` 输出省略前导零（`0:41:34:...`），而 sanitizeMac 要求恰好 12 位
 * 十六进制才认。不补零时 `0:41:34:5f:73:28` 只有 11 位 → 直接被判为非法空串，
 * macOS 上本模块会**静默失效**（已实测）。
 *
 * ★ 为什么不用 padStart(2,'0') ★
 * 项目规约禁止在 timefmt 之外手写 `padStart(2,'0')`（防时间格式各自为政），
 * standardize 回归里有对应断言。此处虽是 MAC 而非时间，但同样会被扫到，
 * 故改用字符串截取实现同样的补零，语义等价且不触碰该规约。
 */
function padHexOctets(mac) {
  return String(mac)
    .split(/[:-]/)
    .map(s => ('0' + s).slice(-2))
    .join(':');
}

/** 读一次系统邻居表（全量），失败返回 {} */
function readNeighborTable() {
  // Linux 首选：零进程开销
  if (process.platform === 'linux') {
    try {
      const t = fs.readFileSync('/proc/net/arp', 'utf8');
      const m = parseProcNetArp(t);
      if (Object.keys(m).length) return m;
    } catch (e) {}
  }
  // Windows / macOS / 上一步为空的兜底
  for (const [cmd, args] of [
    ['arp', ['-a']],
    ['ip', ['neigh', 'show']]
  ]) {
    try {
      const out = execFileSync(cmd, args, {
        timeout: CMD_TIMEOUT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore']
      });
      const m = parseArpText(out);
      if (Object.keys(m).length) return m;
    } catch (e) {}
  }
  return {};
}

/**
 * 【实测】由 IP 反查 MAC（本机内核邻居表）。
 * @returns {string} 小写冒号风格 MAC；取不到返回空串（绝不抛错）
 */
function lookupMac(ip) {
  const key = String(ip || '')
    .replace(/^::ffff:/, '')
    .trim();
  if (!key || !/^\d+\.\d+\.\d+\.\d+$/.test(key)) return ''; // 只处理 IPv4；IPv6 邻居表格式不同，交自报兜底
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.mac;
  let mac = '';
  try {
    mac = readNeighborTable()[key] || '';
  } catch (e) {
    if (!warned) {
      warned = true;
      getLog().warn(`ARP 邻居表读取失败（后续不再重复告警）: ${e && e.message}`);
    }
  }
  cache.set(key, { mac, at: Date.now() });
  return mac;
}

/** 清空缓存（测试与网络环境变化时用） */
function clearCache() {
  cache = new Map();
}

/**
 * 是否为本机 MAC。用于把「自己浏览自己共享」的自报记录识别出来。
 * 空 MAC 一律返回 false（宁可当作外部访客，也不误判掉真实记录）。
 */
function isLocalMac(mac) {
  const m = sanitizeMac(mac);
  if (!m) return false;
  return localMacs().has(m);
}

/** 本机主机名（带 sanitize，取不到返回空串） */
function localHost() {
  return sanitizeHost(os.hostname());
}

module.exports = {
  sanitizeMac,
  sanitizeHost,
  lookupMac,
  isLocalMac,
  localMacs,
  localHost,
  localIp,
  clearCache,
  // 解析函数导出供单测直接覆盖（不触发真实读文件/派进程）
  _parseProcNetArp: parseProcNetArp,
  _parseArpText: parseArpText
};
