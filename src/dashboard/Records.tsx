import { useState } from 'react'
import { ChevronRight, Download, MessageSquare, Search } from 'lucide-react'
import type { Dashboard as Data, Order } from '../../shared/types'
import { type Selection, Status } from './Editor'
import { money, when } from './helpers'
import { hasPhotoFeedback } from './Review'

export type Section = 'products' | 'workshops' | 'stores' | 'orders'
export type Show = (item: Selection) => void

const labels: Record<Section, string[]> = {
  products: ['Product', 'Price', 'Stock', 'Status'],
  workshops: ['Workshop', 'Per seat', 'Seats left', 'Status'],
  stores: ['Shop', 'City', 'Listings', 'Status'],
  orders: ['Customer', 'Total', 'Items', 'Payment'],
}

const filters: Record<Section, string[]> = {
  products: ['pending', 'approved', 'rejected', 'archived', 'low stock'],
  workshops: ['pending', 'approved', 'rejected', 'archived', 'upcoming', 'past'],
  stores: ['pending', 'approved', 'suspended'],
  orders: ['to fulfill', 'completed', 'paid', 'pending', 'failed', 'expired', 'refunded', 'voided', 'review'],
}

const empty: Record<Section, string> = {
  products: 'Add your first product to start building a collection.',
  workshops: 'Schedule a class and offer seats to visitors.',
  stores: 'New shop applications will appear here.',
  orders: 'New orders will appear here.',
}

export function needsWork(order: Order) {
  return order.status === 'paid' && order.items.some((line) => line.fulfillment !== 'completed')
}

export function upcomingWorkshops(data: Data) {
  const approved = new Set(data.stores.filter((s) => s.status === 'approved').map((s) => s.id))
  return data.workshops
    .filter((w) => Date.parse(w.startsAt) > Date.now() && w.status === 'approved' && approved.has(w.storeId))
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
}

