/** 主进程 i18n 字典 · menu 域（日本語）。键集合与 menu.zh-CN.js 一致。 */
module.exports = {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 索引追溯：menu 域新增 exportStdTitle / migrateExportTitle / migratePickTitle（标准 Markdown 导出与迁移向导对话框标题） */
  copySel: '「{text}」をコピー',
  noCopy: 'コピーできる内容がありません',
  copyImage: '画像をコピー',
  saveImage: '画像を名前を付けて保存…',
  saveImageTitle: '画像を名前を付けて保存',
  imgFilter: '画像',
  errImageBroken: '画像データを解析できません',
  errInlineOnly: 'インライン画像のみ対応しています',
  errNoWindow: 'ウィンドウの準備ができていません',

  /* ---- ネイティブダイアログ（保存/ディレクトリ選択、拡張子フィルタ）---- */
  storagePickDir: '新しいデータ保存ディレクトリを選択',
  storageBackupTitle: 'フルバックアップ（データベース + 完全性検証）',
  storageRestoreTitle: '復元するバックアップファイルを選択',
  storageOpenDbTitle: '読み込むデータベースがあるフォルダーを選択',
  zipFilter: 'ZIP アーカイブ',
  insertImage: '画像を挿入',
  imageFilter: '画像',
  packExportTitle: 'ドキュメントパックを書き出す',
  packFileName: 'ドキュメントパック_{date}',
  packFilter: 'ドキュメントパック（ZIP）',
  packImportTitle: '読み込むドキュメントパックを選択',
  packImportFilter: 'ドキュメントパック',
  backupPickDir:
    '外部バックアップディレクトリを選択（USB ドライブ / LAN 共有 / OneDrive などのクラウド同期ディレクトリを指定可）',
  exportMdTitle: 'Markdown を書き出す',
  exportPdfTitle: 'PDF を書き出す',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 纯文本导出文案
  exportTxtTitle: 'プレーンテキストをエクスポート',
  exportFileName: 'ドキュメント書き出し_{date}',
  exportDefaultTitle: 'ドキュメント書き出し',
  mdFilter: 'Markdown ドキュメント',
  pdfFilter: 'PDF ドキュメント',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 纯文本导出文案
  txtFilter: 'プレーンテキスト',
  imgFileName: 'ドキュメント画像_{date}',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 标准 Markdown 导出（12 语同步） */
  exportStdTitle: '標準 Markdown をエクスポート',

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移向导保存对话框标题（12 语同步） */
  migrateExportTitle: '移行パッケージをエクスポート',
  migratePickTitle: '移行パッケージを選択',
};
