import { describe, it, expect, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import prisma from '@/lib/db'
import { middleware } from '@/middleware'
import { ADMIN_COOKIE, createAdminSession, isAdminSession, signCustomerId, customerIdFrom } from '@/lib/auth'
import { CUSTOMER_COOKIE } from '@/lib/config'
import * as stockRoute from '@/app/api/admin/stock/route'
import * as productsRoute from '@/app/api/admin/products/route'
import * as sessionRoute from '@/app/api/admin/session/route'
import * as cancelRoute from '@/app/api/orders/[id]/cancel/route'

function req(path: string, init: { method?: string; body?: unknown; cookies?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (init.cookies) headers.cookie = Object.entries(init.cookies).map(([k, v]) => `${k}=${v}`).join('; ')
  return new NextRequest('http://localhost' + path, {
    method: init.method || 'GET',
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
}

let productId: number

beforeEach(async () => {
  await prisma.orderItem.deleteMany()
  await prisma.order.deleteMany()
  await prisma.customer.deleteMany()
  await prisma.product.deleteMany()
  productId = (await prisma.product.create({ data: { name: 'Kupa', price: 50, stock: 10 } })).id
})

describe('admin oturumu', () => {
  it('imzalı oturum doğrulanır, değiştirilmiş veya süresi dolmuş oturum reddedilir', async () => {
    const token = await createAdminSession()
    expect(await isAdminSession(token)).toBe(true)
    expect(await isAdminSession(token.slice(0, -2) + 'xx')).toBe(false)
    expect(await isAdminSession('admin:9999999999999.abc')).toBe(false)
    expect(await isAdminSession('1')).toBe(false)
    expect(await isAdminSession(undefined)).toBe(false)
    expect(await isAdminSession(await createAdminSession(Date.now() - 9 * 60 * 60 * 1000))).toBe(false)
  })

  it('müşteri çerezi admin oturumu yerine geçmez', async () => {
    expect(await isAdminSession(await signCustomerId(1))).toBe(false)
    expect(await customerIdFrom(await signCustomerId(7))).toBe(7)
    expect(await customerIdFrom('7')).toBeNull()
  })

  it('yanlış şifre 401 döner ve çerez set edilmez', async () => {
    const res = await sessionRoute.POST(req('/api/admin/session', { method: 'POST', body: { password: 'yanlis' } }))
    expect(res.status).toBe(401)
    expect(res.headers.get('set-cookie')).toBeNull()
  })

  it('doğru şifre httpOnly oturum çerezi set eder', async () => {
    const res = await sessionRoute.POST(
      req('/api/admin/session', { method: 'POST', body: { password: process.env.ADMIN_PASSWORD } }),
    )
    expect(res.status).toBe(200)
    const cookie = res.headers.get('set-cookie')!
    expect(cookie).toContain(ADMIN_COOKIE + '=')
    expect(cookie.toLowerCase()).toContain('httponly')
    const token = decodeURIComponent(cookie.split(';')[0].split('=').slice(1).join('='))
    expect(await isAdminSession(token)).toBe(true)
  })
})

describe('middleware', () => {
  it('oturumsuz /admin isteğini login sayfasına yönlendirir', async () => {
    const res = await middleware(req('/admin'))
    expect([307, 308]).toContain(res.status)
    expect(new URL(res.headers.get('location')!).pathname).toBe('/admin/login')
  })

  it('oturumsuz /api/admin/* isteğine 401 döner', async () => {
    for (const path of ['/api/admin/stock', '/api/admin/products']) {
      expect((await middleware(req(path, { method: 'POST' }))).status).toBe(401)
    }
  })

  it('sahte çerezle erişim yok', async () => {
    const res = await middleware(req('/api/admin/stock', { cookies: { [ADMIN_COOKIE]: '1' } }))
    expect(res.status).toBe(401)
  })

  it('login sayfası ve oturum endpointi serbest, geçerli oturumla admin açılır', async () => {
    expect((await middleware(req('/admin/login'))).headers.get('x-middleware-next')).toBe('1')
    expect((await middleware(req('/api/admin/session', { method: 'POST' }))).headers.get('x-middleware-next')).toBe('1')
    const ok = await middleware(req('/admin', { cookies: { [ADMIN_COOKIE]: await createAdminSession() } }))
    expect(ok.headers.get('x-middleware-next')).toBe('1')
  })
})

describe('admin API route handlerları', () => {
  it('oturumsuz istekler 401 döner ve veriyi değiştirmez', async () => {
    const stock = await stockRoute.POST(req('/api/admin/stock', { method: 'POST', body: { productId, stock: 999 } }))
    expect(stock.status).toBe(401)
    const put = await productsRoute.PUT(req('/api/admin/products', { method: 'PUT', body: { id: productId, price: 1 } }))
    expect(put.status).toBe(401)
    const post = await productsRoute.POST(req('/api/admin/products', { method: 'POST', body: { name: 'X', price: 1 } }))
    expect(post.status).toBe(401)
    expect((await productsRoute.GET(req('/api/admin/products'))).status).toBe(401)
    const p = await prisma.product.findUnique({ where: { id: productId } })
    expect(p).toMatchObject({ stock: 10, price: 50 })
    expect(await prisma.product.count()).toBe(1)
  })

  it('oturumlu istek stoğu günceller', async () => {
    const cookies = { [ADMIN_COOKIE]: await createAdminSession() }
    const res = await stockRoute.POST(req('/api/admin/stock', { method: 'POST', body: { productId, stock: 3 }, cookies }))
    expect(res.status).toBe(200)
    expect((await prisma.product.findUnique({ where: { id: productId } }))!.stock).toBe(3)
  })
})

describe('POST /api/orders/[id]/cancel', () => {
  async function setup() {
    const owner = await prisma.customer.create({ data: { email: 'sahip@example.com' } })
    const other = await prisma.customer.create({ data: { email: 'baska@example.com' } })
    const order = await prisma.order.create({ data: { customerId: owner.id } })
    return { owner, other, order }
  }
  const cancel = async (id: number | string, cookies?: Record<string, string>) =>
    cancelRoute.POST(req(`/api/orders/${id}/cancel`, { method: 'POST', cookies }), {
      params: Promise.resolve({ id: String(id) }),
    })

  it('başkasının siparişini iptal etmek 403 döner', async () => {
    const { other, order } = await setup()
    const res = await cancel(order.id, { [CUSTOMER_COOKIE]: await signCustomerId(other.id) })
    expect(res.status).toBe(403)
    expect((await prisma.order.findUnique({ where: { id: order.id } }))!.status).toBe('PENDING')
  })

  it('oturumsuz veya sahte müşteri çereziyle 403 döner', async () => {
    const { owner, order } = await setup()
    expect((await cancel(order.id)).status).toBe(403)
    expect((await cancel(order.id, { [CUSTOMER_COOKIE]: String(owner.id) })).status).toBe(403)
    expect((await prisma.order.findUnique({ where: { id: order.id } }))!.status).toBe('PENDING')
  })

  it('sipariş sahibi iptal edebilir', async () => {
    const { owner, order } = await setup()
    const res = await cancel(order.id, { [CUSTOMER_COOKIE]: await signCustomerId(owner.id) })
    expect(res.status).toBe(200)
    expect((await prisma.order.findUnique({ where: { id: order.id } }))!.status).toBe('CANCELLED')
  })

  it('eşzamanlı iptalde her kalemi yalnızca bir kez iade eder', async () => {
    const { owner, order } = await setup()
    const second = await prisma.product.create({ data: { name: 'Kupa', price: 5, stock: 0 } })
    await prisma.orderItem.createMany({ data: [
      { orderId: order.id, productId, unitPrice: 50, quantity: 2 },
      { orderId: order.id, productId: second.id, unitPrice: 5, quantity: 3 },
    ] })
    const cookies = { [CUSTOMER_COOKIE]: await signCustomerId(owner.id) }
    const responses = await Promise.all([cancel(order.id, cookies), cancel(order.id, cookies)])
    expect(responses.map(r => r.status).sort()).toEqual([200, 409])
    expect((await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stock).toBe(12)
    expect((await prisma.product.findUniqueOrThrow({ where: { id: second.id } })).stock).toBe(3)
  })

  it('aynı e-posta ile başka oturumdan iptal edilemez, kargodaki sipariş korunur', async () => {
    const { owner, order } = await setup()
    await prisma.order.update({ where: { id: order.id }, data: { sessionId: 'first', status: 'SHIPPED' } })
    expect((await cancel(order.id, { [CUSTOMER_COOKIE]: await signCustomerId(owner.id, 'second') })).status).toBe(403)
    const res = await cancel(order.id, { [CUSTOMER_COOKIE]: await signCustomerId(owner.id, 'first') })
    expect(res.status).toBe(409)
    expect((await res.json()).error).toContain('Kargodaki')
  })

  it('olmayan sipariş 404 döner', async () => {
    const { owner } = await setup()
    const cookies = { [CUSTOMER_COOKIE]: await signCustomerId(owner.id) }
    expect((await cancel(999999, cookies)).status).toBe(404)
    expect((await cancel('abc', cookies)).status).toBe(404)
  })
})
