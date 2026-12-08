# Dependency upgrade plan

Read `DEPENDENCIES.md` first for the hard constraints.

## Ground rules

- **Out of scope / must keep:** Bootstrap stays on 4.x (so jQuery stays on 3.x), TypeORM stays (upgrade only), Bookshelf runs on our patched fork (issue #478, see `DEPENDENCIES.md`).
- **One batch = one commit**, pushed to the working branch, never mixed with refactors or feature removals.
- **Tests first for risky batches:** write characterization tests against the *current* version, confirm they pass, then upgrade (this is how luxon was done: `server/core/formats.spec.ts`).
- Prefer removing a dependency over adapting to a new API when Node covers it (done for `mkdirp`, `find-up`).
- Libraries without types hide breakage from `tsc` (html-to-text's removed `fromString` slipped through). Add `@types/*` when the library has no bundled types, and smoke-test at runtime.
- Node >= 22.12, CommonJS output (`module: commonjs`). ESM-only packages load through `require(esm)` (works for `slug` 12 and `chokidar` 5); check each candidate's `engines` before upgrading.

## Verification protocol (every batch)

```bash
npm ci --ignore-scripts && npm rebuild better-sqlite3 sharp   # native modules need an explicit rebuild
npx tsc --noEmit -p tsconfig.json
npx eslint server client e2e playwright.config.ts --quiet   # npm run lint uses --fix
npm run test:unit:ci
npm run build
# boot the compiled server: needs NODE_ENV=production (views are compiled .js), expect HTTP 200 on /
NODE_ENV=production node dist/server/index.js
# dev/source boot: node -r @swc-node/register -r tsconfig-paths/register server/index.ts
npm run test:e2e      # SQLite
npm run test:e2e:pg   # PostgreSQL (see README.md, `docker compose up -d` starts one)
```

Database-related batches must pass e2e on both SQLite and PostgreSQL: unit tests only use SQLite.

Do not use `pkill -f` with a pattern that appears in your own command line (it kills the shell).

In Claude Code cloud containers:
* The preinstalled Chromium may not match the project's Playwright. Do not run `playwright install`: use an untracked config in `e2e/tmp/` that spreads `playwright.config.ts` and sets `launchOptions: { executablePath: "/opt/pw-browsers/chromium" }`.
* PostgreSQL 16 binaries are in `/usr/lib/postgresql/16/bin`. Create the cluster as the `postgres` user under `/var/lib/postgresql/`, not in the scratchpad (its permissions get reset, which crashes the server).

## Remaining batches, lowest risk first

### Batch 3b - connect-session-knex (left over from Express 5)
`connect-session-knex` is still 2.1.2: it was not needed for Express 5. 5.x is not blocked by the Knex pin (own `knex@3` dependency, receives our Knex instance in `createSessionStore`, `server/core/middleware.ts`). Check whether its factory API changed, then verify real session reads/writes on SQLite and PostgreSQL (login, logout, alerts across a redirect).

### Batch 4b - client libraries needing visual sign-off
- `flipclock` 0.10 -> 1: full redesign (new DOM, theme CSS and face API: `face: dayCounter(...)`), so `client/scripts/countdown.ts`, the `types.d.ts` declaration and `client/scss/flipclock-custom.scss` must be rewritten and the countdown judged visually (jumbotron on the event pages). Not started.
- `@fortawesome/fontawesome-free` 5 -> 7: icon names and style prefixes changed (`fas/far/fab`); needs a template-wide icon audit. Do last, or skip.
- `@types/jquery` 4 / `jquery` 4: **blocked by Bootstrap 4**.

### Batch 5 - rendering core
`preact` 11 + `jsx-pistols` 0.6 (+ its nested `preact-render-to-string`). All server templates are TSX rendered through jsx-pistols (`server/core/middleware.ts`, babel plugin `@babel/plugin-proposal-optional-chaining`). Highest blast radius in the app: render a representative set of pages before/after and diff the HTML. Check that jsx-pistols 0.6 supports preact 11 before starting; otherwise wait.

### Done: Knex 0.21 -> 3.3
Steps 0.95, 2.5, 3.3 (1.x skipped: it needs the `@vscode/sqlite3` driver, 2.x went back to `sqlite3`). Each passed type-check, unit tests, build, e2e on SQLite and PostgreSQL, and a PostgreSQL smoke boot (fresh migrations, sample data, ~90 pages) identical to the previous version. Only app changes: `Knex` type imports, migration 0047's SQLite DDL patterns, and the node ID read from `insert(..., "id")` rows (`server/core/models.ts`). Details and gotchas in `DEPENDENCIES.md`.
Not tried on a copy of the production database.

### Done: TypeORM 0.3 -> 1.1, on better-sqlite3
Two steps: first Knex and TypeORM 0.3 moved from `sqlite3` to `better-sqlite3` (Bookshelf did not have to go first), then TypeORM 1.1 with `reflect-metadata` 0.2. Each passed type-check, unit tests, build and e2e on SQLite and PostgreSQL. The codemod had nothing left to change. Only app changes: `BetterSqlite3Client` and explicit foreign key pragmas (`server/core/db.ts`), object-form `relations`, an `@Index` that was given column options, and a transaction in `teamService.setTeamMembers` that left a query running after its commit. Details and gotchas in `DEPENDENCIES.md`.
Not tried on a copy of the production database.

### Not planned / blocked
- **TypeScript 7**: `typescript-eslint` peers stop at `<6.1` and `typedoc` at 6.0.x. Try 5.9 -> 6.0 when tooling supports it; 7 only once typescript-eslint does.
- **Bootstrap 5 / jQuery 4**: out of scope by decision.
- **`@types/node`**: stay on 22 to match the runtime. Bump together with the Node version.

## Open questions for the owner
- Slug replacement: local helper vs waiting for an ESM server build?
- Should `deployment/upgrade.sh` change (install dev deps, build, prune) be tried on a staging server before the next real deploy?
