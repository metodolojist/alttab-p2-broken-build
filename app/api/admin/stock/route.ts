import { NextResponse, type NextRequest } from 'next/server'
import prisma from '@/lib/db'
import { isAdminRequest } from '@/lib/auth'

export async function POST(req: NextRequest) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: 'Yetkisiz' }, { status: 401 })
  const body: any = await req.json()
  const product = await prisma.product.update({
    where: { id: Number(body.productId) },
    data: { stock: Number(body.stock) },
  })
  return NextResponse.json(product)
}
