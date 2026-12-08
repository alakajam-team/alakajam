/**
 * Forces the end-to-end test configuration, using SQLite unless the E2E_DB environment variable is set to "postgresql".
 * Must be imported before any module that reads the config: ES imports are evaluated before the importing module's body.
 */

const E2E_CONFIG_PATHS = {
  sqlite3: "server/scripts/e2e-config.js",
  postgresql: "server/scripts/e2e-config-postgresql.js"
};

const e2eDatabaseType = process.env.E2E_DB || "sqlite3";
if (!E2E_CONFIG_PATHS[e2eDatabaseType]) {
  throw new Error(`Unsupported E2E_DB "${e2eDatabaseType}", expected one of: ${Object.keys(E2E_CONFIG_PATHS).join(", ")}`);
}
process.env.CONFIG_PATH = E2E_CONFIG_PATHS[e2eDatabaseType];
