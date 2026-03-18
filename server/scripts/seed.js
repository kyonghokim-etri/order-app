require('dotenv').config({ override: true })

const { pool } = require('../db')

async function upsertMenu(client, menu) {
  const result = await client.query(
    `
      INSERT INTO menus (name, description, price, image_url, stock)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (name) DO UPDATE SET
        description = EXCLUDED.description,
        price = EXCLUDED.price,
        image_url = EXCLUDED.image_url
      RETURNING id;
    `,
    [menu.name, menu.description, menu.price, menu.imageUrl, menu.stock],
  )
  return result.rows[0].id
}

async function upsertOption(client, menuId, option) {
  await client.query(
    `
      INSERT INTO options (menu_id, name, delta_price)
      VALUES ($1, $2, $3)
      ON CONFLICT (menu_id, name) DO UPDATE SET
        delta_price = EXCLUDED.delta_price;
    `,
    [menuId, option.name, option.deltaPrice],
  )
}

async function main() {
  const seedMenus = [
    {
      name: '아메리카노(ICE)',
      description: '간단한 설명...',
      price: 4000,
      imageUrl: '/static/americano-ice.jpg',
      stock: 10,
      options: [
        { name: '샷 추가', deltaPrice: 500 },
        { name: '시럽 추가', deltaPrice: 0 },
      ],
    },
    {
      name: '아메리카노(HOT)',
      description: '간단한 설명...',
      price: 4000,
      imageUrl: '/static/americano-hot.jpg',
      stock: 10,
      options: [
        { name: '샷 추가', deltaPrice: 500 },
        { name: '시럽 추가', deltaPrice: 0 },
      ],
    },
    {
      name: '카페라떼',
      description: '간단한 설명...',
      price: 5000,
      imageUrl: '/static/caffe-latte.jpg',
      stock: 10,
      options: [
        { name: '샷 추가', deltaPrice: 500 },
        { name: '바닐라 추가', deltaPrice: 700 },
      ],
    },
  ]

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    for (const m of seedMenus) {
      const menuId = await upsertMenu(client, m)
      for (const o of m.options) {
        await upsertOption(client, menuId, o)
      }
    }
    await client.query('COMMIT')
    console.log('DB seed complete')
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

