/** Словарь i18n главного процесса · домен menu (русский). Набор ключей совпадает с menu.zh-CN.js. */
module.exports = {
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 索引追溯：menu 域新增 exportStdTitle / migrateExportTitle / migratePickTitle（标准 Markdown 导出与迁移向导对话框标题） */
  copySel: 'Копировать «{text}»',
  noCopy: 'Нет содержимого для копирования',
  copyImage: 'Копировать изображение',
  saveImage: 'Сохранить изображение как…',
  saveImageTitle: 'Сохранить изображение как',
  imgFilter: 'Изображения',
  errImageBroken: 'Не удалось разобрать данные изображения',
  errInlineOnly: 'Поддерживаются только встроенные изображения',
  errNoWindow: 'Окно не готово',

  /* ---- Системные диалоги (сохранение / выбор каталога, фильтры расширений) ---- */
  storagePickDir: 'Выберите новый каталог хранения данных',
  storageBackupTitle: 'Полная резервная копия (база данных + проверка целостности)',
  storageRestoreTitle: 'Выберите файл резервной копии для восстановления',
  storageOpenDbTitle: 'Выберите папку с базой данных для загрузки',
  zipFilter: 'ZIP-архив',
  insertImage: 'Вставить изображение',
  imageFilter: 'Изображения',
  packExportTitle: 'Экспорт пакета документов',
  packFileName: 'ПакетДокументов_{date}',
  packFilter: 'Пакет документов (ZIP)',
  packImportTitle: 'Выберите пакет документов для импорта',
  packImportFilter: 'Пакет документов',
  backupPickDir:
    'Выберите каталог внешней резервной копии (USB-накопитель / сетевая папка / OneDrive и другие каталоги облачной синхронизации)',
  exportMdTitle: 'Экспорт Markdown',
  exportPdfTitle: 'Экспорт PDF',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 纯文本导出文案
  exportTxtTitle: 'Экспорт в текстовый файл',
  exportFileName: 'ЭкспортДокументов_{date}',
  exportDefaultTitle: 'Экспорт документов',
  mdFilter: 'Документ Markdown',
  pdfFilter: 'Документ PDF',
  // 改动追溯：Tencent Hunyuan Hy（型号 hy4flash）· Beta.450 · 新增 txt 纯文本导出文案
  txtFilter: 'Текстовый файл',
  imgFileName: 'ИзображениеДокумента_{date}',
  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 标准 Markdown 导出（12 语同步） */
  exportStdTitle: 'Экспорт стандартного Markdown',

  /* 改动追溯：Tencent Hunyuan Hy（型号 deepseek-v4.1-flash）· Beta.545 · 换机迁移向导保存对话框标题（12 语同步） */
  migrateExportTitle: 'Экспортировать пакет переноса',
  migratePickTitle: 'Выбрать пакет переноса',
};
