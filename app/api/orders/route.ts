import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import prisma from '@/lib/db'
import { getCart, saveCart } from '@/lib/cart'
import { quote } from '@/lib/quote'
import { CUSTOMER_COOKIE } from '@/lib/config'
import { isValidEmail } from '@/helpers/cartHelpers'
import { orderOwner, signCustomerId } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export async function GET() {
  const store = await cookies()
  const owner = await orderOwner(store.get(CUSTOMER_COOKIE)?.value)
  if (!owner) return NextResponse.json([])
  const orders = await prisma.order.findMany({
    where: owner,
    omit: { sessionId: true },
    include: { items: true },
    orderBy: { createdAt: 'desc' },
  })
  return NextResponse.json(orders)
}

class OrderError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

export async function POST(req: Request) {
  try {
    const body: any = await req.json().catch(() => {
      throw new OrderError(400, 'Geçersiz istek')
    })
    const name = typeof body?.name === 'string' ? body.name.trim() : ''
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!name) throw new OrderError(400, 'Ad soyad zorunludur')
    if (!isValidEmail(email)) throw new OrderError(400, 'Geçerli bir e-posta adresi girin')

    const cart = await getCart()

    if (!cart.length) {
      return NextResponse.json({ error: 'Sepetiniz boş' }, { status: 400 })
    }

    const products = await prisma.product.findMany({
      where: { id: { in: cart.map((c) => c.productId) } },
    })

    const lines = cart.map((c) => {
      const p = products.find((x) => x.id === c.productId)
      if (!p) {
        throw new OrderError(400, 'Sepetinizdeki bir ürün artık satışta değil, lütfen sepetinizi güncelleyin')
      }
      return { productId: p.id, name: p.name, price: p.price, quantity: c.quantity }
    })

    const { totals, couponCode, error } = await quote(lines, body.couponCode)
    if (error) throw new OrderError(400, error)
    if (body.expectedTotal != null && body.expectedTotal !== totals.total) {
      throw new OrderError(409, 'Sepet tutarı değişti. Lütfen sepetinizi kontrol edin.')
    }
    const store = await cookies()
    const owner = await orderOwner(store.get(CUSTOMER_COOKIE)?.value)

    const { order, token } = await prisma.$transaction(async (tx) => {
      for (const l of lines) {
        const { count } = await tx.product.updateMany({
          where: { id: l.productId, stock: { gte: l.quantity } },
          data: { stock: { decrement: l.quantity } },
        })
        if (count === 0) throw new OrderError(409, 'Yetersiz stok: ' + l.name)
      }

      const customer = await tx.customer.upsert({
        where: { email },
        update: {},
        create: { email, full_name: name },
      })

      // An email address alone must not grant access to another checkout session.
      const sessionId = owner?.customerId === customer.id && owner.sessionId ? owner.sessionId : crypto.randomUUID()
      const token = await signCustomerId(customer.id, sessionId)
      const order = await tx.order.create({
        data: {
          sessionId,
          couponCode,
          couponDiscount: totals.couponDiscount ?? 0,
          customerId: customer.id,
          status: 'PENDING',
          subtotal: totals.subtotal,
          discount: totals.discount,
          tax: totals.tax,
          total: totals.total,
          items: {
            create: lines.map((l) => ({ productId: l.productId, quantity: l.quantity, unitPrice: l.price })),
          },
        },
      })
      return { order, token }
    })

    // TODO: müşteriye e-posta gönder
    await saveCart([])
    store.set(CUSTOMER_COOKIE, token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    })

    return NextResponse.json({ id: order.id, total: order.total })
  } catch (err) {
    if (err instanceof OrderError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    console.error('order error', err)
    return NextResponse.json({ error: 'Sipariş oluşturulamadı, lütfen tekrar deneyin' }, { status: 500 })
  }
}
