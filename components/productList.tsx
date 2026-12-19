'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { formatTL } from '@/utils/money'

export default function ProductList() {
  const [products, setProducts] = useState<any[]>([])
  const [q, setQ] = useState('')
  const [categories, setCategories] = useState<string[]>([])
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(false)
    const params = new URLSearchParams({ q: query, category })
    fetch('/api/search?' + params, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error()
        return r.json()
      })
      .then((data) => {
        if (!query && !category) {
          const names = new Set<string>(data.map((p: { category: string }) => p.category))
          setCategories([...names].sort((a, b) => a.localeCompare(b, 'tr')))
        }
        setProducts(data)
        setLoading(false)
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError(true)
          setLoading(false)
          setProducts([])
        }
      })
    return () => controller.abort()
  }, [query, category])

  return (
    <div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()) }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ürün ara..." style={{ flex: 1 }} />
        <select aria-label="Kategori" value={category} onChange={(e) => {
          setCategory(e.target.value)
          setQuery(q.trim())
        }}>
          <option value="">Tümü</option>
          {categories.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <button type="submit">Ara</button>
      </form>
      {loading && <p className="muted">Yükleniyor...</p>}
      {error && <p role="alert">Ürünler yüklenemedi.</p>}
      {!loading && !error && products.length === 0 && <p>Sonuç bulunamadı.</p>}
      <div className="grid">
        {products.map((p) => (
          <div className="card" key={p.id}>
            <h3>
              <Link href={'/products/' + p.id}>{p.name}</Link>
            </h3>
            <div className="muted">{p.category}</div>
            <div className="price">{formatTL(p.price)}</div>
            <div className="muted">Stok: {p.stock}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
