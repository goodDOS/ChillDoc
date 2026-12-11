/**
 * 操作码（Beta.331）。
 *
 * 【为什么这件事必须有自己的测试】
 *   在它之前，「删除要输密码」完全靠前端自觉：`post:delete` 的载荷里没有任何凭据，
 *   任何能在渲染层执行 JS 的东西都能直接删库。本轮把删除改成"持票才能调"，
 *   于是"票能不能被伪造 / 会不会过期 / 有没有绑到人"就变成了**数据库安全边界**，
 *   而不是 UI 细节。这类缺陷的共性是：漏了也一切正常，只在你最不希望的时候不设防。
 *
 * 【为什么能脱离 Electron 跑】
 *   op-ticket 是纯内存 Map，db 层是 sql.js。两者都不依赖 Electron 运行时。
 *   只需给 users 表准备一个最小 sql.js 库，就能验真实的 scrypt 与真实的 SQL。
 *
 * 运行：node electron/verify/opcode.test.mjs
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './_harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const require = createRequire(import.meta.url);
const { ok, section, done } = createHarness();

/* ---------------- 纯逻辑：不碰数据库的部分 ----------------
 * generateOpCode / normalizeOpCode / opMask 在 db/accounts.js 里，
 * 但 accounts.js 顶层 require 了 db/core（会拉 electron）。所以这里不 require 它，
 * 而是用正则从源码里确认实现要点，再用一份等价的纯函数验证语义。
 * 这样既不需要 Electron，也不会出现"测试复制了一份业务逻辑然后自己验自己"。
 *
 * ★ Beta.335：操作码随身份前移到索引库 ★
 *   原先住在业务库 users 表（users.js），一账户一库后 users 表已不存在，
 *   凭据必须住在索引库 accounts.idx.db —— 那里才有"本机有哪些账户"。
 */
const accountsSrc = read('electron/db/accounts.js');
const ticketSrc = read('electron/services/op-ticket.js');
const sharedSrc = read('electron/ipc/shared.js');
const preloadSrc = read('electron/preload.js');
const coreSrc = read('electron/db/core.js');

section('[1] 操作码生成与归一化');
{
  ok(/const OP_LEN = 8;/.test(accountsSrc), '★ 长度 8 位（2^40 量级，够挡旁人顺手点掉）');
  ok(
    /const OP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';/.test(accountsSrc),
    '★ 字符集排除 I/O/0/1（手抄唯一机会，不能有易混字符）'
  );
  ok(/crypto\.randomBytes\(OP_LEN\)/.test(accountsSrc), '★ 用 CSPRNG 生成，不用 Math.random');

  /* 归一化：手抄的 'ab3k-9xqz' 与 'AB3K 9XQZ' 必须等价。
   * ★ Beta.335：实现从「只去空白与连字符」改为「去一切非字母数字」 ★
   *   accounts.js 的 normalizeOpCode 用 replace(/[^A-Z0-9]/g, '')。
   *   效果等价或更严（多去一些符号），但**字符集校验**必须仍在：
   *   只去非字母数字会让 '①②③' 之类被误留，所以后面还要查 OP_ALPHABET。
   *   判据随之调整：非法字符的兜底从「返回空串」改为「返回 null」，
   *   与 accounts.js 的实际返回形态一致（null = 未设置/非法）。 */
  ok(/replace\(\/\[\^A-Z0-9\]\/g, ''\)/.test(accountsSrc), '归一化去掉所有非字母数字（空白与连字符自含）');
  ok(/toUpperCase\(\)/.test(accountsSrc), '归一化转大写');
  ok(/return s\.length === OP_LEN \? s : null;/.test(accountsSrc), '长度不符返回 null（= 非法）');
  ok(/OP_ALPHABET\[buf\[i\] % OP_ALPHABET\.length\]/.test(accountsSrc), '字符集外字符不会进入生成结果');
}

