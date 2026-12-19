'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { formatTL } from '@/utils/money'
import { checkoutErrors } from '@/helpers/cartHelpers'

export default function CheckoutPage() {
  return <Suspense fallback={<p>Yükleniyor...</p>}><Checkout /></Suspense>
}

function Checkout() {
  const coupon = useSearchParams().get('coupon') || ''
  const [total, setTotal] = useState<number>()
  const [orderId, setOrderId] = useState<number>()
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const fields = checkoutErrors(name, email)

  useEffect(() => {
    let active = true
    setTotal(undefined)
    setError('')
    fetch('/api/cart?coupon=' + encodeURIComponent(coupon), { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (!active) return
        if (d.error || !d.items.length) setError(d.error || 'Sepetiniz boş.')
        else setTotal(d.totals.total)
      })
      .catch(() => { if (active) setError('Sepet yüklenemedi.') })
    return () => { active = false }
  }, [coupon])

  async function submit(e: any) {
    e.preventDefault()
    setSubmitted(true)
    if (fields.name || fields.email || sending || total == null) return
    setSending(true)
    setError('')
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, couponCode: coupon, expectedTotal: total }),
      })
      const data = await res.json()
      if (res.ok && Number.isSafeInteger(data.id) && data.id > 0) setOrderId(data.id)
      else setError(data.error || 'Sipariş doğrulanamadı. Siparişlerinizi kontrol edin.')
    } catch {
      setError('Bağlantı hatası. Tekrar denemeden önce siparişlerinizi kontrol edin.')
    } finally {
      setSending(false)
    }
  }

  if (orderId) {
    return <div role="status" className="alert ok">Siparişiniz alındı! <Link href={`/orders/${orderId}`}>Sipariş #{orderId}</Link></div>
  }

  return (
    <div>
      <h1>Sipariş Oluştur</h1>
      {total != null && <p>{coupon && `Kupon: ${coupon} · `}Ödenecek tutar: <strong>{formatTL(total)}</strong></p>}
      {error && <div role="alert" className="alert err">{error} <Link href="/cart">Sepete dön</Link></div>}
      <form noValidate onSubmit={submit} className="card" style={{ display: 'grid', gap: 10, maxWidth: 400 }}>
        <label>
          Ad Soyad
          <br />
          <input value={name} onChange={(e) => setName(e.target.value)} style={{ width: '100%' }} />
          {submitted && fields.name && <small role="alert">{fields.name}</small>}
        </label>
        <label>
          E-posta
          <br />
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: '100%' }} />
          {submitted && fields.email && <small role="alert">{fields.email}</small>}
        </label>
        <button type="submit" disabled={sending || total == null}>
          {sending ? 'Gönderiliyor...' : 'Siparişi onayla'}
        </button>
      </form>
    </div>
  )
}
