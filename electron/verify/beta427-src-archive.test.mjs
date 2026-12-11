/**
 * 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.427 · 新建契约：自用源码包的内容取舍
 *
 * 自用源码包（`npm run pack:src` → `../ChillDoc-src-<version>.zip`）与
 * 公开仓库、Windows 免安装产物是**三件不同的事**，最容易被后人混淆：
 *
 *   npm run pack        → release/*.zip，最终用户运行；不含源码，也不含私钥
 *   npm run pack:src    → 源码包，自己续开发；**必须含**私钥与私有规矩
 *   公开仓库            → 白名单，**禁止**私钥 / .codebuddy / 种子数据
 *
 * 本条契约锁的是第二者。用户 2026-12-01 明确「全部包含」（私钥、私有规矩、种子数据都要），
 * 但同时要求「不包含 node_modules 与构建产物」。
 *
 * 为什么必须用契约守住：排除规则一旦被顺手写宽（比如为了减体积把 seed-data 也排除），
 * 换机器后就丢了真实物理地址数据与发布方私钥，且**打包时毫无提示**，只有到下次续编程才炸。
 */
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { createHarness } from './_harness.mjs';
import { stripCmt } from './_attribution.mjs';

const { ok, section, done } = createHarness();
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');

section('1. 脚本存在且可从 npm 调用');
{
  const pkg = JSON.parse(read('package.json'));
  ok(typeof pkg.scripts['pack:src'] === 'string', '★ package.json 有 pack:src 脚本');
  ok(/build-src-archive\.mjs/.test(pkg.scripts['pack:src'] || ''), '★ 指向 scripts/build-src-archive.mjs');
  ok(typeof pkg.scripts.pack === 'string' && /build-win-unpacked/.test(pkg.scripts.pack),
    '原有 pack（exe 产物）未被顶掉 —— 两个脚本职责不同，不能合并');
}

section('2. 排除项：只排可再生产物');
{
  const src = stripCmt(read('scripts/build-src-archive.mjs'));
  ok(/node_modules/.test(src) && /dist/.test(src) && /release/.test(src),
    '★ 排除 node_modules / dist / release（依赖与构建产物，可再生产）');
  ok(/archive/.test(src), '排除 archive（历史归档）');
  ok(/\.git['"]/.test(src) || /'\.git'/.test(src), '排除 .git（自用备份不需要版本历史，且体积大）');
  /* 反向断言：不能把源码目录也排掉 —— 排除项是「顶层名精确匹配」，
     不是子串匹配，否则 src 下任何叫 archive 的目录都会被误排。 */
  ok(/EXCLUDE_TOP\.has\(e\.name\)/.test(src), '★ 排除按「顶层名精确匹配」，不是全路径子串（否则 src 下同名目录会被误排）');
}

section('3. 必须包含：私有内容一项都不能少');
{
  const src = stripCmt(read('scripts/build-src-archive.mjs'));
  /* 脚本靠「不排除即可」包含它们，故断言脚本里**没有**把它们写进排除集 */
  const exTop = /const EXCLUDE_TOP = new Set\(\[([^\]]*)\]\)/.exec(src);
  const excluded = exTop ? exTop[1] : '';
  for (const must of ['.codebuddy', 'seed-data', 'release-private.pem', 'src', 'electron', 'scripts', 'docs']) {
    ok(!excluded.includes(must), `★ ${must} 不在排除集里（自用包必须包含）`);
  }
  ok(!/release-private/.test(excluded), '★ 发布方私钥没被排除（换机器要继续打包，不能丢）');
  /* ★ 排除后缀只有 zip / log —— 别把 .pem / .json / .md 顺手排掉。
     断言必须**逐个负面检查后缀字面量**，不能只断言「正则里没有这些词」：
     把 /(zip|log)$/i 改成 /(zip|log|pem)$/i 时，旧写法照样绿（实测假绿）。 */
  const exExt = /const EXCLUDE_EXT = ([^;]+);/.exec(src);
  ok(!!exExt, '★ 能找到 EXCLUDE_EXT 定义（后缀排除的唯一定义处）');
  for (const bad of ['pem', 'json', 'md', 'js', 'vue', 'css', 'html']) {
    ok(exExt && !new RegExp(`\\b${bad}\\b`).test(exExt[1]), `★ 后缀排除不含 .${bad}（否则自用包丢源码 / 私钥）`);
  }
  ok(exExt && /zip/.test(exExt[1]) && /log/.test(exExt[1]), '★ 后缀排除确实包含 zip 与 log');
}

section('4. 产物落点与命名');
{
  const src = stripCmt(read('scripts/build-src-archive.mjs'));
  ok(/distSpace/.test(src) && /path\.resolve\(root, '\.\.'\)/.test(src),
    '★ 产物落在产物空间（项目根上一级），与其它 Beta 产物同目录');
  ok(/ChillDoc-src-\$\{version\}\.zip/.test(src) || /ChillDoc-src-/.test(src),
    '★ 命名带 src 与版本号：ChillDoc-src-<version>.zip（与 exe 产物一眼可分）');
  ok(/rmSync\(zipPath\)/.test(src) || /unlink/.test(src),
    '同名旧包会先删除（避免 zip 追加进旧包、体积越打越大）');
}

section('5. 安全提示与技术约束');
{
  const srcRaw = read('scripts/build-src-archive.mjs');
  /* ★ 不能只在整份源码里 grep「切勿外传」——脚本里有两处（文件头注释 + 运行时 console.log），
     删掉运行时那行后文件头还在，断言照样绿（实测假绿）。
     改为分别锚定：① 运行时输出行（用户真正会看到的）；② 文件头说明。 */
  ok(/console\.log\(\s*['"`][^'"`]*切勿外传/.test(srcRaw) || /切勿外传[^'"`]*['"`]\s*\)/.test(srcRaw),
    '★ 运行时输出里带「切勿外传」提示（打包时用户真的会看到）');
  ok(/仅供自用|不能外传|切勿外传/.test(srcRaw), '★ 脚本说明里交代了「仅自用」');
  const strip = stripCmt(srcRaw);
  ok(/仅供自用|。{0,1}\s*切勿外传/.test(srcRaw) && /自用包/.test(srcRaw),
    '★ 注释交代了「自用包 vs 公开仓库」的区别（后者禁止这些内容）');
  ok(/zip -r -q -X/.test(strip) || /-r .*-q|-q .*-r/.test(strip), '用 zip 递归打包，-X 去额外属性（跨机解压更干净）');
}

done();
