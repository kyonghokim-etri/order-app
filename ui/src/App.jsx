import React from 'react'
import './App.css'
import americanoIceImg from './assets/americano-ice.jpg'
import americanoHotImg from './assets/americano-hot.jpg'
import caffeLatteImg from './assets/caffe-latte.jpg'

function App() {
  const imageByMenuName = React.useMemo(
    () => ({
      '아메리카노(ICE)': americanoIceImg,
      '아메리카노(HOT)': americanoHotImg,
      카페라떼: caffeLatteImg,
    }),
    [],
  )

  const formatWon = (value) => `${Number(value).toLocaleString('ko-KR')}원`

  const [activeTab, setActiveTab] = React.useState('order')
  const [menus, setMenus] = React.useState([])
  const [isMenusLoading, setIsMenusLoading] = React.useState(false)
  const [menusError, setMenusError] = React.useState('')
  const [selectedOptionsByMenuId, setSelectedOptionsByMenuId] = React.useState(() => ({}))
  const [cart, setCart] = React.useState([])

  const [adminOrders, setAdminOrders] = React.useState([])
  const [isOrdersLoading, setIsOrdersLoading] = React.useState(false)
  const [ordersError, setOrdersError] = React.useState('')

  const API_BASE_URL =
    import.meta.env.VITE_API_BASE_URL?.trim() || 'https://order-app-backend-q1il.onrender.com'

  const apiFetch = React.useCallback(async (url, options) => {
    const fullUrl = url.startsWith('http') ? url : `${API_BASE_URL}${url}`
    const res = await fetch(fullUrl, {
      headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
      ...options,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      const message = data?.error || `HTTP ${res.status}`
      throw new Error(message)
    }
    return data
  }, [API_BASE_URL])

  const loadMenus = React.useCallback(async () => {
    setIsMenusLoading(true)
    setMenusError('')
    try {
      const data = await apiFetch('/api/menus')
      const nextMenus = (data?.menus ?? []).map((m) => ({
        ...m,
        // DB에서 내려준 imageUrl을 최우선으로 사용
        imageUrl: m.imageUrl ?? imageByMenuName[m.name] ?? '',
      }))
      setMenus(nextMenus)
    } catch (e) {
      setMenusError(e instanceof Error ? e.message : String(e))
    } finally {
      setIsMenusLoading(false)
    }
  }, [apiFetch, imageByMenuName])

  const loadAdminOrders = React.useCallback(async () => {
    setIsOrdersLoading(true)
    setOrdersError('')
    try {
      const data = await apiFetch('/api/admin/orders')
      setAdminOrders(data?.orders ?? [])
    } catch (e) {
      setOrdersError(e instanceof Error ? e.message : String(e))
    } finally {
      setIsOrdersLoading(false)
    }
  }, [apiFetch])

  React.useEffect(() => {
    loadMenus()
  }, [loadMenus])

  React.useEffect(() => {
    if (activeTab === 'admin') {
      loadAdminOrders()
      if (menus.length === 0) loadMenus()
    }
  }, [activeTab, loadAdminOrders, loadMenus, menus.length])

  const toggleOption = (menuId, optionId) => {
    setSelectedOptionsByMenuId((prev) => {
      const prevSet = new Set(prev[menuId] ?? [])
      if (prevSet.has(optionId)) prevSet.delete(optionId)
      else prevSet.add(optionId)
      return { ...prev, [menuId]: Array.from(prevSet) }
    })
  }

  const addToCart = (menu) => {
    const selectedOptionIds = (selectedOptionsByMenuId[menu.id] ?? []).slice().sort()
    const selectedOptions = selectedOptionIds
      .map((id) => menu.options.find((o) => o.id === id))
      .filter(Boolean)

    const key = `${menu.id}:${selectedOptionIds.join(',')}`
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.key === key)
      if (idx === -1) {
        return [
          ...prev,
          {
            key,
            menuId: menu.id,
            name: menu.name,
            basePrice: menu.price,
            options: selectedOptions,
            quantity: 1,
          },
        ]
      }
      const next = prev.slice()
      next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 }
      return next
    })
  }

  const getUnitPrice = (item) =>
    item.basePrice + item.options.reduce((sum, o) => sum + (o.deltaPrice ?? 0), 0)
  const getLineTotal = (item) => getUnitPrice(item) * item.quantity
  const totalPrice = cart.reduce((sum, item) => sum + getLineTotal(item), 0)

  const submitOrder = () => {
    if (cart.length === 0) return
    ;(async () => {
      try {
        const items = cart.map((item) => ({
          menuId: item.menuId,
          quantity: item.quantity,
          optionIds: item.options.map((o) => o.id),
        }))
        await apiFetch('/api/orders', { method: 'POST', body: JSON.stringify({ items }) })
        window.alert('주문이 완료되었습니다.')
        setCart([])
        await loadMenus()
        await loadAdminOrders()
      } catch (e) {
        window.alert(e instanceof Error ? e.message : String(e))
      }
    })()
  }

  const changeStock = (menuId, delta) => {
    ;(async () => {
      try {
        const data = await apiFetch(`/api/admin/menus/${menuId}/stock`, {
          method: 'PATCH',
          body: JSON.stringify({ delta }),
        })
        const nextStock = data?.menu?.stock
        if (typeof nextStock === 'number') {
          setMenus((prev) => prev.map((m) => (m.id === menuId ? { ...m, stock: nextStock } : m)))
        } else {
          await loadMenus()
        }
      } catch (e) {
        window.alert(e instanceof Error ? e.message : String(e))
      }
    })()
  }

  const getStockStatus = (count) => {
    if (count === 0) return '품절'
    if (count < 5) return '주의'
    return '정상'
  }

  const startMaking = (orderId) => {
    ;(async () => {
      try {
        await apiFetch(`/api/admin/orders/${orderId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'MAKING' }),
        })
        await loadAdminOrders()
      } catch (e) {
        window.alert(e instanceof Error ? e.message : String(e))
      }
    })()
  }

  const finishMaking = (orderId) => {
    ;(async () => {
      try {
        await apiFetch(`/api/admin/orders/${orderId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'DONE' }),
        })
        await loadAdminOrders()
      } catch (e) {
        window.alert(e instanceof Error ? e.message : String(e))
      }
    })()
  }

  const adminSummary = React.useMemo(() => {
    const total = adminOrders.length
    const byStatus = adminOrders.reduce(
      (acc, o) => {
        const label = o.statusLabel ?? o.status
        if (label === '주문 접수') acc.accepted += 1
        if (label === '제조 중') acc.making += 1
        if (label === '제조 완료') acc.done += 1
        return acc
      },
      { accepted: 0, making: 0, done: 0 },
    )

    return {
      total,
      ...byStatus,
    }
  }, [adminOrders])

  return (
    <div className="appShell">
      <header className="topNav">
        <div className="brand" aria-label="브랜드">
          COZY
        </div>
        <nav className="tabs" aria-label="상단 내비게이션">
          <button
            type="button"
            className={`tabBtn ${activeTab === 'order' ? 'active' : ''}`}
            onClick={() => setActiveTab('order')}
          >
            주문하기
          </button>
          <button
            type="button"
            className={`tabBtn ${activeTab === 'admin' ? 'active' : ''}`}
            onClick={() => setActiveTab('admin')}
          >
            관리자
          </button>
        </nav>
      </header>

      {activeTab === 'order' ? (
        <main className="page">
          <section className="menuGrid" aria-label="메뉴 목록">
            {isMenusLoading ? (
              <div className="menuLoading">메뉴를 불러오는 중...</div>
            ) : menusError ? (
              <div className="menuError">
                메뉴를 불러오지 못했습니다. ({menusError}){' '}
                <button type="button" className="tabBtn" onClick={loadMenus}>
                  다시 시도
                </button>
              </div>
            ) : (
              menus.map((menu) => {
              const selectedOptionIds = new Set(selectedOptionsByMenuId[menu.id] ?? [])
              return (
                <article key={menu.id} className="menuCard">
                  <div className="menuImage">
                    <img
                      className="menuImageImg"
                      src={menu.imageUrl}
                      alt={`${menu.name} 이미지`}
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                  <div className="menuTitle">{menu.name}</div>
                  <div className="menuPrice">{formatWon(menu.price)}</div>
                  {menu.description ? (
                    <div className="menuDesc">{menu.description}</div>
                  ) : null}

                  <div className="menuOptions" aria-label="옵션 선택">
                    {menu.options.map((opt) => {
                      const checked = selectedOptionIds.has(opt.id)
                      const delta = opt.deltaPrice ?? 0
                      const sign = delta >= 0 ? '+' : '-'
                      const label = `${opt.name} (${sign}${formatWon(Math.abs(delta))})`
                      return (
                        <label key={opt.id} className="optionRow">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOption(menu.id, opt.id)}
                          />
                          <span>{label}</span>
                        </label>
                      )
                    })}
                  </div>

                  <button type="button" className="primaryBtn" onClick={() => addToCart(menu)}>
                    담기
                  </button>
                </article>
              )
            })
            )}
          </section>

          <section className="cartBox" aria-label="장바구니">
            <div className="cartHeader">장바구니</div>

            <div className="cartBody">
              <div className="cartItems" aria-label="장바구니 항목">
                {cart.length === 0 ? (
                  <div className="cartEmpty">담긴 메뉴가 없습니다.</div>
                ) : (
                  cart.map((item) => {
                    const optionNames = item.options.map((o) => o.name)
                    const optionSummary =
                      optionNames.length > 0 ? ` (${optionNames.join(', ')})` : ''
                    return (
                      <div key={item.key} className="cartRow">
                        <div className="cartRowLeft">
                          {item.name}
                          {optionSummary} <span className="muted">x</span> {item.quantity}
                        </div>
                        <div className="cartRowRight">{formatWon(getLineTotal(item))}</div>
                      </div>
                    )
                  })
                )}
              </div>

              <div className="cartSummary" aria-label="주문 요약">
                <div className="totalLine">
                  <span className="totalLabel">총 금액</span>
                  <span className="totalValue">{formatWon(totalPrice)}</span>
                </div>
                <button
                  type="button"
                  className="primaryBtn"
                  disabled={cart.length === 0}
                  onClick={submitOrder}
                >
                  주문하기
                </button>
              </div>
            </div>
          </section>
        </main>
      ) : (
        <main className="page">
          {adminOrders.length === 0 && !isOrdersLoading && !ordersError ? null : null}
          {/* 관리자 대시보드 */}
          <section className="adminSection">
            <h2 className="adminSectionTitle">관리자 대시보드</h2>
            <div className="adminDashboardRow">
              <div className="adminStatCard">
                <div className="adminStatLabel">총 주문</div>
                <div className="adminStatValue">{adminSummary.total}</div>
              </div>
              <div className="adminStatCard">
                <div className="adminStatLabel">주문 접수</div>
                <div className="adminStatValue">{adminSummary.accepted}</div>
              </div>
              <div className="adminStatCard">
                <div className="adminStatLabel">제조 중</div>
                <div className="adminStatValue">{adminSummary.making}</div>
              </div>
              <div className="adminStatCard">
                <div className="adminStatLabel">제조 완료</div>
                <div className="adminStatValue">{adminSummary.done}</div>
              </div>
            </div>
          </section>

          {/* 재고 현황 */}
          <section className="adminSection">
            <h2 className="adminSectionTitle">재고 현황</h2>
            <div className="inventoryGrid">
              {menus.map((menu) => {
                const count = menu.stock ?? 0
                const stockStatus = getStockStatus(count)
                return (
                  <article key={menu.id} className="inventoryCard">
                    <div className="inventoryName">{menu.name}</div>
                    <div className="inventoryCountRow">
                      <span className="inventoryCount">{count}개</span>
                      <span
                        className={`stockStatusTag stockStatus-${stockStatus}`}
                      >
                        {stockStatus}
                      </span>
                    </div>
                    <div className="inventoryActions">
                      <button
                        type="button"
                        className="squareBtn"
                        onClick={() => changeStock(menu.id, 1)}
                        aria-label={`${menu.name} 재고 증가`}
                      >
                        +
                      </button>
                      <button
                        type="button"
                        className="squareBtn"
                        onClick={() => changeStock(menu.id, -1)}
                        aria-label={`${menu.name} 재고 감소`}
                      >
                        -
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          </section>

          {/* 주문 현황 */}
          <section className="adminSection">
            <h2 className="adminSectionTitle">주문 현황</h2>
            <div className="orderList">
              {isOrdersLoading ? (
                <div className="orderEmpty">주문을 불러오는 중...</div>
              ) : ordersError ? (
                <div className="orderEmpty">
                  주문을 불러오지 못했습니다. ({ordersError}){' '}
                  <button type="button" className="tabBtn" onClick={loadAdminOrders}>
                    다시 시도
                  </button>
                </div>
              ) : adminOrders.length === 0 ? (
                <div className="orderEmpty">현재 접수된 주문이 없습니다.</div>
              ) : (
                adminOrders.map((order) => (
                  <div key={order.id} className="orderRow">
                    <div className="orderDate">
                      {new Date(order.orderedAt).toLocaleString('ko-KR', {
                        month: 'numeric',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                    <div className="orderSummary">{order.summary}</div>
                    <div className="orderPrice">{formatWon(order.totalPrice)}</div>
                    <div className="orderStatusArea">
                      <span className="orderStatusText">{order.statusLabel ?? order.status}</span>
                      {(order.statusLabel ?? order.status) === '주문 접수' && (
                        <button
                          type="button"
                          className="primaryBtn orderActionBtn"
                          onClick={() => startMaking(order.id)}
                        >
                          제조 시작
                        </button>
                      )}
                      {(order.statusLabel ?? order.status) === '제조 중' && (
                        <button
                          type="button"
                          className="primaryBtn orderActionBtn"
                          onClick={() => finishMaking(order.id)}
                        >
                          제조 완료
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </main>
      )}
    </div>
  )
}

export default App
