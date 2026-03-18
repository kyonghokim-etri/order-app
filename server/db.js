const { Pool } = require('pg')

function toBool(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback
  return String(value).toLowerCase() === 'true'
}

function createPoolFromEnv() {
  const {
    DATABASE_URL,
    DB_HOST,
    DB_PORT,
    DB_USER,
    DB_PASSWORD,
    DB_NAME,
    DB_SSL,
  } = process.env

  if (DATABASE_URL && DATABASE_URL.trim().length > 0) {
    return new Pool({
      connectionString: DATABASE_URL,
      ssl: toBool(DB_SSL, false) ? { rejectUnauthorized: false } : false,
    })
  }

  return new Pool({
    host: DB_HOST ?? 'localhost',
    port: Number(DB_PORT ?? 5432),
    user: DB_USER ?? 'postgres',
    password: String(DB_PASSWORD ?? ''),
    database: DB_NAME ?? 'order_app',
    ssl: toBool(DB_SSL, false) ? { rejectUnauthorized: false } : false,
  })
}

const pool = createPoolFromEnv()

module.exports = { pool }

