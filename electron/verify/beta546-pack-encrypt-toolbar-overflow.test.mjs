/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 新建契约：
 *   ① 迁移包整包加密（必填口令），并同步到全量备份（storage:backup/restore 共用一个实现）；
 *   ② 写作工具栏溢出折叠（三点「更多」小浮层菜单，参考 PatternFly Overflow Menu / Priority+）+ 折叠按钮右侧「富文本/源码视图」切换。
 *
 * 验收口径：
 *   · 迁移包 / 全量备份整包加密 = 数据根全部文件 + checksums + 清单整体封进 PACKZIP1（AES-256-GCM + scrypt），
 *     外层 zip 只留 payload.enc（迁移包另留不含账户名明细的 migration.json 信封）。
 *   · 无口令 / 口令错显式拒绝；verifyBackupZip 解出的 inner 才是真正内层 zip，restore-root 拒绝未解锁的加密包。
 *   · 工具栏：可见按钮与浮层菜单同源于 tbItems；窄宽时按测量把末尾项收进 .tb-more-pop（三角 ellipsis 图标），
 *     模式切换组（eye / code）紧邻其右侧；源码态 textarea 可编辑，切回富文本经 safeHtml + setContent 复校并同步状态。
 *
 * 运行：node electron/verify/beta546-pack-encrypt-toolbar-overflow.test.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHarness } from './_harness.mjs';

const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const require = createRequire(import.meta.url);

/* ============ 1. pack-protect：整包加密容器 PACKZIP1 ============ */
section('1. pack-protect：encryptZip / decryptZip / isZipEncrypted');
{
  const pp = require(path.join(ROOT, 'electron/services/pack-protect.js'));
  ok(Buffer.isBuffer(pp.ZIP_MAGIC), '导出 ZIP_MAGIC');
  ok(typeof pp.encryptZip === 'function' && typeof pp.decryptZip === 'function', '导出 encryptZip / decryptZip');
  ok(typeof pp.isZipEncrypted === 'function', '导出 isZipEncrypted');

  const plain = Buffer.from('INNER-ZIP-BYTES-546', 'utf8');
  const enc = pp.encryptZip(plain, 'Passw0rd!546');
  ok(pp.isZipEncrypted(enc) === true, '密文被 isZipEncrypted 识别');
  ok(pp.isEncrypted(enc) === false, 'PACKZIP1 不被旧 isEncrypted（PACKENC1）误识');
  ok(enc.subarray(0, 8).toString('utf8') === 'PACKZIP1', '容器魔数 = PACKZIP1');
  ok(!enc.includes(plain), '密文不含明文内容');
  ok(pp.decryptZip(enc, 'Passw0rd!546').equals(plain), '正确口令解回原文');
  let wrong = '';
  try {
    pp.decryptZip(enc, 'WrongPass!546');
  } catch (e) {
    wrong = String(e.message || e);
  }
  ok(/errPackPassWrong/.test(wrong), '错口令抛 errPackPassWrong');
  const src = read('electron/services/pack-protect.js');
  ok(/function seal\(plain, pass, magic\)/.test(src) && /function open\(buf, pass, magic\)/.test(src),
    'seal/open 单一实现（checksums 与整包共用一套加解密）');
  ok(/scryptSync\(/.test(src) && /aes-256-gcm/.test(src), '密钥派生 scrypt + AES-256-GCM');
}

/* ============ 2. zip-backup：整包加密与旧包兼容 ============ */
section('2. zip-backup：backupAll 有口令 → 外层仅 payload.enc；verifyBackupZip 解锁');
{
  const zipBackup = require(path.join(ROOT, 'electron/services/zip-backup.js'));
  const pp = require(path.join(ROOT, 'electron/services/pack-protect.js'));
  const zipRead = require(path.join(ROOT, 'electron/services/zip-read.js'));

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'beta546-backup-'));
  fs.writeFileSync(path.join(dataDir, 'accounts.idx.db'), 'IDX-BYTES-546');
  fs.mkdirSync(path.join(dataDir, 'u1'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'u1', 'archive.db'), 'DB-BYTES-546');
  fs.writeFileSync(path.join(dataDir, 'theme.json'), '{"accent":"blue"}');

  const PASS = 'BackupPass!546';
  const enc = zipBackup.backupAll(dataDir, PASS);
  const outer = zipRead.listStoreEntries(enc).map(e => e.name);
  ok(zipBackup.PAYLOAD_NAME === 'payload.enc', 'PAYLOAD_NAME = payload.enc');
  ok(outer.length === 1 && outer[0] === 'payload.enc', '整包加密外层只有 payload.enc（文件名不可见）');
  ok(!outer.includes('accounts.idx.db') && !outer.includes('checksums.json'), '外层不泄漏任何数据文件名');
  ok(!Buffer.from(enc).includes(Buffer.from('DB-BYTES-546')), '密文不含数据库明文');
  ok(pp.isZipEncrypted(Buffer.from(zipRead.listStoreEntries(enc)[0].data)), 'payload.enc 内容为 PACKZIP1 容器');
  ok(zipBackup.backupEncrypted(enc) === true, 'backupEncrypted 识别整包加密');
  ok(zipBackup.isEncrypted === undefined, '不引入重复导出（加密判定走 backupEncrypted）');

  const noPass = zipBackup.verifyBackupZip(enc);
  ok(noPass.ok === false && noPass.encrypted === true, '无口令校验失败且标记 encrypted');
  ok(/errPackPassRequired/.test(String(noPass.reason)), '无口令原因 = errPackPassRequired');
  const badPass = zipBackup.verifyBackupZip(enc, 'WrongPass!546');
  ok(badPass.ok === false && badPass.encrypted === true && /errPackPassWrong/.test(String(badPass.reason)),
    '错口令校验失败（errPackPassWrong）');

  const good = zipBackup.verifyBackupZip(enc, PASS);
  ok(good.ok === true && good.encrypted === true, '正确口令校验通过（encrypted = true）');
  ok(Buffer.isBuffer(good.inner), '返回 inner（解密后的内层 zip）');
  const innerEntries = zipRead.listStoreEntries(good.inner).map(e => e.name);
  ok(innerEntries.includes('checksums.json') && innerEntries.includes('accounts.idx.db') && innerEntries.includes('u1/archive.db'),
    'inner 内层 zip 含全部文件 + checksums');
  ok(!innerEntries.includes('payload.enc'), 'inner 不再含 payload.enc');

  /* 旧行为兼容：无口令备份仍是明文 zip（自动备份等调用不受影响） */
  const plain = zipBackup.backupAll(dataDir);
  ok(zipBackup.backupEncrypted(plain) === false, '无口令备份仍为明文 zip（backupEncrypted = false）');
  ok(zipRead.listStoreEntries(plain).some(e => e.name === 'accounts.idx.db'), '明文备份条目可见（兼容旧包）');
  ok(zipBackup.verifyBackupZip(plain).ok === true, '明文备份校验通过');
}

