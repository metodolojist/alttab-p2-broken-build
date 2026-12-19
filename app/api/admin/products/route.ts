import { NextResponse, type NextRequest } from 'next/server'
import prisma from '@/lib/db'
import { isAdminRequest } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: 'Yetkisiz' }, { status: 401 })
  const products = await prisma.product.findMany({ orderBy: { id: 'asc' } })
  return NextResponse.json(products)
}

export async function POST(req: NextRequest) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: 'Yetkisiz' }, { status: 401 })
  const body: any = await req.json()
  const product = await prisma.product.create({
    data: {
      name: body.name,
      description: body.description || '',
      price: Number(body.price),
      stock: Number(body.stock || 0),
      category: body.category || 'genel',
    },
  })
  return NextResponse.json(product)
}

export async function PUT(req: NextRequest) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: 'Yetkisiz' }, { status: 401 })
  const body: any = await req.json()
  const product = await prisma.product.update({
    where: { id: Number(body.id) },
    data: {
      name: body.name,
      price: body.price !== undefined ? Number(body.price) : undefined,
      category: body.category,
    },
  })
  return NextResponse.json(product)
}
