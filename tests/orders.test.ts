import { describe, it, expect, beforeEach, vi } from 'vitest'
import prisma from '@/lib/db'

let cartCookie: string | undefined
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (name === 'cart' && cartCookie ? { value: cartCookie } : undefined),
    set: () => {},
  }),
}))

const { POST } = await import('@/app/api/orders/route')

let chairId: number
let mugId: number

async function order(body: unknown, cart: { productId: number; quantity: number }[]) {
  cartCookie = JSON.stringify(cart)
  const res = await POST(
    new Request('http://localhost/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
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
    const spy = vi.spyOn(prisma.order, 'create').mockRejectedValueOnce(new Error('db down'))
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { status, data } = await order(valid, [{ productId: mugId, quantity: 1 }])
    expect(status).toBe(500)
    expect(data.error).toEqual(expect.any(String))
    expect(data.id).toBeUndefined()
    expect(err).toHaveBeenCalled()
    spy.mockRestore()
    err.mockRestore()
  })
})
