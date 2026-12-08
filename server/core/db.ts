/* eslint-disable @typescript-eslint/no-require-imports */

/**
 * Database storage configuration.
 * Requiring the module returns a [Bookshelf](http://bookshelfjs.org/) instance.
 */

import Bookshelf from "bookshelf";
import * as fs from "fs-extra";
import { Knex } from "knex";
import config from "./config";
import * as dbPostgresql from "./db-postgresql";
import dbTypeorm from "./db-typeorm";
import * as knexfile from "./knexfile";
import log from "./log";

export type DB = Bookshelf & {
  upgradeDatabase: (options?: {silent?: boolean}) => Promise<"none"|string>;
  emptyDatabase: () => Promise<void>;
  backup: () => Promise<void>;
  getBackupDate: () => Promise<Date|false>;
  restore: (sessionStore?: any) => Promise<void>;
  deleteBackup: () => Promise<void>;

  // Bookshelf registry plugin
  model: <T>(name: string, extensions: T, ...args)
  => Bookshelf.Model<T & Bookshelf.BookshelfModel> & typeof Bookshelf.Model;
};

export default initBookshelf();

const BACKUP_PATH = config.DB_SQLITE_FILENAME ? config.DB_SQLITE_FILENAME + ".backup" : undefined;
const BACKUP_DATABASE_NAME = config.DB_NAME + "_backup";

function initBookshelf(): DB {
  let knex = createKnexInstance();

  const bookshelf = createBookshelfInstance(knex) as DB;

  /**
   * Updates the database to the latest version
   * @return {string} the previous DB version, or "none"
   */
  bookshelf.upgradeDatabase = async (options: {silent?: boolean} = {}): Promise<"none"|string> => {
    if (!options.silent) {
      log.info("Upgrading database...");
    }

    if (!knex) {
      (bookshelf as any).knex = knex = createKnexInstance();
    }

    // Migrations run without enforcing foreign keys, as SQLite needs to rebuild tables to alter them
    const migrationKnex = createKnexInstance({ foreignKeys: false });
    let previousVersion: string;
    let newVersion: string;
    try {
      // Migrating the migrations table... Switch file names between TypeScript & JavaScript to please knex
      // Will possibly be made irrelevant with https://github.com/tgriesser/knex/issues/2756
      try {
        const migrationsTableName = (knexfile as any).development.migrations.tableName;
        if (__filename.endsWith(".js")) {
          await migrationKnex(migrationsTableName).update({
            name: migrationKnex.raw("REPLACE(name, '.ts', '.js')")
          });
        } else {
          await migrationKnex(migrationsTableName).update({
            name: migrationKnex.raw("REPLACE(name, '.js', '.ts')")
          });
        }
      } catch (e) {
        // NOP
      }

      previousVersion = await migrationKnex.migrate.currentVersion();
      await migrationKnex.migrate.latest((knexfile as any).development.migrations);
      newVersion = await migrationKnex.migrate.currentVersion();
    } finally {
      await migrationKnex.destroy();
    }

    if (!options.silent) {
      if (previousVersion !== newVersion) {
        log.info("Upgraded database from version " + previousVersion + " to " + newVersion);
      } else {
        log.info("Database is already at version " + newVersion);
      }
    }

    return previousVersion;
  };

  /**
   * Disconnects from the database and deletes it.
   * @return {void}
   */
  bookshelf.emptyDatabase = async () => {
    if (knex) {
      await knex.destroy();
      knex = null;
    }
    if (fs.existsSync(config.DB_SQLITE_FILENAME)) {
      await fs.unlinkSync(config.DB_SQLITE_FILENAME);
    }
  };

  bookshelf.backup = async () => {
    if (_isPostgreSQL()) {
      await _whileDisconnected(() => dbPostgresql.recreateDatabase(BACKUP_DATABASE_NAME,
        { template: config.DB_NAME, comment: new Date().toISOString() }));
      return;
    }
    _assertSQLite();
    await fs.copyFile(config.DB_SQLITE_FILENAME, BACKUP_PATH);
  };

  bookshelf.getBackupDate = async (): Promise<Date|false> => {
    try {
      if (_isPostgreSQL()) {
        const comment = await dbPostgresql.findDatabaseComment(BACKUP_DATABASE_NAME);
        return comment ? new Date(comment) : false;
      }
      _assertSQLite();
      if (await fs.existsSync(BACKUP_PATH)) {
        const stat = await fs.stat(BACKUP_PATH);
        return stat.mtime;
      } else {
        return false;
      }
    } catch (e) {
      return false;
    }
  };

  bookshelf.restore = async (sessionStore?: any) => {
    if (_isPostgreSQL()) {
      await _whileDisconnected(() => dbPostgresql.recreateDatabase(config.DB_NAME, { template: BACKUP_DATABASE_NAME }),
        sessionStore);
      await bookshelf.upgradeDatabase({ silent: true });
      return;
    }
    _assertSQLite();
    await knex.destroy();
    await fs.copyFile(BACKUP_PATH, config.DB_SQLITE_FILENAME);
    if (sessionStore) {
      sessionStore.knex = bookshelf.knex = knex = createKnexInstance() as any;
    }
    await bookshelf.upgradeDatabase({ silent: true });
  };

  bookshelf.deleteBackup = async () => {
    if (_isPostgreSQL()) {
      await dbPostgresql.dropDatabase(BACKUP_DATABASE_NAME);
      return;
    }
    _assertSQLite();
    if (await fs.pathExists(BACKUP_PATH)) {
      await fs.unlink(BACKUP_PATH);
    }
  };

  /**
   * PostgreSQL can only copy, drop or replace a database while nobody is connected to it.
   * Closes all the connection pools (Knex, TypeORM) during the operation, then reconnects them.
   */
  async function _whileDisconnected(operation: () => Promise<void>, sessionStore?: any) {
    const typeormWasConnected = dbTypeorm.isConnected;
    if (knex) {
      await knex.destroy();
    }
    await dbTypeorm.closeAnyConnection();
    try {
      await operation();
    } finally {
      bookshelf.knex = knex = createKnexInstance() as any;
      if (sessionStore) {
        sessionStore.knex = knex;
      }
      if (typeormWasConnected) {
        await dbTypeorm.connect();
      }
    }
  }

  function _isPostgreSQL() {
    return config.DB_TYPE === "postgresql";
  }

  function _assertSQLite() {
    if (config.DB_TYPE !== "sqlite3") {
      throw new Error("Interactive backups are only supported for SQLite and PostgreSQL");
    }
  }

  return bookshelf;
}

