'use strict';
/**
 * 运行日志系统：写入 userData/logs/，按天轮转，保留 7 天。
 * 以单例形式对外提供：initLogger(app, isDev) 在 app ready 后初始化，
 * 其它模块通过 getLog() 在调用时取用（初始化前为安全空操作，避免启动期崩溃）。
 */
const path = require('path');
const fs = require('fs');
const { localDate, stamp } = require('./timefmt');
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 统一错误详描器（stack + code + cause 链 + 自定义属性），
 * 调试模式下 logger.error/warn 从这里取详尽文本，不再只拼 err.stack（单一来源） */
const errDetail = require('./err-detail');

// 调试模式：开启后 ERROR 级日志在消息后追加完整堆栈（含出错文件与行号），用于定位报错代码
let _debug = false;
function setDebug(on) {
  _debug = !!on;
}

// 实时推送订阅：写入端每写一行都通知所有 sink，供 main.js 转 webContents.send 实现运行过程悬浮窗的"流动"输出
const _sinks = new Set();
function onWrite(cb) {
  _sinks.add(cb);
  return () => _sinks.delete(cb);
}

// 初始化前：先缓冲到内存，initLogger 后再刷盘，避免启动早期（initLogger 之前）的报错
// 被安全空操作静默吞掉——例如 initLogger 之前的 uncaughtException、single-instance 回调里的日志。
// 否则出现"启动即崩却毫无日志"的最糟情况，事后无从排查。
let _isDev = false;
let _buffer = [];
function makeBuffered() {
  const self = {
    _buffered: true,
    write(level, msg) {
      _buffer.push({ level, msg });
      if (_isDev) console.log(`[${level}] ${msg}`);
    },
    info(m) {
      self.write('INFO', m);
    },
    debug(m) {
      self.write('DEBUG', m);
    },
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 初始化前的缓冲日志：调试模式用详描器（含 code/cause/属性），
     * 非调试保持「有 err 就附 stack」的既有启动期行为，不回退诊断能力 */
    error(m, err) {
      let full = m;
      if (_debug && err !== undefined && err !== null) full += '\n' + errDetail.formatError(err);
      else if (err && err.stack) full += '\n' + err.stack;
      self.write('ERROR', full);
    },
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 缓冲期 warn 调试模式下也附详情 */
    warn(m, err) {
      let full = m;
      if (_debug && err !== undefined && err !== null) full += '\n' + errDetail.formatError(err);
      self.write('WARN', full);
    }
  };
  return self;
}
let _log = makeBuffered();

