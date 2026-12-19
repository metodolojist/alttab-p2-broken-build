'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { formatTL } from '@/utils/money'
import { TAX_RATE, DISCOUNT_RATE } from '@/lib/config'
import type { PriceResult } from '@/lib/pricing'

export default function CartPage() {
  const [items, setItems] = useState<any[]>([])
  const [loaded, setLoaded] = useState(false)

  const [code, setCode] = useState('')
  const [applied, setApplied] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [totals, setTotals] = useState<PriceResult>()

  async function load(coupon = applied, mutation?: () => Promise<Response>) {
    setBusy(true)
    try {
      if (mutation && !(await mutation()).ok) throw new Error()
      const res = await fetch('/api/cart?coupon=' + encodeURIComponent(coupon), { cache: 'no-store' })
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items)
      setApplied(data.couponCode || '')
      setTotals(data.totals)
      setError(data.error || '')
    } catch {
      setError('Sepet güncellenemedi. Lütfen tekrar deneyin.')
      setTotals(undefined)
    } finally {
      setLoaded(true)
      setBusy(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  async function updateQty(productId: number, quantity: number) {
    await load(applied, () => fetch('/api/cart', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId, quantity }),
    }))
  }

  async function remove(productId: number) {
    await load(applied, () => fetch('/api/cart?productId=' + productId, { method: 'DELETE' }))
  }

  if (!loaded) return <p className="muted">Yükleniyor...</p>
  if (!totals) return <div role="alert">{error} <button onClick={() => load()}>Tekrar dene</button></div>
  if (items.length === 0)
    return (
      <div>
        <h1>Sepet</h1>
        <p>
          Sepetiniz boş. <Link href="/">Alışverişe başla</Link>
        </p>
      </div>
    )

  return (
    <div>
      <h1>Sepet</h1>
      <table>
        <thead>
          <tr>
            <th>Ürün</th>
            <th>Birim</th>
            <th>Adet</th>
            <th>Tutar</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.productId}>
              <td>{i.product.name}</td>
              <td>{formatTL(i.product.price)}</td>
              <td>
                <input
                  type="number"
                  disabled={busy}
                  min={0}
                  value={i.quantity}
                  onChange={(e) => updateQty(i.productId, Number(e.target.value))}
                  style={{ width: 70 }}
                />
              </td>
              <td>{formatTL(i.product.price * i.quantity)}</td>
              <td>
                <button disabled={busy} className="secondary" onClick={() => remove(i.productId)}>
                  Sil
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="totals card">
        <form className="row" onSubmit={(e) => { e.preventDefault(); load(code.trim()) }}>
          <input aria-label="Kupon kodu" placeholder="Kupon kodu" value={code}
            onChange={(e) => setCode(e.target.value)} disabled={busy || !!applied} />
          {applied ? (
            <button type="button" disabled={busy} onClick={() => { setCode(''); load('') }}>Kaldır</button>
          ) : <button disabled={busy || !code.trim()}>Uygula</button>}
        </form>
        {error && <p role="alert" className="alert err">{error}</p>}
        <div>
          <span>Ara toplam</span>
          <span>{formatTL(totals.subtotal)}</span>
        </div>
        {totals.discount > 0 && (
          <div>
            <span>İndirim (%{DISCOUNT_RATE * 100})</span>
            <span>-{formatTL(totals.discount)}</span>
          </div>
        )}
        {applied && <div><span>{applied}</span><span>-{formatTL(totals.couponDiscount)}</span></div>}
        <div>
          <span>KDV (%{TAX_RATE * 100})</span>
          <span>{formatTL(totals.tax)}</span>
        </div>
        <div className="grand">
          <span>Toplam</span>
          <span>{formatTL(totals.total)}</span>
        </div>
        {!busy && <Link className="checkout-link" href={applied ? `/checkout?coupon=${encodeURIComponent(applied)}` : '/checkout'}>
          Siparişi tamamla
        </Link>}
      </div>
    </div>
  )
}
