'use strict';
/**
 * 截图模式：用于生成运行预览图（--shot）。
 * 依赖共享状态（win）与日志。
 */
const path = require('path');
const fs = require('fs');
const state = require('./state');
const { getLog } = require('./services/logger');

const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ★ Beta.362：本轮落地/扶正的四套新主题，截图名单单一来源。
 * dusk = 蓝调黄昏·莫兰迪（暖金扶正）；forest / latte / aqua = 新增三套独立莫兰迪浅色。
 * 与 src/store/modules/theme.js 的 THEME_KEYS 同源；成对矩阵与玻璃开专项都从这里取名单，
 * 不各抄一份（见 no-duplicate-code 规矩）。 */
/* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 删除 rainblue：截图名单回到 dusk/forest/latte/aqua 四套 */
const NEW_THEME_KEYS = ['dusk', 'forest', 'latte', 'aqua'];

/**
 * 等待渲染层进入"可接收 e2e:goto 的状态"，必要时替它走完登录门。
 *
 * ★ 这是 --shot 分支历史上第二个致命问题（第一个是 main.js 漏传密码）★
 *
 * App.vue 的门禁顺序是：booted → locked → !store.user 显示 UserGate。
 * 主进程的 ensureDemoUser 已经把 session.user_id 写好了，但渲染层的 store.user
 * 仍然只来自 store.modules.auth 的 users:login —— bootApp 明确注明
 * 「密码保护账号不自动登录，需手动输入密码」，这是有意设计，不能动它去开后门。
 *
 * 于是 --shot 的 13 条 e2e:goto 全部打在登录门上：截图不会报错，只会静静地
 * 输出 13 张一模一样的登录页。这是最坏的一类故障 —— 结果"看起来成功"。
 *
 * 正解是在这里（无头驱动器一侧）用真实 UI 路径把登录门走完：点用户行 → 输密码 → 提交。
 * 这与手工跑 --shot 时的操作完全一致，测的还是产品里真实存在的登录流程，
 * 而不是绕过它去改 store。密码取自 main.js 的 DEMO_PASS 同一常量来源。
 */
async function ensureLoggedIn() {
  const wc = state.win && state.win.webContents;
  if (!wc) return false;
  const evaluate = expr => wc.executeJavaScript(expr, true).catch(() => null);

  for (let i = 0; i < 30; i++) {
    await sleep(400);
    const at = await evaluate(
      "!!(document.querySelector('.app-shell') || document.querySelector('.gate-card-wrap') || document.querySelector('.user-gate'))"
    );
    if (!at) continue;
    // 已进主界面
    const inApp = await evaluate("!!document.querySelector('.app-shell')");
    if (inApp) return true;
    // 停在门禁：走真实登录流程
    const filled = await evaluate(`(function () {
      var rows = document.querySelectorAll('.user-row, .login-as, .pc')
      if (rows.length) { rows[0].click() }
      var ps = document.querySelectorAll('input[type=password]')
      var el = ps[ps.length - 1]
      if (!el) return false
      el.focus()
      el.value = ${JSON.stringify(process.env.SHOT_PASSWORD || 'demo123456')}
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
      var btns = document.querySelectorAll('button')
      for (var i = 0; i < btns.length; i++) {
        if (/进入|登录|确定/.test(btns[i].innerText || '')) { btns[i].click(); return true }
      }
      return false
    })()`);
    if (filled) {
      await sleep(1200);
      getLog().info('[shot] 已通过登录门进入主界面');
      return true;
    }
  }
  getLog().warn('[shot] 未能在预期时间内进入主界面，截图可能落在门禁页');
  return false;
}

/** 切毛玻璃：只改 <html data-glass>，与用户点开关落到同一个属性上。
 *  （不调 setGlassMode：截图不该写用户的设备级偏好，避免“截个图把设置改了”。） */
async function applyGlass(on) {
  const wc = state.win && state.win.webContents;
  if (!wc) return;
  await wc.executeJavaScript(`document.documentElement.dataset.glass='${on ? 'on' : 'off'}'`, true).catch(() => {});
}

/**
 * ★ Beta.362：四套新主题「毛玻璃开 / 关」成对截图。
 *
 * 用户点名要「新主题截图，毛玻璃开/关皆有」。默认 13 张组此前只截 dark/wire 两套主题首页，
 * 新主题一张没有；而且默认组从不显式关玻璃（皮肤浮层段 skin-02 开过就没还原），
 * 所谓「关」态并不可控。本函数不依赖任何前序状态：每套主题都自己先 applyGlass(false)
 * 拍一张关、再 applyGlass(true) 拍一张开，拍完全组还原到关，把两态都做成显式、可靠。
 *
 * 只改 <html data-glass>（与用户点开关落到同一属性），不写设备级偏好，
 * 避免「截个图把用户设置改了」。产物名 theme-<key>-glass-off / -on，落 SHOT_DIR。
 * 遵循 shots.js 总纲：capturePage 不合成 backdrop-filter，本组只验配色与构图，不据此判断虚化。
 */
