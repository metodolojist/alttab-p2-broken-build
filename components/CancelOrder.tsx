'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function CancelOrder({ id }: { id: number }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function cancel() {
    setBusy(true)
    try {
      const response = await fetch(`/api/orders/${id}/cancel`, { method: 'POST' })
      if (!response.ok) setError((await response.json()).error)
      router.refresh()
    } catch {
      setError('Sipariş durumu doğrulanamadı. Sayfayı yenileyin.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card">
      <button disabled={busy} onClick={cancel}>{busy ? 'İptal ediliyor…' : 'Siparişi iptal et'}</button>
      {error && <p role="alert" className="alert err">{error}</p>}
    </div>
  )
}
