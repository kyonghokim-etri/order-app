require('dotenv').config({ override: true })

const express = require('express')
const cors = require('cors')
const { pool } = require('./db')

const app = express()

app.use(cors())
app.use(express.json())

function statusLabel(status) {
  if (status === 'ACCEPTED') return '주문 접수'
  if (status === 'MAKING') return '제조 중'
  if (status === 'DONE') return '제조 완료'
  return status
}

function toInt(value, fallback = null) {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
}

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

// GET /api/menus
app.get(
  '/api/menus',
  asyncHandler(async (req, res) => {
    const menusResult = await pool.query(
      `
        SELECT id, name, description, price, image_url, stock
        FROM menus
        ORDER BY id ASC;
      `,
    )
    const optionsResult = await pool.query(
      `
        SELECT id, menu_id, name, delta_price
        FROM options
        ORDER BY menu_id ASC, id ASC;
      `,
    )

    const optionsByMenuId = new Map()
    for (const row of optionsResult.rows) {
      const menuId = Number(row.menu_id)
      const list = optionsByMenuId.get(menuId) ?? []
      list.push({
        id: Number(row.id),
        name: row.name,
        deltaPrice: row.delta_price,
      })
      optionsByMenuId.set(menuId, list)
    }

    const menus = menusResult.rows.map((m) => ({
      id: Number(m.id),
      name: m.name,
      description: m.description,
      price: m.price,
      imageUrl: m.image_url,
      stock: m.stock,
      options: optionsByMenuId.get(Number(m.id)) ?? [],
    }))

    res.json({ menus })
  }),
)

// POST /api/orders
app.post(
  '/api/orders',
  asyncHandler(async (req, res) => {
    const items = Array.isArray(req.body?.items) ? req.body.items : null
    if (!items || items.length === 0) {
      return res.status(400).json({ ok: false, error: 'items is required' })
    }

    for (const item of items) {
      const menuId = toInt(item?.menuId)
      const quantity = toInt(item?.quantity)
      const optionIds = Array.isArray(item?.optionIds) ? item.optionIds : []
      if (!menuId || !quantity || quantity <= 0) {
        return res.status(400).json({ ok: false, error: 'invalid item shape' })
      }
      for (const oid of optionIds) {
        if (!toInt(oid)) {
          return res.status(400).json({ ok: false, error: 'invalid optionId' })
        }
      }
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')

      // Lock menus rows for stock check/update
      const menuIds = Array.from(new Set(items.map((i) => Number(i.menuId)))).sort((a, b) => a - b)
      const menusResult = await client.query(
        `SELECT id, name, price, stock FROM menus WHERE id = ANY($1) FOR UPDATE`,
        [menuIds],
      )
      if (menusResult.rowCount !== menuIds.length) {
        await client.query('ROLLBACK')
        return res.status(404).json({ ok: false, error: 'menu not found' })
      }
      const menuById = new Map(menusResult.rows.map((r) => [Number(r.id), { ...r, id: Number(r.id) }]))

      // Collect optionIds to validate
      const allOptionIds = Array.from(
        new Set(
          items
            .flatMap((i) => (Array.isArray(i.optionIds) ? i.optionIds : []))
            .map((x) => Number(x))
            .filter((x) => Number.isFinite(x)),
        ),
      )

      const optionsById = new Map()
      if (allOptionIds.length > 0) {
        const optionsResult = await client.query(
          `SELECT id, menu_id, name, delta_price FROM options WHERE id = ANY($1)`,
          [allOptionIds],
        )
        for (const o of optionsResult.rows) {
          optionsById.set(Number(o.id), {
            ...o,
            id: Number(o.id),
            menu_id: Number(o.menu_id),
          })
        }
        if (optionsById.size !== allOptionIds.length) {
          await client.query('ROLLBACK')
          return res.status(404).json({ ok: false, error: 'option not found' })
        }
      }

      // Build order items & validate options belong to menu
      const normalizedItems = items.map((i) => {
        const menu = menuById.get(Number(i.menuId))
        const optionIds = Array.isArray(i.optionIds)
          ? i.optionIds.map((x) => Number(x)).filter((x) => Number.isFinite(x))
          : []
        const options = optionIds.map((oid) => optionsById.get(oid))
        for (const o of options) {
          if (o.menu_id !== menu.id) {
            throw new Error('option does not belong to menu')
          }
        }
        const deltaSum = options.reduce((sum, o) => sum + Number(o.delta_price ?? 0), 0)
        const unitPrice = Number(menu.price) + deltaSum
        const quantity = Number(i.quantity)
        const lineTotal = unitPrice * quantity
        return {
          menuId: menu.id,
          menuName: menu.name,
          quantity,
          unitPrice,
          lineTotal,
          options: options.map((o) => ({
            id: o.id,
            name: o.name,
            deltaPrice: o.delta_price,
          })),
        }
      })

      // Stock check
      for (const item of normalizedItems) {
        const menu = menuById.get(item.menuId)
        if (menu.stock < item.quantity) {
          await client.query('ROLLBACK')
          return res.status(409).json({
            ok: false,
            error: `out of stock: ${menu.name}`,
          })
        }
      }

      // Create order
      const orderTotal = normalizedItems.reduce((sum, it) => sum + it.lineTotal, 0)
      const orderResult = await client.query(
        `INSERT INTO orders (status, total_price) VALUES ('ACCEPTED', $1) RETURNING id, ordered_at, status, total_price`,
        [orderTotal],
      )
      const order = orderResult.rows[0]

      // Insert items + options, and update stock
      for (const item of normalizedItems) {
        await client.query(`UPDATE menus SET stock = stock - $1, updated_at = NOW() WHERE id = $2`, [
          item.quantity,
          item.menuId,
        ])
        const itemResult = await client.query(
          `
            INSERT INTO order_items (order_id, menu_id, menu_name_snapshot, quantity, unit_price, line_total)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING id;
          `,
          [order.id, item.menuId, item.menuName, item.quantity, item.unitPrice, item.lineTotal],
        )
        const orderItemId = itemResult.rows[0].id

        for (const opt of item.options) {
          await client.query(
            `
              INSERT INTO order_item_options (order_item_id, option_id, option_name_snapshot, delta_price_snapshot)
              VALUES ($1, $2, $3, $4);
            `,
            [orderItemId, opt.id, opt.name, opt.deltaPrice],
          )
        }
      }

      await client.query('COMMIT')
      res.status(201).json({
        ok: true,
        order: {
          id: Number(order.id),
          orderedAt: order.ordered_at,
          status: order.status,
          statusLabel: statusLabel(order.status),
          totalPrice: order.total_price,
          items: normalizedItems,
        },
      })
    } catch (err) {
      await client.query('ROLLBACK')
      const message = err instanceof Error ? err.message : String(err)
      const statusCode = message.includes('option does not belong') ? 400 : 500
      res.status(statusCode).json({ ok: false, error: message })
    } finally {
      client.release()
    }
  }),
)

