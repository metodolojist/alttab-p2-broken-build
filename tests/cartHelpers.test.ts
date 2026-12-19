import { describe, it, expect } from 'vitest'
import { cartItemCount } from '@/helpers/cartHelpers'

const item = (price: number, quantity: number) => ({ productId: 1, quantity, product: { price } })

describe('cart helpers', () => {
  it('sepetteki ürün adedini sayar', () => {
    expect(cartItemCount([item(10, 2), item(5, 3)])).toBe(5)
  })
})
