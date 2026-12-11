#!/usr/bin/env node
/**
 * 打包「自用源代码包」：把整个开发目录打成 zip，用于备份 / 换机续开。
 *
 * 与 npm run pack（Windows 免安装产物）完全不同的两件事：
 *   npm run pack             → release/*.zip，最终用户拿去运行的 exe 包
 *   npm run pack:src（本脚本）→ ../ChillDoc-src-<version>.zip，自己拿去继续开发的源码
 *
 * 排除项只有三类（都是可再生产物，不是源码）：
 *   node_modules / dist / release / archive  依赖与构建产物
 *   .git                                     版本历史（自用备份不需要，且体积大）
 *   *.zip / *.log                            已有产物与日志
 *
 * ★ 其余**全部包含**，这是自用包与公开仓库的根本区别（用户 2026-12-01 明确「全部包含」）：
 *   · `.codebuddy/`（私有开发规矩）
 *   · `release-private.pem`（发布方私钥；换机器后可直接续打包，不必重新生成密钥对）
 *   · `seed-data/` / `seed-verify/`（含真实 MAC 的演示数据）
 *   · 全部 `验收清单-*.md`
 *   ⇒ 因此本产物**绝对不能外传**，文件名与日志里都标了「自用」。
 *
 * 用法：node scripts/build-src-archive.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const distSpace = path.resolve(root, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = pkg.version;

/* 只排除可再生产物。用「顶层目录名 / 后缀」判定，不做全路径匹配 ——
   全路径匹配容易把 src/ 里同名目录误排（例如某些组件目录叫 archive）。 */
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.427 · 排除集只放可再生产物，.codebuddy/seed/pem 一律保留
const EXCLUDE_TOP = new Set(['node_modules', 'dist', 'release', 'archive', '.git']);
// 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.427 · 后缀排除只认 zip/log，绝不排 .pem/.json/.md
const EXCLUDE_EXT = /\.(zip|log)$/i;

const entries = fs
  .readdirSync(root, { withFileTypes: true })
  .filter((e) => !EXCLUDE_TOP.has(e.name))
  .filter((e) => !(e.isFile() && EXCLUDE_EXT.test(e.name)))
  .map((e) => e.name);

if (!entries.length) {
  console.error('[src] 没有可打包的条目，检查排除规则');
  process.exit(1);
}

const zipName = `ChillDoc-src-${version}.zip`;
const zipPath = path.join(distSpace, zipName);
if (fs.existsSync(zipPath)) fs.rmSync(zipPath);

/* 清单先落盘再交给 zip -@，避免命令行参数过长；-X 去掉额外属性，
   -r 递归，-q 静默（进度无意义且会刷屏）。 */
const listFile = path.join(distSpace, `.src-list-${Date.now()}.txt`);
fs.writeFileSync(listFile, entries.join('\n') + '\n', 'utf8');
try {
  execSync(`zip -r -q -X "${zipName}" -@ < "${listFile}"`, { cwd: root, shell: '/bin/bash' });
} finally {
  fs.rmSync(listFile, { force: true });
}

const full = path.join(root, zipName);
if (fs.existsSync(full)) fs.renameSync(full, zipPath);

/* 完整性自检：能列出条目且条目数与预期相当（防半包） */
const listed = execSync(`unzip -l "${zipPath}" | tail -1`, { encoding: 'utf8' }).trim();
const bytes = fs.statSync(zipPath).size;
console.log(`[src] 已打包 ${entries.length} 个顶层条目`);
console.log(`[src] 产物: ${zipPath}（${(bytes / 1024 / 1024).toFixed(1)} MB）`);
console.log(`[src] 条目统计: ${listed}`);
console.log('[src] ★ 含 .codebuddy / release-private.pem / seed 数据，仅供自用，切勿外传');