async function shootThemeGlassPairs(dir) {
  for (const theme of NEW_THEME_KEYS) {
    state.win.webContents.send('e2e:goto', 'theme:' + theme);
    state.win.webContents.send('e2e:goto', 'home');
    await sleep(1400);

    // 毛玻璃关：先落状态、再出图
    await applyGlass(false);
    await sleep(400);
    const offImg = await state.win.webContents.capturePage();
    const offName = `theme-${theme}-glass-off`;
    fs.writeFileSync(path.join(dir, `${offName}.png`), offImg.toPNG());
    getLog().info(`[shot] ${offName}`);

    // 毛玻璃开：同一切主题、同一首页，只翻玻璃开关，便于逐像素对照
    await applyGlass(true);
    await sleep(400);
    const onImg = await state.win.webContents.capturePage();
    const onName = `theme-${theme}-glass-on`;
    fs.writeFileSync(path.join(dir, `${onName}.png`), onImg.toPNG());
    getLog().info(`[shot] ${onName}`);
  }
  // 拍完还原到关，不带 on 态进入后续流程（也不污染下一次截图）
  await applyGlass(false);
}

async function runShots() {
  // ★ 先过登录门：否则下面每一条 e2e:goto 都只在登录门上打转，产出一堆相同截图
  await ensureLoggedIn();
  // 截图统一输出到「仓库外」的产物空间，避免污染源码树。
  // 默认：ArchiveStudio 上一级目录下的 screenshots/；可用 SHOT_DIR 覆盖。
  const repoRoot = path.resolve(__dirname, '..'); // ArchiveStudio
  const outDefault = path.resolve(repoRoot, '..', 'screenshots'); // 仓库外的同级 screenshots 目录
  const dir = process.env.SHOT_DIR || outDefault;
  fs.mkdirSync(dir, { recursive: true });
  /* ★ Beta.342：SHOT_GLASS=1 时只拍毛玻璃专项组 ★
   * 用途：验证「材质整块重写 + 流光背景」的**布局与配色**（颜色、渐变、构图截图能正确反映）。
   * 注意：capturePage 不渲染 backdrop-filter，本组截图**不能**用来判断虚化是否生效，
   * 只能看材质开关带来的底色/边框差异（详见下方皮肤浮层段的总纲）。
   * 默认不设该变量，原 13 张截图的顺序与文件名一字不动，不影响既有交付流程。 */
  const glass = process.env.SHOT_GLASS === '1';
  /* 毛玻璃组固定从浅色主题起拍（否则上一次截图切到的主题会带到这一轮），
   * 记下拍之前的主题，结束时原样还回去。 */
  let origTheme = '';
  if (glass) {
    /* 诊断：这一行打印的是「boot 时读到的毛玻璃状态」——
     * 上一轮如果在设置页点开过开关，这里必须是 on，否则就是「保存没落盘」。 */
    const bootGlass = await state.win.webContents
      .executeJavaScript("document.documentElement.dataset.glass || ''", true)
      .catch(() => '');
    console.log('===GLASS_AT_BOOT=== ' + bootGlass);
    origTheme = await state.win.webContents
      .executeJavaScript('document.documentElement.dataset.theme || ""', true)
      .catch(() => '');
    state.win.webContents.send('e2e:goto', 'theme:light');
    await sleep(900);
    await applyGlass(true);
  }
  const list = glass
    ? [
        ['home', 'glass-01-home-light'],
        ['settings', 'glass-02-settings'],
        ['about', 'glass-about-light'],
        ['region:1', 'glass-region-light'],
        ['post:1', 'glass-post-light']
      ]
    : [
        ['home', '01-首页-商务明亮'],
        ['region:1', '02-分区-字段统计'],
        ['post:1', '03-文档查看'],
        ['post:new:1', '04-文档编辑器'],
        ['taxonomy', '05-聚合管理'],
        ['search:合同', '06-搜索高亮'],
        ['settings', '07-设置'],
        ['about', '08-关于']
      ];
  await sleep(2200);
  for (const [cmd, name] of list) {
    /* ★ Beta.348 第十六节：全局搜索迁到独立 BrowserWindow ★
     *   主窗口已不渲染搜索页，search: 项不能再「给主窗发 e2e:goto 然后截主窗」，
     *   那样只会拍到主窗当前那一页。改为打开独立搜索窗口，等它取完
     *   search:data、回填参数并自动检索后，截 getSearchWindow() 的内容。 */
    const isSearch = cmd.startsWith('search:');
    let shotWin = state.win;
    if (isSearch) {
      const wm = require('./window');
      wm.showSearchWindow({ q: cmd.slice(7) });
      await sleep(1800); // 独立窗口首帧 + search:data 回填 + SearchPage 自动检索
      shotWin = wm.getSearchWindow() || state.win;
    } else {
      state.win.webContents.send('e2e:goto', cmd);
      await sleep(1300);
    }
    /* 设置页：把开关 UI 也点亮（否则截图里开关是灰的，与实际材质不一致）。
     * 这里故意走真实点击，而不是只改 dataset —— 顺便验证「设置能保存」：
     * 点击会触发 settings:setGlassMode → 索引库 meta 落盘。 */
    if (glass && cmd === 'settings') {
      await state.win.webContents
        .executeJavaScript(
          `(function(){var el=document.querySelector('.glass-row input[type=checkbox]'); if(el && !el.checked){el.click(); return true} return false})()`,
          true
        )
        .catch(() => {});
      await sleep(900);
    }
    const img = await shotWin.webContents.capturePage();
    fs.writeFileSync(path.join(dir, `${name}.png`), img.toPNG());
    getLog().info(`[shot] ${name}`);
  }
  if (glass) {
    /* 文章页滚到底：一张图同时验证「吸顶标题栏在内容滚过时的构图/配色」与
     * 「右下角回顶按钮」——回顶按钮只有 scrollTop>320 才出现，静态首屏截不到。
     * 注意：这里拍的是构图与颜色，capturePage 不渲染 backdrop-filter，
     * 不能据此判断虚化（见上方皮肤浮层段的总纲）。
     * 演示文档正文可能不足一屏，.main 无处可滚：此时在滚动容器末尾垫一块空白，
     * 只为让「内容从栏下滚过」这个真实场景出现（只改截图进程内的 DOM）。 */
    state.win.webContents.send('e2e:goto', 'post:1');
    await sleep(1400);
    const rolled = await state.win.webContents
      .executeJavaScript(
        `(function(){
          var m = document.querySelector('.main');
          if (!m) return -1;
          if (m.scrollHeight - m.clientHeight < 900) {
            var pad = document.createElement('div');
            pad.style.height = '1400px';
            pad.setAttribute('data-shot-pad', '1');
            m.appendChild(pad);
          }
          m.scrollTop = 420;
          return m.scrollTop;
        })()`,
        true
      )
      .catch(() => -1);
    getLog().info('[shot] 文章页滚动位置 = ' + rolled);
    await sleep(900);
    const scrolledImg = await state.win.webContents.capturePage();
    fs.writeFileSync(path.join(dir, 'glass-11-post-scrolled.png'), scrolledImg.toPNG());
    getLog().info('[shot] glass-11-post-scrolled');

    /* 第二机位：滚回 160px，让字段表的文字/橙色标签正好从栏下滚过 ——
     * 白卡上叠浅色填充看不出颜色差，必须有带色内容穿过才拍得出构图差异。
     * （旧注释写「40% 填充」是早期配方，现行填充 22%；这里只验配色与构图，
     *   capturePage 不渲染 backdrop-filter，不据此判断虚化。） */
    await state.win.webContents
      .executeJavaScript(
        "(function(){var m=document.querySelector('.main'); if(!m) return -1; m.scrollTop=160; return m.scrollTop})()",
        true
      )
      .catch(() => {});
    await sleep(800);
    const stickyImg = await state.win.webContents.capturePage();
    fs.writeFileSync(path.join(dir, 'glass-12-post-sticky.png'), stickyImg.toPNG());
    getLog().info('[shot] glass-12-post-sticky');

    /* 只在毛玻璃组跑：各主题各截一张首页，验证「彩色流光在不同主题下不泛脏」。
     * ★ Beta.362：补齐 dusk，8 套 + list 里的 light = 与 9 套阵容同源；
     *   glass-15 是未占用的新编号，不撞既有 glass-01..14。 */
    for (const [theme, name] of [
      ['dark', 'glass-03-home-dark'],
      ['wire', 'glass-04-home-wire'],
      ['forest', 'glass-05-home-forest'],
      ['cs16', 'glass-07-home-cs16'],
      ['halflife', 'glass-08-home-halflife'],
      ['latte', 'glass-09-home-latte'],
      ['aqua', 'glass-10-home-aqua'],
      ['dusk', 'glass-15-home-dusk']
    ]) {
      state.win.webContents.send('e2e:goto', 'theme:' + theme);
      state.win.webContents.send('e2e:goto', 'home');
      await sleep(1400);
      const img = await state.win.webContents.capturePage();
      fs.writeFileSync(path.join(dir, `${name}.png`), img.toPNG());
      getLog().info(`[shot] ${name}`);
    }
    /* 分区页字段统计小卡（.fstat）在深色 / 线框下的层次：
     * 浅色已由 glass-region-light 覆盖，这里补两个极端底色。 */
    for (const [theme, name] of [
      ['dark', 'glass-13-region-dark'],
      ['wire', 'glass-14-region-wire']
    ]) {
      state.win.webContents.send('e2e:goto', 'theme:' + theme);
      state.win.webContents.send('e2e:goto', 'region:1');
      await sleep(1400);
      const img = await state.win.webContents.capturePage();
      fs.writeFileSync(path.join(dir, `${name}.png`), img.toPNG());
      getLog().info(`[shot] ${name}`);
    }
    /* 托盘卡片：独立窗口，必须把设备级 glassMode 真写成 on 才能拍到毛玻璃开关的
     * 底色/边框差异（托盘读的是 tray:data 里的 glassMode，不是主窗口的 data-glass）。
     * 这里拍的是「开关是否落到托盘态」，不是 blur —— capturePage 不渲染 backdrop-filter。 */
    try {
      require('./db').accounts.setGlassMode('on');
      const wm = require('./window');
      const popup = wm.showTrayPopup();
      await sleep(2000);
      /* 把窗口收到内容真实高度：tray:resize 在截图模式下可能晚于首帧到达，
       * 不校正会截出「上半面板 + 下半空底」，看起来像布局 bug。 */
      try {
        const h = await popup.webContents.executeJavaScript(
          "(function(){var el=document.querySelector('.tray-menu'); return el?Math.ceil(el.getBoundingClientRect().height):0})()",
          true
        );
        if (h) {
          const b = popup.getBounds();
          popup.setBounds({ x: b.x, y: b.y, width: b.width, height: h });
          await sleep(500);
        }
      } catch (e) {
        /* 校正失败就用预估高度截图 */
      }
      const timg = await popup.webContents.capturePage();
      fs.writeFileSync(path.join(dir, 'glass-06-tray.png'), timg.toPNG());
      getLog().info('[shot] glass-06-tray');
      wm.hideTrayPopup();
    } catch (e) {
      getLog().warn('[shot] 托盘截图失败：' + (e && e.message));
    }
    await sleep(400);
    if (origTheme && origTheme !== 'light') {
      state.win.webContents.send('e2e:goto', 'theme:' + origTheme);
      await sleep(700);
    }
    require('electron').app.quit();
    return;
  }
  /* ★ Beta.347：导航栏「皮肤」浮层专项截图（放到最前，拍完切回首页继续原流程）。
   *
   * 【截图管线认知纠正 Beta.348，本段是 shots.js 的总纲】
   *   webContents.capturePage() 出图**不渲染 / 不合成 backdrop-filter**：--shot 截图里
   *   浮层背后「清清楚楚」是管线没有合成模糊，**不是实机没有 blur**。用户实机确认有 blur。
   *   故本文件所有截图只能验证布局、定位、裁切、配色、文字、结构这类与合成无关的东西，
   *   **不得**再拿本文件的截图判断虚化是否生效；判断 blur 只看实机。
   *   此前几轮「皮肤浮层没毛玻璃 / 只是被渐变色挡住」的追查建立在 --shot 像素差分上，
   *   全部作废（详见 src/styles/themes.css 的 --glass-blur-float 总纲）。
   *
   * 本组截图真正能验的是：
   *   ① 定位：浮层是否贴着侧栏左缘、是否被视口右界裁掉；
   *   ② 构图与配色：普通材质 / 毛玻璃开关 / 线框主题下边框与底色的观感差异
   *      （颜色、渐变截图能正确反映；虚化不能）。
   * 拍三张：浅色普通材质 / 浅色毛玻璃 / 线框主题。 */
  {
    const shotSkin = async name => {
      const img = await state.win.webContents.capturePage();
      fs.writeFileSync(path.join(dir, name + '.png'), img.toPNG());
      getLog().info('[shot] ' + name);
    };
    const clickSkin = () =>
      state.win.webContents
        .executeJavaScript(
          "(function(){var b=document.querySelector('.tb-btn-skin'); if(!b) return false; b.click(); return true})()",
          true
        )
        .catch(() => false);
    const closeSkin = () =>
      state.win.webContents
        .executeJavaScript(
          "(function(){var main=document.querySelector('.main'); if(main){main.dispatchEvent(new MouseEvent('mousedown',{bubbles:true})); return true} return false})()",
          true
        )
        .catch(() => false);

    state.win.webContents.send('e2e:goto', 'theme:light');
    state.win.webContents.send('e2e:goto', 'home');
    await sleep(1800);
    /* ★ 截图前必须把鼠标移开：capturePage 是不带光标的整页合成（且不合成
     *   backdrop-filter，见上方总纲 —— 所以本文件截图只验布局/配色，不验虚化），
     *   但真实窗口里光标停在哪里就会触发那处的 :hover，截图会带上这份高亮。
     *   上一步如果点过某个按钮，光标就停在它上面 —— 截图里那块会亮着，
     *   看起来像「多了一层高亮面板」，很容易误判成布局 bug。
     *   用 sendInputEvent 把光标推到窗口右下角，避开所有控件。 */
    /* sendInputEvent 返回 undefined（不是 Promise），不能 .catch() —— 之前写成
     * `…sendInputEvent(…).catch()` 直接抛 TypeError，整轮截图在 skin-01 前中断。 */
    state.win.webContents.sendInputEvent({ type: 'mouseMove', x: 1400, y: 860 });
    await clickSkin();
    await sleep(700);
    await shotSkin('skin-01-popup-light');
    await closeSkin();
    await sleep(400);

    await applyGlass(true);
    await sleep(400);
    await clickSkin();
    await sleep(700);
    await shotSkin('skin-02-popup-glass');
    await closeSkin();

    state.win.webContents.send('e2e:goto', 'theme:wire');
    await sleep(900);
    await clickSkin();
    await sleep(700);
    await shotSkin('skin-03-popup-wire');
    await closeSkin();
    state.win.webContents.send('e2e:goto', 'theme:light');
    await sleep(700);
  }
  /* ★ Beta.347：SHOT_ONLY=1 时只拍导航栏「皮肤」浮层专项（3 张），拍完即退。
   * 用途：改浮层样式时不必重跑整轮 13 张（整轮约 40s，还依赖演示数据）。 */
  if (process.env.SHOT_ONLY === '1') {
    require('electron').app.quit();
    return;
  }
  // 第 11 张：设置-数据加密分区
  state.win.webContents.send('e2e:goto', 'settings:security');
  await sleep(2000);
  const secImg = await state.win.webContents.capturePage();
  fs.writeFileSync(path.join(dir, '11-设置-数据加密.png'), secImg.toPNG());
  getLog().info('[shot] 11-设置-数据加密');
  // 第 12 张：设置-操作日志（审计链）
  state.win.webContents.send('e2e:goto', 'settings:audit');
  await sleep(2000);
  const auditImg = await state.win.webContents.capturePage();
  fs.writeFileSync(path.join(dir, '12-设置-操作日志-审计链.png'), auditImg.toPNG());
  getLog().info('[shot] 12-设置-操作日志-审计链');
  // 第 13 张：设置-运行日志
  state.win.webContents.send('e2e:goto', 'settings:runlog');
  await sleep(2000);
  const runlogImg = await state.win.webContents.capturePage();
  fs.writeFileSync(path.join(dir, '13-设置-运行日志.png'), runlogImg.toPNG());
  getLog().info('[shot] 13-设置-运行日志');
  for (const theme of ['dark', 'wire']) {
    state.win.webContents.send('e2e:goto', 'theme:' + theme);
    state.win.webContents.send('e2e:goto', 'home');
    await sleep(1300);
    const img = await state.win.webContents.capturePage();
    const label = theme === 'dark' ? '09-首页-商务暗黑' : '10-首页-黑白线框';
    fs.writeFileSync(path.join(dir, `${label}.png`), img.toPNG());
    getLog().info(`[shot] ${label}`);
  }
  /* ★ Beta.362：默认组（毛玻璃关）在退出前补四套新主题的开/关成对截图。
   * 一次 --shot 即产出 8 张 theme-<key>-glass-off / -on，两态都显式可控；
   * 既有 13 张 + 09/10 的顺序与文件名一字不动。 */
  await shootThemeGlassPairs(dir);
  await sleep(400);
  require('electron').app.quit();
}

module.exports = { runShots };
