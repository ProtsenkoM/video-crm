# Next.js Guidelines

## Project Structure

- Put routes and layouts in `src/app/`. Use App Router conventions such as `page.tsx` and `layout.tsx`.
- Keep components specific to a route near that route. Use the `@/` alias for imports from `src/`.
- Put publicly served static assets in `public/`.
- Registration and login live at `src/app/register/` and `src/app/login/`. Their web API routes in `src/app/api/register/` and `src/app/api/login/` forward requests to the NestJS API using `API_URL` (default `http://localhost:3001`) and store the JWT in an HTTP-only cookie. Successful login navigates to the root page.
- The root page verifies the cookie through `GET /auth/me` and loads `GET /meetings` server-side with the bearer token. It displays all meetings and up to three most recent past meetings; dates are displayed in UTC. `POST /api/logout` clears the cookie and redirects to login.

- `/meetings/[id]` проверяет сессию, получает встречу и метаданные записи; клиентский компонент показывает форму загрузки или плеер и скачивание. Маршруты `src/app/api/meetings/[id]/recording/` потоково передают файлы в API и обратно, пересылают JWT из HTTP-only cookie и заголовки диапазона и скачивания, запрещают кеширование. Проверка на целевом хостинге отложена; локальному API нужны `RECORDINGS_DIR` и `ffprobe`.
- На странице встречи статус транскрибации берётся из метаданных записи; клиент опрашивает тот же защищённый маршрут каждые пять секунд до конечного состояния или потери доступа и отменяет запрос при уходе со страницы.
- Браузерные E2E-тесты Playwright находятся в `e2e/*.spec.ts`. Они используют тестовую базу `TEST_DATABASE_URL`, запускают API и веб на портах 3211 и 3210 и подменяют проверку видео заглушкой. Проверки реальных `ffmpeg` и `ffprobe`, воспроизведения и передачи файла размером 1 ГБ отложены; команды и подготовка базы описаны в README.

## Implementation

- Keep components on the server by default. Add `'use client'` where a component needs state, event handlers, or browser APIs.
- Follow the repository's Prettier configuration and the Next.js ESLint rules in `eslint.config.mjs`.
- For work involving HeroUI components, consult the repository's [HeroUI React skill](../../.agents/skills/heroui-react/SKILL.md).
- For every frontend change, visually test the affected behavior in the running application using Playwright MCP and review the change using the [UI/UX Pro Max skill](../../.agents/skills/ui-ux-pro-max/SKILL.md). Check relevant screen sizes and interaction states; if visual testing is blocked, report what could not be verified and why.
- HeroUI v3 uses Tailwind CSS v4 and `@heroui/styles` imported in `src/app/globals.css`; the root layout loads these styles. No HeroUI provider is required.

## Commands

Run these commands from the repository root.

- `npm run dev:web` starts the development server on port 3000.
- `npm run lint -w @video-crm/web` runs ESLint.
- `npm run typecheck -w @video-crm/web` generates route types and checks TypeScript.
- `npm run build -w @video-crm/web` verifies the production build.
- `npm run test:e2e -w @video-crm/web` runs browser tests; append `-- --grep "прямая ссылка"` to run a matching scenario.

For changes to routes or UI, also open the affected pages locally and verify the changed behavior.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
