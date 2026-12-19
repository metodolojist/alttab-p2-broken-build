import { describe, it, expect, beforeAll } from 'vitest'
import prisma from '@/lib/db'
import { GET } from '@/app/api/search/route'

async function search(q: string) {
  const res = await GET(new Request('http://localhost/api/search?q=' + encodeURIComponent(q)))
  expect(res.status).toBe(200)
  return (await res.json()) as { name: string }[]
}

describe('GET /api/search', () => {
  beforeAll(async () => {
    await prisma.orderItem.deleteMany()
    await prisma.product.deleteMany()
    await prisma.product.createMany({
      data: [
        { name: 'Kahve Çekirdeği', description: 'Orta kavrum', price: 100, stock: 1 },
        { name: 'French Press', description: 'kahve demlemek için', price: 200, stock: 1 },
        { name: 'Masa Lambası', description: 'LED', price: 300, stock: 1 },
        { name: "Kid's %50_indirim", description: '', price: 400, stock: 1 },
      ],
    })
  })

  it('ad veya açıklamada geçen ürünleri ada göre sıralı döner', async () => {
    expect((await search('kahve')).map((p) => p.name)).toEqual(['French Press', 'Kahve Çekirdeği'])
  })

  it('boş arama tüm ürünleri döner', async () => {
    expect(await search('')).toHaveLength(4)
  })

  it("SQL injection denemesi filtreyi atlatamaz", async () => {
    expect(await search("%' OR 1=1 --")).toEqual([])
    expect(await search("x' UNION SELECT * FROM Customer --")).toEqual([])
  })

  it('özel karakterler hata vermez', async () => {
    expect((await search("Kid's")).map((p) => p.name)).toEqual(["Kid's %50_indirim"])
    expect((await search('%50_')).map((p) => p.name)).toEqual(["Kid's %50_indirim"])
    expect(Array.isArray(await search('%'))).toBe(true)
    expect(Array.isArray(await search('_'))).toBe(true)
    expect(Array.isArray(await search('\\'))).toBe(true)
  })
})
