'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { formatTL } from '@/utils/money'
import { calcCartTotal } from '@/helpers/cartHelpers'

export default function CheckoutPage() {
  const router = useRouter()
  const [items, setItems] = useState<any[]>([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'done'>('idle')

  useEffect(() => {
    fetch('/api/cart', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setItems(d.items || []))
  }, [])

  async function submit(e: any) {
    e.preventDefault()
    setStatus('sending')
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email }),
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.id) {
      setStatus('done')
      setTimeout(() => router.push('/orders'), 1500)
    } else {
      setStatus('idle')
      alert(data.error || 'Bir hata oluştu')
    }
  }

  const totals = calcCartTotal(items)

  if (status === 'done') {
    return <div className="alert ok">Siparişiniz alındı! Siparişlerim sayfasına yönlendiriliyorsunuz...</div>
  }

  return (
    <div>
      <h1>Sipariş Oluştur</h1>
      <p>
        {items.length} kalem ürün — Ödenecek tutar: <strong>{formatTL(totals.total)}</strong>
      </p>
      <form onSubmit={submit} className="card" style={{ display: 'grid', gap: 10, maxWidth: 400 }}>
        <label>
          Ad Soyad
          <br />
          <input value={name} onChange={(e) => setName(e.target.value)} style={{ width: '100%' }} />
        </label>
        <label>
          E-posta
          <br />
          <input value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: '100%' }} />
        </label>
        <button type="submit" disabled={status === 'sending'}>
          {status === 'sending' ? 'Gönderiliyor...' : 'Siparişi onayla'}
        </button>
      </form>
    </div>
  )
}