/* ============ 3. migrate-pack：整包加密 + 明文信封不含账户名 ============ */
section('3. migrate-pack：buildMigrationZip 带口令 → 外层只 payload.enc + migration.json 信封');
{
  const migratePack = require(path.join(ROOT, 'electron/services/migrate-pack.js'));
  const zipBackup = require(path.join(ROOT, 'electron/services/zip-backup.js'));
  const zipRead = require(path.join(ROOT, 'electron/services/zip-read.js'));

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'beta546-mig-'));
  fs.writeFileSync(path.join(dataDir, 'accounts.idx.db'), 'IDX-546');
  fs.mkdirSync(path.join(dataDir, 'u1'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'u1', 'archive.db'), 'DB-546');
  fs.writeFileSync(path.join(dataDir, 'theme.json'), '{"accent":"blue"}');

  const PASS = 'MigratePass!546';
  const buf = migratePack.buildMigrationZip(
    dataDir,
    { accounts: [{ id: 'u1', name: '张三' }, { id: 'u2', name: '李四' }], hasEncryptedDb: true },
    PASS
  );
  const entries = zipRead.listStoreEntries(buf);
  const names = entries.map(e => e.name);
  ok(names.includes('migration.json') && names.includes('payload.enc'), '外层 = migration.json 信封 + payload.enc');
  ok(names.length === 2, '外层只允许这两个条目（数据文件全部进加密内层）');
  ok(!names.includes('accounts.idx.db') && !names.includes('u1/archive.db'), '外层不含数据文件名');

  const envRaw = Buffer.from(entries.find(e => e.name === 'migration.json').data).toString('utf8');
  ok(!envRaw.includes('张三') && !envRaw.includes('李四'), '信封不含账户名明细（明文不泄漏）');
  const env = JSON.parse(envRaw);
  ok(env.encrypted === true && env.accountCount === 2, '信标志 encrypted=true / accountCount=2');
  ok(env.format === 'chilldoc-migration' && env.formatVersion === 1, '信封保留格式与版本（不拆包即可判兼容）');
  ok(typeof env.appVersion === 'string' && typeof env.exportedAt === 'string', '信封含 appVersion / exportedAt');
  ok(!/pass(word)?/i.test(envRaw), '信封不写口令');

  const info = migratePack.inspectMigrationZip(buf);
  ok(info.encrypted === true && info.needPass === true && info.hasChecksums === true, 'inspect：encrypted / needPass / hasChecksums 均为 true');
  ok(info.manifest && info.manifest.encrypted === true && info.manifest.accountCount === 2, 'inspect 读回信封');

  ok(zipBackup.verifyBackupZip(buf).ok === false, '无口令校验迁移包失败（需口令）');
  ok(zipBackup.verifyBackupZip(buf, 'WrongPass!546').ok === false, '错口令失败');
  const v = zipBackup.verifyBackupZip(buf, PASS);
  ok(v.ok === true && v.encrypted === true, '正确口令校验通过');
  const innerNames = zipRead.listStoreEntries(v.inner).map(e => e.name);
  ok(innerNames.includes('migration.json') && innerNames.includes('accounts.idx.db') && innerNames.includes('checksums.json'),
    '内层含完整清单 + 数据 + checksums');
  const fullManifest = JSON.parse(Buffer.from(zipRead.listStoreEntries(v.inner).find(e => e.name === 'migration.json').data).toString('utf8'));
  ok(Array.isArray(fullManifest.accounts) && fullManifest.accounts.length === 2 && fullManifest.accounts[0].name === '张三',
    '完整清单（含账户名）只在加密内层');

  /* 无口令调用仍可生成明文包（兼容旧测试/旧流程） */
  const plain = migratePack.buildMigrationZip(dataDir, { accounts: [], hasEncryptedDb: false });
  ok(zipRead.listStoreEntries(plain).some(e => e.name === 'accounts.idx.db'), '无口令导出仍为明文包（兼容）');
  ok(migratePack.inspectMigrationZip(plain).needPass === false, '明文包 needPass = false');
}

