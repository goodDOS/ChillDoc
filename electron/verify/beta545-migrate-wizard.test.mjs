/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 新建契约：
 *   发展方案 CloseBook.544 第 1 阶段任务 1.2 —— 换机迁移向导（导出迁移包 / 导入迁移包）。
 *
 * 验收口径：
 *   · 复用 zip-backup.backupAll（第三参 extraFiles 把 migration.json 并入摘要）与 verifyBackupZip，不另写压缩/校验。
 *   · 迁移包显式携带 format / formatVersion / appVersion；不认识的格式、更新版本的包显式拒绝，不静默失败。
 *   · 共享恢复核心 restore-root.js 是 storage:restore 与 migrate:import 的唯一实现：只走 keystore.reloadDataDir、
 *     保留留底、跳过 checksums.json 与 migration.json（清单不落数据目录）。
 *   · 路径不信任渲染层：migrate:pick 记下文件在主进程闭包，migrate:import 不带路径参数；失败保留待导入可重试。
 *   · 入口：设置页 DataSection「换机迁移向导」与启动门 UserGate「导入已有数据（换机迁移）」。
 *   · 口令不落盘：migrate-pack 清单/通道不持久化 pass。
 *
 * 运行：node electron/verify/beta545-migrate-wizard.test.mjs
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

/* ============ 1. migrate-pack 单测（实测 zip 往返） ============ */
section('1. migrate-pack：buildMigrationZip / inspectMigrationZip / 坏清单');
{
  const migratePack = require(path.join(ROOT, 'electron/services/migrate-pack.js'));
  const zipBackup = require(path.join(ROOT, 'electron/services/zip-backup.js'));
  const zipRead = require(path.join(ROOT, 'electron/services/zip-read.js'));

  ok(migratePack.MIGRATION_FORMAT === 'chilldoc-migration', '格式标识 chilldoc-migration');
  ok(migratePack.MIGRATION_FORMAT_VERSION === 1, '格式版本 = 1');
  ok(migratePack.MANIFEST_NAME === 'migration.json', '清单名 migration.json');
  ok(typeof migratePack.buildMigrationZip === 'function', '导出 buildMigrationZip');
  ok(typeof migratePack.inspectMigrationZip === 'function', '导出 inspectMigrationZip');

  /* 造一个临时数据根：索引库 + 一个账户库 + 一份用户文件 */
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'beta545-mig-'));
  fs.writeFileSync(path.join(dataDir, 'accounts.idx.db'), 'IDX-BYTES-545');
  fs.mkdirSync(path.join(dataDir, 'u1'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'u1', 'archive.db'), 'DB-BYTES-545');
  fs.writeFileSync(path.join(dataDir, 'theme.json'), '{"accent":"blue"}');

  const buf = migratePack.buildMigrationZip(dataDir, {
    accounts: [{ id: 'u1', name: '张三' }],
    hasEncryptedDb: true
  });
  ok(Buffer.isBuffer(buf) && buf.length > 0, 'buildMigrationZip 返回非空 Buffer');

  const entries = zipRead.listStoreEntries(buf).map(e => e.name);
  ok(entries.includes('migration.json'), '迁移包含 migration.json');
  ok(entries.includes('checksums.json'), '迁移包含 checksums.json（与全量备份同构）');
  ok(entries.includes('accounts.idx.db'), '迁移包含索引库');
  ok(entries.includes('theme.json'), '迁移包含数据根内任意设置文件');

  /* 与全量备份同一校验链：verifyBackupZip 必须判 ok（migration.json 已并入摘要，不属多余条目） */
  const v = zipBackup.verifyBackupZip(buf);
  ok(v.ok === true, `verifyBackupZip 校验迁移包通过（${v.ok ? 'ok' : v.reason}）`);
  ok(zipBackup.backupEncrypted(buf) === false, '无口令导出：backupEncrypted = false');

  const info = migratePack.inspectMigrationZip(buf);
  ok(!!info.manifest, 'inspectMigrationZip 读回清单');
  ok(info.manifest.format === 'chilldoc-migration', 'manifest.format = chilldoc-migration');
  ok(info.manifest.formatVersion === 1, 'manifest.formatVersion = 1');
  ok(Array.isArray(info.manifest.accounts) && info.manifest.accounts.length === 1 && info.manifest.accounts[0].name === '张三',
    'manifest.accounts 带账户列表（供预览「N 个账户」）');
  ok(info.manifest.hasEncryptedDb === true, 'manifest.hasEncryptedDb 透传');
  ok(typeof info.manifest.appVersion === 'string' && info.manifest.appVersion.length > 0, 'manifest.appVersion 非空');
  ok(typeof info.manifest.exportedAt === 'string' && info.manifest.exportedAt.length > 0, 'manifest.exportedAt 非空');
  ok(info.hasChecksums === true, 'hasChecksums = true');
  ok(info.needPass === false, 'needPass = false（未加密导出）');

  /* 旧的全量备份（无 migration.json）：manifest 为 null，但 hasChecksums 为 true → 走 backup 兼容导入 */
  const legacyBuf = zipBackup.backupAll(dataDir);
  const legacy = migratePack.inspectMigrationZip(legacyBuf);
  ok(legacy.manifest === null, '旧全量备份 manifest = null（无清单）');
  ok(legacy.hasChecksums === true, '旧全量备份 hasChecksums = true');
  ok(zipBackup.verifyBackupZip(legacyBuf).ok === true, '旧全量备份仍可通过 verifyBackupZip');

  /* 坏清单：migration.json 不是合法 JSON → readManifest 返回 {__broken:true}（调用方按不认识格式拒绝） */
  const broken = zipBackup.buildZip([
    { relPath: 'accounts.idx.db', buffer: Buffer.from('IDX') },
    { relPath: 'migration.json', buffer: Buffer.from('{not-json') },
    { relPath: 'checksums.json', buffer: Buffer.from('{}') }
  ]);
  const bInfo = migratePack.inspectMigrationZip(broken);
  ok(bInfo.manifest && bInfo.manifest.__broken === true, '坏 migration.json → manifest.__broken = true');

  /* 泄漏检查：buildMigrationZip 清单不得写入口令字段 */
  const manRaw = zipRead.listStoreEntries(buf).find(e => e.name === 'migration.json');
  const manText = Buffer.from(manRaw.data).toString('utf8');
  ok(!/pass(word)?/i.test(manText), 'migration.json 不落任何口令字段');
}

