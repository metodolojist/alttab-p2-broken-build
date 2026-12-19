import { describe, it, expect } from 'vitest'
import { computeOrderTotals } from '@/utils/order_utils'

describe('computeOrderTotals', () => {
  it('ara toplamı ve KDV yi hesaplar', () => {
    const t = computeOrderTotals([
      { price: 100, quantity: 2 },
      { price: 50, quantity: 1 },
    ])
    expect(t.subtotal).toBe(250)
    expect(t.tax).toBe(50)
    expect(t.total).toBe(300)
  })

  it('1000 TL lik siparişte indirim uygulanmaz', () => {
    const t = computeOrderTotals([{ price: 1000, quantity: 1 }])
    expect(t.discount).toBe(0)
    expect(t.total).toBe(1200)
  })

  it('1000 TL üzeri siparişte %10 indirim uygulanır', () => {
    const t = computeOrderTotals([{ price: 1500, quantity: 1 }])
    expect(t.discount).toBe(180)
    expect(t.total).toBe(1620)
  })
})
