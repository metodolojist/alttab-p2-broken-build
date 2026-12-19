import { describe, it, expect, beforeEach, vi } from 'vitest'
import { AsyncLocalStorage } from 'async_hooks'
import prisma from '@/lib/db'
import { calculateTotal } from '@/lib/pricing'

const cartStore = vi.hoisted(() => ({ als: null as AsyncLocalStorage<string> | null }))
cartStore.als = new AsyncLocalStorage<string>()
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = cartStore.als!.getStore()
      return name === 'cart' && value ? { value } : undefined
    },
    set: () => {},
  }),
}))

const { POST } = await import('@/app/api/orders/route')
const { GET: getCart } = await import('@/app/api/cart/route')

let chairId: number
let mugId: number

async function order(body: unknown, cart: { productId: number; quantity: number }[]) {
  const res = await cartStore.als!.run(JSON.stringify(cart), () =>
    POST(
      new Request('http://localhost/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      }),
    ),
  )
  return { status: res.status, data: await res.json() }
}

const valid = { name: 'Ayşe Yılmaz', email: 'ayse@example.com' }

describe('POST /api/orders', () => {
  beforeEach(async () => {
    await prisma.orderItem.deleteMany()
    await prisma.order.deleteMany()
    await prisma.customer.deleteMany()
    await prisma.product.deleteMany()
    chairId = (await prisma.product.create({ data: { name: 'Kamp Sandalyesi', price: 899, stock: 1 } })).id
    mugId = (await prisma.product.create({ data: { name: 'Kupa', price: 50, stock: 10 } })).id
  })

  it('başarılı siparişte id ve total döner, stok düşer', async () => {
    const { status, data } = await order(valid, [{ productId: mugId, quantity: 2 }])
    expect(status).toBe(200)
    expect(data.id).toEqual(expect.any(Number))
    expect(data.total).toEqual(expect.any(Number))
    expect((await prisma.product.findUnique({ where: { id: mugId } }))!.stock).toBe(8)
  })

  it('kuponu hacim indiriminden sonra, vergiden önce uygular ve kaydeder', async () => {
    await prisma.coupon.create({ data: { code: 'HOSGELDIN10', percent: 10 } })
    const p = await prisma.product.create({ data: { name: 'Makine', price: 1000, stock: 1 } })
    const cart = [{ productId: p.id, quantity: 1 }]
    const preview = await cartStore.als!.run(JSON.stringify(cart), () =>
      getCart(new Request('http://localhost/api/cart?coupon=hosgeldin10')))
    const { totals } = await preview.json()
    expect(totals).toMatchObject({ discount: 100, couponDiscount: 90, tax: 162, total: 972 })
    const { data } = await order({ ...valid, couponCode: 'hosgeldin10', expectedTotal: totals.total }, cart)
    expect(await prisma.order.findUniqueOrThrow({ where: { id: data.id } })).toMatchObject({
      ...totals, couponCode: 'HOSGELDIN10',
    })
  })

  it.each([
    ['ESKI2023', { active: false }, 'Kupon kodu geçersiz.'],
    ['EXPIRED', { expiresAt: new Date(0) }, 'Bu kuponun süresi dolmuş.'],
    ['YILBASI25', { minTotal: 500 }, 'Bu kupon 500,00 ₺ ve üzeri siparişlerde geçerli.'],
  ] as const)('geçersiz kupon sipariş oluşturmaz: %s', async (code, options, message) => {
    await prisma.coupon.create({ data: { code, percent: 25, ...options } })
    const result = await order({ ...valid, couponCode: code }, [{ productId: mugId, quantity: 1 }])
    expect(result).toMatchObject({ status: 400, data: { error: message } })
    expect(await prisma.order.count()).toBe(0)
  })

  it('yetersiz stokta 409 ve ürün adını döner', async () => {
    const { status, data } = await order(valid, [{ productId: chairId, quantity: 2 }])
    expect(status).toBe(409)
    expect(data.error).toContain('Kamp Sandalyesi')
    expect(await prisma.order.count()).toBe(0)
  })

  it('veritabanında olmayan ürün için 400 döner', async () => {
    const { status, data } = await order(valid, [{ productId: 999, quantity: 1 }])
    expect(status).toBe(400)
    expect(data.error).toEqual(expect.any(String))
    expect(await prisma.order.count()).toBe(0)
  })

  it.each([
    [{ name: 'Ayşe' }],
    [{ name: 'Ayşe', email: '' }],
    [{ name: 'Ayşe', email: 'gecersiz' }],
    [{ name: '   ', email: 'ayse@example.com' }],
    [{ email: 'ayse@example.com' }],
  ])('geçersiz ad/e-posta için 400 döner: %j', async (body) => {
    const { status, data } = await order(body, [{ productId: mugId, quantity: 1 }])
    expect(status).toBe(400)
    expect(data.error).toEqual(expect.any(String))
    expect(await prisma.customer.count()).toBe(0)
  })

  it('bozuk JSON gövdesinde 400 döner', async () => {
    const { status } = await order('{bozuk', [{ productId: mugId, quantity: 1 }])
    expect(status).toBe(400)
  })

  it('beklenmeyen hatada 500 döner, başarı dönmez', async () => {
    const original = prisma.$transaction
    prisma.$transaction = (() => Promise.reject(new Error('db down'))) as any
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { status, data } = await order(valid, [{ productId: mugId, quantity: 1 }])
    expect(status).toBe(500)
    expect(data.error).toEqual(expect.any(String))
    expect(data.id).toBeUndefined()
    expect(err).toHaveBeenCalled()
    prisma.$transaction = original
    err.mockRestore()
  })

  it('eşzamanlı siparişlerde son ürünü yalnızca biri alır, stok eksiye düşmez', async () => {
    const results = await Promise.all(
      [1, 2, 3].map((i) => order({ name: 'Müşteri ' + i, email: `m${i}@example.com` }, [{ productId: chairId, quantity: 1 }])),
    )
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409])
    expect((await prisma.product.findUnique({ where: { id: chairId } }))!.stock).toBe(0)
    expect(await prisma.order.count()).toBe(1)
  })

  it('stok düşümü başarısız olursa sipariş ve diğer stok düşümleri geri alınır', async () => {
    const results = await Promise.all([
      order({ name: 'A', email: 'a@example.com' }, [
        { productId: mugId, quantity: 3 },
        { productId: chairId, quantity: 1 },
      ]),
      order({ name: 'B', email: 'b@example.com' }, [{ productId: chairId, quantity: 1 }]),
    ])
    expect(results.map((r) => r.status).sort()).toEqual([200, 409])
    const mugStock = (await prisma.product.findUnique({ where: { id: mugId } }))!.stock
    const mugOrdered = await prisma.orderItem.aggregate({ where: { productId: mugId }, _sum: { quantity: true } })
    expect(mugStock + (mugOrdered._sum.quantity ?? 0)).toBe(10)
    expect((await prisma.product.findUnique({ where: { id: chairId } }))!.stock).toBe(0)
    expect(await prisma.order.count()).toBe(1)
    expect(await prisma.orderItem.count({ where: { order: { items: { none: {} } } } })).toBe(0)
  })

  it.each([[1000, 1], [999.99, 1], [333.33, 3], [1333.33, 1]])(
    'kaydedilen sipariş tutarı sepet tutarıyla aynıdır: %d x %d',
    async (price, quantity) => {
      const p = await prisma.product.create({ data: { name: 'Ürün', price, stock: 10 } })
      const { status, data } = await order(valid, [{ productId: p.id, quantity }])
      expect(status).toBe(200)
      const expected = calculateTotal([{ price, quantity }])
      const saved = await prisma.order.findUnique({ where: { id: data.id } })
      expect(data.total).toBe(expected.total)
      expect({ subtotal: saved!.subtotal, discount: saved!.discount, tax: saved!.tax, total: saved!.total }).toEqual(expected)
    },
  )
})
