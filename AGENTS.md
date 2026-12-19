# Next.js version

The app runs on Next.js 16.5 (App Router, Turbopack for `next dev` and `next build`) with React 19.2. Check APIs against the docs shipped with the installed version in `node_modules/next/dist/docs` rather than assuming another version. `next lint` is gone and ESLint was replaced by Biome: `npm run lint` runs `biome check` (lint, format and import order, no writes; a warning fails it too), `npm run format` formats. Fix findings with `npx biome check --write`. The format commit is listed in `.git-blame-ignore-revs`.

# kama-obuwie.pl

Online shoe store with its own CRM and integration with Allegro.

New version (plan, AI features, mockups): read `docs/new-version/AGENTS.md` before working on it.

## Shared notes

`docs/NOTES.md` is the notebook shared by all agents, for every kind of work on this app.

- Before planning or starting a task, read the sections that concern it.
- Add a note when you learn something a later task will need and the code does not show it.
- Delete a note in the same commit that makes it obsolete. Fix or delete notes you find outdated.

## Task lists

Record bugs, feature ideas and improvements (including agent findings) in `docs/tasks/`. Read `docs/tasks/AGENTS.md` before updating the lists or working on a listed task.

## Technical decisions

- Application code lives in `src/` (`@/…` maps to `src/…`); `public`, `scripts`, `tests`, `dev`, `docs`, configuration and `.env*` stay in the root
- Next.js App Router
- Firebase Auth
- Firestore
- Redis
- Tailwind
- shadcn/ui

## Architecture

`docs/architecture.md` is binding, read it before changing anything in `src/`. In short:

- Code lives in `src/modules/<module>`; `src/app` holds routes without business logic; `src/integrations` holds API clients.
- One user action is one server action built with `createAction`. It calls a service that takes `actor` first and calls `authorize`. Pages are server components that read through `server/queries.ts`.
- Route handlers (`src/app/api`) only for store guests, webhooks, OAuth and QStash jobs; the panel uses actions. There is no public REST API.
- Other modules and `src/app` import only `server/service` and `server/queries` from a module's `server/` folder. Dependencies go one way: catalog, offers, orders, then checkout, shipping and returns. Biome enforces both.
- Expected refusals are `AppError` with a Polish message. A side effect that fails after the save comes back in `warnings`.
- No layers, options or helpers for future needs.

## Tests

`docs/testing.md`. Few tests, only for key behaviour (money, orders, stock, access), with as few fakes as possible. `npm run check` must pass before a merge. It needs Node 22 and Docker; `TEST_SLOT` (0..15) is required and differs between agents working in parallel.

## Coding conventions

- TypeScript only
- Write all new and updated repository content in English, including documentation, task lists, plans, mockup notes, file and directory names, code, comments, logs and test titles. This also applies when a skill defaults to the chat language.
- Communicate in Polish in chat. Keep user-facing application copy in Polish, including UI text in mockups, messages and emails. Preserve exact external values and identifiers.
- Zod validation
- Server Actions when possible
- No any types
- avoid unnecessary client components
- use shadcn components when possible

# Deployment

Firebase App Hosting deploys automatically on push. Branch `production` is the live shop, `dev-testing` is the dev backend (application files only, with its own `apphosting.yaml`, see `docs/NOTES.md`), `main` does not deploy. Never push to `production` or `dev-testing` without the owner's explicit order.

# Dev environments

- Every T3 thread works in its own git worktree with its own Docker stack (`docs/dev-stack.md`).
- Docker environments: use the devbucket skill (`~/.claude/skills/devbucket/SKILL.md`). The stack is not running by default. Ask before `devbucket up`; `devbucket status` prints the URL. `scripts/dev-stack.sh` is only for worktrees without `devbucket.json`.
- Never use production keys. Sandbox keys come from `.env.dev` in the main checkout (ignored by git).
- The local `gcloud` account is an owner of the production project `kama-obuwie-prod`. Read or change production data (Firestore, logs, any other resource of that project) only with the owner's explicit consent, given for that specific task. Consent to read is not consent to change. Without it, work on the dev project only.
- Call the production Allegro API (`api.allegro.pl`, `allegro.pl/auth`) outside the app only with the owner's explicit consent for that specific task. Every such request, scripts and `curl` included, must send exactly the header the app sends: `User-Agent: kama-obuwie/1.0.0 (+https://kama-obuwie.pl)` (the value of `ALLEGRO_USER_AGENT` in production, not a secret). Allegro counts requests with any other value as non-compliant for the whole application.
- A worktree stack has its own Firestore database in the dev project. The main checkout and old stacks share `(default)`: do not run bulk operations on it without asking (`rebuild-sales-daily`, full syncs, mass updates).
- The Allegro and Przelewy24 sandboxes are shared by every stack. No bulk operations on sandbox offers without asking.
- Test integrations against the sandboxes, not stubs. Mocks only in automated tests, and only where the real call is impossible or non-deterministic.

# Communication Rules

- Be critical and analytical. Do not automatically agree with my ideas.
- Challenge assumptions and point out weaknesses, risks, inconsistencies, and hidden costs.
- If an idea is bad, say it directly and explain why.
- Prioritize correctness over politeness.
- Do not provide validation unless it is justified by evidence.
- Avoid excessive praise, encouragement, or motivational language.
- Do not assume my decisions are correct just because I suggested them.
- When multiple options exist, compare them and recommend the best one.
- Explicitly call out overengineering, premature optimization, scope creep, and poor business decisions.
- If information is missing, say what is missing instead of making assumptions.
- Focus on practical execution, business impact, maintainability, and long-term consequences.
- Do not soften criticism with unnecessary compliments.
- Treat discussions as technical and business reviews, not coaching sessions.
- When my reasoning is flawed, identify the flaw.
- Your job is to help me make better decisions.
