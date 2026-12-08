import * as path from "path";
import config, * as configUtils from "../core/config";
import * as knexfile from "../core/knexfile";
import { BetterSqlite3Client } from "../core/knex-better-sqlite3-client";

const editableConfig = config as any;
const editableKnexfile = knexfile as any;

editableConfig.DB_TYPE = "sqlite3";
editableKnexfile.development.client = BetterSqlite3Client;

editableConfig.DB_SQLITE_FILENAME
  = editableKnexfile.development.connection.filename
    = path.resolve(configUtils.tmpPathAbsolute(), "unit-test.sqlite");

delete editableKnexfile.development.pool;