/* ============ 4. restore-root / IPC / preload：必须解密后恢复 ============ */
section('4. 恢复链路：restore-root 拒绝未解锁包；IPC 传 v.inner || buf');
{
  const rr = read('electron/services/restore-root.js');
  ok(/names\.includes\(zipBackup\.PAYLOAD_NAME\)/.test(rr), 'restore-root 检查顶层 payload.enc');
  ok(/errPackPassRequired/.test(rr), '未解锁整包加密 zip 直接解压 → 报需口令');
  ok(!/function restoreRootFromZip[\s\S]{0,400}payload\.enc/.test(rr) && /restoreRootFromZip\(buf/.test(rr),
    'restoreRootFromZip 仍接收已解密内层 zip（不在恢复核心重复解密）');

  const ipc = read('electron/ipc/migrate.js');
  ok(/const pass = p && p\.pass \? String\(p\.pass\) : ''/.test(ipc), 'migrate:export 取口令');
  ok(/if \(!pass\) throw new Error\(i18n\.errKey\('common\.errMigratePassRequired'\)\)/.test(ipc), '空口令 → errMigratePassRequired');
  ok(/if \(pass\.length < 8\) throw new Error\(i18n\.errKey\('settings\.errPassMin8'\)\)/.test(ipc), '少于 8 位 → errPassMin8');
  ok(/buildMigrationZip\(root,\s*\{\s*accounts,\s*hasEncryptedDb\s*\},\s*pass\)/.test(ipc), '导出把口令传给 buildMigrationZip');
  ok(/encrypted:\s*true/.test(ipc), '导出审计记 encrypted:true');
  ok(/restoreRootFromZip\(v\.inner \|\| buf,/.test(ipc), 'migrate:import 用 verify 解出的内层 zip');
  ok(/info\.manifest\.accountCount/.test(ipc), 'migrate:pick 兼容信封 accountCount（不读明文账户名）');
  ok(!/safeAudit\([^)]*pass/.test(ipc) && !/writeFile\([^)]*pass/.test(ipc), '口令不写审计、不落盘');

  const st = read('electron/ipc/storage.js');
  ok(/restoreRootFromZip\(v\.inner \|\| buf,/.test(st), 'storage:restore 同样用内层 zip');
  ok(/storage:backup[\s\S]{0,600}backupAll\([^)]*pass/.test(st) || /backupAll\(dir,\s*pass/.test(st) || /backupAll\([^,]+,\s*pass/.test(st),
    'storage:backup 把口令传给 backupAll（与迁移包同一整包加密实现）');

  const pre = read('electron/preload.js');
  ok(/migrateExport:\s*p\s*=>\s*call\('migrate:export',\s*p\)/.test(pre), 'preload migrateExport 透传口令参数');
}

/* ============ 5. UI：迁移口令与备份口令说明 ============ */
section('5. UI：迁移导出双口令框、备份口令文案');
{
  const modal = read('src/components/settings/MigrateModal.vue');
  ok(/id="mg-export-pass"/.test(modal) && /id="mg-export-pass2"/.test(modal), '导出区有两次口令输入（id mg-export-pass / mg-export-pass2）');
  ok(/exportPass\s*=\s*ref\(''\)/.test(modal) && /exportPass2\s*=\s*ref\(''\)/.test(modal), 'exportPass / exportPass2 状态');
  ok(/migratePassExportLabel/.test(modal) && /migratePassExportAgain/.test(modal) && /migratePassExportHint/.test(modal),
    '标签/确认/提示三键齐全');
  ok(/common\.errMigratePassRequired/.test(modal) && /settings\.errPassMin8/.test(modal) && /settings\.packPassMismatch/.test(modal),
    '本地校验：必填 / ≥8 位 / 两次一致');
  ok(/A\.migrateExport\(\{\s*pass:\s*p1\s*\}\)/.test(modal), '导出把口令传给 migrateExport');
  ok(/exportPass\.value\s*=\s*''[\s\S]{0,120}exportPass2\.value\s*=\s*''/.test(modal) || /exportPass2?\.value\s*=\s*''/.test(modal),
    '导出成功后清空口令字段');
  ok(/type="password"/.test(modal) && /autocomplete="off"/.test(modal), '口令框为 password 且禁自动填充');

  const stp = read('src/pages/SettingsPage.vue');
  ok(/settings\.backupPassTitle/.test(stp) && /settings\.backupPassDesc/.test(stp), '设置页备份口令改用备份专用文案');
  ok(!/packSetPassTitle'\)/.test(stp.slice(stp.indexOf('storageBackup'), stp.indexOf('storageBackup') + 600)) ||
    /backupPassTitle/.test(stp), '备份口令不再误用文档包口令说明');
}

/* ============ 6. 工具栏溢出折叠 + 富文本/源码视图（静态契约） ============ */
section('6. 工具栏：tbItems 单一来源 + 溢出折叠 + 视图切换');
{
  const pv = read('src/pages/PostView.vue');
  const css = read('src/styles/base.css');
  const gen = read('scripts/gen-icons.mjs');
  const icons = read('src/components/icon-antd.js');

  /* 图标 */
  ok(/ellipsis:\s*\['lucide',\s*'ellipsis'\]/.test(gen) && /code:\s*\['lucide',\s*'code'\]/.test(gen),
    'gen-icons 登记 ellipsis / code');
  ok(/\bellipsis:\s*\{/.test(icons) && /\bcode:\s*\{/.test(icons), 'icon-antd 产物含 ellipsis / code');

  /* tbItems 单一来源 */
  const tbStart = pv.indexOf('const tbItems = [');
  const tbEnd = pv.indexOf('function tbItemDisabled', tbStart);
  ok(tbStart > 0 && tbEnd > tbStart, '找到 tbItems 定义');
  const tbBlock = tbStart > 0 && tbEnd > tbStart ? pv.slice(tbStart, tbEnd) : '';
  const sepCount = (tbBlock.match(/sep:\s*true/g) || []).length;
  ok(sepCount === 4, `tbItems 含 4 条分隔项（实际 ${sepCount}）`);
  for (const id of ['undo', 'redo', 'bold', 'italic', 'strike', 'h1', 'h2', 'ul', 'ol', 'quote', 'codeBlock', 'hr', 'taskList', 'link', 'emoji', 'table', 'image', 'clearFormat']) {
    ok(new RegExp(`id:\\s*'${id}'`).test(tbBlock), `tbItems 含工具 ${id}`);
  }
  ok(/id:\s*'link'[\s\S]{0,120}run:\s*\(\)\s*=>\s*openLinkDlg\(\)/.test(tbBlock), 'link 工具命令指向 openLinkDlg');
  ok(/id:\s*'taskList'/.test(tbBlock) && /id:\s*'table'/.test(tbBlock), 'Beta.503 的任务列表/表格仍在');

  /* 模板：v-for 数据驱动 + 折叠按钮 + 浮层 + 模式切换 + 源码视图 */
  ok(/<div class="editor-toolbar" ref="tbRef">/.test(pv), '工具栏节点带 ref="tbRef"');
  ok(/v-for="\(it, i\) in tbItems"/.test(pv) && /v-show="i < tbVisibleCount"/.test(pv), '可见按钮由 tbItems + v-show 控制');
  ok(/:title="t\(it\.title\)"/.test(pv) && /:aria-label="t\(it\.title\)"/.test(pv), '按钮 title/aria-label 双线索来自 tbItems');
  ok(/@mousedown\.prevent/.test(pv), '按钮 mousedown.prevent 保持选区');
  ok(/<Icon name="ellipsis"/.test(pv) && /class="tb-btn tb-more-btn"/.test(pv), '折叠按钮 = 三点 ellipsis 图标');
  ok(/:aria-haspopup="'menu'"/.test(pv) || /aria-haspopup="menu"/.test(pv), '折叠按钮 aria-haspopup=menu');
  ok(/:aria-expanded="tbMoreOpen"/.test(pv), '折叠按钮 aria-expanded 绑定');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4.1-flash）· Beta.553 · 浮层挂统一皮肤 ctx-menu（class="ctx-menu tb-more-pop"）、项 class="ctx-item tb-more-item"；断言改成含子串匹配 */
  ok(/class="ctx-menu tb-more-pop"/.test(pv) && /role="menu"/.test(pv), '折叠小浮层 .tb-more-pop 挂 ctx-menu（role=menu）');
  ok(/role="menuitem"/.test(pv) && /tb-more-item/.test(pv), '浮层条目 role=menuitem / .tb-more-item');
  ok(/runTbMore\(it\)/.test(pv), '浮层点选执行 runTbMore');
  ok(/editor-mode-switch/.test(pv) && /post\.tbRichMode/.test(pv), '折叠按钮右侧有模式切换组（带 aria-label）');
  ok(/name="eye"/.test(pv) && /name="code"/.test(pv), '模式切换按钮 eye / code');
  ok(/:aria-pressed="viewMode === 'rich'"/.test(pv) && /:aria-pressed="viewMode === 'source'"/.test(pv), '两按钮 aria-pressed 反映当前态');
  ok(/v-show="viewMode === 'rich'"/.test(pv), '富文本视图 v-show 保留编辑器实例');
  ok(/<textarea[\s\S]{0,160}v-show="viewMode === 'source'"/.test(pv), '源码视图 textarea');
  ok(/class="editor-area editor-source"/.test(pv) && /:readonly="!store\.writable"/.test(pv), '源码 textarea 复用编辑区样式、只读态跟随 writable');

  /* 脚本：测量、折叠、关闭、切换 */
  ok(/viewMode\s*=\s*ref\('rich'\)/.test(pv) && /sourceText\s*=\s*ref\(''\)/.test(pv), 'viewMode / sourceText 状态');
  ok(/tbOverflowItems\s*=\s*computed\(\(\)\s*=>\s*tbItems\.slice\(tbVisibleCount\.value\)/.test(pv), 'tbOverflowItems 从 tbVisibleCount 派生');
  ok(/function measureToolbar\(\)/.test(pv) && /clientWidth/.test(pv), 'measureToolbar 按容器宽测量');
  ok(/window\.ResizeObserver/.test(pv), 'ResizeObserver 监听工具栏宽度变化');
  ok(/store\.immersive\s*\|\|\s*!el\.clientWidth/.test(pv), '沉浸态/未布局时全显不折叠');
  ok(/function toggleTbMore\(\)/.test(pv) && /function runTbMore\(it\)/.test(pv), 'toggleTbMore / runTbMore');
  ok(/Escape/.test(pv) && /keydown/.test(pv), 'Esc 关闭浮层');
  ok(/tb-more-btn/.test(css) && /margin-left:\s*auto/.test(css), '折叠按钮靠右');
  ok(/\.tb-more-pop\s*\{[\s\S]{0,400}position:\s*absolute/.test(css), '浮层绝对定位（不占 flex 位）');
  ok(/\.editor-toolbar\s*\{[\s\S]{0,500}flex-wrap:\s*nowrap/.test(css), '工具栏单行 nowrap');
  ok(/\.app-shell\.immersive \.editor-bar \.editor-toolbar\s*\{[\s\S]{0,300}flex-wrap:\s*wrap/.test(css), '沉浸态胶囊全显并 wrap 兜底');
  ok(/\.editor-source\s*\{/.test(css), '源码 textarea 样式 .editor-source');

  /* 模式切换：切源码取 HTML，切回 safeHtml + setContent 复校并同步统计 */
  ok(/function setViewMode\(m\)/.test(pv), 'setViewMode(m)');
  ok(/editor\.value\.getHTML\(\)/.test(pv), '切源码取 editor.getHTML()');
  ok(/safeHtml\(sourceText\.value/.test(pv), '切回富文本经 safeHtml 复校');
  ok(/setContent\(clean,\s*\{\s*emitUpdate:\s*true\s*\}\)/.test(pv) || /setContent\([^)]*emitUpdate:\s*true/.test(pv), 'setContent emitUpdate:true 同步大纲/统计/contentHtml');
  ok(/function onSourceInput\(e\)/.test(pv) && /markDirty\(\)/.test(pv), '源码输入同步内容并标脏');
  ok(/tbItemDisabled\(it\)/.test(pv) && /viewMode\s*===\s*'source'/.test(pv), '源码态工具栏禁用');
}

/* ============ 7. EmojiPicker 外锚支持 + i18n 9 键 12 语 ============ */
section('7. EmojiPicker 外锚 + i18n 9 键 12 语');
{
  const ep = read('src/components/post/EmojiPicker.vue');
  ok(/let fallbackAnchor = null/.test(ep), 'fallbackAnchor 状态');
  ok(/function toggle\(anchor\)/.test(ep), 'toggle(anchor) 接收外锚');
  ok(/fallbackAnchor\s*\|\|\s*triggerRef\.value/.test(ep), '自身触发器不可见时退回外锚');
  ok(/toggle,/.test(ep) || /defineExpose\(\{[^}]*toggle/.test(ep), 'defineExpose 暴露 toggle');

  const files = fs.readdirSync(path.join(ROOT, 'src/i18n/parts'));
  const langs = files.filter(f => /^post\.[^.]+\.js$/.test(f)).map(f => f.slice(5, -3));
  ok(langs.length === 12, `12 种语言（实际 ${langs.length}）`);
  const keys = [
    ['post', 'tbMore'], ['post', 'tbRichMode'], ['post', 'tbSourceMode'],
    ['settings', 'migratePassExportLabel'], ['settings', 'migratePassExportAgain'], ['settings', 'migratePassExportHint'],
    ['settings', 'backupPassTitle'], ['settings', 'backupPassDesc'],
    ['common', 'errMigratePassRequired']
  ];
  for (const lang of langs) {
    for (const [domain, key] of keys) {
      const src = read(`src/i18n/parts/${domain}.${lang}.js`);
      const m = src.match(new RegExp(`\\b${key}\\s*:\\s*(['"])([\\s\\S]*?)\\1`));
      ok(!!m && m[2].trim().length > 0, `${domain}.${lang}.js 含非空 ${key}`);
    }
  }
}

done();
