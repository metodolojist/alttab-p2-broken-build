/**
 * Pricing
 *
 * Sepet ve sipariş tutarları bu modül üzerinden hesaplanır.
 * Kupon desteği için applyCoupon hazır.
 */
import { TAX_RATE, DISCOUNT_THRESHOLD, DISCOUNT_RATE } from './config'
import { toKurus, fromKurus } from '@/utils/money'

export interface PriceLine {
  price: number
  quantity: number
}

export interface PriceResult {
  subtotal: number
  discount: number
  tax: number
  total: number
}

export function calculateTotal(lines: PriceLine[]): PriceResult {
  const subtotal = lines.reduce((sum, l) => sum + toKurus(l.price) * l.quantity, 0)
  const discount = subtotal >= toKurus(DISCOUNT_THRESHOLD) ? Math.round(subtotal * DISCOUNT_RATE) : 0
  const tax = Math.round((subtotal - discount) * TAX_RATE)

  return {
    subtotal: fromKurus(subtotal),
    discount: fromKurus(discount),
    tax: fromKurus(tax),
    total: fromKurus(subtotal - discount + tax),
  }
}

export function applyCoupon(amount: number, percent: number) {
  if (percent <= 0 || percent > 100) return 0
  return (amount * percent) / 100
}