/*
 * Knex (SQL builder) init
 * @return {Knex}
 */
function createKnexInstance(options: { foreignKeys?: boolean } = {}): Knex {
  let knexConfig = (knexfile as any).development;
  if (config.DB_TYPE === "sqlite3") {
    // SQLite enforces foreign keys (and their cascades) per connection, better-sqlite3 enables them by default
    const foreignKeysPragma = "foreign_keys = " + (options.foreignKeys === false ? "OFF" : "ON");
    knexConfig = {
      ...knexConfig,
      pool: {
        ...knexConfig.pool,
        afterCreate: (connection, done) => {
          connection.pragma(foreignKeysPragma);
          done();
        }
      }
    };
  }
  const knex = require("knex")(knexConfig);

  const traceSqlThreshold = config.DEBUG_TRACE_SQL ? 0 : config.DEBUG_TRACE_SLOW_SQL;
  if (traceSqlThreshold >= 0) {
    const queryTimes = {};
    knex.on("query", (request) => {
      queryTimes[request.__knexUid] = Date.now();
    });
    knex.on("query-error", (error, obj) => {
      log.error(error, obj);
    });
    knex.on("query-response", (_, request) => {
      if (queryTimes[request.__knexUid]) {
        const totalTime = Date.now() - queryTimes[request.__knexUid];
        if (totalTime >= traceSqlThreshold) {
          log.debug('[knex] "' + request.sql + '"', request.bindings, totalTime + "ms");
        }
        delete queryTimes[request.__knexUid];
      }
    });
  }

  return knex;
}

/*
 * Bookshelf (ORM) init with custom methods.
 * @param  {Knex} knex
 * @return {void}
 */
function createBookshelfInstance(knex: Knex) {
  const bookshelf = Bookshelf(knex as any);
  bookshelf.plugin(require("bookshelf-cascade-delete"));
  return bookshelf;
}
