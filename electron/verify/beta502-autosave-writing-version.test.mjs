/**
 * 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.502 · 自动保存 / 书写设置 / 编辑页版本选择 / 工具栏图标居中
 *
 * 【用户诉求（附工具栏截图）】
 *   1. 「图标没有处于外框的水平线中间」——写作工具栏最左撤销图标相对 hover 外框偏上。
 *   2. 「给文档编辑加入自动保存功能……默认5分钟（识别到有变化就保存）」。
 *   3. 「在设置页添加书写项，在里面添加自动保存间隔时间设置，默认5分钟」。
 *   4. 「编辑页也可选文档版本」。
 *
 * 【概念联网对齐（concept-web-align）】
 *   · AutoSave = dirty 标记解耦「变了/存了」，仅脏时写盘、存后清标记，间隔兜底，静默路径不弹 UI。
 *     来源：CSDN《桌面应用自动保存不丢数据》、RapidDev How to Add Auto-Save。
 *   · Version History = 侧栏列出→点选只读预览→恢复生成新版本（不擦除历史），当前版本禁用恢复。
 *     来源：Jenni.ai / ONLYOFFICE / Oviond 帮助中心。
 *
 * 【守护意图】删掉任一能力、让自动保存退出编辑态/重取覆盖、恢复后残留脏数据、图标居中回退 → 报红。
 * 运行：node electron/verify/beta502-autosave-writing-version.test.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ok, section, done } = createHarness();
const read = p => readFileSync(path.join(ROOT, p), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/<!--[\s\S]*?-->/g, '');
const funcBody = (src, sig) => {
  const m = new RegExp(sig + '\\s*\\{([\\s\\S]*?)^\\}', 'm').exec(src);
  return m ? m[1] : '';
};

// ── 1. 工具栏图标居中（基类一处修好全部 .tb-btn）────────────────────
section('1. 工具栏图标水平垂直居中');
{
  const css = strip(read('src/styles/base.css'));
  const m = /\.tb-btn\s*\{([\s\S]*?)\}/.exec(css);
  const rule = m ? m[1] : '';
  ok(!!rule, '存在 .tb-btn 基类规则');
  ok(/display:\s*inline-flex/.test(rule), '★★ .tb-btn 用 inline-flex（基类一处覆盖所有按钮）');
  ok(/align-items:\s*center/.test(rule), '★★ 垂直居中 align-items:center');
  ok(/justify-content:\s*center/.test(rule), '★★ 水平居中 justify-content:center');
}

// ── 2. 自动保存（静默、仅脏、保持编辑态）────────────────────────────
section('2. 自动保存静默路径');
{
  const pv = read('src/pages/PostView.vue');
  const code = strip(pv);
  ok(/async function autoSave\s*\(/.test(code), '★★ 存在 autoSave() 静默保存函数');
  const body = funcBody(code, 'async function autoSave\\(\\)');
  ok(!!body, '能提取 autoSave 函数体');
  ok(/isTabDirty\(props\.tabId\)/.test(body), '★★ 脏检查：仅当前 Tab 脏才保存');
  ok(/snapshot\.value\s*===\s*editSnapshot\.value/.test(body), '★★ 与基线比对：内容真变了才保存');
  ok(/buildDraft\(\)/.test(body), '★★ 复用 buildDraft() 构造草稿（不重写）');
  ok(/A\.postSave\(/.test(body), '★★ 复用 A.postSave() 写入通道');
  ok(/editSnapshot\.value\s*=\s*snapshot\.value/.test(body), '★★ 保存后重置基线');
  ok(/clearDirty\(props\.tabId\)/.test(body), '★★ 保存后清脏标记');
  ok(/bus\.emit\('refresh'\)/.test(body), '★★ 保存后发 refresh 刷新版本列表/侧栏');
  ok(!/editing\.value\s*=\s*false/.test(body), '★★ 不踢出编辑态');
  ok(!/\bload\s*\(/.test(body), '★★ 不重取 load()（避免覆盖正在编辑的 form/editor）');
  ok(!/\bconfirm\(/.test(body), '★★ 静默：不弹确认框');
  ok(/catch\s*\(/.test(body), '失败被捕获：保留脏标记下次重试、不阻断');
  ok(/AUTO_SAVE_DEFAULT_MIN\s*=\s*5/.test(code), '★★ 默认间隔 5 分钟常量');
  ok(/setInterval\(autoSave/.test(code), '★★ 间隔定时器驱动 autoSave');
  ok(/clearInterval\(autoSaveTimer\)/.test(code), '★★ 有清理定时器');
  ok(/onBeforeUnmount\([\s\S]*clearInterval\(autoSaveTimer\)/.test(code), '★★ 卸载时清理定时器（生命周期）');
  ok(/Math\.(min|max)\(/.test(code), '间隔做 clamp 防御');
  ok(/writing\.autoSaveInterval/.test(code), '★★ 间隔从设置读取 writing.autoSaveInterval');
  ok(/writing\.autoSave\b/.test(code), '★★ 开关从设置读取 writing.autoSave');
}

// ── 3. 设置页「书写」分区 ────────────────────────────────────────────
section('3. 书写设置分区');
{
  const sp = strip(read('src/pages/SettingsPage.vue'));
  ok(/key:\s*'writing'/.test(sp), '★★ SECTIONS 含 writing 分区');
  ok(/sec\s*===\s*'writing'/.test(sp), '★★ 模板有 writing 分支渲染');
  let writeSec = '';
  try { writeSec = strip(read('src/components/settings/WritingSection.vue')); } catch (e) {}
  ok(!!writeSec, '★★ 存在 WritingSection.vue 组件');
  ok(/writing\.autoSaveInterval/.test(writeSec), '组件读写 writing.autoSaveInterval');
  ok(/writing\.autoSave\b/.test(writeSec), '组件读写自动保存开关');
  ok(/A\.setSetting\(/.test(writeSec), '★★ 设置走 A.setSetting 持久化');
  ok(/store\.settings/.test(writeSec), '写后同步 store.settings（广播到编辑页）');
  // i18n：12 语 key 集合必须一致（完整性门禁同口径）
  const dir = path.join(ROOT, 'src/i18n/parts');
  const files = readdirSync(dir).filter(f => /^settings\.[^.]+\.js$/.test(f));
  ok(files.length >= 12, `settings 域语言文件 ${files.length} 个`);
  let miss = [];
  for (const f of files) {
    if (!/navWriting/.test(readFileSync(path.join(dir, f), 'utf8'))) miss.push(f);
  }
  ok(miss.length === 0, `★★ 12 语都有 navWriting key（缺失：${miss.join(',') || '无'}）`);
  const cn = read('src/i18n/parts/settings.zh-CN.js');
  ok(/navWriting/.test(cn) && /autoSaveInterval/.test(cn), '简体中文字典含书写/间隔文案 key');
}

// ── 4. 编辑页可选文档版本 ───────────────────────────────────────────
section('4. 编辑页版本选择');
{
  const pv = read('src/pages/PostView.vue');
  // 编辑态分支（v-else 起，到 MergeDialog 之前）含版本入口
  const editStart = pv.indexOf('<template v-else>');
  const editEnd = pv.indexOf('<MergeDialog', editStart);
  const editTpl = pv.slice(editStart, editEnd);
  ok(editStart > 0 && editEnd > editStart, '能定位编辑态模板分支');
  ok(/showVersions\s*=\s*!showVersions/.test(editTpl), '★★ 编辑态有版本入口按钮切换 showVersions');
  ok(/<VersionHistory/.test(editTpl), '★★ 编辑态渲染 VersionHistory 组件');
  // 恢复后同步编辑态（form/editor/基线），避免残留脏数据被自动保存写回
  const code = strip(pv);
  const rbody = funcBody(code, 'async function restore\\(v\\)');
  ok(!!rbody, '能提取 restore 函数体');
  ok(/if\s*\(\s*editing\.value\s*\)/.test(rbody), '★★ restore 区分编辑态做同步');
  ok(/commands\.setContent/.test(rbody), '★★ 恢复后把版本内容灌回编辑器');
  ok(/editSnapshot\.value\s*=\s*snapshot\.value/.test(rbody), '★★ 恢复后重置编辑基线');
  ok(/clearDirty\(props\.tabId\)/.test(rbody), '★★ 恢复后清脏标记');
}

// ── 5. 台账与编排 ────────────────────────────────────────────────────
section('5. 台账与编排');
{
  const ledger = strip(read('electron/verify/attribution-ledger.mjs'));
  ok(/const R502 = \[/.test(ledger), 'R502 段存在');
  ok(/\.\.\.R501,\s*\.\.\.R502/.test(ledger), 'R502 并入 LEDGER');
  ok(/502:\s*'[^']+'/.test(read('electron/verify/attribution-ledger.mjs')), 'ROUND_MODEL 登记 502 型号');
  ok(/beta502-autosave-writing-version\.test\.mjs/.test(read('scripts/run-tests.mjs')), '契约注册进 run-tests.mjs');
}

done();
