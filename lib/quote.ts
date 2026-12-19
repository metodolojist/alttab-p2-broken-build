import prisma from './db'
import { calculateTotal, type PriceLine } from './pricing'

export async function quote(lines: PriceLine[], code: unknown) {
  const totals = calculateTotal(lines)
  const invalid = (error: string) => ({ totals, error, couponCode: null })
  if (code == null || code === '') return { totals, error: null, couponCode: null }
  const normalized = typeof code === 'string' ? code.trim().toUpperCase() : ''
  const coupon = await prisma.coupon.findUnique({ where: { code: normalized } })
  if (!coupon?.active || coupon.percent < 1 || coupon.percent > 100) return invalid('Kupon kodu geçersiz.')
  if (coupon.expiresAt && coupon.expiresAt.getTime() <= Date.now()) return invalid('Bu kuponun süresi dolmuş.')
  if (coupon.minTotal && totals.subtotal < coupon.minTotal) {
    const min = coupon.minTotal.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    return invalid(`Bu kupon ${min} ₺ ve üzeri siparişlerde geçerli.`)
  }
  return { totals: calculateTotal(lines, coupon.percent), error: null, couponCode: coupon.code }
}
