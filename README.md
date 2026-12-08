<img src="https://raw.githubusercontent.com/alakajam-team/alakajam/master/static/images/logo.png" width="250" />

## Initial setup

Requirement: NodeJS 22 LTS or newer

1. `npm install`
2. `npm run dev`
3. Browse to `http://localhost:8000`
4. You can login as `administrator`/`administrator`

Tips:

* If npm fails to install `better-sqlite3` on Windows, run `npm i -g --production windows-build-tools` and retry. You may need to upgrade NodeJS to a recent version.
* For better performance, consider editing `config.js` to set up a PostgreSQL database.

**See [the wiki](https://github.com/alakajam-team/alakajam/wiki) for additional documentation.**

## How do I...

#### ...Debug the server with VSCode

Either run `npm run start:debug` and attach the debugger (the server waits for it before starting), or put this in `.vscode/launch.json`. In both cases, build the client assets first (`npm run build:css && npm run build:client`), or keep them up to date with `npm run dev:client` and `npm run build:css -- --watch`.

```
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Debug Alakajam!",
      "type": "node",
      "request": "launch",
      "args": ["${workspaceFolder}/server/index.ts"],
      "runtimeArgs": ["-r", "@swc-node/register", "-r", "tsconfig-paths/register"],
      "sourceMaps": true,
      "cwd": "${workspaceRoot}",
      "outputCapture": "std"
    }
  ]
}
```

#### ...Reset the data

1. Stop the server and delete the `data/` folder.
2. If using PostgreSQL, also empty your database (example: `drop schema public cascade; create schema public;`).

#### ...Enable picture resizing

Picture resizing relies on the optional `sharp` dependency. If it fails to install (especially on Windows), `npm install` carries on without it: follow the instructions to install the [sharp dependencies](https://sharp.pixelplumbing.com/en/stable/install/), then try `npm install` again.

#### ...Run only one unit test

```bash
npx vitest run user.service
```

#### ...Use PostgreSQL

Start a local PostgreSQL 16 with Docker (listening on `localhost:5432`, user `postgres`, no password):

```bash
docker compose up -d
docker compose exec postgres createdb -U postgres alakajam
```

Then point `config.js` at it:

```js
  DB_TYPE: 'postgresql',
  DB_HOST: 'localhost',
  DB_USER: 'postgres',
  DB_PASSWORD: '',
  DB_NAME: 'alakajam',
```

#### ...Run the end-to-end tests against PostgreSQL

With the PostgreSQL above running, `npm run test:e2e:pg` (or set `E2E_DB=postgresql` before any e2e command). The `alakajam_e2e` and `alakajam_e2e_backup` databases get dropped and recreated on each launch. Connection settings can be overridden with the `E2E_DB_HOST`, `E2E_DB_USER`, `E2E_DB_PASSWORD` and `E2E_DB_NAME` environment variables.

Stop any running end-to-end server first: Playwright reuses whichever is already running, whatever its database.
