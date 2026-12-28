# AGENTS.md

Guidance for AI coding agents working in this repository.

## Project

Next.js (App Router) app that collects GitHub OAuth access tokens donated by trusted people for research data
mining. Donors authorize a GitHub OAuth App, the token is validated against the GitHub API and stored in Cloudflare
D1, and admins list the tokens behind a credentials login. Treat donated tokens as secrets in every change.

Stack: Next.js 16 (static export), React 19, TypeScript, MUI 9 (Emotion), Cloudflare Workers + D1, emailjs, SWR,
Biome.

It must fit the Workers free plan, which allows **10 ms of CPU per request**. That is why pages are static files and
only `/api/*` runs in the Worker: don't add server rendering, and keep heavy work out of the Worker.

## Commands

Use **Yarn 1** (`yarn.lock`) on **Node 24** (`.nvmrc`). Never use npm/pnpm or commit another lockfile.

| Task                    | Command                                 |
| ----------------------- | --------------------------------------- |
| Dev server (pages)      | `yarn dev` (needs `dev:api`)            |
| Dev server (API + D1)   | `yarn dev:api`                          |
| Lint + format check     | `yarn lint` (`biome check .`)           |
| Auto-fix + format       | `yarn format` (`biome check --write .`) |
| Typecheck               | `yarn typecheck`                        |
| Production build        | `yarn build` (static export in `out/`)  |
| API tests (after build) | `yarn test`                             |
| Local Mailpit (emails)  | `docker compose up -d`                  |

Before finishing a change, run `yarn lint && yarn typecheck && yarn build && yarn test` — this
mirrors CI (`.github/workflows/ci.yml`).

## Layout

```
app/
  page.tsx                  Public donation page
  login/page.tsx            Admin login
  (admin)/                  Admin area; layout.tsx redirects to /login without a session
worker/
  index.ts                  The whole API (routes table at the end of the file)
  email.ts                  Admin notification emails
  index.test.mts            API tests, run in the Workers runtime with GitHub mocked
migrations/                 D1 schema
wrangler.jsonc              Worker, static files and D1 configuration
public/_headers             Security headers of the static files
components/                 SideDrawer (nav), Alerta (status alerts), ThemeRegistry (MUI theme)
helpers/github.ts           GitHub API calls
lib/                        Shared server/client modules (see below)
```

API: `GET /api/github/authorize` starts OAuth (sets the `state` cookie); `GET /api/github` is the callback;
`GET /api/me` tells the pages who the visitor is and the OAuth settings; `POST /api/login` and `/api/logout` manage the
admin session; `GET /api/admin` lists the tokens (session required).

`lib/` is the home for shared code:

- `lib/i18n/` — internationalization (en, pt-BR): `config.ts` (locales, detection), `dictionaries/` (all
  user-facing texts), `client.tsx` (`I18nProvider`, `useI18n()`).
- `lib/db.ts` — the only module touching the database. The Worker calls its functions (`saveToken`, `listTokens`)
  with the `DB` binding. Type-checked only by `worker/tsconfig.json`.
- `lib/session.ts` — stateless admin session, signed with `ADMIN_PASSWORD_SECRET` (Worker only).
- `lib/api.ts` — SWR fetcher and `useMe()` for the pages.
- `lib/cookies.ts` — cookie names, parsing and serialization, and the donation cookie shape.
- `lib/types.ts` — `GitHubUser`, `GitHubToken` and the API responses (`Me`, `DonatedToken`).

## Code conventions

- **Formatting/linting is Biome only** (`biome.json`): 2 spaces, 100 columns, double quotes, trailing commas,
  semicolons, organized imports. Don't add Prettier or ESLint configs or `eslint-disable` comments; use
  `// biome-ignore <rule>: <reason>` only when unavoidable.
- **Imports**: use the `@/` alias for project modules. Use `import type` for type-only imports.
- **MUI**: one default import per component path (`import Box from "@mui/material/Box"`,
  `import GitHubIcon from "@mui/icons-material/GitHub"`). Style with the `sx` prop and theme tokens
  (`primary`, `text.secondary`, …); avoid hard-coded colors outside `ThemeRegistry.tsx` / `SideDrawer.tsx`.
  The theme supports light and dark (`colorSchemes`) — check both when changing UI.
