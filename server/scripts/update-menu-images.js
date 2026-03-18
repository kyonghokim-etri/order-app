require('dotenv').config({ override: true })

const { pool } = require('../db')

async function main() {
  const mappings = [
    { name: '아메리카노(ICE)', imageUrl: '/static/americano-ice.jpg' },
    { name: '아메리카노(HOT)', imageUrl: '/static/americano-hot.jpg' },
    { name: '카페라떼', imageUrl: '/static/caffe-latte.jpg' },
  ]

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    for (const m of mappings) {
      const r = await client.query(
        `UPDATE menus SET image_url = $1, updated_at = NOW() WHERE name = $2 RETURNING id`,
        [m.imageUrl, m.name],
      )
      if (r.rowCount === 0) {
        throw new Error(`menu not found: ${m.name}`)
      }
    }
    await client.query('COMMIT')
    console.log('Menu image_url updated')
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
    await pool.end()
  }
}

main().catch((err) => {
  console.error(err?.message ?? err)
  process.exitCode = 1
})