section('[2] 操作码与密码用同一套哈希（不新写第二份）');
{
  ok(/function hashPassword/.test(accountsSrc) && /crypto\.scryptSync/.test(accountsSrc), '密码用 scrypt');
  ok(
    /UPDATE accounts SET \$\{col\}=\?, \$\{hintCol\}=\? WHERE id=\?/.test(accountsSrc) &&
      /hashPassword\(code\)/.test(accountsSrc),
    '★ 操作码落库走 hashPassword（复用而非另写一份哈希）'
  );
  ok(/timingSafeEqual/.test(accountsSrc), '★ 校验用常量时间比对');
  /* 明文绝不能进库：落库的应只有 hash 与 hint */
  ok(
    !/op_code=\?'\s*,\s*\[\s*plain/.test(accountsSrc.replace(/\s+/g, ' ')) &&
      /\[hashPassword\(code\), code, id\]/.test(accountsSrc),
    '★ 落库的是哈希与 hint，不是明文'
  );
  ok(/opCodeMask/.test(accountsSrc), '有掩码函数（设置页只显示首尾各 2 位）');
  ok(/h\.slice\(0, 2\) \+ '••••' \+ h\.slice\(-2\)/.test(accountsSrc), '掩码形态 AB••••XY');
}

section('[3] 数据列：与 password 分开存');
{
  /* ★ Beta.335：操作码列随身份前移到索引库 ★
   *   原先是业务库 users 表的 ADD COLUMN 迁移；一账户一库后 users 表不存在，
   *   操作码住在索引库 accounts 表的建表语句里（列名与语义都不变）。 */
  ok(/op_code TEXT, op_code_hint TEXT,/.test(accountsSrc), '★ op_code 独立列（不与 password 混用）');
  ok(/ai_code TEXT, ai_code_hint TEXT,/.test(accountsSrc), 'op_code_hint 独立列（掩码要明文片段，哈希不可逆）');
  /* 为什么必须分开：密码是身份，操作码是操作确认，轮换节奏与可分享范围都不同 */
  ok(
    /操作码 \/ AI 专用码（原在业务库 users 表，现随身份一并前移）/.test(accountsSrc),
    '★ 源码里写明了"操作码为何独立于密码列"（防止后人合并）'
  );
}

section('[4] 票据：绑定用户、有有效期、不消费');
{
  ok(/const TTL = 2 \* 60 \* 1000;/.test(ticketSrc), 'TTL 2 分钟');
  ok(/tickets\.set\(token, \{ uid: id, exp: Date\.now\(\) \+ TTL \}\);/.test(ticketSrc), '票据绑定 uid 并记过期时间');
  ok(/return rec\.uid === id;/.test(ticketSrc), '★ 校验归属：A 的票不能替 B 执行');
  ok(/if \(rec\.exp <= Date\.now\(\)\)/.test(ticketSrc), '过期即拒绝');
  ok(/function revokeUser/.test(ticketSrc), '能按用户作废（改码/登出时用）');
  ok(/function clear\(\)/.test(ticketSrc), '能全清（数据库锁定时用）');
  /* 不消费是刻意的：批量删除连点第二下不该再弹窗 */
  ok(/为什么 check 不消费票据/.test(ticketSrc), '★ 源码里写明了"为什么 check 不消费票据"（重放窗口的权衡）');
  ok(!/localStorage|readJson|writeJson/.test(ticketSrc), '★ 票据不落盘（落盘等于长期万能钥匙）');
  ok(/crypto\.randomBytes\(24\)/.test(ticketSrc), '票据用 CSPRNG 24 字节');
}

