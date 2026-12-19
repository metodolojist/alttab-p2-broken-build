import { NextResponse, type NextRequest } from 'next/server'
import prisma from '@/lib/db'
import { customerIdFrom } from '@/lib/auth'
import { CUSTOMER_COOKIE } from '@/lib/config'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id)
  const existing = Number.isInteger(id) ? await prisma.order.findUnique({ where: { id } }) : null
  if (!existing) return NextResponse.json({ error: 'Sipariş bulunamadı' }, { status: 404 })

  const customerId = await customerIdFrom(req.cookies.get(CUSTOMER_COOKIE)?.value)
  if (customerId !== existing.customerId) {
    return NextResponse.json({ error: 'Bu siparişi iptal etme yetkiniz yok' }, { status: 403 })
  }

  const order = await prisma.order.update({
    where: { id },
    data: { status: 'CANCELLED' },
  })
  return NextResponse.json(order)
}