// GET /api/orders/:orderId
app.get(
  '/api/orders/:orderId',
  asyncHandler(async (req, res) => {
    const orderId = toInt(req.params.orderId)
    if (!orderId) return res.status(400).json({ ok: false, error: 'invalid orderId' })

    const orderResult = await pool.query(
      `SELECT id, ordered_at, status, total_price FROM orders WHERE id = $1`,
      [orderId],
    )
    if (orderResult.rowCount === 0) return res.status(404).json({ ok: false, error: 'not found' })
    const order = orderResult.rows[0]

    const itemsResult = await pool.query(
      `SELECT id, menu_id, menu_name_snapshot, quantity, unit_price, line_total FROM order_items WHERE order_id = $1 ORDER BY id ASC`,
      [orderId],
    )
    const itemIds = itemsResult.rows.map((r) => r.id)
    const optionsResult =
      itemIds.length === 0
        ? { rows: [] }
        : await pool.query(
            `SELECT order_item_id, option_id, option_name_snapshot, delta_price_snapshot FROM order_item_options WHERE order_item_id = ANY($1) ORDER BY id ASC`,
            [itemIds],
          )

    const optionsByItemId = new Map()
    for (const o of optionsResult.rows) {
      const list = optionsByItemId.get(o.order_item_id) ?? []
      list.push({
        id: o.option_id,
        name: o.option_name_snapshot,
        deltaPrice: o.delta_price_snapshot,
      })
      optionsByItemId.set(o.order_item_id, list)
    }

    const responseItems = itemsResult.rows.map((it) => ({
      id: it.id,
      menuId: it.menu_id,
      name: it.menu_name_snapshot,
      quantity: it.quantity,
      unitPrice: it.unit_price,
      lineTotal: it.line_total,
      options: optionsByItemId.get(it.id) ?? [],
    }))

    res.json({
      ok: true,
      order: {
        id: Number(order.id),
        orderedAt: order.ordered_at,
        status: order.status,
        statusLabel: statusLabel(order.status),
        totalPrice: order.total_price,
        items: responseItems,
      },
    })
  }),
)

