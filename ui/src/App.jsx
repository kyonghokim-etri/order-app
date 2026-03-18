import React from 'react'
import './App.css'
import americanoIceImg from './assets/americano-ice.jpg'
import americanoHotImg from './assets/americano-hot.jpg'
import caffeLatteImg from './assets/caffe-latte.jpg'

function App() {
  const menus = [
    {
      id: 'ame-ice',
      name: '아메리카노(ICE)',
      price: 4000,
      description: '간단한 설명...',
      imageUrl: americanoIceImg,
      options: [
        { id: 'shot', name: '샷 추가', deltaPrice: 500 },
        { id: 'syrup', name: '시럽 추가', deltaPrice: 0 },
      ],
    },
    {
      id: 'ame-hot',
      name: '아메리카노(HOT)',
      price: 4000,
      description: '간단한 설명...',
      imageUrl: americanoHotImg,
      options: [
        { id: 'shot', name: '샷 추가', deltaPrice: 500 },
        { id: 'syrup', name: '시럽 추가', deltaPrice: 0 },
      ],
    },
    {
      id: 'latte',
      name: '카페라떼',
      price: 5000,
      description: '간단한 설명...',
      imageUrl: caffeLatteImg,
      options: [
        { id: 'shot', name: '샷 추가', deltaPrice: 500 },
        { id: 'vanilla', name: '바닐라 추가', deltaPrice: 700 },
      ],
    },
  ]

  const formatWon = (value) => `${Number(value).toLocaleString('ko-KR')}원`

  const [activeTab, setActiveTab] = React.useState('order')
  const [selectedOptionsByMenuId, setSelectedOptionsByMenuId] = React.useState(() => ({}))
  const [cart, setCart] = React.useState([])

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
    window.alert('주문이 완료되었습니다.')
    setCart([])
  }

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
            {menus.map((menu) => {
              const selectedOptionIds = new Set(selectedOptionsByMenuId[menu.id] ?? [])
              return (
                <article key={menu.id} className="menuCard">
                  <div className="menuImage">
                    <img className="menuImageImg" src={menu.imageUrl} alt={`${menu.name} 이미지`} />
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
            })}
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
          <section className="placeholder">
            <h2 className="placeholderTitle">관리자</h2>
            <p className="placeholderDesc">관리자 화면은 다음 단계에서 구현합니다.</p>
          </section>
        </main>
      )}
    </div>
  )
}

export default App
