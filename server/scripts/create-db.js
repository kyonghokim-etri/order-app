require('dotenv').config({ override: true })

const { Client } = require('pg')

async function main() {
  const dbName = process.env.DB_NAME
  if (!dbName) {
    throw new Error('DB_NAME is required in .env')
  }

  const client = new Client({
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 5432),
    user: process.env.DB_USER ?? 'postgres',
    password: String(process.env.DB_PASSWORD ?? ''),
    database: 'postgres',
    ssl: String(process.env.DB_SSL ?? '').toLowerCase() === 'true' ? { rejectUnauthorized: false } : false,
  })

  await client.connect()
  try {
    const exists = await client.query('select 1 from pg_database where datname=$1', [dbName])
    if (exists.rowCount > 0) {
      console.log(`DB already exists: ${dbName}`)
      return
    }

    const safeIdent = dbName.replace(/"/g, '""')
    await client.query(`CREATE DATABASE "${safeIdent}"`)
    console.log(`DB created: ${dbName}`)
  } finally {
    await client.end()
  }
}

main().catch((err) => {
  console.error(err?.message ?? err)
  process.exitCode = 1
})

