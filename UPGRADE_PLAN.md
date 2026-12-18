# Dependency upgrade plan

Read `DEPENDENCIES.md` first for the hard constraints.

## Ground rules

- **Out of scope / must keep:** Bootstrap stays on 4.x (so jQuery stays on 3.x), TypeORM stays (upgrade only), Bookshelf runs on our patched fork (issue #478, see `DEPENDENCIES.md`).
- **One batch = one commit**, pushed to the working branch, never mixed with refactors or feature removals.
- **Tests first for risky batches:** write characterization tests against the *current* version, confirm they pass, then upgrade (this is how luxon was done: `server/core/formats.spec.ts`).
- Prefer removing a dependency over adapting to a new API when Node covers it (done for `mkdirp`, `find-up`).
- Libraries without types hide breakage from `tsc` (html-to-text's removed `fromString` slipped through). Add `@types/*` when the library has no bundled types, and smoke-test at runtime.
- Node >= 22.12, CommonJS output (`module: commonjs`). ESM-only packages load through `require(esm)` (works for `chokidar` 5); check each candidate's `engines` before upgrading.

## Verification protocol (every batch)

```bash
npm ci --ignore-scripts && npm rebuild sqlite3 sharp   # native modules need an explicit rebuild
npx tsc --noEmit -p tsconfig.json
npx eslint server client e2e playwright.config.ts --quiet   # npm run lint uses --fix
npm run test:unit:ci
npm run build
# boot the compiled server: needs NODE_ENV=production (views are compiled .js), expect HTTP 200 on /
NODE_ENV=production node dist/server/index.js
# dev/source boot: node -r @swc-node/register -r tsconfig-paths/register server/index.ts
npm run test:e2e      # SQLite
npm run test:e2e:pg   # PostgreSQL
```

Database-related batches must pass e2e on both SQLite and PostgreSQL: unit tests only use SQLite.

Do not use `pkill -f` with a pattern that appears in your own command line (it kills the shell).

In Claude Code cloud containers:
* The preinstalled Chromium may not match the project's Playwright. Do not run `playwright install`: use an untracked config in `e2e/tmp/` that spreads `playwright.config.ts` and sets `launchOptions: { executablePath: "/opt/pw-browsers/chromium" }`.
* PostgreSQL 16 binaries are in `/usr/lib/postgresql/16/bin`. Create the cluster as the `postgres` user under `/var/lib/postgresql/`, not in the scratchpad (its permissions get reset, which crashes the server).

## Completed batches

- **Slug**: `slug` replaced by a local helper shared by the server and the client (`shared/slug.ts`, covered by `slug.spec.ts`). Like the old library, titles without any Latin character fall back to a slug of their base64 encoding; unlike it, Cyrillic/Greek/etc. are not transliterated (e.g. `Привет мир` gave `privet-mir`, now a base64-based slug).
- **Batch 3b, connect-session-knex 5**: the factory became the `ConnectSessionKnexStore` class (`tableName`/`cleanupInterval` options); the existing `sessions` table is reused as is. The restore of the SQLite backup now swaps `store.options.knex` (`server/core/db.ts`). Verified on SQLite with the e2e suite (login/logout/alerts); **not tried on PostgreSQL**.
- **Batch 4b, flipclock 1**: `countdown.ts` rewritten on `flipClock`/`elapsedTime` (format `[DD] [hh] [mm] [ss]`, one label per bracket group), bundled by Vite instead of eval'ed. Judged visually against the 0.10 version with screenshots (jumbotron countdown, future and past dates); **a real check on an event page with a configured countdown is still worth doing**.
- **Batch 4b, Font Awesome 7**: every `fa-*` class used in templates resolves in the v7 CSS (aliases for the old v5 names are included) and renders; `fa-external-link` was blank in v5 and now works. Only `dist/client/webfonts` keeps stale v5 files until `dist/` is cleaned.
- **Batch 5, preact 11 + jsx-pistols 0.6**: ~90 pages (public, admin, user, from `e2e/support/page-lists.ts`) rendered before/after and diffed. Only differences: ` />` -> `/>`, `data-sort-default` -> `data-sort-default="true"`, `autoFocus` -> `autofocus`, and `role="button"` dropped from the entry division `<label>`s (Preact 11 types forbid it). The Babel optional chaining plugin was dropped (Node 22 runs it natively). The JSX type augmentation (`types/preact/index.d.ts`) now targets `preact/src/dom`.
- **Knex 0.21 -> 3.3**: Steps 0.95, 2.5, 3.3 (1.x skipped: it needs the `@vscode/sqlite3` driver, 2.x went back to `sqlite3`). Each passed type-check, unit tests, build, e2e on SQLite and PostgreSQL, and a PostgreSQL smoke boot (fresh migrations, sample data, ~90 pages) identical to the previous version. Only app changes: `Knex` type imports, migration 0047's SQLite DDL patterns, and the node ID read from `insert(..., "id")` rows (`server/core/models.ts`). Details and gotchas in `DEPENDENCIES.md`. Not tried on a copy of the production database.

All batches: type-check, lint, unit tests, build, production boot and the 51 e2e tests pass.

## Remaining

- `@types/jquery` 4 / `jquery` 4: **blocked by Bootstrap 4**.

### Next candidates
- **`sqlite3` 6**: no longer blocked by Knex.
- **TypeORM 0.3 -> 1.x**: needs `better-sqlite3`. Knex 3 supports it, so it may no longer require removing Bookshelf first: try Bookshelf on Knex's `better-sqlite3` client (fork test suite + e2e) before deciding. See `server/entity/BOOKSHELF_MIGRATION.md`.

### Not planned / blocked
- **TypeScript 7**: `typescript-eslint` peers stop at `<6.1` and `typedoc` at 6.0.x. Try 5.9 -> 6.0 when tooling supports it; 7 only once typescript-eslint does.
- **Bootstrap 5 / jQuery 4**: out of scope by decision.
- **`@types/node`**: stay on 22 to match the runtime. Bump together with the Node version.

## Open questions for the owner
- Should `deployment/upgrade.sh` change (install dev deps, build, prune) be tried on a staging server before the next real deploy?
