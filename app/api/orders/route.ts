import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import prisma from '@/lib/db'
import { getCart, saveCart } from '@/lib/cart'
import { computeOrderTotals } from '@/utils/order_utils'
import { CUSTOMER_COOKIE, DEFAULT_CUSTOMER_ID } from '@/lib/config'

export const dynamic = 'force-dynamic'

export async function GET() {
  const store = await cookies()
  const customerId = Number(store.get(CUSTOMER_COOKIE)?.value || DEFAULT_CUSTOMER_ID)
  const orders = await prisma.order.findMany({
    where: { customerId },
    include: { items: true },
    orderBy: { createdAt: 'desc' },
  })
  return NextResponse.json(orders)
}

export async function POST(req: Request) {
  try {
    const body: any = await req.json()
    const cart = await getCart()

    if (!cart.length) {
      return NextResponse.json({ error: 'Sepetiniz boş' }, { status: 400 })
    }

    let customer = await prisma.customer.findUnique({ where: { email: body.email } })
    if (!customer) {
      customer = await prisma.customer.create({ data: { email: body.email, full_name: body.name } })
    }

    const products = await prisma.product.findMany({
      where: { id: { in: cart.map((c) => c.productId) } },
    })

    const lines = cart.map((c) => {
      const p: any = products.find((x) => x.id === c.productId)
      if (p.stock < c.quantity) {
        throw new Error('Yetersiz stok: ' + p.name)
      }
      return { productId: p.id, price: p.price, quantity: c.quantity, currentStock: p.stock }
    })

    const totals = computeOrderTotals(lines)

    const order = await prisma.order.create({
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

    for (const l of lines) {
      await prisma.product.update({
        where: { id: l.productId },
        data: { stock: l.currentStock - l.quantity },
      })
    }

    // TODO: müşteriye e-posta gönder
    await saveCart([])
    const store = await cookies()
    store.set(CUSTOMER_COOKIE, String(customer.id), { path: '/' })

    return NextResponse.json({ id: order.id, total: order.total })
  } catch (err) {
    console.log('order error', err)
    return NextResponse.json({})
  }
}