- **Pages are static.** No cookies, headers, server actions, route handlers or per-request data in `app/`: pages get
  everything about the visitor from `/api/me` (`useMe()`) and the query string (`useSearchParams`).
- **API routes** go in `worker/index.ts` and its `routes` table. `next dev` forwards `/api/*` to the Worker.
- **Env vars** are for configuration and secrets only, read at runtime via `process.env.X` in the Worker.
  Never put user-facing text in env vars, and avoid `NEXT_PUBLIC_*`. Document new variables in
  `.env.development` with a working local default. That file is committed: never put real secrets in it
  (personal values go in the gitignored `.env.local`), and don't define keys there that developers must
  supply themselves — even an empty value there overrides the same key in `.env`.
- **Errors in the donation flow** redirect to `/?error=<code>` (`github`, `database`, `state`, …) and are
  mapped to `alerts.errors` in the dictionaries; don't return raw JSON to donors.

## Internationalization

- No hard-coded user-facing strings in components: add the key to `lib/i18n/dictionaries/en.ts` (the
  reference, which defines the `Dictionary` type) and translate it in `pt-BR.ts` — the typecheck fails if a
  key is missing. Use functions for interpolation/plurals, e.g. `received: (count: number) => …`.
- Components: `const { t, locale } = useI18n()`. Nothing renders until the locale is known in the browser.
- Format dates/numbers with `Intl.*` using the active `locale`. MUI's built-in texts come from its locale
  packs, applied in `ThemeRegistry.tsx`.
- Locale precedence: `locale` cookie (EN/PT switcher) > `navigator.languages` > `en`. URLs are not localized.
- Admin notification emails use `ADMIN_LOCALE` (default `pt-BR`), not the donor's language.

## Database

- No ORM or query builder: plain SQL with prepared statements and `?` placeholders — never interpolate values.
- The schema lives in `migrations/` (applied with `wrangler d1 migrations apply`). Never edit an applied migration: add
  a new numbered file, and keep changes additive so the previous version of the Worker still works.
- Store dates as ISO-8601 text and lists/objects as JSON text; map rows back to `lib/types.ts` shapes.
- Don't add database dependencies (drivers, knex, ORMs) without discussing it first.
- D1's free plan bills rows read: the admin list reads every token on each refresh.

## Security rules (do not regress)

- Donated tokens never reach the donor's browser: no tokens in client-readable cookies, URLs, or logs.
  The only cookie set after donating is the `httpOnly` donation cookie (login/name).
- Every admin API must check `isAdmin(req)` itself. The `/admin` page is a public static file: never put data in it.
- Keep the OAuth `state` check in the callback, and validate tokens with GitHub (`response.ok`) before storing.
- Escape any user-provided value inserted into HTML (see `escapeHtml` in `worker/email.ts`).
- Compare secrets with `safeEqual` (see `lib/session.ts`).
- The database contains every token: never commit, serve or log a copy of it.

## Dependencies

- `typescript` stays on 6.x: TypeScript 7 has no JS API, which Next.js needs for build-time type checking.
- `@types/node` tracks the Node major in `.nvmrc`.
- `@biomejs/biome` is pinned to an exact version.
- Dependabot (`.github/dependabot.yml`) encodes these holds — update it if a constraint changes.

## Git & releases

- Conventional Commits, enforced by commitlint (Husky `commit-msg` hook and the PR workflow). Lowercase type;
  the history writes descriptions in Portuguese, e.g. `fix: corrige nome do parametro (scopes -> scope)`.
- Releases use `yarn np` (bumps `package.json`, creates the `vX.Y.Z` commit and tag; nothing goes to npm).
  Pushing the tag deploys to production (`.github/workflows/deploy.yml`).
- The app version is embedded as `APP_VERSION` (shown in the sidebar footer).
- Donating again is always allowed: `saveToken` upserts by GitHub user id and returns `created`/`updated`,
  which the callback passes to the home page as `?donation=` (toast) and to the admin email subject.
- Agent skills for this repo live in `.agents/skills/` (e.g. `caveman-commit` for commit messages,
  `frontend-design` for UI work).

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
