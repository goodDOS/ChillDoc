/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 新建契约：
 *   MCP 工作浮窗（套运行浮窗样式、暂停/终止）+ MCP 全量权力
 *
 * 【用户要求（原话）】
 *   1. 「显示mcp工作详细过程浮窗（套用运行悬浮窗样式）底部有暂停/终止按钮（指暂停/终止mcp接口）」
 *   2. 「添加mcp全权调试模式，开启后启动mcp全量权力独立账户，注意是全量权力，包括任何删改/创建/点击」
 *
 * 【联网对齐的概念】
 *   - 「暂停一条接口」= 该端点暂时不接受任何请求（HTTP 503），不是「限某类写操作」。
 *     否则用户点了暂停，AI 仍能读全库、能删文档，界面上却显示「已暂停」——名实不符。
 *   - 「全量权力（full power）」= 该身份不受常规能力白名单限制，但**不绕过不可逆操作的确认**。
 *     本实现把它落成：写工具全开 + 界面操作受控 + 删除类仍凭码（用户选择「靠操作码」）。
 *
 * 【本轮修掉的真缺陷（每条对应下方断言）】
 *   1. 暂停只拦 db.savePost：删除/改分类/便签全不受约束 → 改到 HTTP 入口一刀切。
 *   2. 写入闸门只在 savePost：deletePost/purgePost/mergePost/restoreVersion/分类体系/便签提醒全部裸奔
 *      → core.guardWrite 单入口，所有写函数首行调用。
 *   3. 「全量权力」实际只有 2 个技能 → 补齐到 23 个（文档/分类体系/便签提醒/界面操作）。
 *   4. 运行浮窗与 MCP 浮窗各抄一套 .float-log（已分叉） → FloatShell.vue 唯一来源。
 *   5. 「点击」若走任意选择器/eval 等于把渲染进程交给外部进程 → data-mcp-id 显式白名单。
 *
 * 运行：node electron/verify/beta452-mcp-fullpower.test.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const require = createRequire(import.meta.url);
/* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 本轮契约根路径（台账锚点） */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = s =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const aiWrite = require(path.join(ROOT, 'electron/services/ai-write.js'));
const writeChannel = require(path.join(ROOT, 'electron/services/write-channel.js'));
const { TOOLS, TOOL_MAP, READ_ONLY } = require(path.join(ROOT, 'electron/api/tools.js'));
const uiBridge = require(path.join(ROOT, 'electron/services/ui-bridge.js'));

/* ================= 1. 暂停 = 拦整条接口 ================= */
section('1. 「暂停」拦整条 MCP 接口，而不只是拦新建');
{
  const server = stripComments(read('electron/api/server.js'));
  /* 判据：暂停判断必须在 dispatch 之前 —— 否则请求已经进业务层了 */
  const pauseAt = server.indexOf('wc.status().paused');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.551 · dispatch 调用补 era 实参（双时代信封），判据改用前缀定位不写死完整调用 */
  const dispatchAt = server.indexOf('await dispatch(msg');
  ok(pauseAt > 0, '★ server 在请求入口判断暂停态');
  ok(dispatchAt > 0 && pauseAt < dispatchAt, '★ 暂停判断在 dispatch 之前（否则请求已进业务层）');
  ok(/sendJson\(res,\s*503/.test(server), '★ 暂停时回 503（「服务暂时不可用」，客户端会退避而不是当业务结果）');
  ok(/mcpPaused/.test(server), '暂停文案走 i18n（12 语）');

  /* 行为断言：暂停后 pause/resume 不依赖 owner —— 编辑权已交回人也应能掐住接口 */
  const before = writeChannel.status();
  writeChannel.handoff('human', 'test-452');
  ok(writeChannel.pause() === true, '★ owner=human 时仍可暂停接口（旧实现直接返回 false）');
  ok(writeChannel.status().paused === true, '暂停态已置位');

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 行为级断言：
   * 直接调 onRequest 打一条 tools/list，暂停态下必须是 503 且不进业务层。
   * 只断言源码里有 wc.status().paused 的话，改成 `if (false && ...)` 契约仍全绿（活性变异实测）。 */
  {
    const apiServer = require(path.join(ROOT, 'electron/api/server.js'));
    /* 令牌服务依赖 electron app（纯 Node 下取不到 userData 路径），这里替身掉：
     * 本节要验的是「暂停判断的位置」，不是令牌校验本身（那条由 mcp-api 契约覆盖）。 */
    const tokenSvc = require(path.join(ROOT, 'electron/services/api-token.js'));
    const realVerify = tokenSvc.verify;
    tokenSvc.verify = () => true;
    let captured = null;
    /* 最小的 req 替身：readBody 只用到 on('data'|'end'|'error') + setTimeout */
    const handlers = {};
    const fakeReq = {
      url: '/mcp',
      method: 'POST',
      /* hostOk 比对的是实际监听端口；测试里没有真监听（actualPort=0），故用无端口形态 */
      headers: { host: '127.0.0.1', authorization: 'Bearer test' },
      setTimeout() {},
      destroy() {},
      on(ev, cb) {
        handlers[ev] = cb;
        return this;
      }
    };
    const fakeRes = {
      headersSent: false,
      writeHead(code, hdrs) {
        this.headersSent = true;
        captured = { code, hdrs };
      },
      end(body) {
        captured = { ...(captured || {}), code: (captured && captured.code) || 200, body: body ? body.toString() : '' };
      }
    };
    const payload = Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }));
    /* 先让 onRequest 跑到 readBody 挂上监听（它在 await 之前是同步的），再喂 body */
    const p = apiServer.onRequest(fakeReq, fakeRes);
    handlers.data(payload);
    handlers.end();
    await p;
    ok(!!captured && captured.code === 503, `★ 暂停态下 tools/list 被 503 拒绝（实得 ${captured && captured.code}）`);
    ok(!!captured && /-32000/.test(String(captured.body || '')), '拒绝体是 JSON-RPC error 形状（客户端不会解析崩）');
    tokenSvc.verify = realVerify;
  }

  ok(writeChannel.resume() === true && writeChannel.status().paused === false, '恢复后解除');
  writeChannel.handoff(before.owner === 'mcp' ? 'mcp' : 'human', 'test-452-restore');
}

