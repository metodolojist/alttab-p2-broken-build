import { NextResponse, type NextRequest } from 'next/server'
import prisma from '@/lib/db'
import { orderOwner } from '@/lib/auth'
import { CUSTOMER_COOKIE } from '@/lib/config'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id)
  const existing = Number.isInteger(id) ? await prisma.order.findUnique({ where: { id } }) : null
  if (!existing) return NextResponse.json({ error: 'Sipariş bulunamadı' }, { status: 404 })

  const owner = await orderOwner(req.cookies.get(CUSTOMER_COOKIE)?.value)
  if (!owner || owner.customerId !== existing.customerId || owner.sessionId !== existing.sessionId) {
    return NextResponse.json({ error: 'Bu siparişi iptal etme yetkiniz yok' }, { status: 403 })
  }

  const cancelled = await prisma.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({
      where: { id, ...owner, status: 'PENDING' },
      data: { status: 'CANCELLED' },
    })
    if (!count) return false
    const items = await tx.orderItem.findMany({ where: { orderId: id } })
    for (const item of items) {
      await tx.product.update({
        where: { id: item.productId },
        data: { stock: { increment: item.quantity } },
      })
    }
    return true
  })
  if (!cancelled) {
    const error = existing.status === 'SHIPPED' ? 'Kargodaki sipariş iptal edilemez.' : 'Sipariş artık hazırlanıyor durumunda değil veya zaten iptal edildi.'
    return NextResponse.json({ error }, { status: 409 })
  }
  return NextResponse.json({ id, status: 'CANCELLED' })
}
