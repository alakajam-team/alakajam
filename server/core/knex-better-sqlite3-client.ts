/* eslint-disable @typescript-eslint/no-require-imports */

const KnexBetterSqlite3Client = require("knex/lib/dialects/better-sqlite3");

/**
 * Knex's better-sqlite3 client, binding integers as SQLite integers like the sqlite3 driver did.
 * better-sqlite3 binds every JavaScript number as a float, which text columns store as "10.0" instead of "10".
 */
export class BetterSqlite3Client extends KnexBetterSqlite3Client {

  public _formatBindings(bindings: unknown[]): unknown[] {
    return super._formatBindings(bindings).map(bindIntegerAsBigInt);
  }

}

function bindIntegerAsBigInt(binding: unknown): unknown {
  return Number.isSafeInteger(binding) ? BigInt(binding as number) : binding;
}
