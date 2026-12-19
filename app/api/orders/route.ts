import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import prisma from '@/lib/db'
import { getCart, saveCart } from '@/lib/cart'
import { calculateTotal } from '@/lib/pricing'
import { CUSTOMER_COOKIE, DEFAULT_CUSTOMER_ID } from '@/lib/config'
import { isValidEmail } from '@/helpers/cartHelpers'
import { customerIdFrom, signCustomerId } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export async function GET() {
  const store = await cookies()
  const customerId = (await customerIdFrom(store.get(CUSTOMER_COOKIE)?.value)) ?? DEFAULT_CUSTOMER_ID
  const orders = await prisma.order.findMany({
    where: { customerId },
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

    const totals = calculateTotal(lines)

    const { order, customer } = await prisma.$transaction(async (tx) => {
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

      const order = await tx.order.create({
        data: {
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
      return { order, customer }
    })

    // TODO: müşteriye e-posta gönder
    await saveCart([])
    const store = await cookies()
    store.set(CUSTOMER_COOKIE, await signCustomerId(customer.id), {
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