function initLogger(app, isDev) {
  _isDev = !!isDev;
  const _dir = path.join(app.getPath('userData'), 'logs');
  const inst = {
    _stream: null,
    _date: '',
    _dir,
    /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · MCP 运行过程单独存一份 log：
     *   mcpStream 与 mcpDate 独立轮转，写 mcp-<date>.log。所有 [MCP] 前缀的日志在照常写 app-<date>.log
     *   （log:read 与实时浮窗订阅都依赖它）之外，再镜像一份到 mcp-<date>.log，便于单独交付/排查 MCP 运行过程。 */
    _mcpStream: null,
    _mcpDate: '',
    init() {
      this._dir = path.join(app.getPath('userData'), 'logs');
      try {
        fs.mkdirSync(this._dir, { recursive: true });
      } catch (e) {}
      this._rotate();
      // 清理 7 天前的日志（app- 与 mcp- 两类都清）
      try {
        const cutoff = Date.now() - 7 * 86400000;
        for (const f of fs.readdirSync(this._dir)) {
          if (/^(app|mcp)-\d{4}-\d{2}-\d{2}\.log$/.test(f)) {
            const fp = path.join(this._dir, f);
            if (fs.statSync(fp).mtimeMs < cutoff) {
              try {
                fs.unlinkSync(fp);
              } catch (e) {}
            }
          }
        }
      } catch (e) {}
    },
    _rotate() {
      const today = localDate();
      if (this._date === today && this._stream) return;
      if (this._stream) {
        try {
          this._stream.end();
        } catch (e) {}
      }
      this._date = today;
      this._stream = fs.createWriteStream(path.join(this._dir, `app-${today}.log`), { flags: 'a' });
      /* MCP 单独 log 同日轮转；日期变更时旧流一起关闭 */
      if (this._mcpStream && this._mcpDate !== today) {
        try {
          this._mcpStream.end();
        } catch (e) {}
        this._mcpStream = null;
      }
      this._mcpDate = today;
    },
    _ensureMcpStream() {
      if (this._mcpStream) return;
      this._mcpStream = fs.createWriteStream(path.join(this._dir, `mcp-${this._mcpDate}.log`), { flags: 'a' });
    },
    write(level, msg) {
      this._rotate();
      const ts = stamp();
      const line = `[${ts}] [${level}] ${msg}\n`;
      if (this._stream) {
        try {
          this._stream.write(line);
        } catch (e) {}
      }
      /* MCP 运行日志单独镜像一份：[MCP] 前缀由 server.js / confirm-bridge.js 统一打点，
       * 这里按前缀分流，零改所有调用点（no-duplicate-code：判据只有「前缀」一处）。 */
      if (/^\[MCP\]/.test(msg)) {
        try {
          this._ensureMcpStream();
          if (this._mcpStream) this._mcpStream.write(line);
        } catch (e) {}
      }
      // dev 模式同时输出控制台
      if (isDev) console.log(line.trimEnd());
      // 实时推送给订阅者（每次写入都触发，无则跳过）
      if (_sinks.size) {
        for (const s of _sinks) {
          try {
            s({ level, msg, ts });
          } catch (e) {}
        }
      }
    },
    info(msg) {
      this.write('INFO', msg);
    },
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 调试模式下 warn 传入 err 时也附完整详情（预期业务分支的详细上下文靠它） */
    warn(msg, err) {
      let full = msg;
      if (_debug && err !== undefined && err !== null) full += '\n' + errDetail.formatError(err);
      this.write('WARN', full);
    },
    debug(msg) {
      this.write('DEBUG', msg);
    },
    // 第二参数为 Error 对象；调试模式下在消息后追加完整堆栈（含文件与行号），便于定位报错代码
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.508 · 调试模式详尽报错：
     *   ① 传入 err → 用 errDetail 展开（stack + code + cause 链 + 自定义属性 + i18n params）；
     *   ② 未传 err（大量调用点只拼了字符串）→ 用 Error.captureStackTrace 捕获调用点堆栈，
     *     排除 logger 自身帧，直接把「是哪一行打的这条日志」补回来；
     *   ③ 关闭调试保持原样（只写消息，不泄漏堆栈）。 */
    error(msg, err) {
      let full = msg;
      if (_debug) {
        if (err === undefined || err === null) {
          const site = new Error(errDetail.CALL_SITE_NOTE);
          if (Error.captureStackTrace) Error.captureStackTrace(site, this.error);
          full += '\n' + errDetail.formatError(site);
        } else {
          full += '\n' + errDetail.formatError(err);
        }
      }
      this.write('ERROR', full);
    }
  };
  inst.init();
  // 把初始化前的缓冲日志刷入当日文件（initLogger 之前的报错不再丢失）
  if (_buffer.length) {
    for (const e of _buffer) inst.write(e.level, e.msg);
    _buffer = [];
  }
  _log = inst;
  return _log;
}

function getLog() {
  return _log;
}

/**
 * 当前日志目录的绝对路径（如 C:\Users\x\AppData\Roaming\ChillDoc\logs）。
 *
 * ★ 与数据目录**不是**子目录关系：数据目录默认是 userData/data，日志在 userData/logs，
 *   两者同级。说明页原先写「数据目录的 logs\ 下」是错的，且只说相对位置——
 *   用户按图索骥找不到文件，故这里直接给出可复制的完整路径。
 * 未初始化时返回 null，交由调用方决定如何展示（不猜路径，猜错比不显示更糟）。
 */
function logDir() {
  return _log && _log._dir ? _log._dir : null;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · isDebug：供 MCP 错误响应按调试模式同等暴露详细错误码/堆栈 */
function isDebug() {
  return !!_debug;
}

/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.475 · mcpLogDir/mcpLogPath：MCP 单独 log 的目录与当日文件绝对路径，
 * 供 IPC 或说明页直接指路；未初始化返回 null（不猜路径，同 logDir 口径）。 */
function mcpLogDir() {
  return _log && _log._dir ? _log._dir : null;
}
function mcpLogPath() {
  if (!_log || !_log._dir || !_log._mcpDate) return null;
  return path.join(_log._dir, `mcp-${_log._mcpDate}.log`);
}

module.exports = { initLogger, getLog, setDebug, isDebug, onWrite, logDir, mcpLogDir, mcpLogPath };
