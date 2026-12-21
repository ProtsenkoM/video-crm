# Video CRM

Монорепозиторий на npm workspaces. Оба приложения используют TypeScript.

| Проект              | Исходный код        | Адрес по умолчанию                      |
| ------------------- | ------------------- | --------------------------------------- |
| Next.js, App Router | `apps/web/src/app/` | [localhost:3000](http://localhost:3000) |
| NestJS              | `apps/api/src/`     | [localhost:3001](http://localhost:3001) |

Next.js хранит страницы и лейауты в `apps/web/src/app/`. Публичные ресурсы добавляйте в `apps/web/public/` по мере необходимости. В NestJS точка входа находится в `apps/api/src/main.ts`, а корневой модуль — в `apps/api/src/app.module.ts`.

Веб-приложение использует HeroUI v3 и Tailwind CSS v4. Глобальные стили подключаются через `apps/web/src/app/globals.css`; компоненты импортируются из `@heroui/react`, дополнительный провайдер не требуется.

## Локальный запуск

Требуются Node.js 24+ и npm 11+. Выполняйте команды из корня репозитория. У обоих приложений один `package-lock.json`.

Для локальной базы данных нужны Docker и Docker Compose. Запустите PostgreSQL командой `docker compose up -d postgres` и проверьте состояние командой `docker compose ps`. Подключение доступно по адресу `postgresql://video_crm:video_crm_local@localhost:5432/video_crm`. Данные сохраняются в Docker-томе `postgres_data`. Остановить контейнер можно командой `docker compose down`.

API использует PostgreSQL для пользователей и подписывает JWT ключом `JWT_SECRET` длиной не менее 32 байт. Установите переменные окружения и примените миграции до запуска приложения (пример ключа предназначен только для локальной разработки):

```sh
export DATABASE_URL='postgresql://video_crm:video_crm_local@localhost:5432/video_crm'
export JWT_SECRET='local-development-secret-at-least-32-bytes'
npm ci
npm run db:migrate -w @video-crm/api
```

`POST /auth/register` и `POST /auth/login` принимают JSON с `email` и `password` и возвращают JWT в поле `access_token`. Модуль авторизации отвечает за проверку паролей и подпись токенов, а отдельный модуль пользователей — за создание и поиск пользователей в PostgreSQL. Модули взаимодействуют через команды и запросы NestJS CQRS. При регистрации пароль хранится в виде хеша scrypt. Токен действует один час.

`GET /auth/me` требует заголовок `Authorization: Bearer <access_token>` и возвращает `id` и `email` пользователя после проверки токена и существования пользователя.

Маршруты встреч требуют заголовок `Authorization: Bearer <access_token>`. `POST /meetings` создаёт встречу по полям `title`, `date` (ISO 8601) и `participants` (массив строк); `GET /meetings` возвращает встречи текущего пользователя, а `GET /meetings/:id` — его встречу по UUID или 404. Данные хранятся в PostgreSQL и удаляются при удалении владельца.

```sh
npm ci
npm run dev
```

Веб-приложение предоставляет главную страницу `/`, регистрацию `/register` и вход `/login`. Веб-маршруты `POST /api/register` и `POST /api/login` передают данные в NestJS и сохраняют полученный JWT в HTTP-only cookie на один час; после входа пользователь переходит на главную страницу. Адрес API для веб-сервера задаётся переменной `API_URL` (по умолчанию `http://localhost:3001`); если порт API изменён, задайте соответствующий `API_URL` при запуске веб-приложения. Команды `npm run dev:web` и `npm run dev:api` запускают приложения по отдельности. Для смены порта задайте `PORT` при раздельном запуске, например `PORT=3101 npm run dev:api`.

Главная страница доступна после проверки токена через API. Она показывает email пользователя, все его встречи и до трёх последних прошедших встреч (даты и время указаны в UTC). Кнопка выхода удаляет cookie через `POST /api/logout` и открывает страницу входа.

При запуске через `npm run dev` Prettier автоматически форматирует новые и изменённые файлы по мере их сохранения. Чтобы запустить форматирование отдельно от серверов, используй `npm run format:watch`.

## Сборка и проверки

| Команда                                   | Что делает                                                             |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| `npm run build`                           | Собирает оба приложения.                                               |
| `npm start`                               | Запускает оба приложения после сборки.                                 |
| `npm run lint`                            | Проверяет оба приложения с помощью ESLint.                             |
| `npm run lint:fix`                        | Исправляет нарушения, для которых ESLint поддерживает автоисправление. |
| `npm run format` / `npm run format:check` | Форматирует файлы или проверяет их с помощью Prettier.                 |
| `npm run typecheck`                       | Проверяет типы в обоих приложениях.                                    |
| `npm test` / `npm run test:e2e`           | Запускает модульные или HTTP-тесты NestJS.                             |
| `npm run test:cov`                        | Формирует отчёт о покрытии модульными тестами.                         |
| `npm run check`                           | Запускает линтинг, проверку форматирования, типов и тесты.             |

Модульные тесты NestJS используют Jest и лежат рядом с исходным кодом в файлах `*.spec.ts`. HTTP-тесты используют Jest и Supertest и лежат в `apps/api/test/` в файлах `*.e2e-spec.ts`.

Для HTTP-тестов создайте отдельную базу и примените к ней миграции. Тесты используют `TEST_DATABASE_URL`, а если она не задана — локальную базу `video_crm_test`; `DATABASE_URL` рабочей базы они игнорируют. Тестовые пользователи удаляются после тестов.

```sh
docker compose exec -T postgres createdb -U video_crm video_crm_test
export TEST_DATABASE_URL='postgresql://video_crm:video_crm_local@localhost:5432/video_crm_test'
DATABASE_URL="$TEST_DATABASE_URL" npm run db:migrate -w @video-crm/api
npm run test:e2e -w @video-crm/api
```

Базу нужно создать только один раз. Для запуска отдельного файла: `npm run test:e2e -w @video-crm/api -- auth.e2e-spec.ts`.

После `npm ci` Husky устанавливает Git hook `pre-commit`, который запускает `npm run lint`, `npm test` и `npm run test:e2e`. Для коммита должна быть доступна отдельная тестовая база с применёнными миграциями, как описано выше.