// GET /api/admin/orders
app.get(
  '/api/admin/orders',
  asyncHandler(async (req, res) => {
    const ordersResult = await pool.query(
      `SELECT id, ordered_at, status, total_price FROM orders ORDER BY ordered_at DESC, id DESC LIMIT 100`,
    )
    const orderIds = ordersResult.rows.map((o) => o.id)
    const itemsResult =
      orderIds.length === 0
        ? { rows: [] }
        : await pool.query(
            `SELECT order_id, menu_name_snapshot, quantity FROM order_items WHERE order_id = ANY($1) ORDER BY id ASC`,
            [orderIds],
          )

    const itemsByOrderId = new Map()
    for (const it of itemsResult.rows) {
      const orderId = Number(it.order_id)
      const list = itemsByOrderId.get(orderId) ?? []
      list.push({ name: it.menu_name_snapshot, quantity: it.quantity })
      itemsByOrderId.set(orderId, list)
    }

    const orders = ordersResult.rows.map((o) => {
      const orderId = Number(o.id)
      const items = itemsByOrderId.get(orderId) ?? []
      const summary =
        items.length === 0
          ? ''
          : items
              .map((it) => `${it.name} x ${it.quantity}`)
              .join(', ')
      return {
        id: orderId,
        orderedAt: o.ordered_at,
        status: o.status,
        statusLabel: statusLabel(o.status),
        totalPrice: o.total_price,
        summary,
      }
    })

    res.json({ ok: true, orders })
  }),
)

// PATCH /api/admin/orders/:orderId/status
app.patch(
  '/api/admin/orders/:orderId/status',
  asyncHandler(async (req, res) => {
    const orderId = toInt(req.params.orderId)
    const nextStatus = req.body?.status
    if (!orderId) return res.status(400).json({ ok: false, error: 'invalid orderId' })
    if (!['MAKING', 'DONE'].includes(nextStatus)) {
      return res.status(400).json({ ok: false, error: 'invalid status' })
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const currentResult = await client.query(`SELECT status FROM orders WHERE id = $1 FOR UPDATE`, [
        orderId,
      ])
      if (currentResult.rowCount === 0) {
        await client.query('ROLLBACK')
        return res.status(404).json({ ok: false, error: 'not found' })
      }
      const current = currentResult.rows[0].status
      const allowed =
        (current === 'ACCEPTED' && nextStatus === 'MAKING') ||
        (current === 'MAKING' && nextStatus === 'DONE')
      if (!allowed) {
        await client.query('ROLLBACK')
        return res.status(409).json({ ok: false, error: 'invalid transition' })
      }

      const updated = await client.query(
        `UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING id, ordered_at, status, total_price`,
        [nextStatus, orderId],
      )
      await client.query('COMMIT')
      const o = updated.rows[0]
      res.json({
        ok: true,
        order: {
          id: Number(o.id),
          orderedAt: o.ordered_at,
          status: o.status,
          statusLabel: statusLabel(o.status),
          totalPrice: o.total_price,
        },
      })
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }),
)

// PATCH /api/admin/menus/:menuId/stock
app.patch(
  '/api/admin/menus/:menuId/stock',
  asyncHandler(async (req, res) => {
    const menuId = toInt(req.params.menuId)
    if (!menuId) return res.status(400).json({ ok: false, error: 'invalid menuId' })

    const delta = toInt(req.body?.delta)
    const stock = toInt(req.body?.stock)
    if (delta === null && stock === null) {
      return res.status(400).json({ ok: false, error: 'delta or stock is required' })
    }

    let result
    if (stock !== null) {
      if (stock < 0) return res.status(400).json({ ok: false, error: 'stock must be >= 0' })
      result = await pool.query(
        `UPDATE menus SET stock = $1, updated_at = NOW() WHERE id = $2 RETURNING id, stock`,
        [stock, menuId],
      )
    } else {
      result = await pool.query(
        `UPDATE menus SET stock = GREATEST(0, stock + $1), updated_at = NOW() WHERE id = $2 RETURNING id, stock`,
        [delta, menuId],
      )
    }

    if (result.rowCount === 0) return res.status(404).json({ ok: false, error: 'not found' })
    res.json({ ok: true, menu: { id: Number(result.rows[0].id), stock: result.rows[0].stock } })
  }),
)

app.use((err, req, res, next) => {
  // eslint-disable-next-line no-console
  console.error(err)
  res.status(500).json({ ok: false, error: 'internal error' })
})

const port = Number(process.env.PORT ?? 4000)
app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`Server listening on http://localhost:${port}`)
})

