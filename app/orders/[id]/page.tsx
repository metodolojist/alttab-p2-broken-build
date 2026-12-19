import { notFound } from 'next/navigation'
import { cookies } from 'next/headers'
import { CUSTOMER_COOKIE } from '@/lib/config'
import { orderOwner } from '@/lib/auth'
import CancelOrder from '@/components/CancelOrder'
import prisma from '@/lib/db'
import { formatTL } from '@/utils/money'
import { order_status_label } from '@/utils/order_utils'
import { formatDate } from '@/helpers/date_helpers'

export const dynamic = 'force-dynamic'

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const owner = await orderOwner((await cookies()).get(CUSTOMER_COOKIE)?.value)
  if (!owner || !Number.isSafeInteger(Number(id))) notFound()
  const order = await prisma.order.findUnique({
    where: { id: Number(id), ...owner },
    include: { items: { include: { product: true } }, customer: true },
  })
  if (!order) notFound()

  return (
    <div>
      <h1>Sipariş #{order.id}</h1>
      <p className="muted">
        {formatDate(order.createdAt)} · {order.customer.full_name || order.customer.email} ·{' '}
        {order_status_label(order.status)}
      </p>
      {order.status === 'PENDING' && <CancelOrder id={order.id} />}
      <table>
        <thead>
          <tr>
            <th>Ürün</th>
            <th>Adet</th>
            <th>Birim</th>
            <th>Tutar</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((it) => (
            <tr key={it.id}>
              <td>{it.product.name}</td>
              <td>{it.quantity}</td>
              <td>{formatTL(it.unitPrice)}</td>
              <td>{formatTL(it.unitPrice * it.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="totals card">
        <div>
          <span>Ara toplam</span>
          <span>{formatTL(order.subtotal)}</span>
        </div>
        {order.discount > 0 && (
          <div>
            <span>İndirim</span>
            <span>-{formatTL(order.discount)}</span>
          </div>
        )}
        {order.couponCode && (
          <div>
            <span>Kupon ({order.couponCode})</span>
            <span>-{formatTL(order.couponDiscount)}</span>
          </div>
        )}
        <div>
          <span>KDV</span>
          <span>{formatTL(order.tax)}</span>
        </div>
        <div className="grand">
          <span>Genel toplam</span>
          <span>{formatTL(order.total)}</span>
        </div>
      </div>
    </div>
  )
}
