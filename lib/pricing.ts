/**
 * Pricing
 *
 * Sepet ve sipariş tutarları bu modül üzerinden hesaplanır.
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
  couponDiscount?: number
  tax: number
  total: number
}

export function calculateTotal(lines: PriceLine[], percent = 0): PriceResult {
  const subtotal = lines.reduce((sum, l) => sum + toKurus(l.price) * l.quantity, 0)
  const discount = subtotal >= toKurus(DISCOUNT_THRESHOLD) ? Math.round(subtotal * DISCOUNT_RATE) : 0
  const couponDiscount = Math.round(applyCoupon(subtotal - discount, percent))
  const net = subtotal - discount - couponDiscount
  const tax = Math.round(net * TAX_RATE)

  return {
    subtotal: fromKurus(subtotal),
    discount: fromKurus(discount),
    ...(percent ? { couponDiscount: fromKurus(couponDiscount) } : {}),
    tax: fromKurus(tax),
    total: fromKurus(net + tax),
  }
}

export function applyCoupon(amount: number, percent: number) {
  if (percent <= 0 || percent > 100) return 0
  return (amount * percent) / 100
}