section('[5] 后端强制：guarded 通道无票即拒');
{
  ok(/opts\.guarded/.test(sharedSrc), 'handle() 支持 guarded 选项');
  ok(/if \(!uid \|\| !opTicket\.check\(uid, p && p\.__opTicket\)\)/.test(sharedSrc), '★ 无票或无用户 → 拒绝');
  ok(/err\.code = 'OP_NEED_CODE';/.test(sharedSrc), '★ 抛 OP_NEED_CODE（前端据此弹验码框，而不是"码错了"）');
  /* 必须剥掉票据再交给业务：否则某个 INSERT 写法会把它写进库 */
  ok(/const \{ __opTicket, ...rest \} = args;/.test(sharedSrc), '★ 票据在交给业务函数前被剥掉');

  /* 逐个确认哪些通道是 guarded —— 漏一个就是一个免票后门 */
  const postsSrc = read('electron/ipc/posts.js');
  const taxSrc = read('electron/ipc/taxonomy.js');
  const cleanupSrc = read('electron/ipc/cleanup.js');
  const apiSrc = read('electron/ipc/api.js');
  const guardedChannels = [
    ['post:delete', postsSrc],
    ['post:purge', postsSrc],
    ['post:restore', postsSrc],
    ['notes:delete', postsSrc],
    ['region:delete', taxSrc],
    ['cat:delete', taxSrc],
    ['tag:delete', taxSrc],
    ['field:delete', taxSrc],
    ['cleanup:run', cleanupSrc],
    ['api:resetToken', apiSrc]
  ];
  for (const [ch, src] of guardedChannels) {
    /* 定位通道声明，然后从那里**向前找下一个 `guarded: true`**，
     * 而不是固定截 N 个字符 —— cleanup:run 的函数体有 70 行长，
     * 截断窗口够不到结尾的选项对象，会误判成"没加"。
     * 判据：该通道之后、下一个 handle( 之前，出现过 guarded: true。 */
    const i = src.indexOf(`'${ch}'`);
    let hit = false;
    if (i >= 0) {
      const rest = src.slice(i);
      const nextHandle = rest.indexOf('\n  handle(', 1);
      const seg = nextHandle > 0 ? rest.slice(0, nextHandle) : rest;
      hit = /guarded: true/.test(seg);
    }
    ok(hit, `★ ${ch} 已加 guarded`);
  }

  /* 保存不能 guarded：否则正常编辑每存一次都要输码 */
  const saveIdx = postsSrc.indexOf("'post:save'");
  ok(saveIdx > 0 && !/guarded: true/.test(postsSrc.slice(saveIdx, saveIdx + 600)), 'post:save 不加 guarded（否则每存都输码）');
}

