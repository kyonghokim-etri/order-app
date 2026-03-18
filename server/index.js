require('dotenv').config({ override: true })

const express = require('express')
const cors = require('cors')
const { pool } = require('./db')

const app = express()

app.use(cors())
app.use(express.json())

app.get('/health', (req, res) => {
  res.json({ ok: true })
})

app.get('/health/db', async (req, res) => {
  try {
    const result = await pool.query('select now() as now')
    res.json({ ok: true, now: result.rows?.[0]?.now ?? null })
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    })
  }
})

// TODO: PRD 기반 API를 여기서 구현
// GET /api/menus
// POST /api/orders
// GET /api/orders/:orderId
// GET /api/admin/orders
// PATCH /api/admin/orders/:orderId/status
// PATCH /api/admin/menus/:menuId/stock

const port = Number(process.env.PORT ?? 4000)
app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`Server listening on http://localhost:${port}`)
})