// Each paid line belongs to one shop. Omit customer contacts and escape
// formula-like user input before opening the report in a spreadsheet.
function downloadSales(orders: Order[], stores: Map<string, string>) {
  const rows = [
    [
      'Order ID',
      'Created UTC',
      'Payment mode',
      'Shop ID',
      'Shop',
      'Listing ID',
      'Item',
      'Quantity',
      'Unit price EGP',
      'Gross sales EGP',
      'Fulfillment',
    ],
    ...orders.flatMap((order) =>
      order.items.map((item) => [
        order.id,
        order.createdAt,
        order.mode,
        item.storeId,
        stores.get(item.storeId) ?? '',
        item.id,
        item.name,
        item.quantity,
        item.price,
        item.quantity * item.price,
        item.fulfillment,
      ]),
    ),
  ]
  const csv = rows
    .map((row) =>
      row
        .map((value) => {
          const text = String(value)
            .replace(/[\r\n\t]/g, ' ')
            .replaceAll('"', '""')
          return '"' + (/^[=+@-]/.test(text.trimStart()) ? "'" : '') + text + '"'
        })
        .join(','),
    )
    .join('\r\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  link.download = 'kenzi-sales-' + new Date().toISOString().slice(0, 10) + '.csv'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export default function Records({
  section,
  data,
  show,
  initial,
}: {
  section: Section
  data: Data
  show: Show
  initial: string
}) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState(initial)
  const stores = new Map(data.stores.map((shop) => [shop.id, shop.name]))
  const admin = data.user.role === 'admin'
  const choices = !admin && section === 'orders' ? ['to fulfill', 'completed'] : filters[section]
  const query = search.trim().toLowerCase()
  const upcoming = filter === 'upcoming' ? new Set(upcomingWorkshops(data).map((w) => w.id)) : null
  const rows = data[section].filter((row) => {
    let match = row.status === filter || !filter
    if ('customer' in row) {
      if (filter === 'to fulfill') match = needsWork(row)
      if (filter === 'completed') match = row.status === 'paid' && !needsWork(row)
      return (
        match &&
        [
          row.id,
          row.paymobOrderId,
          row.transactionId,
          row.customer.name,
          row.customer.email,
          ...row.items.map((l) => l.name),
        ]
          .join(' ')
          .toLowerCase()
          .includes(query)
      )
    }
    if ('email' in row) return match && [row.name, row.email, row.city].join(' ').toLowerCase().includes(query)
    if ('startsAt' in row) {
      if (upcoming) match = upcoming.has(row.id)
      if (filter === 'past') match = Date.parse(row.startsAt) <= Date.now()
    } else if (filter === 'low stock') match = row.stock <= 2 && row.status === 'approved'
    return (
      match &&
      [row.name, stores.get(row.storeId), 'category' in row ? row.category : row.location]
        .join(' ')
        .toLowerCase()
        .includes(query)
    )
  })
  const paid = rows.filter((row): row is Order => 'customer' in row && row.status === 'paid')

  return (
    <section className="dk-panel dk-records">
      <div className="dk-tools">
        <label className="dk-search">
          <Search size={16} />
          <input
            type="search"
            aria-label={'Search ' + section}
            placeholder={'Search ' + section}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select aria-label={'Filter ' + section} value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All {section}</option>
          {choices.map((s) => (
            <option value={s} key={s}>
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
      </div>
      {paid.length > 0 && (
        <div className="dk-pair dk-export">
          <span>
            Paid sales · <strong>{money(paid.reduce((sum, order) => sum + order.total, 0))}</strong>
          </span>
          <button className="dk-link" onClick={() => downloadSales(paid, stores)}>
            <Download size={15} />
            Export sales CSV
          </button>
        </div>
      )}
      <div className="dk-grid dk-grid-head">
        {labels[section].map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      {rows.map((row) => {
        let title: string, sub: string, price: string, qty: string, image: string | undefined, item: Selection
        if ('customer' in row) {
          title = row.customer.name
          sub = when(row.createdAt) + (row.mode === 'demo' ? ' · Demo' : '')
          price = money(row.total)
          qty =
            row.items.reduce((total, line) => total + line.quantity, 0) +
            (needsWork(row) ? ' · To fulfill' : row.status === 'paid' ? ' · Done' : '')
          image = row.items[0]?.image
          item = { kind: 'order', id: row.id }
        } else if ('email' in row) {
          title = row.name
          sub = row.email
          price = row.city
          qty = String([...data.products, ...data.workshops].filter((l) => l.storeId === row.id).length)
          item = { kind: 'store', id: row.id }
        } else {
          const workshop = 'startsAt' in row
          title = row.name
          sub = [workshop ? when(row.startsAt) : row.category, admin && stores.get(row.storeId)]
            .filter(Boolean)
            .join(' · ')
          image = row.image
          price = money(row.price)
          qty = String(row.stock)
          item = { kind: workshop ? 'workshop' : 'product', id: row.id }
        }
        return (
          <button className="dk-grid dk-row" key={row.id} onClick={() => show(item)}>
            <span className="dk-object">
              {image ? (
                <img loading="lazy" src={image} alt="" />
              ) : (
                <span className="dk-avatar">{title.charAt(0)}</span>
              )}
              <span>
                <strong>{title}</strong>
                <small>{sub}</small>
                {'photo' in row && hasPhotoFeedback(row) && (
                  <small className="dk-feedback-link">
                    <MessageSquare size={13} />
                    {row.photo.status === 'rejected' ? 'Replace photo' : 'Photo feedback'}
                  </small>
                )}
              </span>
            </span>
            <span className="dk-amount">{price}</span>
            <span className="dk-quantity">
              <span className="dk-mobile">{labels[section][2]} · </span>
              {qty}
            </span>
            <Status value={row.status} />
            <ChevronRight size={16} />
          </button>
        )
      })}
      {rows.length === 0 && (
        <div className="dk-empty">
          <h2>{filter || query ? 'No matches' : 'No ' + section + ' yet'}</h2>
          {filter || query ? (
            <button
              className="dk-link"
              onClick={() => {
                setFilter('')
                setSearch('')
              }}
            >
              Clear filters
            </button>
          ) : (
            <p className="dk-muted">{empty[section]}</p>
          )}
        </div>
      )}
      {rows.length > 0 && (
        <p className="dk-count">
          {rows.length} of {data[section].length} {section}
        </p>
      )}
    </section>
  )
}
