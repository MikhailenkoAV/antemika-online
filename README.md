# Антемика

Сайт издательства. React, TypeScript, Vite. `npm install`, `npm run dev`, `npm run build`. Публикация через GitHub Actions при обновлении main. Страницы игр и новости пока содержат предварительные материалы. Онлайн-игры не реализованы.

## Каталог
Добавьте JSON-файл в `src/games/` с уникальным slug, name, desc, symbol, status, kind. Необязательные поля: order, players, age, duration, description, features, gallery, rules, printAndPlay, online. Пути материалов относительно public. Маршруты генерируются при сборке.
