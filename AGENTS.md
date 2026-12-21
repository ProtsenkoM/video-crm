# Repository Guidelines

This npm workspaces monorepo contains the Next.js web app in `apps/web` and the NestJS API in `apps/api`.

## Project Structure

See `README.md` for the repository layout and each app's `AGENTS.md` for conventions on where to put source code, tests, and assets.

Save all screenshots in the `screenshot/` directory at the repository root.

## Architecture Documentation

Update the documentation in the same change as any change to the repository layout, application or module boundaries, data flow, or external dependencies. Update `README.md` for changes that affect the monorepo and the relevant `apps/*/AGENTS.md` for changes to app-specific guidance. Before opening a pull request, verify that the documented paths, commands, and configuration examples match the implementation.

## Development Commands

Document the exact commands for installing dependencies, starting the application locally, building it, and running checks. Include required runtime versions and configuration variable names. If local development depends on an external service, describe how to start or configure it.

## Coding Style and Tests

Follow the formatting and linting configuration once it is added. Match neighboring files for indentation and naming. When adding the first tests, document the framework, test file naming pattern, and commands for running one test and the full suite. Record a coverage threshold if the project adopts one.

## Commits and Pull Requests

Use short commit subjects that describe the change. In pull requests, summarize the purpose, note the checks you ran, and link the relevant issue when one exists. Include screenshots when a change affects the interface.

## API Tooling

<!-- postman-cli:installation:start -->
Postman CLI is installed on this device, and can be used for API Engineering work.
<!-- postman-cli:installation:end -->
