/**
 * Entry point for the end-to-end test server
 */

import "./e2e-env";

import { spawnSync } from "child_process";
import * as path from "path";
import type { DB } from "../core/db";
import log from "../core/log";

log.info("Launching server with forced end-to-end configuration...");

// Seed the data from scratch, in a separate process (see e2e-seed.ts)
const seedScript = path.join(__dirname, "e2e-seed" + path.extname(__filename));
const seeding = spawnSync(process.execPath, [...process.execArgv, seedScript], { stdio: "inherit" });
if (seeding.status !== 0) {
  log.error("Failed to seed the end-to-end data");
  process.exit(1);
}

// Loaded only now, so that no DB connection can predate the seeding
const db = require("../core/db").default as DB; // eslint-disable-line @typescript-eslint/no-require-imports
log.info("Backing up DB to restore its state between tests...");
db.backup()
  .then(() => {
    // Launch the server only now (a static import would be evaluated before the backup)
    require("../index"); // eslint-disable-line @typescript-eslint/no-require-imports
  })
  .catch((e) => {
    log.error(e);
    process.exit(1);
  });
