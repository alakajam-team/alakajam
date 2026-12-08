/* eslint-disable @typescript-eslint/no-require-imports */

/**
 * PostgreSQL database administration (creating, cloning, dropping whole databases).
 * Runs through a short-lived connection to the "postgres" maintenance database.
 */

import * as Knex from "knex";
import config from "./config";

const MAINTENANCE_DATABASE = "postgres";

/**
 * Drops then creates a database, optionally as a copy of a template database.
 * Any connection to these databases gets terminated, as PostgreSQL requires them to be unused.
 */
export async function recreateDatabase(name: string, options: { template?: string; comment?: string } = {}): Promise<void> {
  await withMaintenanceConnection(async (knex) => {
    await terminateConnections(knex, name);
    await knex.raw("DROP DATABASE IF EXISTS ??", [name]);
    if (options.template) {
      await terminateConnections(knex, options.template);
      await knex.raw("CREATE DATABASE ?? TEMPLATE ??", [name, options.template]);
    } else {
      await knex.raw("CREATE DATABASE ??", [name]);
    }
    if (options.comment) {
      await knex.raw(`COMMENT ON DATABASE ?? IS ${quoteLiteral(options.comment)}`, [name]);
    }
  });
}

export async function dropDatabase(name: string): Promise<void> {
  await withMaintenanceConnection(async (knex) => {
    await terminateConnections(knex, name);
    await knex.raw("DROP DATABASE IF EXISTS ??", [name]);
  });
}

/**
 * @returns the database comment, or undefined if the database doesn't exist
 */
export async function findDatabaseComment(name: string): Promise<string | null | undefined> {
  return withMaintenanceConnection(async (knex) => {
    const result = await knex.raw("SELECT shobj_description(oid, 'pg_database') AS comment FROM pg_database WHERE datname = ?",
      [name]);
    return result.rows.length > 0 ? result.rows[0].comment : undefined;
  });
}

export async function setDatabaseOption(name: string, option: string, value: string): Promise<void> {
  await withMaintenanceConnection(async (knex) => {
    await knex.raw(`ALTER DATABASE ?? SET ?? = ${quoteLiteral(value)}`, [name, option]);
  });
}

async function withMaintenanceConnection<T>(callback: (knex: Knex) => Promise<T>): Promise<T> {
  const knex: Knex = require("knex")({
    client: "postgresql",
    connection: {
      host: config.DB_HOST,
      user: config.DB_USER,
      password: config.DB_PASSWORD,
      database: MAINTENANCE_DATABASE
    },
    pool: { min: 0, max: 1 }
  });
  try {
    return await callback(knex);
  } finally {
    await knex.destroy();
  }
}

async function terminateConnections(knex: Knex, databaseName: string): Promise<void> {
  await knex.raw("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = ? AND pid <> pg_backend_pid()",
    [databaseName]);
}

function quoteLiteral(value: string): string {
  return "'" + value.replace(/'/g, "''") + "'";
}