/* ============ 2. zip-backup.backupAll 第三参 extraFiles 进摘要 ============ */
section('2. zip-backup.backupAll(dataDir, pass, extraFiles) 规格');
{
  const src = read('electron/services/zip-backup.js');
  ok(/function backupAll\(dataDir, pass, extraFiles\)/.test(src), 'backupAll 签名含 extraFiles 第三参');
  ok(/for \(const x of Array\.isArray\(extraFiles\)/.test(src), '遍历 extraFiles');
  ok(/fileSums\[x\.relPath\] = \{\s*sha256:/.test(src), 'extraFiles 计入 fileSums（并入摘要）');
  ok(/files\.push\(\{\s*absPath: null,\s*relPath: x\.relPath,\s*buffer: buf\s*\}\)/.test(src), 'extraFiles 作为缓冲条目写入 zip');
  ok(/i18n\.errKey\('common\.errBackupEntryExtra'/.test(src), '未登记条目会被 verifyBackupZip 判多余条目');
}

/* ============ 3. restore-root.js 共享恢复核心 ============ */
section('3. restore-root.js：storage:restore 与 migrate:import 唯一实现');
{
  const rr = read('electron/services/restore-root.js');
  const st = read('electron/ipc/storage.js');
  ok(/async function restoreRootFromZip\(buf, opts = \{\}\)/.test(rr), 'restoreRootFromZip(buf, opts)');
  ok(/module\.exports = \{ restoreRootFromZip \}/.test(rr), '导出 restoreRootFromZip');
  ok(/require\('\.\.\/services\/restore-root'\)/.test(st), 'storage.js 引用共享恢复核心');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 整包加密后恢复传 verify 解出的内层 zip（v.inner || buf） */
  ok(/restoreRootFromZip\(v\.inner \|\| buf,\s*\{[\s\S]*?action:\s*'从备份恢复'/.test(st), 'storage:restore 传 action 从备份恢复');
  const stRestoreBlock = st.slice(st.indexOf("handle(\n    'storage:restore'") > 0 ? st.indexOf("handle(\n    'storage:restore'") : st.indexOf("storage:restore"), st.indexOf("handle('storage:openDb'") > 0 ? st.indexOf("handle('storage:openDb'") : st.length);
  ok(stRestoreBlock.length > 0 && !/keystore\.reloadDataDir\(/.test(stRestoreBlock), 'storage:restore 段不再自己调 reloadDataDir（唯一入口在共享核心）');
  ok(/keystore\.reloadDataDir\(dir\)/.test(rr), '共享核心走 keystore.reloadDataDir 唯一入口');
  ok(/stripNames\s*=\s*\['checksums\.json',\s*'migration\.json'\]/.test(rr), '清单文件不落数据目录（stripNames 含两者）');
  ok(/chilldoc-pre-restore/.test(rr) && /pre-restore_\$\{compactStamp\(\)\}\.zip/.test(rr), '覆盖前留底 chilldoc-pre-restore/pre-restore_*.zip');
  ok(/names\.includes\(datadir\.INDEX_FILE\)/.test(rr), '目标包必须含索引库（否则拒绝）');
  ok(/db\.accounts\.persistIdx\(keystore\.ensureDeviceKey\(\)\)/.test(rr), '写身份事件后落盘旧索引库');
  ok(/if \(!r\.ok\) throw new Error/.test(rr), 'reloadDataDir 失败抛错不静默');
  ok(!/app\.getPath|safeStorage/.test(rr), '共享核心不直接碰 Electron 存储 API');
}

/* ============ 4. ipc/migrate.js 三通道与不变量 ============ */
section('4. ipc/migrate.js：export / pick / import');
{
  const m = read('electron/ipc/migrate.js');
  ok(/let pendingMigrate = null/.test(m), 'pendingMigrate 模块级闭包变量');
  ok(/function registerMigrate\(\)/.test(m), '导出 registerMigrate');
  ok(/module\.exports = \{ registerMigrate \}/.test(m), 'module.exports');
  ok(/handle\('migrate:export'/.test(m), '通道 migrate:export');
  ok(/handle\(\s*'migrate:pick'/.test(m), '通道 migrate:pick');
  ok(/handle\(\s*'migrate:import'/.test(m), '通道 migrate:import');
  ok((m.match(/noLockGuard:\s*true/g) || []).length >= 2, 'pick 与 import 均 noLockGuard:true（登录门前也能导入）');
  ok(/migrate:export'/.test(m) && !/handle\('migrate:export',[\s\S]{0,200}noLockGuard/.test(m),
    'export 不带 noLockGuard（需已登录才能导出自己账户）');

  /* 显式拒绝分支：不认识格式 / 来自更新版本 / 不是包 */
  ok(/errMigrateUnknownFormat/.test(m), '坏格式/未知 format → errMigrateUnknownFormat（显式拒绝）');
  ok(/Number\(m\.formatVersion\) > migratePack\.MIGRATION_FORMAT_VERSION/.test(m), 'formatVersion 高于本程序 → 拒绝');
  ok(/errMigrateNewerVersion/.test(m), '来自更新版本 → errMigrateNewerVersion');
  ok(/errMigrateNotPackage/.test(m), '无清单且无摘要 → errMigrateNotPackage');
  ok(/kind = 'backup'/.test(m), '旧全量备份归 kind=backup 兼容导入');
  ok(/kind = 'migration'/.test(m), '迁移包归 kind=migration');

  /* 路径不信任渲染层 */
  ok(/pendingMigrate = \{ file: fp, kind, needPass: info\.needPass \}/.test(m), 'pick 记下文件到主进程闭包');
  ok(!/handle\(\s*'migrate:import'[\s\S]{0,120}cur\.file\s*=\s*p/.test(m), 'import 不接收渲染层传的路径');
  ok(/migrate:import',\s*async p =>/.test(m) && /const pass = p && p\.pass/.test(m), 'import 只取 p.pass');
  ok(/if \(!cur \|\| !cur\.file\) throw new Error\(i18n\.errKey\('common\.errMigratePickFirst'\)\)/.test(m),
    '未选包先导入 → errMigratePickFirst');

  /* 校验链 + 成功后才清 pending */
  const idxVerify = m.indexOf('zipBackup.verifyBackupZip(buf');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 导入传解出的内层 zip */
  const idxRestore = m.indexOf('restoreRootFromZip(v.inner || buf');
  const idxClear = m.indexOf('pendingMigrate = null;', idxRestore > 0 ? idxRestore : 0);
  ok(idxVerify > 0 && idxRestore > idxVerify, '先 verifyBackupZip 再 restoreRootFromZip');
  ok(idxClear > idxRestore, '成功恢复之后才清 pendingMigrate（失败可改口令重试）');
  ok(/if \(!v\.ok\) throw new Error/.test(m), '校验失败抛错不静默');
  ok(/action: '换机迁移导入'/.test(m) && /source: 'migrate'/.test(m), '导入动作标识 换机迁移导入 / source migrate');

  /* 导出：先打包再选路径，落盘写文件；审计 + 日志 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 导出必须传口令（迁移包整包加密） */
  ok(/migratePack\.buildMigrationZip\(root,\s*\{\s*accounts,\s*hasEncryptedDb\s*\},\s*pass\)/.test(m), '导出调 buildMigrationZip（带口令）');
  ok(/defaultPath: `chilldoc-migration_v\$\{appVersion\(\)\}_\$\{compactStamp\(\)\}\.zip`/.test(m), '默认文件名含版本号与时间戳');
  ok(/safeAudit\(currentUser\(\),\s*'导出迁移包'/.test(m), '导出写审计');
  ok(/export.*导出迁移包/.test(m) || /导出迁移包 完成/.test(m), '导出写操作日志');

  /* 口令不落盘：IPC 层不写文件记录 pass */
  ok(!/writeFile\([^)]*pass[^)]*\)/.test(m), '口令不被写入任何文件');
  ok(!/safeAudit\([^)]*pass/.test(m), '审计不记录口令');

  /* 注册入口 */
  const ipc = read('electron/ipc.js');
  ok(/require\('\.\/ipc\/migrate'\)/.test(ipc) && /registerMigrate\(\)/.test(ipc), 'ipc.js 注册 registerMigrate');

  const pre = read('electron/preload.js');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · migrateExport 透传口令参数 */
  ok(/migrateExport:\s*p\s*=>\s*call\('migrate:export',\s*p\)/.test(pre), 'preload 暴露 migrateExport（透传口令）');
  ok(/migratePick:\s*\(\)\s*=>\s*call\('migrate:pick'\)/.test(pre), 'preload 暴露 migratePick');
  ok(/migrateImport:\s*p\s*=>\s*call\('migrate:import',\s*p\)/.test(pre), 'preload 暴露 migrateImport');
}

/* ============ 5. UI 接线：MigrateModal / DataSection / SettingsPage / UserGate ============ */
section('5. UI：迁移弹窗与两处入口');
{
  const modal = read('src/components/settings/MigrateModal.vue');
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.546 · 导出必须带口令 */
  ok(/A\.migrateExport\(\{\s*pass:\s*p1\s*\}\)/.test(modal), '弹窗调 A.migrateExport({pass})');
  ok(/A\.migratePick\(\)/.test(modal), '弹窗调 A.migratePick');
  ok(/A\.migrateImport\(\{\s*pass: pass\.value \|\| ''\s*\}\)/.test(modal), '弹窗调 A.migrateImport({pass})');
  ok(/if \(!p\.needPass\) await doImport\(\)/.test(modal), '无需口令的包选完直接导入');
  ok(/v-if="picked && picked\.needPass"/.test(modal) && /type="password"/.test(modal), '加密包才显示口令输入（password）');
  ok(/autocomplete="off"/.test(modal), '口令输入禁自动填充');
  ok(/picked\.kind === 'backup' \? t\('settings\.migrateKindBackup'\) : t\('settings\.migrateKindMigration'\)/.test(modal),
    '弹窗按 kind 显示 全量备份 / 迁移包');
  ok(/if \(r && r\.ok\)[\s\S]{0,120}emit\('done', r\)/.test(modal), '导入成功 emit done（回到登录门）');
  ok(/toastErr\(e\)/.test(modal), '失败 toast 错误（不吞）');
  ok(!/localStorage|sessionStorage/.test(modal), '弹窗不把口令/状态落 localStorage');

  const ds = read('src/components/settings/DataSection.vue');
  ok(/@click="\$emit\('migrate'\)"/.test(ds), 'DataSection 有换机迁移向导按钮');
  ok(/'migrate'/.test(ds), 'DataSection emits 含 migrate');
  ok(/settings\.migrateEntry/.test(ds), 'DataSection 按钮文案 key settings.migrateEntry');

  const sp = read('src/pages/SettingsPage.vue');
  ok(/import MigrateModal from '\.\.\/components\/settings\/MigrateModal\.vue'/.test(sp), 'SettingsPage 引入 MigrateModal');
  ok(/@migrate="migrateOpen = true"/.test(sp), 'SettingsPage 把 DataSection 的 migrate 事件打开弹窗');
  ok(/<MigrateModal v-if="migrateOpen"[^>]*@done="onMigrateDone"/.test(sp), 'SettingsPage 挂 MigrateModal 并监听 done');
  ok(/async function onMigrateDone\(\)[\s\S]{0,200}store\.user = null;[\s\S]{0,120}await bootApp\(\)/.test(sp),
    'onMigrateDone 清当前用户并重新引导（回到登录门）');

  const ug = read('src/components/UserGate.vue');
  ok(/settings\.migrateGateEntry/.test(ug), 'UserGate 有「导入已有数据（换机迁移）」入口');
  ok(/@click="openMigrate"/.test(ug), '入口点击打开迁移弹窗');
  ok(/import MigrateModal from '\.\/settings\/MigrateModal\.vue'/.test(ug), 'UserGate 引入 MigrateModal');
  ok(/<MigrateModal v-if="migrateOpen"[^>]*@done="onMigrateDone"/.test(ug), 'UserGate 挂 MigrateModal 并监听 done');
  ok(/async function onMigrateDone\(\)[\s\S]{0,160}await reloadUsers\(\)/.test(ug), 'onMigrateDone 重新加载用户列表');
}

/* ============ 6. i18n：迁移 26 键 12 语齐全 ============ */
section('6. i18n：settings 20 键 / menu 2 键 / common 4 键 × 12 语');
{
  const SET_KEYS = [
    'migrateTitle', 'migrateDesc', 'migrateOldTitle', 'migrateOldDesc', 'migrateExportBtn', 'migrateExportNote',
    'migrateNewTitle', 'migrateNewDesc', 'migratePickedInfo', 'migrateKindBackup', 'migrateKindMigration',
    'migratePassLabel', 'migratePassPlaceholder', 'migrateImportBtn', 'migrateImportConfirm', 'migrateImportDesc',
    'migrateExportDone', 'migrateImportDone', 'migrateEntry', 'migrateGateEntry'
  ];
  const MENU_KEYS = ['migrateExportTitle', 'migratePickTitle'];
  const COM_KEYS = ['errMigrateUnknownFormat', 'errMigrateNewerVersion', 'errMigrateNotPackage', 'errMigratePickFirst'];

  const settingsLangs = fs.readdirSync(path.join(ROOT, 'src/i18n/parts'))
    .filter(f => /^settings\.[^.]+\.js$/.test(f)).map(f => f.replace(/^settings\./, '').replace(/\.js$/, ''));
  const menuLangs = fs.readdirSync(path.join(ROOT, 'electron/i18n/parts'))
    .filter(f => /^menu\.[^.]+\.js$/.test(f)).map(f => f.replace(/^menu\./, '').replace(/\.js$/, ''));
  const comLangs = fs.readdirSync(path.join(ROOT, 'src/i18n/parts'))
    .filter(f => /^common\.[^.]+\.js$/.test(f)).map(f => f.replace(/^common\./, '').replace(/\.js$/, ''));

  ok(settingsLangs.length === 12, `settings 12 语（${settingsLangs.length}）`);
  ok(menuLangs.length === 12, `menu 12 语（${menuLangs.length}）`);
  ok(comLangs.length === 12, `common 12 语（${comLangs.length}）`);

  let miss = [];
  for (const lg of settingsLangs) {
    const s = read(`src/i18n/parts/settings.${lg}.js`);
    for (const k of SET_KEYS) if (!new RegExp(`\\b${k}:`).test(s)) miss.push(`settings.${lg}.${k}`);
  }
  ok(miss.length === 0, `settings 迁移 20 键 12 语齐全${miss.length ? ' 缺：' + miss.slice(0, 8).join(',') : ''}`);

  miss = [];
  for (const lg of menuLangs) {
    const s = read(`electron/i18n/parts/menu.${lg}.js`);
    for (const k of MENU_KEYS) if (!new RegExp(`\\b${k}:`).test(s)) miss.push(`menu.${lg}.${k}`);
  }
  ok(miss.length === 0, `menu 迁移 2 键 12 语齐全${miss.length ? ' 缺：' + miss.slice(0, 8).join(',') : ''}`);

  miss = [];
  for (const lg of comLangs) {
    const s = read(`src/i18n/parts/common.${lg}.js`);
    for (const k of COM_KEYS) if (!new RegExp(`\\b${k}:`).test(s)) miss.push(`common.${lg}.${k}`);
  }
  ok(miss.length === 0, `common 迁移 4 键 12 语齐全${miss.length ? ' 缺：' + miss.slice(0, 8).join(',') : ''}`);
}

done();
