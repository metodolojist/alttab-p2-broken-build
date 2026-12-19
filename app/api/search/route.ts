import { NextResponse } from 'next/server'
import prisma from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const q = (searchParams.get('q') || '').trim()

  if (!q) {
    const all = await prisma.product.findMany({ orderBy: { id: 'asc' } })
    return NextResponse.json(all)
  }

  const rows = await prisma.product.findMany({
    where: { OR: [{ name: { contains: q } }, { description: { contains: q } }] },
    orderBy: { name: 'asc' },
  })

  return NextResponse.json(rows)
}
