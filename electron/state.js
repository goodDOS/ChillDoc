'use strict';
/**
 * 主进程共享状态单例。
 * 集中管理跨模块共享的可变状态，供 window / ipc / keystore / shots 各模块统一读写，
 * 避免层层传参。
 *
 * ★ 一账户一库带来的状态模型变化 ★
 *   旧模型用 `locked`（加密库已解密/未解密）来区分「能不能用业务通道」。
 *   新模型里「有没有打开某个账户的库」才是那个开关，于是改用四态 `mode`：
 *     boot         进程启动中，还没开索引库
 *     account-gate 已开索引库、尚未选中账户 —— 只能走登录/注册相关通道
 *     app          某账户的业务库已打开 —— 业务通道可用
 *     error        索引库打不开（数据根损坏/被占用），只能走修复通道
 *   `locked` 与 `pendingClearSession` 一并删除：加密库现在由登录密码直接解 DEK，
 *   不再有「库在那儿但锁着，等用户二次输入口令」这个中间态。
 */
module.exports = {
  win: null, // 主窗口 BrowserWindow 实例
  tray: null, // 系统托盘 Tray 实例
  quitting: false, // 真正退出标志（区分「关闭到托盘」与「退出程序」）
  mode: 'boot', // 'boot' | 'account-gate' | 'app' | 'error'
  /* ★ 保留 locked / dbError 作为兼容字段 ★
   *   全仓有 20+ 处在用它们（lan/tray/backup/main）。一次性全改成 mode 判定，
   *   漏掉任何一处都是「状态看起来对了、某个角落还在按旧逻辑走」。
   *   因此两者恒等于 mode 的派生：locked = 没有打开业务库，dbError = 索引库打不开。
   *   新代码一律判 mode；旧代码原地不动也不会错。 */
  locked: true, // 派生：mode !== 'app'
  dbError: null, // 派生：indexError 的别名
  account: null, // 当前账户 { id, name, encrypted }；account-gate 态为 null
  indexError: null, // 索引库打开失败的说明；非 null 时前端显示「数据根不可用」屏
  accountError: null, // 某个账户库打开失败的说明；前端在登录门内展示
  writable: true, // 当前账户库是否可写（探针 + 完整性判定），不可写时全局只读
  /* 程序文件自检结果（启动时由 main.js 写入，形状见 services/integrity.verifyAppFiles）
   * 全程常驻、不属于「读一次就清」的告警 —— 前端设置页可随时查看当前程序是否被改过。 */
  appIntegrity: null
};
