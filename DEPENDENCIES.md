# Useful links

* Font Awesome icons https://fontawesome.com/v5/search
* Bootstrap
  * General https://getbootstrap.com/docs/4.1/getting-started/introduction/
  * CSS utilities https://getbootstrap.com/docs/4.1/utilities/flex/

## Blocked NPM versions

* Bookshelf / Knex

Upstream Bookshelf 1.x has a blocking bug for us: https://github.com/alakajam-team/alakajam/issues/478  
We run a patched fork instead: https://github.com/mkalam-alami/bookshelf (Bookshelf 1.2.0 + the fix, version `1.2.0-alakajam.2`). `bookshelf-cascade-delete` is overridden to use it (see `overrides` in `package.json`).  
Upstream Bookshelf is unmaintained and declares `knex <0.22`. The fork widens it to `knex <4`, after running Bookshelf's own integration suite on SQLite and PostgreSQL with Knex 0.21, 0.95, 2.5 and 3.3 (all 1058 tests pass, MySQL not tested). npm cannot override a peer range: with a too narrow one, `npm install` only warns but `npm ci` fails.  
`package.json` references the fork by commit hash; it can be switched to the `v1.2.0-alakajam.2` tag once that tag is pushed.  
To try a future Knex major, run the fork's test suite against it first, then widen the range in a new fork version.

Knex is on 3.x. Things to know when touching it:
* `@types/bookshelf` bundles its own Knex 0.21 typings. Code receiving `db.knex` or a Bookshelf transaction should be typed from Bookshelf (`typeof db.knex`, `SyncOptions`), not with `Knex` from `knex`.
* Since Knex 1.0, `insert(..., "id")` / `returning("id")` resolve to rows (`[{ id }]`) on both PostgreSQL and SQLite, not to bare IDs.
* Migration 0047 parses SQLite's `CREATE TABLE` statements, whose formatting depends on the Knex version that rebuilt the table.

`connect-session-knex` receives our Knex instance and bundles its own Knex copy for its internals.  

SQLite is accessed through `better-sqlite3`, by both Knex and TypeORM (`DB_TYPE` stays `sqlite3` in the config). Things to know:
* Knex uses our `BetterSqlite3Client` (`server/core/knex-better-sqlite3-client.ts`): better-sqlite3 binds every JavaScript number as a float, so integers written to text columns would be stored as `"10.0"` instead of `"10"`. The client binds integers as BigInt, like the old `sqlite3` driver did. TypeORM's driver has no such hook.
* better-sqlite3 enables foreign keys by default: connections that must not enforce them (migrations) turn them off explicitly.
* Queries run synchronously, so a query fired without `await` inside a transaction can now run after the commit.
* Bookshelf's integration suite passes on the fork with Knex 3.3 and `BetterSqlite3Client` (734 SQLite tests, as with `sqlite3`). With Knex's own `better-sqlite3` client, 4 fail, because of the float binding above.

* Bootstrap
  * General https://getbootstrap.com/docs/4.1/getting-started/introduction/
  * CSS utilities https://getbootstrap.com/docs/4.1/utilities/flex/

## Blocked NPM versions

* Bootstrap

Stays on 4.x (the markup, jQuery plugins and theme packages all target it). Upgrading is a separate migration.

* TypeORM

Used at runtime alongside Bookshelf (entities, `server/core/db-typeorm.ts`). Must be kept.  
On 1.x, with `better-sqlite3` (shared with Knex, see above). Things to know:
* Find options (`find`, `findOne`, `delete`, `update`...) throw on `null` / `undefined` where values, instead of ignoring the condition (0.3 matched any row). Use `IsNull()`, and check IDs coming from requests. QueryBuilder `.where()` is not affected.
* Value transformers also apply to the values of `In()` / `Between()`.
* Non-nullable `@ManyToOne` / owning `@OneToOne` relations are loaded with an INNER JOIN.
See `server/entity/BOOKSHELF_MIGRATION.md`.

## Non-obvious dependencies

* `vite`, `@rollup/plugin-inject`, `sass`, `typescript`, `ts-node`, `copy`, `@types/*` and the client-side libraries bundled by Vite or copied by Sass: build-time only, so they live in `devDependencies`. `deployment/upgrade.sh` installs them to build, then runs `npm prune --omit=dev`.
* `better-sqlite3` and `pg`: database drivers picked at runtime through `DB_TYPE`, both stay in `dependencies`.
* `@babel/plugin-proposal-optional-chaining`: used at runtime by jsx-pistols to compile the server templates (`server/core/middleware.ts`).
* `chokidar`: file watching for the Sass build (`server/scripts/sass.ts`) and the dev live reload (`server/core/live-reload.ts`), imported by server code so it is a runtime dependency.
* `@swc-node/register`, `@swc/core`, `nodemon`, `tsconfig-paths`: dev server (`npm start`, see `nodemon.json`).
* `unplugin-swc`: lets Vitest emit the decorator metadata required by TypeORM entities.
