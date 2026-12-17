# Next.js Guidelines

## Project Structure

- Put routes and layouts in `src/app/`. Use App Router conventions such as `page.tsx` and `layout.tsx`.
- Keep components specific to a route near that route. Use the `@/` alias for imports from `src/`.
- Put publicly served static assets in `public/`.

## Implementation

- Keep components on the server by default. Add `'use client'` where a component needs state, event handlers, or browser APIs.
- Follow the repository's Prettier configuration and the Next.js ESLint rules in `eslint.config.mjs`.
- For work involving HeroUI components, consult the repository's [HeroUI React skill](../../.agents/skills/heroui-react/SKILL.md).

## Commands

Run these commands from the repository root.

- `npm run dev:web` starts the development server on port 3000.
- `npm run lint -w @video-crm/web` runs ESLint.
- `npm run typecheck -w @video-crm/web` generates route types and checks TypeScript.
- `npm run build -w @video-crm/web` verifies the production build.

For changes to routes or UI, also open the affected pages locally and verify the changed behavior.
