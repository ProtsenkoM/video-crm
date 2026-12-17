# NestJS Guidelines

## Project Structure

- `src/main.ts` starts the application. `src/app.module.ts` is the root module.
- Group each feature's module, controller, and services together under `src/`. Follow Nest naming patterns such as `feature.module.ts`, `feature.controller.ts`, and `feature.service.ts`.
- Use controllers for HTTP routing and services for application logic. Wire providers through Nest dependency injection.

## Tests

- Put Jest unit tests next to their source files in `*.spec.ts` files.
- Put HTTP tests in `test/` as `*.e2e-spec.ts` files. Use Supertest to verify response status and body.

## Commands

Run these commands from the repository root.

- `npm run dev:api` starts the API in watch mode on port 3001. Set `PORT` to override it.
- `npm run lint -w @video-crm/api` runs ESLint. `npm run typecheck -w @video-crm/api` checks TypeScript.
- `npm test -w @video-crm/api` runs unit tests. `npm run test:e2e -w @video-crm/api` runs HTTP tests.
- `npm run build -w @video-crm/api` compiles the application into `dist/`.
