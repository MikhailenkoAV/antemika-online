# Антемика

Сайт издательства. React, TypeScript, Vite. Для локальной работы: `npm install`, `npm run dev`, `npm run build`.

## CMS
Основной рабочий источник редакционных данных — Google Drive и Google Sheets. [Инструкция администратора CMS](docs/cms-admin.md). [Предпубликационный контроль и восстановление](docs/prepublication-and-rollback.md).

Рабочая ветка: development/v0.14.10. До отдельного решения владельца не объединять с main, не включать CMS_LIVE, не запускать развёртывание. При наличии src/generated/cms.json сборка использует исключительно CMS; без него используется старый статический каталог src/games/. Старый каталог — не редакционный источник CMS. Не размещать рабочие файлы, реальные черновые пакеты или секреты в публичном репозитории.

Проверка: `node --test scripts/cms/*.test.mjs`, GitHub Actions CMS integration tests и CMS preview. Для сборки из CMS после npm run build: `node scripts/cms/validate-dist.mjs`.
