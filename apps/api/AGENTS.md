# NestJS Guidelines

## Project Structure

- `src/main.ts` starts the application. `src/app.module.ts` composes `AuthModule` and `MeetingsModule`; `AuthModule` imports `UsersModule`. The API has no root controller.
- Group each feature's module, controller, and services together under `src/`. Follow Nest naming patterns such as `feature.module.ts`, `feature.controller.ts`, and `feature.service.ts`.
- Use controllers for HTTP routing and services for application logic. Wire providers through Nest dependency injection.
- `src/auth/` handles registration, login, password hashing, and JWT issuance and verification.
- `src/users/` owns user creation, lookup, and PostgreSQL access. SQL migrations live in `migrations/` and are applied with `scripts/migrate.cjs`.
- Authentication endpoints dispatch commands via NestJS CQRS. Auth handlers and the profile endpoint interact with users through the commands and queries in `src/users/`; only their handlers access the user repository.
- `GET /auth/me` verifies the bearer token and returns the current user's id and email from PostgreSQL; deleted users are rejected.
- `src/meetings/` handles authenticated meeting endpoints and PostgreSQL access. The JWT guard in `src/auth/` verifies bearer tokens; meeting queries are scoped to the token's user. Meetings and their owners are linked by a foreign key with cascading deletion.
- `src/meetings/recordings.controller.ts` serves recording metadata and private files to their owner. `recordings-upload.service.ts` streams uploads through Busboy, checks MP4 structure using `ffprobe`, publishes metadata in PostgreSQL, and removes old unreferenced files. `RECORDINGS_DIR` points to a private persistent volume accessible to one API replica. The volume needs space for each concurrent upload plus retained recordings; see the README for setup and limitations.
- Migration `004_create_transcription_jobs.sql` backfills transcription jobs and uses a database trigger to enqueue one job transactionally for each new recording. Recording metadata includes `transcriptionStatus`. `src/transcription/` contains the independent leased queue worker; `scripts/transcribe-whisper.sh` is a Linux ffmpeg/whisper.cpp adapter. Real-model and 1 GB tests are excluded, and a crash before saving a result can repeat computation; see the README.

## Tests

- Put Jest unit tests next to their source files in `*.spec.ts` files.
- Put HTTP tests in `test/` as `*.e2e-spec.ts` files. Use Supertest to verify response status and body.
- HTTP tests use a separate PostgreSQL database: configure `TEST_DATABASE_URL`, create the database, and apply migrations before running them. The test setup never uses `DATABASE_URL` as its database URL.
- Recording HTTP tests use a temporary directory and a stub probe for the successful upload path; they do not verify real MP4 parsing or the 1 GB boundaries. The ffprobe-unavailable test is temporarily skipped.
- The whisper adapter test is excluded from the automatic suite at the user's request. Worker queue and recovery tests use a controlled adapter and do not run ffmpeg or whisper-cli.

## Commands

Run these commands from the repository root.

- `npm run dev:api` starts the API in watch mode on port 3001. Set `PORT` to override it.
- `npm run lint -w @video-crm/api` runs ESLint. `npm run typecheck -w @video-crm/api` checks TypeScript.
- `npm test -w @video-crm/api` runs unit tests. `npm run test:e2e -w @video-crm/api` runs HTTP tests.
- `npm run build -w @video-crm/api` compiles the application into `dist/`.
- `npm run db:migrate -w @video-crm/api` applies SQL migrations to `DATABASE_URL`. The API requires `DATABASE_URL` and a `JWT_SECRET` of at least 32 bytes.
- `npm run build -w @video-crm/api` followed by `npm run start:transcription -w @video-crm/api` starts the worker; set `DATABASE_URL`, `RECORDINGS_DIR` and `TRANSCRIPTION_COMMAND` as described in the README.
- Set `RECORDINGS_DIR` to a writable private persistent volume and install `ffprobe` on `PATH` to accept video uploads; verify it with `ffprobe -version`.
- `RECORDINGS_REQUEST_TIMEOUT_MS` sets the HTTP server's total request timeout in milliseconds (default 3600000); configure proxy limits and timeouts consistently.
