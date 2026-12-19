import { describe, it, expect } from 'vitest'
import { calculateTotal } from '@/lib/pricing'

const line = (price: number, quantity = 1) => ({ price, quantity })

describe('calculateTotal', () => {
  it('ara toplamı ve %20 KDV yi hesaplar', () => {
    expect(calculateTotal([line(100, 2), line(50)])).toEqual({ subtotal: 250, discount: 0, tax: 50, total: 300 })
  })

  it('eşik altında indirim uygulanmaz', () => {
    expect(calculateTotal([line(999.99)])).toEqual({ subtotal: 999.99, discount: 0, tax: 200, total: 1199.99 })
  })

  it('tam 1000 TL de %10 indirim uygulanır, KDV indirimden sonra hesaplanır', () => {
    expect(calculateTotal([line(1000)])).toEqual({ subtotal: 1000, discount: 100, tax: 180, total: 1080 })
  })

  it('eşik üstünde %10 indirim uygulanır', () => {
    expect(calculateTotal([line(1500)])).toEqual({ subtotal: 1500, discount: 150, tax: 270, total: 1620 })
  })

  it('kuruşlu fiyatlarda kalemler toplama kuruşu kuruşuna eşittir', () => {
    for (const lines of [[line(333.33, 3)], [line(1333.33)], [line(216.67, 3), line(83.33, 7)], [line(0.1, 3)]]) {
      const t = calculateTotal(lines)
      for (const v of Object.values(t)) expect(Number(v.toFixed(2))).toBe(v)
      expect(Math.round((t.subtotal - t.discount + t.tax) * 100)).toBe(Math.round(t.total * 100))
    }
    expect(calculateTotal([line(333.33, 3)])).toEqual({ subtotal: 999.99, discount: 0, tax: 200, total: 1199.99 })
    expect(calculateTotal([line(1333.33)])).toEqual({ subtotal: 1333.33, discount: 133.33, tax: 240, total: 1440 })
  })

  it('boş sepet sıfırdır', () => {
    expect(calculateTotal([])).toEqual({ subtotal: 0, discount: 0, tax: 0, total: 0 })
  })
})