/* ================= 2. 写入闸门覆盖所有写入口 ================= */
section('2. 唯一编辑通道闸门覆盖全部写入口');
{
  const core = read('electron/db/core.js');
  ok(/function guardWrite\(opts\)/.test(core), '★ core 提供 guardWrite 单一入口');
  ok(/guardWrite,/.test(core), 'guardWrite 已从 core 导出');

  /* 每个写函数首行（含注释后第一句实代码）都必须是 guardWrite */
  const targets = [
    ['electron/db/posts.js', ['deletePost', 'purgePost', 'restoreFromTrash', 'restoreVersion', 'mergePost', 'savePost']],
    ['electron/db/taxonomy.js', ['saveRegion', 'deleteRegion', 'saveCategory', 'deleteCategory', 'saveTag', 'deleteTag', 'saveFieldDef', 'deleteFieldDef']],
    ['electron/db/notes.js', ['saveNote', 'deleteNote']],
    ['electron/db/reminders.js', ['saveReminder', 'deleteReminder']]
  ];
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.452 · 判据收紧：
   * 旧写法「函数体前 400 字符内出现 guardWrite」会被「别处也有 guardWrite」蒙混（活性变异实测 374/0 假绿）。
   * 现在要求：从 `function X(...) {` 起，**第一条实实在在的语句**就是 guardWrite(...)（允许前面的注释/空行）。 */
  for (const [file, fns] of targets) {
    const src = stripComments(read(file));
    for (const fn of fns) {
      const at = src.indexOf(`function ${fn}(`);
      ok(at > 0, `${fn} 存在`);
      /* 参数可能含解构（mergePost({ targetId, draft }, ...)），不能取第一个 '{'：
       * 从函数名后的第一个 '(' 起配平括号，闭括号之后的第一个 '{' 才是函数体。 */
      const parenAt = src.indexOf('(', at);
      let depth = 0;
      let closeAt = -1;
      for (let k = parenAt; k < src.length; k++) {
        if (src[k] === '(') depth++;
        else if (src[k] === ')') {
          depth--;
          if (depth === 0) {
            closeAt = k;
            break;
          }
        }
      }
      const body = src.slice(src.indexOf('{', closeAt) + 1);
      const stmts = body
        .split('\n')
        .map(l => l.trim())
        .filter(l => l && !l.startsWith('*') && !l.startsWith('//'));
      /* 允许一句 opts 归一在前（`opts = opts || {}` 是防御入参，不是副作用），
       * 但之后的第一条**有副作用**语句必须是 guardWrite。 */
      const norm = /^opts\s*=\s*opts\s*\|\|\s*\{\s*\};?$/;
      let idx = 0;
      while (idx < stmts.length && norm.test(stmts[idx])) idx++;
      /* 两种合规形态：
       *   ① 首句直接调 guardWrite（多数写函数）；
       *   ② 首句自己解析 writer 令牌、次句调 assertCanWrite（db.savePost 的历史写法），
       *      语义等价 —— 都必须在任何 db 写入之前完成判定。 */
      const viaGuard = /^guardWrite\(/.test(String(stmts[idx]));
      const viaAssert = /writer\s*=/.test(String(stmts[idx])) && /assertCanWrite\(/.test(String(stmts[idx + 1] || ''));
      ok(viaGuard || viaAssert, `${fn} 首句即过闸（实得「${String(stmts[idx]).slice(0, 40)}」）`);
    }
  }
  /* UI 侧与内部链路各自标明身份：UI=human，导入=system */
  ok(/writerToken\('human'\)/.test(read('electron/ipc/posts.js')), 'UI 写入标 human');
  ok(/writerToken\('human'\)/.test(read('electron/ipc/taxonomy.js')), 'UI 分类体系写入标 human');
  ok(/systemWriter\(\)/.test(read('electron/services/archpack.js')), '★ 导入标 system（否则 MCP 模式下导入会被误拒）');
}

/* ================= 3. 全量权力：工具覆盖四类 ================= */
section('3. 全量权力：文档 / 分类体系 / 便签提醒 / 界面操作');
{
  const groups = {
    文档: ['save_post', 'update_post', 'delete_post', 'purge_post', 'restore_post', 'restore_version', 'merge_post'],
    分类体系: ['save_region', 'delete_region', 'save_category', 'delete_category', 'save_tag', 'delete_tag', 'save_field', 'delete_field'],
    便签提醒: ['save_note', 'delete_note', 'save_reminder', 'delete_reminder'],
    界面操作: ['ui_navigate', 'ui_open_post', 'ui_controls', 'ui_click'],
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.538 · 产物类 export_site 随旧网站导出工具移除，不再要求登记 */
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 四张列表补全（删改前先能看见 ID） */
    列表补全: ['list_trash', 'list_versions', 'list_notes', 'list_reminders']
  };
  for (const [g, names] of Object.entries(groups)) {
    for (const n of names) ok(TOOL_MAP.has(n), `${g}：${n} 已登记`);
  }
  ok(!TOOL_MAP.has('export_site'), '旧网站导出工具 export_site 已移除（静态站源不提供 MCP 导出，专业事给专业软件干）');
  /* 每个工具都有可读描述与 object schema（AI 靠它决定调不调） */
  for (const t of TOOLS) {
    ok(!!t.description && t.description.length > 10, `${t.name} 有可读 description`);
    ok(!!t.inputSchema && t.inputSchema.type === 'object', `${t.name} schema 是 object`);
    ok(!('run' in t) || typeof t.run === 'function', `${t.name} 的 run 是函数`);
  }
  /* 写工具全部在 ALLOWED；只读工具不在（两档不能混） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 只读分类改用工具层单一来源 READ_ONLY（测试不再手抄） */
  for (const t of TOOLS) {
    /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 归属校验用单一来源 READ_ONLY */
    if (READ_ONLY.has(t.name)) ok(!aiWrite.ALLOWED.includes(t.name), `只读工具 ${t.name} 不在写白名单`);
    else ok(aiWrite.ALLOWED.includes(t.name), `写工具 ${t.name} 在 ALLOWED`);
  }
}

/* ================= 4. 删除类：开放但码是唯一闸门（调试也不免码） ================= */
section('4. 删除类开放，凭码；全权调试不免码');
{
  for (const n of aiWrite.ALLOWED) {
    if (/^delete_|^purge_/.test(n)) ok(aiWrite.NEEDS_CODE.has(n), `${n} 是删除类，登记在 NEEDS_CODE`);
  }
  ok(aiWrite.NEEDS_CODE.has('purge_post'), 'purge_post 在 NEEDS_CODE');
  const src = stripComments(read('electron/services/ai-write.js'));
  ok(/!NEEDS_CODE\.has\(name\)/.test(src), '★ 全权调试旁路排除 NEEDS_CODE');
}

/* ================= 5. 界面操作：标注即授权，不执行任意 JS ================= */
section('5. 界面操作受控（不执行任意 JS / 不接任意选择器）');
{
  ok(Object.keys(uiBridge.PAGES).length >= 5, '页面白名单存在');
  ok(!/eval\(|new Function\(/.test(read('electron/services/ui-bridge.js')), '★ 主进程侧不用 eval/new Function');
  const uiAct = read('src/composables/useUiAct.js');
  ok(!/eval\(|new Function\(/.test(uiAct), '★ 渲染层侧不用 eval/new Function');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.453 · 从「3 个硬编码名字」改为「模板标注即授权」，
   * 第二份 JS 名单本身就是不同步的来源；可点面由 data-mcp-id 单处声明。 */
  ok(!/CLICKABLE/.test(uiAct), '★ 不再保留第二份硬编码名字白名单（data-mcp-id 是唯一声明处）');
  /* click 只按名字查 data-mcp-id，不接受选择器 */
  ok(/data-mcp-id=/.test(uiAct), '按 data-mcp-id 查找元素');
  ok(/closest\('button'\)/.test(uiAct), '★ 只点 button 元素（点 div 会变成任意事件触发面）');
  /* 回执：主进程等结果，超时要失败而不是假装成功 */
  ok(/TIMEOUT/.test(read('electron/services/ui-bridge.js')), '★ 界面动作有超时（不回执即失败）');
  ok(/uiActResult/.test(read('electron/preload.js')), 'preload 暴露回执通道');
  ok(/ui:actResult/.test(read('electron/window.js')), '主进程接收回执');
  /* 模板里确实标了可点按钮，否则普通模式的可点面是空的 */
  ok(/data-mcp-id="new-post"/.test(read('src/pages/Home.vue')), '新建按钮已标 data-mcp-id');
  ok(/data-mcp-id/.test(read('src/components/McpWorkFloat.vue')), '浮窗暂停按钮已标 data-mcp-id');
}

/* ================= 6. 浮窗：套运行浮窗样式（唯一来源） ================= */
section('6. 两个浮窗共用 FloatShell（套用是真套用，不是各抄一套）');
{
  ok(existsSync(path.join(ROOT, 'src/components/FloatShell.vue')), 'FloatShell.vue 存在');
  const shell = read('src/components/FloatShell.vue');
  ok(/\.float-log\s*\{/.test(shell), '外壳定义 .float-log');
  ok(/--glass-blur-float/.test(shell), '外壳带毛玻璃变量（与运行浮窗同一配方）');
  ok(/ax-pulse-ring/.test(shell), '外壳带活点呼吸动画');
  /* 两个浮窗都引用外壳，且都不再自己定义 .float-log */
  for (const f of ['src/components/FloatLog.vue', 'src/components/McpWorkFloat.vue']) {
    const s = read(f);
    ok(/FloatShell/.test(s), `${f} 使用 FloatShell`);
    ok(!/\.float-log\s*\{/.test(s), `${f} 不再自定义 .float-log（皮肤唯一来源）`);
  }
  /* 底部按钮：暂停/终止都在 MCP 浮窗的 foot 槽里 */
  const mcp = read('src/components/McpWorkFloat.vue');
  ok(/#foot/.test(mcp), 'MCP 浮窗用 foot 槽放控制按钮');
  ok(/togglePause/.test(mcp) && /terminate/.test(mcp), '暂停与终止都在');
}

/* ================= 7. 文案齐备（12 语） ================= */
section('7. 新工具与暂停文案齐备（12 语）');
{
  const langs = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'it', 'ru', 'ar', 'is'];
  const needSys = ['mcpPaused', 'mcpDescUpdatePost', 'mcpDescDeletePost', 'mcpDescPurgePost', 'mcpDescSaveRegion', 'mcpDescSaveNote', 'mcpDescSaveReminder', 'mcpDescUiNavigate', 'mcpDescUiClick', 'mcpConfirmTitleMismatch'];
  const needTools = ['mcpNoService', 'mcpPausedTag', 'mcpPausedLog', 'mcpResumedLog'];
  for (const l of langs) {
    const sys = read(`electron/i18n/parts/sys.${l}.js`);
    for (const k of needSys) ok(new RegExp(`\\b${k}:`).test(sys), `${l} 有 ${k}`);
    const tools = read(`src/i18n/parts/tools.${l}.js`);
    for (const k of needTools) ok(new RegExp(`\\b${k}:`).test(tools), `${l} 有 ${k}`);
  }
}

done('MCP 浮窗与全量权力');
