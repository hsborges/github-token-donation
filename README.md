<p align="center"><img src="app/icon.svg" alt="" width="96" height="96"></p>

# GitHub Token Donation

[![CI](https://github.com/hsborges/github-token-donation/actions/workflows/ci.yml/badge.svg)](https://github.com/hsborges/github-token-donation/actions/workflows/ci.yml)

A small [Next.js](https://nextjs.org/) app for collecting GitHub OAuth access tokens donated by people who want to support
research projects that mine GitHub data. Donors authorize a GitHub OAuth App; the resulting token is stored in a database
and listed in a password-protected admin area.

It runs on [Cloudflare Workers](https://developers.cloudflare.com/workers/) and is designed to fit the free plan: the
pages are a static export and only `/api/*` runs code (a small Worker backed by a D1 database).

## How it works

1. The donor clicks **Donate** and is sent to `/api/github/authorize`, which redirects to GitHub with the scopes from
   `GH_SCOPES` and a random `state` (CSRF protection).
2. GitHub redirects back to `/api/github`, which exchanges the code for a token, validates it against the GitHub API
   (also recording the granted scopes), stores it and optionally emails the admins.
3. Admins sign in at `/login` and manage tokens at `/admin` (search, copy one or all tokens).

Donors can revoke access at any time in their GitHub settings; the home page links there directly. Donors who already
donated see an **Update donation** button: donating again replaces their stored token (useful to renew it or to grant
updated scopes) and the admins get an "updated" notification.

## Getting started

Requirements: Node.js 24 (see `.nvmrc`) and Yarn 1. Docker is optional (Mailpit, to see emails locally).

```bash
docker compose up -d   # optional: Mailpit on :1025 (UI on :8025)
yarn install
yarn dev:api           # API: Worker and local D1 database on :8790
yarn dev               # in another terminal: pages on :3000, forwarding /api to the Worker
```

Then open <http://localhost:3000>. No `.env` copy is needed: `yarn dev:api` loads the development defaults from
[`.env.development`](.env.development) (admin login `admin@localhost` / `admin`, Mailpit). Only the GitHub
OAuth credentials are personal; put them in `.env.local` (gitignored, overrides `.env.development`):

```bash
GH_CLIENT_ID=...
GH_CLIENT_SECRET=...
```

To try the production build, run `yarn build` and open the Worker directly at <http://localhost:8790>.

### GitHub OAuth App

Create an OAuth App at <https://github.com/settings/developers> and set the **Authorization callback URL** to
`<APP_URL>/api/github` (e.g. `http://localhost:3000/api/github`). Put its client id and secret in `GH_CLIENT_ID` and
`GH_CLIENT_SECRET` (`.env.local` for development).

### Database

Tokens are stored in [Cloudflare D1](https://developers.cloudflare.com/d1/) (SQLite). The schema lives in
[`migrations/`](migrations); `yarn dev:api` applies it to a local database in `.wrangler/`. The database holds every token
in plain text: keep copies out of the repository, and restrict who can access the Cloudflare account.

### Environment variables

All variables are listed and documented in [`.env.development`](.env.development), which is only used by `yarn dev:api`.
They belong to the Worker and are read at runtime, so the pages never contain them. In production, define every variable
in the Worker with real values: your domain in `APP_URL`, a long random `ADMIN_PASSWORD_SECRET` (it also
signs the admin session, so a weak one could be guessed from a leaked cookie) and your SMTP server (port 25 is blocked on
Workers; use 465 with `SMTP_AUTH=true`).

### Languages

The UI is available in English and Brazilian Portuguese. The language comes from the `locale` cookie set by the EN/PT
switcher in the sidebar, falling back to the browser's `Accept-Language` and then English. Texts live in
[`lib/i18n/dictionaries/`](lib/i18n/dictionaries): `en.ts` is the reference and `pt-BR.ts` must provide every key (the
typecheck fails otherwise). Admin notification emails use `ADMIN_LOCALE` (default `pt-BR`).

## Scripts

| Command          | Description                         |
| ---------------- | ----------------------------------- |
| `yarn dev`       | Start the pages (needs `dev:api`)   |
| `yarn dev:api`   | Start the API with a local D1       |
| `yarn build`     | Static export of the pages (`out`)  |
| `yarn test`      | Test the API in the Workers runtime |
| `yarn lint`      | Lint and format check with Biome    |
| `yarn typecheck` | Generate route types and run `tsc`  |
| `yarn format`    | Apply Biome formatting and fixes    |
| `yarn np`        | Bump the version, tag and release   |

Commits must follow [Conventional Commits](https://www.conventionalcommits.org/) (enforced by commitlint via Husky and
in CI).

## Continuous integration

- **CI** (`.github/workflows/ci.yml`): Biome lint/format, typecheck, build and tests on every push and pull request.
- **Deploy** (`.github/workflows/deploy.yml`): every `v*` tag (created by `yarn np`) is checked, migrates the D1 database
  and is deployed to Cloudflare. It needs `CLOUDFLARE_API_TOKEN` (template "Edit Cloudflare Workers" plus D1 Edit) and
  `CLOUDFLARE_ACCOUNT_ID` as secrets of the `production` environment. Undo a release with `yarn wrangler rollback`, which
  does not revert the database.
- **Commitlint** (`.github/workflows/commitlint.yml`): validates the commit messages of pull requests.
- **Dependabot** (`.github/dependabot.yml`): weekly, grouped updates for npm packages and GitHub Actions.

## License

[MIT](LICENSE)
