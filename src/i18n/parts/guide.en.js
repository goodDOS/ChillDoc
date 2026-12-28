/** Software Guide page (formal documentation style) */
export default {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.544 · 索引追溯：局域共享说明补「浏览器读取」口径（默认说明页，可开启分享链接在浏览器查看） */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 索引追溯：本域批量文案（键密集、多行值折行，注释贴不住），改动由本行索引承载。 */
  /* 改动追溯：Tencent Hunyuan Hy（型号 hy4std）· Beta.498 · 索引追溯：改名 Software Guide → Help + 修正 pwAiCodeBody 功能错误等文案纰漏，键密集由本行索引承载。 */
  title: 'Help',
  subtitle: 'ChillDoc · Features and usage guide',
  introTitle: 'Product overview',
  introP1:
    'ChillDoc is a single-machine, offline document workstation for small teams and individuals. All business data is stored in a single SQLite file on the local machine. Every feature remains fully available without a network connection, and data can be migrated by moving the data directory as a whole.',
  introP2:
    'This software does not provide cloud storage, cloud account sync, online collaboration or AI summarization, and the program itself contains no cloud-sync or automatic remote-upload feature. The only exception is the "AI operation code": if you choose to enable it and type the code into an AI chat window, that code leaves this machine — an explicit user action, not something the program does automatically. Apart from that, data stays on this machine by default.',
  scopeTitle: 'Scope of use',
  scopeYes: 'Suitable for',
  scopeYesBody:
    'Document management scenarios that require long-term archiving, structured retrieval and verifiable audit trails for individuals and small teams: two-level archiving (Region → Category), global tags, six custom field types, rich text entry with inline base64 images, historical version snapshots and full-version restore, full-text search and in-page find, a SHA-256 hash-chained audit log for all operations, and optional AES-256-GCM transparent encryption. Devices on the same LAN can browse shared regions read-only through LAN Sharing.',
  scopeNo: 'Not suitable for',
  scopeNoBody:
    'This software is not intended for simultaneous multi-user editing, mobile access, publishing public links, or managing large image asset libraries. Version comparison covers text only; image and layout changes are outside its scope. The program contains no cloud-sync feature.',
  scopeVerdictLabel: 'Selection guide: ',
  scopeVerdict:
    'If the core requirement is "several people editing the same document online at once", this software does not fit. If the core requirement is "important documents stored safely on this machine, openable at any time, usable offline", it does.',
  featuresTitle: 'Features',
  f1Title: 'Two-level archiving and global tags',
  f1Body:
    'Documents belong to exactly two levels: Region → Category. There is no third level. Tags are defined globally and attach horizontally across the hierarchy to express document state (in progress, pending review, voided), not ownership. Regions and categories each carry a unique code, enforced by both application-level duplicate checks and a database unique index.',
  f1Limit:
    'Limitation: the archiving depth is fixed at two levels. Users accustomed to deeply nested folders will need to adjust.',
  f2Title: 'Rich text entry with images',
  f2Body:
    'A Tiptap (ProseMirror) based editor supporting paragraphs, headings, lists, quotes, dividers, code blocks, inline code and strikethrough, with transaction-level undo/redo. Editing is deliberately limited to the subset expressible in Markdown, so what you see is what you export. Images are inlined into the body as base64, producing no separate files, so backing up the database file backs up all content including images. Content is sanitized on write through a sanitize-html allowlist and again through DOMPurify on display.',
  f2Limit:
    'Limitation: image bytes count directly against the database file, so a large number of images grows the file accordingly.',
  f3Title: 'Six custom field types',
  f3Body:
    'Text, long text, number, date, dropdown and link. Field definitions are global: create once and reuse in every category, with no per-category configuration.',
  f3Limit:
    'Limitation: field definitions apply to all categories, so fields unused in a particular category still appear in its entry form.',
  f4Title: 'Full-text search and filters',
  f4Body:
    'Keyword search covers title, body, field values and author, with highlighted results. Multi-condition filters can be combined by region, category, tag, author, date range, field value and source. The document detail page supports Ctrl+F in-page find, scoped to the title, field data and body.',
  f4Limit: 'Limitation: keyword search does not match tag names; use the filter bar for tags.',
  f5Title: 'Version history and restore',
  f5Body:
    'Every save creates a historical snapshot. Any past version can be previewed and restored in one click. You can also compare a past version against the current content field by field, with additions, deletions and edits marked. The latest version is the current saved content and comparing it with itself is always "identical", so the latest version cannot be used as a comparison source — pick an earlier one.',
  f5Limit:
    'Limitation: comparison covers text only; image and layout changes are not visible. A snapshot is taken on every save, whether or not content actually changed.',
  f6Title: 'Transparent encryption and verifiable audit',
  f6Body: 'The account database file (archive.db) is encrypted with AES-256-GCM. The encryption key is derived from your login password via scrypt (N=16384) and then wrapped; every account has its own key. Key operations are written into a SHA-256 hash chain with a genesis block, so a single verification confirms whether data has been altered.',
  f6Limit: 'Note: ① New accounts are encrypted by default — nothing to set up; to store the file in plaintext instead, turn it off under Settings → Data Encryption. ② The key is derived from your login password, so forgetting it does not lock the data out: reset the password with the three security questions and the same key gets re-wrapped.',
  f7Title: 'Automatic backup',
  f7Body:
    'Back up the database daily or weekly to a directory of your choice, with an optional backup on exit. Backups keep the most recent 5 files and rotate automatically.',
  f7Limit: 'Note: automatic backup is off by default. It is recommended to enable it during initial setup.',
  f8Title: 'Read-only LAN sharing',
  f8Body:
    'Devices on the same network segment that install this software and open LAN Sharing will discover the sharing source automatically (a beacon is broadcast every 5 seconds; no address needs to be shared manually; if the peer does not appear in the list, click "Rediscover" to refresh manually). Shared content is read-only and supports search and in-page find. Drafts, templates and the recycle bin are never shared.',
  f8Limit:
    'Limitation: sharing is read-only and peers cannot modify your data. Peers are not allowed to copy documents by default; enable "Allow copy to this device" under My Sharing to permit it. By default the sharing service has no web interface — opening the address in a browser only shows an information page; after enabling "Allow browser reading by others" under My Sharing, the generated share link lets others read shared documents in a browser.',
  f9Title: 'Single-file migration',
  f9Body:
    'Export documents as a .chilldocpack file (ZIP with manifest, checksums and signature) containing body, images, fields, tags, regions and categories. Import matches duplicates by title, region and category, with skip, merge, create-new and no-dedup strategies.',
  f9Limit: 'Limitation: pack size grows with inline images. Check the size before transferring.',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash-free）· Beta.426 · 删除 rainblue：主题数回到 9，标题与正文同步改为九套
  f10Title: 'Nine visual themes',
  f10Body:
    'Six built-in color schemes (Business Light, Business Dark, Wireframe, Forest, Latte, Aqua), two tribute themes CS1.6 and Half-Life, and one muted dark scheme, Blue Dusk · Morandi, with a cool blue-grey base and warm afterglow gold. Switching is instant.',
  f10Limit: 'Limitation: themes do not follow the system light/dark setting; selection is manual.',
  passwordTitle: 'Account password, operation code and encryption key',
  pwAccount: 'Account password',
  pwAccountBody:
    'The credential used to sign in to this software. If forgotten, it can be reset directly by answering the three security questions set during registration. Make sure those answers are recorded and memorable.',
  pwOpCode:
    'Operation code',
  pwOpCodeBody:
    'The confirmation credential for destructive actions, 8 alphanumeric characters. It answers "should this step really run", which is a different question from who you are: you can hand the code to a colleague to clear a batch of documents without giving away your sign-in password. The full code is shown only once when generated; afterwards only the first and last two characters are visible. If forgotten, reset it with your sign-in password or security questions.',
  pwAiCode:
    'AI operation code',
  pwAiCodeBody:
    'Optional, off by default. Used by AI clients through the local MCP endpoint, and independent of the code above. You enable it by reading the risk notice in Settings, entering this dedicated code yourself and ticking the acknowledgement; resetting is also done manually in Settings — the program never generates or injects it automatically. Once enabled, the AI can use it to create, modify and delete documents, manage regions, categories, tags, fields, notes and reminders, and export sites. Even with the code, destructive actions still require a one-time confirmation ticket approved by you in the UI, the full-access debug mode cannot bypass this, and switching databases is never permitted. Because you must type the code into the chat window, it will leave this computer; if it leaks, just reset it manually in Settings and your own password and operation code stay unaffected.',
  pwDb: 'Account database encryption key',
  pwDbBody: "The program generates a random key per account and uses it to encrypt that account's own database file. It is derived from your login password via scrypt and then wrapped, so there is nothing extra to memorise or keep safe; changing your password only re-wraps the key instead of re-encrypting the whole database. The account database can only become unopenable when both the password and the security questions are lost.",
  pwNote:
    'This software has no first-run onboarding wizard. After installation, the first screen is the sign-in / registration page; complete account registration to enter the main interface.',
  startTitle: 'Getting started',
  s1: 'Register an account. The first screen is the sign-in page. Registration requires a username, a password, three security questions (used for password recovery) and an operation code (used to confirm sensitive actions such as deletions). There is no onboarding wizard.',
  s2: 'Check the encryption state. New accounts are encrypted by default, so there is nothing extra to configure; to keep the file in plaintext instead, turn encryption off under Settings → Data Encryption. The key is derived from your login password and can be restored through the security questions.',
  s3: 'Create your first region and set its code. The code is required and unique across the database (e.g. HR, FIN). It appears in document numbers and exported packs, so keep it consistent.',
  s4: 'Create categories under the region. Category codes are unique as well. The archiving skeleton is now in place — note that the depth is fixed at two levels.',
  s5: 'Plan your tag set. Tags are shared globally. Name them by document stage rather than by ownership.',
  s6: 'Define the fields you need. Open Taxonomy and create definitions such as contract number, signing date or amount. Fields are global and reusable.',
  s7: 'Write your first document. Click New under a region or category, fill in the title, compose the body, insert images and fill in fields. A historical snapshot is created on save.',
  s8: 'Learn the two search modes. Use the top search box for keyword search combined with filters; use Ctrl+F on the detail page to locate text within a long document.',
  s9: 'Turn on automatic backup. Go to Settings → Data, enable automatic backup and choose a directory. This option is off by default and should be configured early.',
  s10: 'Enable LAN sharing if needed. Open LAN Sharing, turn on the sharing switch and select target regions. Devices on the same network segment discover this machine automatically; the access token is enabled by default, and peers must enter the token once manually before they can browse read-only. Turning off "Require access token to connect" allows one-click connection, but then any device on the segment can connect — choose carefully.',
  tamperTitle: 'Program integrity protection',
  tamperIntro:
    'This software performs two layers of verification on whether program files have been modified. Their triggers and responses differ, so please distinguish between them:',
  tamperLayer1: 'Core layer',
  tamperLayer1Body:
    'Program code (UI, business logic and entry scripts) is packaged inside resources\\app.asar. Its fingerprint is embedded in the executable ChillDoc.exe itself and verified by the Electron runtime at the earliest stage of startup, before any business code runs; this software cannot intercept or report it. If verification fails, the result is a double-click with no window and an immediate process exit. This is an intentional hard failure of the core layer: "exits instantly with no window" is the signal that the main program has been modified.',
  tamperLayer2: 'Auxiliary layer',
  tamperLayer2Body:
    'A small number of files that cannot be packaged (such as the database engine\'s WebAssembly modules) live under resources\\app.asar.unpacked. This software compares them item by item against the signature manifest on every startup. On a mismatch it will: ① show a persistent banner at the top of the UI (collapsible); ② write to the audit log once per startup, with no automatic clearing; ③ provide diagnostic detail including file names, original hashes and current hashes. This layer does not affect write permission; data writability is determined independently by "data file integrity". The two checks are deliberately separated.',
  tamperNote:
    'Boundary of protection: the core layer is guaranteed inside the executable — a modified program cannot start. The auxiliary layer records evidence of tampering rather than preventing it absolutely; it defends against accidental changes, silent modification by security software and mistaken replacement. If both the files and the signature manifest are altered, bypass is theoretically possible, but it will leave a record in the audit chain.',
  crashTitle: 'Startup troubleshooting',
  c1: 'First identify the symptom. No window at all and the process disappears immediately, see step 2. A window appears with an in-app prompt, follow the path described in that prompt.',
  c2: '"Exits instantly with no window" means the program core was modified or files are corrupted. The most common cause is security software quarantining, scanning or byte-modifying ChillDoc.exe or app.asar; incomplete installation or disk write errors are also possible.',
  c3: 'The remedy is to reinstall. Obtain a package from the official channel and install over the same location. Data is not stored in the program directory, so overwriting the installation does not affect it. If security software repeatedly blocks the process, add the program directory to its allowlist and reinstall.',
  c4: 'Why there is no dialog for this layer: the check runs before business code and is behavior internal to the executable, so this software has no opportunity to insert a prompt. This guide page is that prompt.',
  c5: 'Log location: when the program starts normally, logs are written to {dir} as app-2026-10-17.log, rotated daily and kept for 7 days (copy the full path shown above, or click "Open log directory" under Settings → Run log). Note that the log directory sits alongside the data directory, not inside it. The first few lines of startup contain "Program file self-check: passed / disabled / failed", which is the auxiliary layer result.',
  unfitTitle: 'When not to use this software',
  unfitLead: 'If any of the following applies, consider a different tool:',
  u1: 'You need several people editing the same document simultaneously. This is a single-user workstation; read-only sharing is the ceiling and there is no real-time collaboration.',
  u2: 'You need access from phones or tablets. This is a desktop application. LAN sharing is for computers running the same software; it is not a web page and has no mobile client.',
  u3: 'You need a public link for customers. Sharing is limited to the local network segment and can be switched off, so it is unsuitable for external publishing.',
  u4: 'You need to manage tens of thousands of images. Images are stored inline and the database keeps growing; use a dedicated asset management tool.',
  u5: 'Your team cannot accept data living on a single machine. That is a design premise of this software, with no middle ground.',
  coda: 'If your documents need to be stored safely on this machine for the long term, openable at any time and unaffected by network outages, this software is built for exactly that.',
  tail: 'This page is updated with each release. Runtime environment, open-source components and license terms are documented on the About page. This is a test build; features and documentation may continue to change.'
,
  tocTitle: 'Table of contents',
};
