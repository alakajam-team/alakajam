const { DB_SQLITE_FILENAME, ...sqliteConfig } = require('./e2e-config');

module.exports = {
  ...sqliteConfig,

  DB_TYPE: 'postgresql',
  DB_HOST: process.env.E2E_DB_HOST || 'localhost',
  DB_USER: process.env.E2E_DB_USER || 'postgres',
  DB_PASSWORD: process.env.E2E_DB_PASSWORD || '',
  DB_NAME: process.env.E2E_DB_NAME || 'alakajam_e2e',
}