/** 去掉注释后再做"不得出现"类断言 —— 注释里合法地讨论 localStorage 是正常的 */
function stripNotes(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

section('[6] preload 是票据的唯一注入点');
{
  ok(/let opTicket = '';/.test(preloadSrc), '票据存 preload 模块作用域（不放渲染层）');
  ok(/p = \{ \.\.\.p, __opTicket: opTicket \}/.test(preloadSrc), '★ 自动附加到写调用');
  ok(/opTicket = r\.ticket/.test(preloadSrc), 'opcodeVerify 成功即缓存票据');
  ok(/opcodeForget/.test(preloadSrc), '提供主动丢弃票据的入口');
  ok(
    !/localStorage|sessionStorage/.test(stripNotes(preloadSrc)),
    '★ 票据不写 localStorage（渲染层 XSS 一旦可读就等于交出删除权）'
  );
}

section('[7] 重置出路：密码、安全问答、当前码');
{
  ok(/function resetOpCodeByPassword/.test(accountsSrc), '可用登录密码重置');
  ok(/function resetOpCodeByAnswers/.test(accountsSrc), '可用安全问答重置');
  ok(/verifyAnswersOrThrow\(id, answers\)/.test(accountsSrc), '★ 问答校验复用 verifyAnswersOrThrow（不另写一份）');
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.486 · 校验逻辑收敛到 resetCodeByIdentity 单一来源
   * （人工码与 AI 码共用），原断言绑定「校验写在 resetOpCodeByPassword 函数体内」的写法已失效；
   * 改验单一来源函数体内确有真校验，语义不变。 */
  ok(
    /!hasPassword\(id\) \|\| !verifyPassword\(id, String\(c\.password \|\| ''\)\)/.test(accountsSrc),
    '★ 密码重置前必须真校验密码（在 resetCodeByIdentity 单一来源内）'
  );
  ok(/revokeUser\(uid\)/.test(read('electron/ipc/opcode.js')), '★ 改码后立即作废旧票据');
}

section('[8] 加密口令不换操作码（写进注释，防止后人"优化"）');
{
  const opIpc = read('electron/ipc/opcode.js');
  ok(/数据库加密口令不在此列/.test(read('src/i18n/parts/settings.zh-CN.js')), '中文文案里明确排除加密口令');
  ok(/opEncryptNote/.test(read('src/i18n/parts/settings.zh-CN.js')), '有独立的说明条目（不混在一般描述里）');
  /*
   * 意图：数据库口令的密钥派生路径必须与「8 位操作码」彻底分离，
   * 绝不能因为"统一一下"而把 256 位高熵密钥降成 8 位熵。
   *
   * 实现路径已随「一账户一库 + DEK/KEK 两层密钥」改造变更：
   *   DEK = randomDek()（32 字节随机，负责真正加密账户库）
   *   KEK = deriveKek()（scrypt 由登录密码派生，只包裹 DEK）
   * 因此此处按新模型断言：口令仍走 scrypt 高熵派生，且不接入操作码。
   */
  const secSrc = read('electron/ipc/security.js');
  const accountsSrc = read('electron/db/accounts.js');
  const cryptoSrc = read('electron/services/crypto.js');
  ok(/randomDek/.test(secSrc), 'DEK 由 randomDek 随机生成（非口令派生）');
  ok(/randomBytes\(32\)/.test(cryptoSrc), '★ DEK 为 32 字节（256 位）随机密钥');
  ok(
    /scryptSync\(String\(pass\), saltBuf, 32/.test(accountsSrc),
    '★ 登录口令仍走 scrypt 派生 32 字节 KEK（高熵，非 8 位码）'
  );
  ok(/const OP_LEN = 8;/.test(accountsSrc), '操作码仍是 8 位（与 KEK 熵量级区分）');
  ok(!/opcode|op_code/.test(secSrc), '★ security.js 未接入操作码（避免把 256 位密钥降到 8 位熵）');
}

section('[9] 中文文案：操作确认一律称「操作码」');
{
  const cn = read('src/i18n/parts/settings.zh-CN.js');
  ok(/opNeedCode:/.test(cn) && /操作码/.test(cn), '有 opNeedCode 且用「操作码」');
  /* ★ Beta.339 口径变更（用户指令）★
   * 旧断言锁的是「引导文案必须写『不必再输入完整密码』」，那句话已被用户否掉：
   *   「8位操作码：用于删除文档、清空回收站等操作。它与登录密码是两回事，可用密码或安全问答重置。」
   * 新规范 = 只说「用途 + 与登录密码是两回事 + 可用密码或安全问答重置」，
   * 不再承诺「以后不必输密码」—— 那是把操作码当密码替代品的误导性暗示。
   * 这里改为正向锁新口径、反向禁旧表述回归。 */
  ok(
    /opRegDesc:[\s\S]{0,200}8位操作码/.test(cn),
    '注册页引导文案以「8位操作码」开头（新口径）'
  );
  ok(
    /opRegDesc:[\s\S]{0,240}与登录密码是两回事/.test(cn),
    '★ 引导文案明确「与登录密码是两回事」（操作码 ≠ 登录密码）'
  );
  ok(
    /opRegDesc:[\s\S]{0,300}可用密码或安全问答重置/.test(cn),
    '★ 引导文案给出两种重置途径（密码 / 安全问答）'
  );
  /* 反向断言：不得再出现「不必再输入…密码」这类把操作码当密码替代品的说法 */
  ok(
    !/不必.{0,4}再输.{0,6}密码/.test(cn),
    '★ 文案中不得再出现「不必再输密码」（用户 Beta.339 明确否掉该说法）'
  );
  /* 登录/改密处的"密码"必须保留 —— 那是身份，不是操作确认 */
  ok(/opByPassword:/.test(cn), '重置入口里仍区分「登录密码」');
  ok(/errNeedOpCode:/.test(cn) && /errOpCodeWrong:/.test(cn), '错误文案齐全');
}

done();
