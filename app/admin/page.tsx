'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { formatTL } from '@/utils/money'
import { lowStock, LOW_STOCK_LIMIT } from '@/lib/stock'

export default function AdminPage() {
  const router = useRouter()
  const [products, setProducts] = useState<any[]>([])
  const [msg, setMsg] = useState('')
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  const alerts = lowStock(products)

  useEffect(() => {
    load()
  }, [])

  async function load() {
    const res = await fetch('/api/admin/products', { cache: 'no-store' })
    if (res.status === 401) return router.replace('/admin/login')
    setProducts(await res.json())
  }

  async function logout() {
    await fetch('/api/admin/session', { method: 'DELETE' })
    router.replace('/admin/login')
  }

  async function saveStock(p: any) {
    const res = await fetch('/api/admin/stock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: p.id, stock: drafts[p.id] ?? p.stock }),
    })
    if (res.status === 401) return router.replace('/admin/login')
    if (!res.ok) return setMsg('Stok güncellenemedi.')
    setField(p.id, 'stock', (await res.json()).stock)
    setMsg(p.name + ' stoğu güncellendi')
  }

  async function savePrice(p: any) {
    await fetch('/api/admin/products', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: p.id, price: p.price }),
    })
    setMsg(p.name + ' fiyatı güncellendi')
  }

  function setField(id: number, field: string, value: any) {
    setProducts((list) => list.map((p) => (p.id === id ? { ...p, [field]: value } : p)))
  }

  return (
    <div>
      <h1>Ürün / Stok Yönetimi</h1>
      <button className="secondary" onClick={logout}>
        Çıkış yap
      </button>
      {msg && <div className="alert ok">{msg}</div>}
      {alerts.length > 0 && (
        <section className="alert low-stock" aria-live="polite">
          <strong>Düşük stok · {LOW_STOCK_LIMIT} adet ve altı</strong>
          <ul>{alerts.map((p) => <li key={p.id}>{p.name}: {p.stock} adet</li>)}</ul>
        </section>
      )}
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Ürün</th>
            <th>Kategori</th>
            <th>Fiyat</th>
            <th>Stok</th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id} className={p.stock <= LOW_STOCK_LIMIT ? 'low-stock' : undefined}>
              <td>{p.id}</td>
              <td>{p.name}</td>
              <td>{p.category}</td>
              <td>
                <input
                  type="number"
                  step="0.01"
                  value={p.price}
                  onChange={(e) => setField(p.id, 'price', e.target.value)}
                  style={{ width: 100 }}
                />{' '}
                <button className="secondary" onClick={() => savePrice(p)}>
                  Kaydet
                </button>
                <div className="muted">{formatTL(Number(p.price))}</div>
              </td>
              <td>
                <input
                  type="number"
                  value={drafts[p.id] ?? p.stock}
                  onChange={(e) => setDrafts({ ...drafts, [p.id]: e.target.value })}
                  style={{ width: 80 }}
                />{' '}
                <button className="secondary" onClick={() => saveStock(p)}>
                  Kaydet
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
