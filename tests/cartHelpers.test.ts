import { describe, it, expect } from 'vitest'
import { cartItemCount, checkoutErrors } from '@/helpers/cartHelpers'
import { lowStock } from '@/lib/stock'

const item = (price: number, quantity: number) => ({ productId: 1, quantity, product: { price } })

describe('cart helpers', () => {
  it('alan hatalarını ayrı ayrı gösterir', () => {
    const errors = checkoutErrors('  ', 'a b@test.com')
    expect(errors.name).toBeTruthy()
    expect(errors.email).toBeTruthy()
    expect(checkoutErrors('Ayşe', 'ayse@test.com')).toEqual({ name: '', email: '' })
  })

  it('düşük stokları eşik dahil artan sırayla listeler', () => {
    const products = [5, 6, 0, 3].map(stock => ({ stock }))
    expect(lowStock(products).map(p => p.stock)).toEqual([0, 3, 5])
    expect(lowStock([{ stock: 6 }])).toEqual([])
  })

  it('sepetteki ürün adedini sayar', () => {
    expect(cartItemCount([item(10, 2), item(5, 3)])).toBe(5)
  })
})
