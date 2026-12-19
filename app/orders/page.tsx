import Link from 'next/link'
import { cookies } from 'next/headers'
import prisma from '@/lib/db'
import { formatTL } from '@/utils/money'
import { order_status_label } from '@/utils/order_utils'
import { formatDate } from '@/helpers/date_helpers'
import { CUSTOMER_COOKIE, DEFAULT_CUSTOMER_ID } from '@/lib/config'
import { customerIdFrom } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function OrdersPage() {
  const store = await cookies()
  const customerId = (await customerIdFrom(store.get(CUSTOMER_COOKIE)?.value)) ?? DEFAULT_CUSTOMER_ID

  const orders = await prisma.order.findMany({
    where: { customerId },
    include: { items: true },
    orderBy: { createdAt: 'desc' },
  })

  return (
    <div>
      <h1>Siparişlerim</h1>
      {orders.length === 0 && <p>Henüz siparişiniz yok.</p>}
      {orders.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>No</th>
              <th>Tarih</th>
              <th>Kalem</th>
              <th>Durum</th>
              <th>Toplam</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td>
                  <Link href={'/orders/' + o.id}>#{o.id}</Link>
                </td>
                <td>{formatDate(o.createdAt)}</td>
                <td>{o.items.length}</td>
                <td>{order_status_label(o.status)}</td>
                <td>{formatTL(o.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
